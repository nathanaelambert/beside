// Pixel art for the island's wild edges: the bramble scrub over locked expansions, the
// overgrowth that crowds their seam with the meadow, the trailhead barriers, and the three
// hidden landmarks. Procedural, top-left light, 1px warm outline, palette-exact.

import type { ExpansionZoneId } from "@beside/api-client/garden"

import { createBitmap, hash, isSet, noise, outline, put, type Bitmap } from "./bitmap"
import { bayerAt } from "./coastArt"
import { HALF_H, HALF_W } from "./projection"
import type { Sprite } from "./props"

const { abs, floor, max, min, round, sqrt } = Math

export const OUTLINE = "#3b2a2e"

/** Bramble scrub: dark canes, dome-lit leaves and the odd berry. */
export const brambleRamp = ["#2c4632", "#38573b", "#466a42", "#5a7f4c", "#729456"] as const
export const brambleBerry = ["#6e2f45", "#9a4a5c"] as const
export const zoneBloom: Record<ExpansionZoneId, readonly [string, string]> = {
  "driftwood-cove": ["#e8bf45", "#f6dc7f"],
  "mossback-rise": ["#8db262", "#b4d083"],
  "gull-point": ["#e59ab0", "#f4c6d1"],
}
const weathered = {
  dark: "#4a3a2e",
  shade: "#6b5440",
  mid: "#8a7158",
  light: "#a89074",
  pale: "#c4ae90",
  bleached: "#d8cab0",
} as const
const rope = { dark: "#7a6038", mid: "#a8885a", light: "#cdb284" } as const
const stone = ["#4f5654", "#666f6a", "#838c84", "#a3aa9f", "#c3c8bb"] as const
const moss = ["#40603a", "#557a43", "#6f944f", "#8db262"] as const

function bitmapSprite(width: number, height: number, anchorX: number, anchorY: number) {
  return { bitmap: createBitmap(width, height), anchorX, anchorY }
}

/** A dome-lit ellipse, lit from the upper left. `tones` runs dark to light. */
export function dome(
  b: Bitmap,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tones: readonly string[],
  ragged = 0,
  seed = 0,
) {
  for (let y = floor(cy - ry - 1); y <= cy + ry + 1; y++)
    for (let x = floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const nx = (x + 0.5 - cx) / rx
      const ny = (y + 0.5 - cy) / ry
      const d = sqrt(nx * nx + ny * ny)
      const edge = 1 - ragged * hash(x, y, seed)
      if (d >= edge) continue
      const lit = -nx * 0.55 - ny * 0.75 + sqrt(max(0, 1 - d * d)) * 0.5
      const level = lit > 0.78 ? 4 : lit > 0.42 ? 3 : lit > 0.08 ? 2 : lit > -0.3 ? 1 : 0
      put(b, x, y, tones[min(tones.length - 1, level)]!)
    }
}

function line(b: Bitmap, x0: number, y0: number, x1: number, y1: number, color: string) {
  const steps = max(abs(x1 - x0), abs(y1 - y0), 1)
  for (let i = 0; i <= steps; i++)
    put(b, round(x0 + ((x1 - x0) * i) / steps), round(y0 + ((y1 - y0) * i) / steps), color)
}

function crop(sprite: Sprite): Sprite {
  const { bitmap } = sprite
  let x0 = bitmap.width
  let y0 = bitmap.height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < bitmap.height; y++)
    for (let x = 0; x < bitmap.width; x++)
      if (isSet(bitmap, x, y)) {
        x0 = min(x0, x)
        y0 = min(y0, y)
        x1 = max(x1, x)
        y1 = max(y1, y)
      }
  if (x1 < 0) return sprite
  const out = createBitmap(x1 - x0 + 1, y1 - y0 + 1)
  for (let y = y0; y <= y1; y++)
    out.rgba.set(
      bitmap.rgba.subarray((y * bitmap.width + x0) * 4, (y * bitmap.width + x1 + 1) * 4),
      (y - y0) * out.width * 4,
    )
  return { bitmap: out, anchorX: sprite.anchorX - x0, anchorY: sprite.anchorY - y0 }
}

