// Coastal props for the organic island: boulders at the cliff feet and where the cliffs taper
// into Driftwood Cove's beach, sea stacks off Gull Point, driftwood on the cove, scree at the foot
// of Mossback's risers, and gull rocks out in open water. All are placed from the shared coastline
// and kept well clear of the jetty, the mooring and the boat lanes. Tide pools are painted into
// the beach itself (coastPaint), so nothing here floats on the sand.

import {
  Ground,
  islandGroundAt,
  islandZoneAt,
  ISLAND_TERRACE_STAIRS,
  type ExpansionZoneId,
} from "@beside/api-client/garden"

import { JETTY, MOORING } from "./archipelagoProps"
import { createBitmap, hash, isSet, noise, outline, put, type Bitmap } from "./bitmap"
import { coastFaceRamps, coastWetBand } from "./coastArt"
import { coastPointAt } from "./islandBiomes"
import { limestoneTop, riserStone } from "./meadowArt"
import type { Sprite } from "./props"
import { coastStyleAt, COAST_STYLES, type CoastStyle } from "./terrainRaster"
import { foamTones } from "./waterArt"
import { dome, OUTLINE } from "./wildsArt"

const { abs, floor, hypot, max, min, round } = Math

export type CoastPropKind = "boulder" | "stack" | "driftwood" | "gullRock" | "scree"

export interface CoastProp {
  key: string
  kind: CoastPropKind
  u: number
  v: number
  /** Art pixels above the lawn plane: the sea is at -14. */
  lift: number
  style: CoastStyle
  seed: number
  /** Land props belong to an expansion and only appear once it is discovered. */
  zone?: ExpansionZoneId
}

const cache = new Map<string, Sprite>()
function cached(key: string, make: () => Sprite) {
  let sprite = cache.get(key)
  if (!sprite) cache.set(key, (sprite = make()))
  return sprite
}

function rockTones(style: CoastStyle) {
  return coastFaceRamps[style === "cove" ? "harbor" : style]
}

const submerged = ["#2a565e", "#316168", "#3a6d73"] as const

/**
 * Seat a rock in the sea. Everything from `waterY` down is the rock's submerged foot: the hard
 * sprite outline is lifted off it, and instead a 2-3px dark-teal shadow of the rock fades into
 * the water under the waterline, while a broken, curving foam collar hugs the rock's contour
 * where the swell wraps it. Never a flat stripe or an outlined base.
 */
function seatInWater(b: Bitmap, waterY: number, seed: number) {
  const { width, height } = b
  // Lift the outline off the waterline: the rock enters the water, it doesn't sit on it.
  for (let y = waterY - 1; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (b.rgba[i + 3] && (y >= waterY || colorAt(b, x, y) === OUTLINE)) b.rgba[i + 3] = 0
    }
  // The rock's extent along its waterline row.
  let minX = width
  let maxX = -1
  for (let x = 0; x < width; x++)
    if (isSet(b, x, waterY - 1)) {
      minX = min(minX, x)
      maxX = max(maxX, x)
    }
  if (maxX < 0) return
  // Its submerged body: deepest teal right under it, tapering in over 2-3 rows.
  for (let k = 0; k < 3; k++) {
    const y = waterY + k
    if (y >= height) break
    const inset = k === 0 ? 0 : k === 1 ? 1 : 2 + floor(hash(k, seed, 851) * 2)
    for (let x = minX + inset; x <= maxX - inset; x++)
      if (hash(x, y, seed + 3) > (k === 2 ? 0.25 : 0)) put(b, x, y, submerged[k]!)
  }
  // A foam collar hugging the contour: up each flank, round the shoulders of the submerged
  // foot, and a broken arc across its front, with gaps where the swell has drained away.
  const foam = (x: number, y: number, chance: number, tone: string) => {
    if (x < 0 || y < 0 || x >= width || y >= height || isSet(b, x, y)) return
    if (hash(x, y, seed + 5) < chance) put(b, x, y, tone)
  }
  for (let y = waterY - 2; y < waterY; y++) {
    let left = -1
    let right = -1
    for (let x = 0; x < width; x++)
      if (isSet(b, x, y)) {
        if (left < 0) left = x
        right = x
      }
    if (left < 0) continue
    foam(left - 1, y, 0.75, foamTones.crest)
    foam(right + 1, y, 0.75, foamTones.crest)
  }
  foam(minX - 1, waterY, 0.9, foamTones.crest)
  foam(minX - 2, waterY, 0.6, foamTones.foam)
  foam(maxX + 1, waterY, 0.9, foamTones.crest)
  foam(maxX + 2, waterY, 0.6, foamTones.foam)
  foam(minX, waterY + 1, 0.8, foamTones.foam)
  foam(maxX, waterY + 1, 0.8, foamTones.foam)
  foam(minX - 1, waterY + 1, 0.45, foamTones.wash)
  foam(maxX + 1, waterY + 1, 0.45, foamTones.wash)
  for (let x = minX + 1; x <= maxX - 1; x++) {
    // The arc dips a row lower through the middle of the rock's front.
    const middle = abs(x - (minX + maxX) / 2) < (maxX - minX) / 2 - 2
    const y = waterY + (middle ? 3 : 2)
    const breakUp = noise(x, seed, 3, seed + 7)
    if (breakUp > 0.62) continue
    foam(x, y, 0.85, breakUp < 0.3 ? foamTones.foam : foamTones.wash)
  }
}

