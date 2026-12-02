// Organic biome fields for the home island: where the meadow lawn ends and the woodland floor
// begins, how far that woodland reaches into each expansion, and how zone seams meander. These
// are visual only. Placement, walking and zone taps keep reading the shared layout exactly; every
// field fades out near the gameplay features (paths, trailheads, the blanket and the pond) so
// they stay razor sharp. The painter (coastPaint) and the mini-map read the same fields.

import {
  checkMeadowPlacement,
  EXPANSION_ZONES,
  islandCellKind,
  islandOutlineSamples,
  islandSignedDistance,
  islandTrailheads,
  islandZoneAt,
  ISLAND_TERRACE_STAIRS,
  type ExpansionZoneId,
} from "@beside/api-client/garden"

import { noise } from "./bitmap"
import { RES, terrainRaster, ZONE_INDEX, type TerrainRaster } from "./terrainRaster"

const { abs, floor, hypot, max, min, sqrt } = Math

export const CORE_COLS = 18
export const CORE_ROWS = 15
/** Field nodes per tile side; node (i, j) sits at the centre of a quarter-tile cell. */
const N = 4

const smoothstep = (t: number) => {
  const c = t < 0 ? 0 : t > 1 ? 1 : t
  return c * c * (3 - 2 * c)
}

/** Two-octave value noise in tile space, centred on 0 and spread to roughly [-1, 1]. */
export function fbm(u: number, v: number, broad: number, fine: number, seed: number) {
  const n = 0.65 * (noise(u, v, broad, seed) - 0.5) + 0.35 * (noise(u, v, fine, seed + 1) - 0.5)
  return max(-1, min(1, n * 3.2))
}

export interface BiomeFields {
  minU: number
  minV: number
  w: number
  h: number
  /** > 0 inside the meadow's open lawn: an organic multi-lobe clearing round the plantable meadow. */
  lawn: Float32Array
  /** Tiles from the woodland band's wandering outer edge: negative towards the meadow. */
  woods: Float32Array
  /** Domain warp for zone seams, in tiles; zero within a tile of any gameplay feature. */
  warpU: Float32Array
  warpV: Float32Array
  /** ZONE_INDEX of the expansion just outside the nearest core edge (core for the south). */
  rimZone: Uint8Array
}

let fields: BiomeFields | undefined

export function biomeFields(): BiomeFields {
  fields ??= buildFields(terrainRaster())
  return fields
}

/** Bilinear sample of a field at tile coordinates (clamped to its edges). */
export function fieldAt(f: BiomeFields, values: Float32Array, u: number, v: number) {
  const gx = max(0, min(f.w - 1.001, (u - f.minU) * N - 0.5))
  const gy = max(0, min(f.h - 1.001, (v - f.minV) * N - 0.5))
  const i = floor(gx)
  const j = floor(gy)
  const tx = gx - i
  const ty = gy - j
  const k = j * f.w + i
  const a = values[k]!
  const b = values[k + 1]!
  const c = values[k + f.w]!
  const d = values[k + f.w + 1]!
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
}

export function rimZoneAt(f: BiomeFields, u: number, v: number) {
  const i = max(0, min(f.w - 1, floor((u - f.minU) * N)))
  const j = max(0, min(f.h - 1, floor((v - f.minV) * N)))
  return f.rimZone[j * f.w + i]!
}

/** Chamfer distance (in nodes) to the nearest set node. */
function distanceTransform(mask: Uint8Array, w: number, h: number) {
  const d = new Float32Array(w * h)
  for (let k = 0; k < d.length; k++) d[k] = mask[k] ? 0 : 1e6
  const diagonal = Math.SQRT2
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      let best = d[k]!
      if (i > 0) best = min(best, d[k - 1]! + 1)
      if (j > 0) {
        best = min(best, d[k - w]! + 1)
        if (i > 0) best = min(best, d[k - w - 1]! + diagonal)
        if (i < w - 1) best = min(best, d[k - w + 1]! + diagonal)
      }
      d[k] = best
    }
  for (let j = h - 1; j >= 0; j--)
    for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i
      let best = d[k]!
      if (i < w - 1) best = min(best, d[k + 1]! + 1)
      if (j < h - 1) {
        best = min(best, d[k + w]! + 1)
        if (i < w - 1) best = min(best, d[k + w + 1]! + diagonal)
        if (i > 0) best = min(best, d[k + w - 1]! + diagonal)
      }
      d[k] = best
    }
  return d
}