const cache = new Map<string, Sprite>()
function cached(key: string, make: () => Sprite) {
  let sprite = cache.get(key)
  if (!sprite) cache.set(key, (sprite = make()))
  return sprite
}

// --- Overgrowth along the seam -----------------------------------------------------------------

export type OvergrowthKind = "bush" | "fern" | "log" | "arch" | "gorse" | "heather"

/** A shaggy, overgrown bush: three ragged domes with dark canes poking out. */
function shaggyBush(seed: number, bloom?: readonly [string, string]) {
  const s = bitmapSprite(26, 20, 13, 18)
  const b = s.bitmap
  const r = (n: number) => hash(floor(seed * 997), n, 611)
  dome(b, 8, 12, 6 + r(1) * 1.5, 5, brambleRamp, 0.18, 612)
  dome(b, 17, 12, 6 + r(2) * 1.5, 5, brambleRamp, 0.18, 613)
  dome(b, 12.5, 8, 6.5 + r(3), 5.5, brambleRamp, 0.2, 614)
  // Canes arcing out of the mass.
  for (const [x0, y0, x1, y1] of [
    [4, 10, 1, 5],
    [20, 9, 24, 4],
    [13, 4, 14, 1],
  ] as const)
    if (r(x0) > 0.35) line(b, x0, y0, x1, y1, brambleRamp[0])
  for (let i = 0; i < 6; i++) {
    const x = 5 + floor(r(10 + i) * 16)
    const y = 5 + floor(r(20 + i) * 9)
    if (!isSet(b, x, y)) continue
    if (bloom) put(b, x, y, bloom[i % 2]!)
    else if (i < 3) put(b, x, y, brambleBerry[i % 2]!)
  }
  outline(b, OUTLINE)
  return crop(s)
}

function fernClump(seed: number) {
  const s = bitmapSprite(26, 16, 13, 15)
  const b = s.bitmap
  const fronds = 7
  for (let f = 0; f < fronds; f++) {
    const angle = Math.PI * (0.08 + (0.84 * f) / (fronds - 1))
    const length = 8 + hash(f, floor(seed * 100), 621) * 4 - Math.abs(f - 3) * 0.6
    for (let t = 0; t <= length; t++) {
      const x = 13 - Math.cos(angle) * t
      const y = 15 - Math.sin(angle) * t * 0.95 + (t * t) / 16
      put(b, round(x), round(y), t < 2 ? moss[0] : f % 2 ? moss[1] : moss[2])
      // Leaflets on alternate sides, lit on the upper edge.
      if (t > 1 && t < length - 0.5 && t % 2 === 0) {
        put(b, round(x - 1), round(y - 1), moss[3])
        put(b, round(x + 1), round(y - 1), moss[2])
        if (t < length - 2) put(b, round(x), round(y - 1), moss[3])
      }
    }
  }
  outline(b, OUTLINE)
  return crop(s)
}

function fallenLog() {
  const s = bitmapSprite(30, 14, 15, 11)
  const b = s.bitmap
  // A mossy log lying along the ground, with its cut end facing the viewer.
  for (let x = 3; x < 25; x++)
    for (let y = 0; y < 6; y++) {
      const yy = 5 + y - floor((x - 3) / 4)
      const color =
        y === 0
          ? moss[hash(x, 0, 631) > 0.4 ? 3 : 2]!
          : y === 1
            ? moss[hash(x, 1, 632) > 0.6 ? 2 : 1]!
            : y < 4
              ? weathered.mid
              : y === 4
                ? weathered.shade
                : weathered.dark
      put(b, x, yy, color)
    }
  // Cut end: growth rings.
  for (let y = -3; y <= 3; y++)
    for (let x = -3; x <= 3; x++) {
      const d = sqrt(x * x + y * y * 1.4)
      if (d > 3.2) continue
      put(b, 25 + x, 4 + y, d < 1 ? weathered.mid : d < 2.2 ? weathered.pale : weathered.light)
    }
  put(b, 8, 4, moss[3])
  put(b, 15, 2, moss[3])
  outline(b, OUTLINE)
  return crop(s)
}