function colorAt(b: Bitmap, x: number, y: number) {
  const i = (y * b.width + x) * 4
  const h = (n: number) => b.rgba[i + n]!.toString(16).padStart(2, "0")
  return `#${h(0)}${h(1)}${h(2)}`
}

function boulder(style: CoastStyle, seed: number, wet: boolean): Sprite {
  return cached(`boulder-${style}-${floor(seed * 6)}-${wet}`, () => {
    const b = createBitmap(26, 20)
    const tones = rockTones(style)
    const r = 4 + seed * 3
    dome(b, 12, 11 - r * 0.4, r + 1, r * 0.8, tones, 0.08, 801 + floor(seed * 10))
    if (seed > 0.5) dome(b, 17, 12, r * 0.6, r * 0.5, tones, 0.08, 802)
    if (wet)
      // A damp, darker band where the swell washes over the rock's foot.
      for (let x = 0; x < 26; x++)
        for (let y = 11; y < 14; y++)
          if (b.rgba[(y * 26 + x) * 4 + 3])
            put(b, x, y, y === 13 ? coastWetBand.crag[1] : "#40574f")
    for (let x = 0; x < 26; x++) for (let y = 14; y < 20; y++) b.rgba[(y * 26 + x) * 4 + 3] = 0
    outline(b, OUTLINE)
    if (wet) seatInWater(b, 14, 811 + floor(seed * 10))
    else
      // A soft contact shadow on the sand.
      for (let x = round(12 - r); x <= 12 + r + 2; x++)
        if (!isSet(b, x, 14) && hash(x, 14, 812) > 0.15) put(b, x, 14, "#a99d77")
    return { bitmap: b, anchorX: 12, anchorY: 13 }
  })
}

/** Three distinct stacks: a leaning pillar, a squat twin crag and a slim needle. */
const stackDesigns = [
  { height: 30, base: 6, taper: 0.11, lean: 3, notch: 0.45, cap: "grass", gull: true },
  { height: 17, base: 8, taper: 0.05, lean: -1, notch: 0, cap: "twin", gull: false },
  { height: 24, base: 4.5, taper: 0.07, lean: 1, notch: 0.7, cap: "guano", gull: true },
] as const