const ALL_ZONES = EXPANSION_ZONES.map(({ id }) => id)

/**
 * Asymmetric glades where the sunlit clearing pushes out through the woodland ring: towards each
 * trailhead, round the harbor and the lighthouse, and a couple of quiet bays of its own.
 */
const GLADE_LOBES: readonly { u: number; v: number; ru: number; rv: number; push: number }[] = [
  { u: -0.6, v: 7.6, ru: 1.6, rv: 2.4, push: 0.9 },
  { u: 6.2, v: -0.8, ru: 2.6, rv: 1.5, push: 0.8 },
  { u: 18.4, v: 6.4, ru: 1.4, rv: 2.2, push: 0.85 },
  { u: 2.2, v: 14.6, ru: 2.4, rv: 1.6, push: 0.7 },
  { u: 11.2, v: 14.6, ru: 1.8, rv: 1.3, push: 0.7 },
  { u: 14, v: 14.2, ru: 1.3, rv: 1.2, push: 0.45 },
  { u: 11.6, v: 0.2, ru: 1.4, rv: 1.1, push: -0.5 },
  { u: 0.6, v: 2.6, ru: 1.6, rv: 2, push: 0.45 },
  { u: 17.6, v: 12.2, ru: 1.2, rv: 1.6, push: -0.45 },
  { u: 15.2, v: 0.4, ru: 1.8, rv: 1.2, push: 0.35 },
]

/** Gate cells and the old south crossings: paths that run through the woodland ring. */
function ringPath(col: number, row: number) {
  let forest = 0
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const)
    if (islandCellKind(col + dc, row + dr) === "forest") forest++
  return forest >= 2
}