function brambleArch() {
  const s = bitmapSprite(34, 28, 17, 26)
  const b = s.bitmap
  // Two thickets joined by an arch of thorny canes over the old trail.
  dome(b, 6, 20, 5.5, 6, brambleRamp, 0.2, 641)
  dome(b, 28, 20, 5.5, 6, brambleRamp, 0.2, 642)
  for (let t = 0; t <= 40; t++) {
    const a = (Math.PI * t) / 40
    const x = 17 - Math.cos(a) * 12
    const y = 18 - Math.sin(a) * 15
    put(b, round(x), round(y), brambleRamp[1])
    put(b, round(x), round(y) + 1, brambleRamp[0])
    if (t % 4 === 1) dome(b, x, y - 1, 2.4, 2, brambleRamp, 0.1, 643 + t)
    if (t % 7 === 3) put(b, round(x) + 1, round(y) - 2, brambleBerry[1])
  }
  outline(b, OUTLINE)
  return crop(s)
}

export function overgrowthSprite(kind: OvergrowthKind, seed: number, zone: ExpansionZoneId) {
  const key = `${kind}-${floor(seed * 8)}-${zone}`
  return cached(key, () => {
    switch (kind) {
      case "fern":
        return fernClump(seed)
      case "log":
        return fallenLog()
      case "arch":
        return brambleArch()
      case "gorse":
        return shaggyBush(seed, zoneBloom["driftwood-cove"])
      case "heather":
        return shaggyBush(seed, zoneBloom["gull-point"])
      default:
        return shaggyBush(seed)
    }
  })
}

// --- Trailhead barriers -------------------------------------------------------------------------

export type BarrierState = "locked" | "eligible"
export const zonePictogram: Record<ExpansionZoneId, readonly string[]> = {
  // Shell, apple, feather: 5 × 5 burnt into the hanging sign.
  "driftwood-cove": ["..#..", ".#.#.", "#.#.#", "#.#.#", ".###."],
  "mossback-rise": ["..#..", ".#...", "#####", "#####", ".###."],
  "gull-point": ["....#", "...##", "..##.", ".##..", "#...."],
}

/**
 * A weathered post-and-rope barrier across the trail with a hanging pictogram sign and a cairn.
 * `across` is the screen direction the rope spans (a unit tile-space vector perpendicular to
 * the trail). Anchor = the trail centre on the ground.
 */