function seaStack(seed: number, variant: number): Sprite {
  return cached(`stack-${variant}`, () => {
    const design = stackDesigns[variant % stackDesigns.length]!
    const W = 30
    const H = 44
    const b = createBitmap(W, H)
    const tones = coastFaceRamps.crag
    const foot = H - 6
    const cx = 14
    for (let k = 0; k < design.height; k++) {
      // k counts up from the waterline.
      const t = k / design.height
      let half = design.base - design.taper * k + (noise(k, seed * 10, 5, 821) - 0.5) * 2.2
      if (design.notch && abs(t - design.notch) < 0.08) half -= 1.2
      if (design.cap === "twin" && t > 0.65) half = max(1.5, half - 1)
      const shift = design.lean * t
      const y = foot - k
      for (let x = floor(cx + shift - half); x <= cx + shift + half; x++) {
        if (design.cap === "twin" && t > 0.72 && abs(x - (cx + shift)) < 1.2) continue
        const across = (x - (cx + shift - half)) / (2 * half)
        const course = floor((k + floor(hash(x >> 2, variant, 822) * 3)) / 4)
        const ledge = (k + floor(hash(x >> 2, variant, 822) * 3)) % 4 === 0
        let level = across < 0.28 ? 4 : across < 0.55 ? 3 : across < 0.8 ? 2 : 1
        if (ledge) level = min(4, level + 1)
        if (hash(x, course, 823 + variant) > 0.88) level = max(0, level - 2)
        // Wet and dark for the bottom few rows, where the swell washes the rock.
        if (k < 2) put(b, x, y, k === 0 ? coastWetBand.crag[0] : "#2f4643")
        else put(b, x, y, tones[level]!)
      }
    }
    // Caps: turf, guano or bare rock.
    const top = foot - design.height + 1
    const topShift = design.lean
    if (design.cap === "grass")
      for (let x = -3; x <= 3; x++) {
        put(b, round(cx + topShift + x), top, x < 0 ? "#8db262" : "#6f944f")
        if (hash(x, 0, 824) > 0.45) put(b, round(cx + topShift + x), top - 1, "#6f944f")
      }
    if (design.cap === "guano")
      for (let x = -2; x <= 2; x++) {
        put(b, round(cx + topShift + x), top, "#e9e6d6")
        if (abs(x) < 2 && hash(x, 1, 825) > 0.4)
          put(b, round(cx + topShift + x), top + 2, "#d8d6c6")
      }
    if (design.gull) {
      const gx = round(cx + topShift) - 1
      const gy = top - (design.cap === "grass" ? 2 : 1)
      put(b, gx, gy, "#f6f1e1")
      put(b, gx + 1, gy, "#f6f1e1")
      put(b, gx + 2, gy, "#b7c2c1")
      put(b, gx, gy - 1, "#f6f1e1")
      put(b, gx - 1, gy - 1, "#f2c96b")
    }
    outline(b, OUTLINE)
    seatInWater(b, foot + 1, 826 + variant)
    return { bitmap: b, anchorX: cx, anchorY: foot }
  })
}

function driftwood(seed: number): Sprite {
  return cached(`driftwood-${floor(seed * 4)}`, () => {
    const b = createBitmap(22, 12)
    const flip = seed > 0.5
    for (let i = 0; i < 16; i++) {
      const x = flip ? 19 - i : 3 + i
      const y = 6 - floor(i / 4)
      put(b, x, y, i % 5 === 2 ? "#a89074" : "#d8cab0")
      put(b, x, y + 1, "#a89074")
    }
    // A forked branch stub.
    const stub = flip ? 8 : 13
    put(b, stub, 3, "#d8cab0")
    put(b, stub + (flip ? -1 : 1), 2, "#c4ae90")
    outline(b, OUTLINE)
    // Sand drifted against its lee side, so it lies in the beach.
    for (let i = 2; i < 14; i += 1) {
      const x = flip ? 19 - i : 3 + i
      const y = 9 - floor(i / 4)
      if (hash(i, 0, 836) > 0.35 && !isSet(b, x, y)) put(b, x, y, "#cbb482")
    }
    return { bitmap: b, anchorX: 11, anchorY: 7 }
  })
}

/** A few fallen limestone stones at the foot of a riser. */
function scree(seed: number): Sprite {
  return cached(`scree-${floor(seed * 5)}`, () => {
    const b = createBitmap(16, 9)
    const count = 2 + floor(seed * 2.99)
    for (let i = 0; i < count; i++) {
      const x = 3 + floor(hash(i, floor(seed * 5), 841) * 9)
      const y = 4 + floor(hash(i, floor(seed * 5), 842) * 2)
      const r = 1.2 + hash(i, floor(seed * 5), 843) * 1.3
      dome(b, x, y, r + 0.4, r * 0.75, [
        riserStone[1],
        riserStone[2],
        riserStone[3],
        limestoneTop[1],
        limestoneTop[2],
      ])
    }
    outline(b, riserStone[0])
    return { bitmap: b, anchorX: 8, anchorY: 6 }
  })
}