function buildFields(r: TerrainRaster): BiomeFields {
  const minU = r.minU
  const minV = r.minV
  const w = (r.width / RES) * N
  const h = (r.height / RES) * N
  const nodeU = (i: number) => minU + (i + 0.5) / N
  const nodeV = (j: number) => minV + (j + 0.5) / N

  // 1. The meadow's open lawn: an organic sunlit clearing, never the core's rectangle. Its
  // edge sits a wandering 0-2 tiles beyond the plantable meadow, pushed out further by a few
  // asymmetric glade lobes (towards each trail, the harbor and the lighthouse) and broad fbm, so
  // it flows into glades and bays. Plantable cells always stay inside it.
  const cellMask = new Map<string, number>()
  const cellValue = (col: number, row: number) => {
    if (col < 0 || row < 0 || col >= CORE_COLS || row >= CORE_ROWS) return 0
    const key = `${col}:${row}`
    let value = cellMask.get(key)
    if (value === undefined) {
      const kind = islandCellKind(col, row)
      if (kind === "forest" || (kind === "path" && ringPath(col, row))) value = 0
      else if (kind === "grass") {
        const rejection = checkMeadowPlacement({ x: col * 16 + 8, y: row * 16 + 8 }, [], ALL_ZONES)
        value = rejection === "terrain" ? 0.5 : 1
      } else value = 1
      cellMask.set(key, value)
    }
    return value
  }
  const open = new Uint8Array(w * h)
  const closed = new Uint8Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      open[k] = cellValue(floor(nodeU(i)), floor(nodeV(j))) === 1 ? 1 : 0
      closed[k] = 1 - open[k]!
    }
  const toOpen = distanceTransform(open, w, h)
  const toClosed = distanceTransform(closed, w, h)
  const lawn = new Float32Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      const u = nodeU(i)
      const v = nodeV(j)
      // Signed tiles from the plantable meadow's edge, positive inside.
      const inside = open[k] ? (toClosed[k]! - 0.5) / N : -(toOpen[k]! - 0.5) / N
      let reach = 0.3 + 0.9 * fbm(u, v, 3.6, 1.3, 901) + 0.25 * fbm(u, v, 1.1, 0.5, 903)
      for (const lobe of GLADE_LOBES) {
        const d2 = ((u - lobe.u) / lobe.ru) ** 2 + ((v - lobe.v) / lobe.rv) ** 2
        if (d2 < 4) reach += lobe.push * Math.exp(-d2)
      }
      const value = max(inside + reach, min(inside, 0.4))
      lawn[k] = max(-1.2, min(1.2, value)) * 0.5
    }

  // 2. The woodland: a wandering band beyond the clearing's edge, 0.8-2.2 tiles deep, that
  // dissolves organically into each expansion. It follows the clearing, not the core's box.
  const lawnMask = new Uint8Array(w * h)
  for (let k = 0; k < lawnMask.length; k++) lawnMask[k] = lawn[k]! > 0 ? 1 : 0
  const toLawn = distanceTransform(lawnMask, w, h)
  const woods = new Float32Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      const u = nodeU(i)
      const v = nodeV(j)
      const outside = lawnMask[k] ? -lawn[k]! * 2 : toLawn[k]! / N
      woods[k] = outside - (1.5 + 0.7 * fbm(u, v, 3, 1.2, 911)) + 0.35 * fbm(u, v, 1.2, 0.6, 913)
    }

  // 3. Gameplay features stay crisp: the domain warp fades to zero within a tile of them.
  const feature = new Uint8Array(w * h)
  const gateCells = new Set(
    EXPANSION_ZONES.flatMap(({ trailhead }) => trailhead.gateCells.map((c) => `${c.col}:${c.row}`)),
  )
  const featureCell = new Map<string, boolean>()
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = nodeU(i)
      const v = nodeV(j)
      const col = floor(u)
      const row = floor(v)
      const key = `${col}:${row}`
      let hit = featureCell.get(key)
      if (hit === undefined) {
        const kind = islandCellKind(col, row)
        hit =
          gateCells.has(key) ||
          kind === "path" ||
          kind === "blanket" ||
          kind === "dock" ||
          kind === "water" ||
          (kind === "sand" && col >= 0 && row >= 0 && col < CORE_COLS && row < CORE_ROWS)
        featureCell.set(key, hit)
      }
      if (hit || trailAt(u, v)) feature[j * w + i] = 1
    }
  const featureDistance = distanceTransform(feature, w, h)
  const warpU = new Float32Array(w * h)
  const warpV = new Float32Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      const amp = 1.6 * smoothstep(featureDistance[k]! / N - 0.15)
      if (!amp) continue
      const u = nodeU(i)
      const v = nodeV(j)
      warpU[k] = amp * fbm(u, v, 3, 1.2, 921)
      warpV[k] = amp * fbm(u, v, 3, 1.2, 931)
    }

  // 4. Which expansion lies just beyond each stretch of the core's rim.
  const rimZone = new Uint8Array(w * h)
  const zoneCache = new Map<string, ReturnType<typeof islandZoneAt>>()
  const zoneNear = (u: number, v: number) => {
    const key = `${u}:${v}`
    if (!zoneCache.has(key)) zoneCache.set(key, islandZoneAt(u, v))
    return zoneCache.get(key)!
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = nodeU(i)
      const v = nodeV(j)
      rimZone[j * w + i] = ZONE_INDEX.core
      // Only the woodland band around the core ever asks.
      if (u < -3 || v < -3 || u > CORE_COLS + 3 || v > CORE_ROWS + 3) continue
      const candidates = [
        { d: u, u: -0.35, v },
        { d: v, u, v: -0.35 },
        { d: CORE_COLS - u, u: CORE_COLS + 0.35, v },
        { d: CORE_ROWS - v, u, v: CORE_ROWS + 0.35 },
      ].sort((a, b) => a.d - b.d)
      let zone = ZONE_INDEX.core as number
      for (const c of candidates) {
        const found = zoneNear(c.u, c.v)
        if (found) {
          zone = ZONE_INDEX[found]
          break
        }
      }
      rimZone[j * w + i] = zone
    }

  return { minU, minV, w, h, lawn, woods, warpU, warpV, rimZone }
}

// --- Worn footpaths that carry each trailhead into its biome -----------------------------------

export interface IslandTrail {
  zone: ExpansionZoneId
  /** Centreline in tile coordinates, from the gate outward. */
  points: readonly (readonly [number, number])[]
  /** Half-width in tiles at the gate. */
  width: number
}

const upperStair = ISLAND_TERRACE_STAIRS[1]!
const lowerStair = ISLAND_TERRACE_STAIRS[0]!
const stairU = (lowerStair.minU + lowerStair.maxU) / 2