export function trailheadBarrier(
  zone: ExpansionZoneId,
  across: { u: number; v: number },
  state: BarrierState,
  lantern: 0 | 1 = 0,
): Sprite {
  return cached(`barrier-${zone}-${across.u}-${across.v}-${state}-${lantern}`, () => {
    const s = bitmapSprite(56, 46, 28, 38)
    const b = s.bitmap
    const ax = 28
    const ay = 38
    const at = (t: number) => ({
      x: round(ax + (across.u - across.v) * HALF_W * t),
      y: round(ay + (across.u + across.v) * HALF_H * t),
    })
    const left = at(-0.55)
    const right = at(0.55)
    const postHeight = 15
    const post = (px: number, py: number) => {
      for (let y = py - postHeight; y <= py; y++) {
        put(b, px, y, weathered.light)
        put(b, px + 1, y, y % 4 === 0 ? weathered.dark : weathered.shade)
      }
      put(b, px, py - postHeight - 1, weathered.pale)
      put(b, px + 1, py - postHeight - 1, weathered.mid)
    }
    // Cairn at the foot of the far post, then the posts.
    const [back, front] = left.y < right.y ? [left, right] : [right, left]
    for (const [dx, dy, r] of [
      [-4, 0, 2.6],
      [-2, -3, 2],
      [-3, -5.5, 1.4],
    ] as const)
      dome(b, back.x + dx, back.y + dy, r + 0.6, r, stone, 0, 651)
    post(back.x, back.y)
    // A sagging rope between the post tops, with a sign hanging from its lowest point.
    const top = (p: { x: number; y: number }) => ({ x: p.x, y: p.y - postHeight + 2 })
    const a = top(back)
    const c = top(front)
    const sag = state === "eligible" ? 4 : 3
    let lowest = { x: a.x, y: a.y }
    const steps = max(4, abs(c.x - a.x))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = round(a.x + (c.x - a.x) * t)
      const y = round(a.y + (c.y - a.y) * t + Math.sin(Math.PI * t) * sag)
      put(b, x, y, i % 3 === 0 ? rope.dark : rope.mid)
      put(b, x, y - 1, i % 3 === 1 ? rope.light : rope.mid)
      if (abs(t - 0.5) < 0.5 / steps + 0.001) lowest = { x, y }
    }
    // Hanging sign.
    const signX = lowest.x - 5
    const signY = lowest.y + 2
    line(b, lowest.x - 2, lowest.y, lowest.x - 3, signY, rope.dark)
    line(b, lowest.x + 2, lowest.y, lowest.x + 3, signY, rope.dark)
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 11; x++) {
        if ((x === 0 || x === 10) && (y === 0 || y === 8)) continue
        put(
          b,
          signX + x,
          signY + y,
          y === 0 ? weathered.bleached : y === 8 ? weathered.mid : weathered.pale,
        )
      }
    zonePictogram[zone].forEach((row, gy) =>
      [...row].forEach((cell, gx) => {
        if (cell === "#") put(b, signX + 3 + gx, signY + 2 + gy, weathered.dark)
      }),
    )
    post(front.x, front.y)
    // Lantern on the near post: dark while locked, warm and flickering once the trail is ready.
    const lx = front.x + 2
    const ly = front.y - postHeight - 1
    put(b, lx, ly, weathered.dark)
    put(b, lx + 1, ly, weathered.dark)
    put(b, lx + 2, ly, weathered.dark)
    for (let y = 1; y <= 4; y++) {
      put(b, lx, ly + y, "#3a3530")
      put(b, lx + 2, ly + y, "#3a3530")
      put(
        b,
        lx + 1,
        ly + y,
        state === "eligible"
          ? y === (lantern ? 2 : 3)
            ? "#fff2b8"
            : y === 1
              ? "#f6b94a"
              : "#f2d57a"
          : y === 1
            ? "#5c6660"
            : "#7d8a84",
      )
    }
    put(b, lx + 1, ly + 5, weathered.dark)
    outline(b, OUTLINE)
    if (state === "eligible") {
      // A warm glow on the grass under the lantern, outside the outline.
      for (const [dx, dy] of [
        [-1, 7],
        [0, 7],
        [1, 8],
        [2, 8],
        [3, 7],
      ] as const)
        if (!isSet(b, lx + dx, ly + dy)) put(b, lx + dx, ly + dy, lantern ? "#e4cf7a" : "#d6c06e")
    }
    return crop({ bitmap: b, anchorX: ax, anchorY: ay })
  })
}

// --- Landmarks ----------------------------------------------------------------------------------

