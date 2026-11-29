// Shadows as flat cones on the ground. Every caster (prop, character, the lighthouse) is a
// small disc with a height; each light throws a cone from that disc away from itself, long
// when the light is low and short when it's high. The islands themselves throw their shadow
// onto the water. Everything goes into a mask the lighting shader reads: red for the sun, green
// for lamps, blue for the soft contact shadow under things.

import { BlendMode, Skia, TileMode, type SkCanvas, type SkPaint } from "@shopify/react-native-skia"

import type { Lighting } from "./lighting"

/** Screen px of height to real px (the ground is seen at 30 degrees). */
export const K = 1.155
/** A tile's side in real px. */
const TILE = 22.63
/** Lamps' shadows never reach further than this. */
const LAMP_REACH = 4.5 * TILE

/** What sun shadows need from the lighting: where the sun is, how far and how dark they fall. */
export type SunShadow = Pick<
  Lighting,
  "sunDir" | "shadowReach" | "shadowStart" | "shadowEnd" | "cliffShadowEnd"
>

export interface ShadowCaster {
  u: number
  v: number
  /** Ground height under it, px. */
  z: number
  /** Footprint radius, tiles. */
  radius: number
  /** Height, px. */
  height: number
}

export interface ShadowLight {
  u: number
  v: number
  z: number
  radius: number
}

/** Real px offset to a screen px offset. */
function screenOffset(lateral: number, depth: number) {
  "worklet"
  return { x: lateral, y: depth / 2 }
}

/** Screen point of a caster's footprint centre. */
function base(c: ShadowCaster) {
  "worklet"
  return { x: (c.u - c.v) * 16, y: (c.u + c.v) * 8 - c.z }
}

/**
 * The four corners of a cone (base left, base right, tip right, tip left) and its axis, in
 * screen px, or undefined when the light is on top of the caster.
 */
export function cone(c: ShadowCaster, light: ShadowLight | SunShadow) {
  "worklet"
  let dirX: number
  let dirY: number
  let length: number
  let spread = 1
  const rho = c.radius * TILE
  const tall = c.height * K
  if ("sunDir" in light) {
    const [sx, sy, sz] = light.sunDir
    const flat = Math.hypot(sx, sy)
    if (flat < 1e-3 || sz <= 0) return undefined
    dirX = -sx / flat
    dirY = -sy / flat
    length = Math.min(light.shadowReach * TILE, (tall * flat) / sz)
  } else {
    const du = c.u - light.u
    const dv = c.v - light.v
    const lateral = 16 * (du - dv)
    const depth = 16 * (du + dv)
    const distance = Math.hypot(lateral, depth)
    if (distance < 1) return undefined
    const reach = light.radius * TILE
    if (distance > reach) return undefined
    dirX = lateral / distance
    dirY = depth / distance
    const above = (light.z - c.z) * K
    length =
      above <= tall * 1.05 ? LAMP_REACH : Math.min(LAMP_REACH, (tall * distance) / (above - tall))
    spread = 1 + length / distance
  }
  const b = base(c)
  const px = -dirY
  const py = dirX
  const side = screenOffset(px * rho, py * rho)
  const far = screenOffset(dirX * length, dirY * length)
  const wide = screenOffset(px * rho * spread, py * rho * spread)
  return {
    from: b,
    to: { x: b.x + far.x, y: b.y + far.y },
    points: [
      { x: b.x + side.x, y: b.y + side.y },
      { x: b.x - side.x, y: b.y - side.y },
      { x: b.x + far.x - wide.x, y: b.y + far.y - wide.y },
      { x: b.x + far.x + wide.x, y: b.y + far.y + wide.y },
    ],
  }
}

const CHANNEL = {
  sun: [1, 0, 0],
  lamp: [0, 1, 0],
  contact: [0, 0, 1],
} as const

function channelColor(channel: keyof typeof CHANNEL, amount: number) {
  "worklet"
  const c = CHANNEL[channel]
  return Float32Array.of(c[0] * amount, c[1] * amount, c[2] * amount, 1)
}