/** Visual only: they never change where you may walk or plant. */
export const ISLAND_TRAILS: readonly IslandTrail[] = [
  {
    zone: "driftwood-cove",
    points: [
      [islandTrailheads["driftwood-cove"].gateCells[0]!.col + 0.4, 7.5],
      [-2.4, 7.75],
      [-3.5, 8.5],
      [-4.4, 9.5],
      [-4.9, 10.2],
    ],
    width: 0.3,
  },
  {
    // Between the two stair flights, then along the upper terrace towards the standing stones.
    zone: "mossback-rise",
    points: [
      [stairU, lowerStair.riserAt(stairU) + 0.25],
      [stairU, upperStair.riserAt(stairU) + 0.2],
      [stairU, upperStair.riserAt(stairU) - 0.55],
      [stairU + 1.2, -4.25],
      [8.6, -4.45],
      [9.7, -4.25],
    ],
    width: 0.26,
  },
  {
    zone: "gull-point",
    points: [
      [islandTrailheads["gull-point"].gateCells[2]!.col + 0.7, 6.5],
      [19.7, 6.85],
      [20.5, 7.5],
      [21, 8.05],
    ],
    width: 0.28,
  },
]

const trailBounds = ISLAND_TRAILS.map(({ points }) => ({
  minU: min(...points.map(([u]) => u)) - 0.6,
  maxU: max(...points.map(([u]) => u)) + 0.6,
  minV: min(...points.map(([, v]) => v)) - 0.6,
  maxV: max(...points.map(([, v]) => v)) + 0.6,
}))
const trailLengths = ISLAND_TRAILS.map(({ points }) => {
  let total = 0
  for (let i = 1; i < points.length; i++)
    total += hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1])
  return total
})

export interface TrailHit {
  zone: ExpansionZoneId
  /** 0 at the trail's centreline, 1 at its (noise-varied) edge. */
  across: number
  /** 0 at the gate, 1 at the far end. */
  along: number
}

/** The worn footpath under a point, if any. */
export function trailAt(u: number, v: number): TrailHit | undefined {
  for (let t = 0; t < ISLAND_TRAILS.length; t++) {
    const b = trailBounds[t]!
    if (u < b.minU || u > b.maxU || v < b.minV || v > b.maxV) continue
    const { points, width, zone } = ISLAND_TRAILS[t]!
    let best = Infinity
    let bestAlong = 0
    let walked = 0
    for (let i = 1; i < points.length; i++) {
      const [au, av] = points[i - 1]!
      const [bu, bv] = points[i]!
      const du = bu - au
      const dv = bv - av
      const length = hypot(du, dv)
      const s = max(0, min(1, ((u - au) * du + (v - av) * dv) / (length * length)))
      const d = hypot(u - au - s * du, v - av - s * dv)
      if (d < best) {
        best = d
        bestAlong = walked + s * length
      }
      walked += length
    }
    const along = bestAlong / trailLengths[t]!
    // Narrows and wanders as it leaves the gate, then fades into the grass.
    const half = width * (1 - 0.45 * along) * (0.85 + 0.3 * noise(u * 4, v * 4, 3, 941))
    if (best >= half) continue
    return { zone, across: best / half, along }
  }
  return undefined
}

/** True when a raster sample lies on a worn footpath (for tests and the mini-map). */
export function onTrail(u: number, v: number) {
  return !!trailAt(u, v)
}

export const trailDensity = (hit: TrailHit) => sqrt(max(0, 1 - hit.along))

// --- Points on the shared coastline ------------------------------------------------------------

/**
 * The shoreline point at arc length `along`, pushed `offset` tiles along its outward normal
 * (negative offsets move inland). Shared by the coastal props and the painted tide pools.
 */
export function coastPointAt(along: number, offset = 0) {
  const samples = islandOutlineSamples()
  let best = samples[0]!
  for (const sample of samples)
    if (abs(sample.along - along) < abs(best.along - along)) best = sample
  const index = samples.indexOf(best)
  const next = samples[(index + 1) % samples.length]!
  const du = next.u - best.u
  const dv = next.v - best.v
  const length = hypot(du, dv) || 1
  let nu = dv / length
  let nv = -du / length
  if (islandSignedDistance(best.u + nu * 0.5, best.v + nv * 0.5) > 0) {
    nu = -nu
    nv = -nv
  }
  return { u: best.u + nu * offset, v: best.v + nv * offset, nu, nv }
}