/** Shipwreck ribs bedded into the cove's dune sand, with drifted sand and cast rib shadows. */
function shipwreck(): Sprite {
  const s = bitmapSprite(58, 36, 29, 30)
  const b = s.bitmap
  const sand = ["#cbb482", "#d8c497", "#e4d3ab", "#efe2c0"] as const
  // Keel running diagonally (along u), then ribs rising from it.
  const keel = (t: number) => ({ x: 9 + t * 38, y: 26 - t * 12 })
  const ribs: { x: number; y: number; height: number }[] = []
  for (let i = 0; i < 6; i++) {
    const t = 0.1 + i * 0.16
    const p = keel(t)
    ribs.push({ x: p.x, y: p.y, height: 15 - abs(i - 2.5) * 2.2 })
  }
  // Cast shadows first: each rib throws a short shadow down-right across the sand.
  const shadow: [number, number][] = []
  for (const rib of ribs)
    for (let k = 0; k < rib.height * 0.55; k++)
      shadow.push([round(rib.x + 2 + k * 0.9), round(rib.y + 1 + k * 0.35)])
  for (let t = 0; t <= 1; t += 1 / 60) {
    const p = keel(t)
    shadow.push([round(p.x + 1), round(p.y + 1)])
  }
  for (let t = 0; t <= 1; t += 1 / 60) {
    const p = keel(t)
    put(b, round(p.x), round(p.y), weathered.shade)
    put(b, round(p.x), round(p.y) - 1, weathered.light)
  }
  ribs.forEach(({ x, y, height }) => {
    for (let k = 0; k <= height; k++) {
      const bend = (k * k) / (height * 2.2)
      const px = round(x - bend * 1.4)
      const py = round(y - k)
      put(b, px, py, k > height - 2 ? weathered.bleached : weathered.pale)
      put(b, px + 1, py, k % 5 === 2 ? weathered.mid : weathered.light)
    }
    // The mirrored rib on the far side, darker in shadow.
    for (let k = 0; k <= height - 2; k++) {
      const bend = (k * k) / (height * 2)
      put(b, round(x + 3 + bend * 1.2), round(y - 2 - k), weathered.mid)
    }
  })
  // Barnacles and kelp draped over the stern.
  for (const [x, y, c] of [
    [12, 22, "#2e594b"],
    [13, 23, "#3b6a52"],
    [21, 19, "#f6efe0"],
    [34, 14, "#f6efe0"],
  ] as const)
    put(b, x, y, c)
  outline(b, OUTLINE)
  // Wind-drifted sand piles in a few mounds against the hull's windward (west) side, burying rib
  // feet and stretches of keel; their edges dither out into the beach's own tones.
  const mounds = [
    { t: 0.08, r: 5 },
    { t: 0.42, r: 4 },
    { t: 0.78, r: 4.5 },
  ]
  for (const { t, r } of mounds) {
    const p = keel(t)
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -8; dx <= 4; dx++) {
        const x = round(p.x + dx)
        const y = round(p.y + dy)
        const d = ((dx + 1.5) / r) ** 2 + (dy / (r * 0.45)) ** 2
        if (d >= 1) continue
        const edge = d > 0.6
        if (edge && hash(x, y, 659) > 1.3 - d) continue
        put(b, x, y, dy < -1 ? sand[2] : edge ? sand[1] : (x + y) % 5 === 0 ? sand[1] : sand[2])
      }
  }
  // Shadows only fall on bare sand.
  for (const [x, y] of shadow) if (!isSet(b, x, y) && hash(x, y, 658) > 0.12) put(b, x, y, sand[0])
  return crop(s)
}

interface IsoBox {
  u0: number
  u1: number
  v0: number
  v1: number
  z0: number
  z1: number
}

/** Fill one 2:1 isometric prism: lit south-west face, shaded south-east face and its top. */
function isoBox(
  b: Bitmap,
  ox: number,
  oy: number,
  box: IsoBox,
  paint: (face: "top" | "left" | "right", x: number, y: number, fu: number, fz: number) => string,
) {
  const at = (u: number, v: number, z: number) => ({
    x: ox + (u - v) * HALF_W,
    y: oy + (u + v) * HALF_H - z,
  })
  const inside = (px: number, py: number, poly: { x: number; y: number }[]) => {
    let sign = 0
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!
      const c = poly[(i + 1) % poly.length]!
      const cross = (c.x - a.x) * (py - a.y) - (c.y - a.y) * (px - a.x)
      if (abs(cross) < 1e-9) continue
      const s = cross > 0 ? 1 : -1
      if (sign && s !== sign) return false
      sign = s
    }
    return true
  }
  const { u0, u1, v0, v1, z0, z1 } = box
  const faces = {
    left: [at(u0, v1, z0), at(u1, v1, z0), at(u1, v1, z1), at(u0, v1, z1)],
    right: [at(u1, v0, z0), at(u1, v1, z0), at(u1, v1, z1), at(u1, v0, z1)],
    top: [at(u0, v0, z1), at(u1, v0, z1), at(u1, v1, z1), at(u0, v1, z1)],
  }
  const all = [...faces.left, ...faces.right, ...faces.top]
  const minX = floor(min(...all.map((p) => p.x)))
  const maxX = Math.ceil(max(...all.map((p) => p.x)))
  const minY = floor(min(...all.map((p) => p.y)))
  const maxY = Math.ceil(max(...all.map((p) => p.y)))
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5
      const py = y + 0.5
      for (const face of ["top", "left", "right"] as const) {
        if (!inside(px, py, faces[face])) continue
        // Where along the face (0 = its west/back end) and how high (0 = foot, 1 = top).
        const a = faces[face]
        const fu = face === "top" ? 0 : max(0, min(1, (px - a[0]!.x) / max(1, a[1]!.x - a[0]!.x)))
        const footY = a[0]!.y + (a[1]!.y - a[0]!.y) * fu
        const fz = face === "top" ? 1 : max(0, min(1, (footY - py) / max(1, z1 - z0)))
        put(b, x, y, paint(face, x, y, fu, fz))
        break
      }
    }
}