/** Draw every shadow of one caster into the mask (lighten, so overlaps don't stack). */
export function drawCasterShadows(
  canvas: SkCanvas,
  paint: SkPaint,
  c: ShadowCaster,
  lights: readonly ShadowLight[],
  sun: SunShadow,
) {
  "worklet"
  paint.setBlendMode(BlendMode.Lighten)
  const cones: {
    shape: ReturnType<typeof cone>
    channel: "sun" | "lamp"
    start: number
    end: number
  }[] = [{ shape: cone(c, sun), channel: "sun", start: sun.shadowStart, end: sun.shadowEnd }]
  for (const light of lights)
    cones.push({ shape: cone(c, light), channel: "lamp", start: 0.9, end: 0.15 })
  for (const { shape, channel, start, end } of cones) {
    if (!shape) continue
    const path = Skia.Path.Make()
    path.moveTo(shape.points[0]!.x, shape.points[0]!.y)
    for (let i = 1; i < 4; i++) path.lineTo(shape.points[i]!.x, shape.points[i]!.y)
    path.close()
    // Round off the base so the cone grows out of the footprint.
    const rx = c.radius * 16
    path.addOval(Skia.XYWHRect(shape.from.x - rx, shape.from.y - rx / 2, rx * 2, rx))
    paint.setShader(
      Skia.Shader.MakeLinearGradient(
        shape.from,
        shape.to,
        [channelColor(channel, start), channelColor(channel, end)],
        null,
        TileMode.Clamp,
      ),
    )
    canvas.drawPath(path, paint)
  }
  // A soft dark patch right under it, whatever the lights do.
  const b = base(c)
  const rx = c.radius * 16 * 1.35 + 1
  paint.setShader(
    Skia.Shader.MakeRadialGradient(
      { x: 0, y: 0 },
      1,
      [channelColor("contact", 1), channelColor("contact", 0)],
      null,
      TileMode.Clamp,
      Skia.Matrix()
        .translate(b.x, b.y)
        .scale(rx, rx / 2),
    ),
  )
  canvas.drawOval(Skia.XYWHRect(b.x - rx, b.y - rx / 2, rx * 2, rx), paint)
  paint.setShader(null)
}

/** A land cell at the edge of an island, as a shadow caster: its top, px above the water. */
export interface CliffCell {
  u: number
  v: number
  /** Px from the water's surface to the top of the column. */
  rise: number
}

/** Hull of a few screen points, in order around (Andrew's monotone chain). */
function hull(points: { x: number; y: number }[]) {
  const sorted = points.slice().sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (
    o: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number },
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: { x: number; y: number }[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0)
      lower.pop()
    lower.push(p)
  }
  const upper: { x: number; y: number }[] = []
  for (const p of sorted.slice().reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0)
      upper.pop()
    upper.push(p)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

/**
 * The islands' own shadows on the water: each cell at an island's edge is a box standing in
 * the sea, its shadow the cell's square swept away from the sun. Drawn at the water's surface
 * (`water` px above the islands' base); what falls on the islands themselves is for the caller
 * to wipe off, since tops level with each other never shade each other.
 */
export function drawCliffShadows(
  canvas: SkCanvas,
  paint: SkPaint,
  cells: readonly CliffCell[],
  sun: SunShadow,
  water: number,
) {
  const [sx, sy, sz] = sun.sunDir
  const flat = Math.hypot(sx, sy)
  if (flat < 1e-3 || sz <= 0) return
  const away = { x: -sx / flat, y: -sy / flat }
  paint.setBlendMode(BlendMode.Lighten)
  for (const cell of cells) {
    const length = Math.min(sun.shadowReach * TILE, (cell.rise * K * flat) / sz)
    const off = screenOffset(away.x * length, away.y * length)
    const corners = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([du, dv]) => ({
      x: (cell.u + du! - cell.v - dv!) * 16,
      y: (cell.u + du! + cell.v + dv!) * 8 - water,
    }))
    const shape = hull([...corners, ...corners.map((p) => ({ x: p.x + off.x, y: p.y + off.y }))])
    const path = Skia.Path.Make()
    shape.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)))
    path.close()
    const centre = { x: (cell.u - cell.v) * 16, y: (cell.u + cell.v + 1) * 8 - water }
    paint.setShader(
      Skia.Shader.MakeLinearGradient(
        centre,
        { x: centre.x + off.x, y: centre.y + off.y },
        [channelColor("sun", sun.shadowStart), channelColor("sun", sun.cliffShadowEnd)],
        null,
        TileMode.Clamp,
      ),
    )
    canvas.drawPath(path, paint)
  }
  paint.setShader(null)
}