export function coastPropSprite(prop: CoastProp): Sprite {
  switch (prop.kind) {
    case "stack":
      return seaStack(prop.seed, floor(prop.seed * stackDesigns.length))
    case "driftwood":
      return driftwood(prop.seed)
    case "scree":
      return scree(prop.seed)
    case "gullRock":
      return boulder("crag", 0.9, true)
    default:
      return boulder(prop.style, prop.seed, prop.lift < -12)
  }
}

/** Points to keep clear: the jetty, its mooring, and the harbor approach. */
const harborKeepOut = [
  { u: JETTY.u, v: JETTY.v + 1, r: 3.2 },
  { u: MOORING.u, v: MOORING.v, r: 3 },
  { u: MOORING.u + 3, v: MOORING.v + 1.5, r: 2.6 },
]

function clear(u: number, v: number) {
  return harborKeepOut.every((zone) => hypot(u - zone.u, v - zone.v) > zone.r)
}

let props: CoastProp[] | undefined

/** Deterministic coastal props for meadow-v1. */
export function coastProps(): CoastProp[] {
  if (props) return props
  const list: CoastProp[] = []
  const add = (kind: CoastPropKind, along: number, offset: number, seed: number, lift: number) => {
    const p = coastPointAt(along, offset)
    if (!clear(p.u, p.v)) return
    const style = COAST_STYLES[coastStyleAt(along).a]!
    const zone = lift > -14 ? islandZoneAt(p.u, p.v) : null
    list.push({
      key: `coast-${kind}-${list.length}`,
      kind,
      u: p.u,
      v: p.v,
      lift,
      style,
      seed,
      ...(zone && zone !== "core" ? { zone } : {}),
    })
  }
  // Harbor ledges and the lighthouse bluff: scattered boulders in the swell.
  for (const along of [10.4, 12.6, 14.9, 16.1, 25.2, 26.9, 28.1])
    add("boulder", along, 0.42, hash(floor(along * 10), 0, 831), -14)
  // Where the cliffs taper down into Driftwood Cove's beach: boulders fallen at the turn.
  for (const [along, offset, lift] of [
    [7.7, -0.35, -9],
    [8.5, 0.3, -14],
    [82.4, 0.32, -14],
    [81.5, -0.3, -8],
  ] as const)
    add("boulder", along, offset, hash(floor(along * 10), 5, 837), lift)
  // Gull Point: crags, sea stacks further out, gull rocks beyond.
  for (const along of [30.6, 33.4, 36.2, 39.6, 42.4, 44.8, 47.6, 50.2])
    add("boulder", along, 0.38, hash(floor(along * 10), 1, 832), -14)
  for (const [along, offset, variant] of [
    [34.4, 1.5, 0],
    [40.8, 1.9, 1],
    [46.2, 1.4, 2],
  ] as const)
    add("stack", along, offset, (variant + 0.5) / stackDesigns.length, -14)
  // Driftwood Cove: logs above the swash (tide pools are painted into the beach).
  for (const along of [84.6, 88.8, 1.6, 5.2])
    add("driftwood", along, -0.62, hash(floor(along * 10), 3, 834), -7)
  // Two offshore gull rocks beyond Mossback (its back-coast feet hide behind the rim).
  for (const [along, offset] of [
    [66, 2.6],
    [79.5, 2.4],
  ] as const)
    add("gullRock", along, offset, 0.9, -14)
  // Scree fallen at the foot of Mossback's risers, clear of the stairs and their landings.
  ISLAND_TERRACE_STAIRS.forEach((stair, flight) => {
    for (let u = -2; u < 18; u += 1.1) {
      const seed = hash(floor(u * 10), flight, 838)
      if (seed < 0.45) continue
      if (u > stair.minU - 1.8 && u < stair.maxU + 1.2) continue
      const v = stair.riserAt(u) + 0.3 + hash(floor(u * 10), flight, 839) * 0.3
      if (islandGroundAt(u * 16, v * 16) !== Ground.Riser) continue
      if (islandGroundAt((u - 0.4) * 16, v * 16) !== Ground.Riser) continue
      if (islandGroundAt((u + 0.4) * 16, v * 16) !== Ground.Riser) continue
      list.push({
        key: `coast-scree-${list.length}`,
        kind: "scree",
        u,
        v,
        lift: stair.lowerHeight,
        style: "terrace",
        seed,
        zone: "mossback-rise",
      })
    }
  })
  props = list
  return list
}