/** A mossy trilithon on the crest in true 2:1 depth: two standing stones under a lintel. */
function standingStoneArch(): Sprite {
  const s = bitmapSprite(48, 50, 24, 42)
  const b = s.bitmap
  const ox = 24
  const oy = 42
  // A soft mossy contact shadow on the ground under the arch.
  for (let y = -4; y <= 4; y++)
    for (let x = -18; x <= 18; x++) {
      const d = (x / 18) ** 2 + (y / 4.5) ** 2
      if (d < 1 && hash(x, y, 660) > d * 0.5) put(b, ox + x + 2, oy + y + 1, moss[0])
    }
  const stoneFace = (
    face: "top" | "left" | "right",
    x: number,
    y: number,
    fu: number,
    fz: number,
  ) => {
    const pit = hash(x, y, 661)
    // Horizontal bedding with a few chips.
    const bed = (y + floor(hash(x >> 2, 0, 665) * 3)) % 6 === 0
    if (face === "top") return pit > 0.6 ? moss[3] : moss[2]
    if (face === "left") {
      if (fz > 0.9 && pit > 0.3) return moss[2]
      if (fz < 0.12) return pit > 0.5 ? moss[1] : stone[2]
      if (bed) return stone[2]
      return pit > 0.94 ? stone[2] : fu < 0.18 ? stone[4] : stone[3]
    }
    if (fz > 0.92 && pit > 0.5) return moss[1]
    if (fz < 0.12) return pit > 0.5 ? moss[0] : stone[0]
    if (bed) return stone[0]
    return pit > 0.92 ? stone[0] : stone[1]
  }
  // Back (west) pillar, then the front pillar, with a weathered lean on the front one.
  isoBox(b, ox, oy, { u0: -0.66, u1: -0.36, v0: -0.15, v1: 0.15, z0: 0, z1: 26 }, stoneFace)
  isoBox(b, ox, oy, { u0: 0.36, u1: 0.66, v0: -0.15, v1: 0.15, z0: 0, z1: 25 }, stoneFace)
  // The lintel: a heavy iso prism with a mossy cap, drips and a chipped west end.
  isoBox(
    b,
    ox + 1,
    oy,
    { u0: -0.78, u1: 0.8, v0: -0.19, v1: 0.19, z0: 25, z1: 32 },
    (face, x, y, fu, fz) => {
      if (face === "top") return hash(x, y, 666) > 0.7 ? moss[3] : moss[2]
      if (fz > 0.72) return hash(x, 0, 667) > 0.35 ? moss[2] : moss[1]
      if (fz > 0.5 && hash(x, 1, 668) > 0.72) return moss[1]
      return stoneFace(face, x, y, fu, 0.5)
    },
  )
  // Chip off the lintel's upper west corner.
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [0, 1],
  ] as const) {
    const x = ox + 1 + (-0.78 - 0.19) * HALF_W + dx
    const y = oy + (-0.78 + 0.19) * HALF_H - 32 + dy
    b.rgba[(round(y) * b.width + round(x)) * 4 + 3] = 0
  }
  // Mossy stones and tufts at the pillars' feet.
  for (const [x, y, r] of [
    [ox - 12, oy + 2, 1.8],
    [ox + 13, oy + 3, 2],
    [ox + 4, oy + 5, 1.4],
  ] as const)
    dome(b, x, y, r + 0.5, r * 0.8, [stone[1], stone[2], moss[1], moss[2], moss[3]])
  for (let x = ox - 16; x < ox + 18; x++)
    if (hash(x, 5, 664) > 0.72 && !isSet(b, x, oy + 3)) put(b, x, oy + 3 - (x % 2), moss[2])
  outline(b, OUTLINE)
  return crop(s)
}

/** A squat stone signal beacon with an iron brazier and two resting gulls. */
function signalBeacon(lit: boolean): Sprite {
  const s = bitmapSprite(40, 54, 20, 50)
  const b = s.bitmap
  // Tapered round tower in dressed courses: lit west flank, shaded east flank, crisp mortar.
  for (let y = 0; y < 32; y++) {
    const half = 6 + floor(y / 9)
    const course = floor(y / 4)
    for (let x = -half; x <= half; x++) {
      const t = (x + half) / (2 * half)
      const offset = course % 2 ? 3 : 0
      const joint = y % 4 === 3 || (x + half + offset) % 6 === 0
      const level = t < 0.22 ? 4 : t < 0.5 ? 3 : t < 0.78 ? 2 : 1
      const pit = hash(x, y, 673) > 0.95
      put(b, 20 + x, 16 + y, stone[max(0, level - (joint ? 1 : 0) - (pit ? 1 : 0))]!)
    }
  }
  // A string course under the brazier, and a dark arched doorway.
  for (let x = 13; x <= 27; x++) put(b, x, 16, x < 18 ? stone[4] : x < 24 ? stone[3] : stone[1])
  for (let y = 37; y < 48; y++)
    for (let x = 17; x < 22; x++) {
      if (y === 37 && (x === 17 || x === 21)) continue
      put(b, x, y, x === 17 || y === 37 ? stone[0] : "#2a302d")
    }
  for (let x = 11; x < 30; x++) if (hash(x, 47, 671) > 0.35) put(b, x, 47, moss[1])
  for (let x = 12; x < 29; x++) if (hash(x, 46, 674) > 0.7) put(b, x, 46, moss[2])
  // Iron brazier: rim, bowl and legs.
  for (let x = 13; x <= 27; x++) put(b, x, 13, "#3a3530")
  for (let x = 14; x <= 26; x++) put(b, x, 14, x < 18 ? "#6e645a" : "#5a524a")
  for (let x = 15; x <= 25; x++) put(b, x, 15, "#3a3530")
  if (lit) {
    dome(b, 20, 9, 5, 4.5, ["#c8573a", "#e07a4a", "#f2a052", "#f6cf6a", "#fff2b8"], 0.25, 672)
    put(b, 20, 3, "#f6cf6a")
    put(b, 19, 5, "#f2a052")
    put(b, 22, 4, "#f2a052")
    // Warm light on the stone just under the bowl.
    for (let x = 15; x <= 23; x += 2) put(b, x, 17, "#d9c29a")
  } else {
    // Cold ash and a charred log.
    for (let x = 16; x <= 24; x++) put(b, x, 12, x % 3 === 0 ? "#8a847a" : "#5a524a")
    for (let x = 17; x <= 21; x++) put(b, x, 11, "#3a3530")
  }
  // A jutting stone ledge on the shaded flank, for the second gull.
  for (let x = 26; x <= 29; x++) put(b, x, 33, x < 28 ? stone[2] : stone[1])
  // Gulls: crisp 1× silhouettes, one on the brazier rim and one on the ledge.
  for (const [x, y, facing] of [
    [14, 12, 1],
    [27, 32, -1],
  ] as const) {
    const at = (dx: number) => x + dx * facing
    put(b, at(0), y, "#f6f1e1")
    put(b, at(1), y, "#f6f1e1")
    put(b, at(2), y, "#b7c2c1")
    put(b, at(3), y, "#5f6c70")
    put(b, at(1), y - 1, "#f6f1e1")
    put(b, at(0), y - 1, "#f6f1e1")
    put(b, at(-1), y - 1, "#e8a33c")
    put(b, at(0), y - 2, "#f6f1e1")
    put(b, at(1), y + 1, "#e8a33c")
  }
  outline(b, OUTLINE)
  return crop(s)
}

export function landmarkSprite(zone: ExpansionZoneId): Sprite {
  return cached(`landmark-${zone}`, () =>
    zone === "driftwood-cove"
      ? shipwreck()
      : zone === "mossback-rise"
        ? standingStoneArch()
        : signalBeacon(true),
  )
}

/** The same landmark as a cool silhouette, for peeking through the mist while locked. */
export function landmarkSilhouette(zone: ExpansionZoneId): Sprite {
  return cached(`silhouette-${zone}`, () => {
    const source = zone === "gull-point" ? signalBeacon(false) : landmarkSprite(zone)
    const out = createBitmap(source.bitmap.width, source.bitmap.height)
    const { rgba } = source.bitmap
    for (let y = 0; y < out.height; y++)
      for (let x = 0; x < out.width; x++) {
        const i = (y * out.width + x) * 4
        if (!rgba[i + 3]) continue
        const luma = rgba[i]! * 0.3 + rgba[i + 1]! * 0.59 + rgba[i + 2]! * 0.11
        // Mist-tinted: three cool tones, with a gentle ordered fade over its lowest few rows.
        const fade = (y - (out.height - 8)) / 8
        if (fade > 0 && bayerAt(x, y) < fade) continue
        put(out, x, y, luma > 150 ? "#c2d2ca" : luma > 95 ? "#a3b9b4" : "#879f9b")
      }
    return { ...source, bitmap: out }
  })
}

// --- Bramble scrub overlay ---------------------------------------------------------------------

/**
 * Screen-space bramble bushes for one zone, dome-lit, on a jittered grid. Returns the colour for a
 * pixel or undefined where the scrub leaves the ground showing.
 */
export function brambleColor(x: number, y: number, zone: ExpansionZoneId): string | undefined {
  const cellW = 11
  const cellH = 8
  const gx = floor(x / cellW)
  const gy = floor(y / cellH)
  let best = Infinity
  let color: string | undefined
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = (gx + i) * cellW + hash(gx + i, gy + j, 681) * cellW
      const cy = (gy + j) * cellH + hash(gx + i, gy + j, 682) * cellH
      if (hash(gx + i, gy + j, 683) < 0.18) continue
      const rx = 5.5 + hash(gx + i, gy + j, 684) * 2.5
      const ry = rx * 0.72
      const nx = (x + 0.5 - cx) / rx
      const ny = (y + 0.5 - cy) / ry
      const d = sqrt(nx * nx + ny * ny)
      if (d >= 1 - 0.16 * hash(x, y, 685)) continue
      // Nearer (lower) bushes overlap the ones behind.
      const score = d * 0.5 - cy * 0.05
      if (score >= best) continue
      best = score
      const lit = -nx * 0.55 - ny * 0.75 + sqrt(max(0, 1 - d * d)) * 0.5
      const level = d > 0.86 && ny > -0.1 ? 0 : lit > 0.78 ? 4 : lit > 0.42 ? 3 : lit > 0.06 ? 2 : 1
      color = brambleRamp[level]!
      const accent = hash(x, y, 686)
      if (level >= 2 && accent > 0.965) color = zoneBloom[zone][accent > 0.985 ? 1 : 0]
      else if (level >= 2 && accent < 0.012) color = brambleBerry[0]
    }
  if (color === undefined && noise(x, y, 5, 687) > 0.7) return brambleRamp[1]
  return color
}
