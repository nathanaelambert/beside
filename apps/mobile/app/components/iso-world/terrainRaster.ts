// A continuous height field for the organic home island, sampled from the shared layout
// (@beside/api-client/garden) at one sample per meadow pixel (1/16 tile). The raycast coast
// painter, the zone overlays and the surface picker all read this one raster, so what is drawn,
// what is tappable and what the API accepts come from the same functions.

import {
  Ground,
  ISLAND_MAX_COL,
  ISLAND_MAX_ROW,
  ISLAND_MIN_COL,
  ISLAND_MIN_ROW,
  islandGroundAt,
  islandHeightAt,
  islandNearestCoast,
  islandSignedDistance,
  islandZoneAt,
  islandCoastLength,
  islandCellKind,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type ExpansionZoneId,
  type IslandZone,
} from "@beside/api-client/garden"

const { abs, ceil, floor, hypot, max, min, round } = Math

/** Samples per tile side: exactly one per meadow pixel. */
export const RES = 16
/** Fine samples per coarse (quarter-tile) cell side. */
const STEP = 4
/** Where the sea sits relative to the lawn, in art pixels. */
export const SEA_LEVEL = -14
/** The sunk pond surface, matching the legacy water tile lift. */
export const POND_LIFT = -3
/** Ground kind stored for open sea. */
export const SEA_GROUND = 255
/**
 * Open-water tiles added around the shared island bounds (the domain constants stay as they
 * are), so every shallow fades into the open sea before the raster ends: S <= -2.7 on its rim.
 */
export const RASTER_PAD = 3

export const ZONE_INDEX = {
  "core": 1,
  "driftwood-cove": 2,
  "mossback-rise": 3,
  "gull-point": 4,
} as const satisfies Record<IslandZone, number>
export const zoneOfIndex: readonly (IslandZone | null)[] = [
  null,
  "core",
  "driftwood-cove",
  "mossback-rise",
  "gull-point",
]
export const isExpansionIndex = (index: number) => index >= 2

export type CoastStyle = "cove" | "harbor" | "sandstone" | "crag" | "terrace"
export const COAST_STYLES: readonly CoastStyle[] = [
  "cove",
  "harbor",
  "sandstone",
  "crag",
  "terrace",
]

/**
 * Regional coastlines by arc length along the shared spline (see ISLAND_OUTLINE_KNOTS): the
 * Driftwood crescent, the picnic headland and harbor ledges, the lighthouse bluff, Gull Point's
 * crags and Mossback's back coast. Each boundary is a ±BLEND tile dithered transition.
 */
export const COAST_STYLE_BOUNDARIES: readonly { at: number; from: CoastStyle; to: CoastStyle }[] = [
  { at: 8.6, from: "cove", to: "harbor" },
  { at: 23.5, from: "harbor", to: "sandstone" },
  { at: 28.9, from: "sandstone", to: "crag" },
  { at: 51.2, from: "crag", to: "terrace" },
  { at: 81.6, from: "terrace", to: "cove" },
]
const BLEND = 1.3

/** Primary style, secondary style and how far (0..1) the point leans into the secondary. */
export function coastStyleAt(along: number): { a: number; b: number; mix: number } {
  const length = islandCoastLength
  const wrapped = ((along % length) + length) % length
  for (const { at, from, to } of COAST_STYLE_BOUNDARIES) {
    let delta = wrapped - at
    if (delta > length / 2) delta -= length
    if (delta < -length / 2) delta += length
    if (abs(delta) < BLEND) {
      const a = COAST_STYLES.indexOf(from)
      const b = COAST_STYLES.indexOf(to)
      return { a, b, mix: (delta + BLEND) / (2 * BLEND) }
    }
  }
  let style: CoastStyle = "cove"
  for (const { at, to } of COAST_STYLE_BOUNDARIES) if (wrapped >= at) style = to
  if (wrapped < COAST_STYLE_BOUNDARIES[0]!.at) style = "cove"
  const index = COAST_STYLES.indexOf(style)
  return { a: index, b: index, mix: 0 }
}

export interface TerrainRaster {
  /** Tile coordinate of the first sample's lower edge (sample centres sit half a sample in). */
  minU: number
  minV: number
  /** Samples across u and v. */
  width: number
  height: number
  /** Signed distance in tiles: positive land, negative sea. */
  S: Float32Array
  /** Ground elevation in art pixels (SEA_LEVEL offshore). */
  H: Float32Array
  /** ZONE_INDEX per sample, 0 for sea. */
  zone: Uint8Array
  /** Ground kind per sample (SEA_GROUND offshore). */
  ground: Uint8Array
  coarse: {
    width: number
    height: number
    /** Arc length of the nearest coast point near the shore, -1 elsewhere. */
    along: Float32Array
    styleA: Uint8Array
    styleB: Uint8Array
    styleMix: Float32Array
    /** Blurred outward surface normal (towards the sea), in tile space. */
    nu: Float32Array
    nv: Float32Array
  }
  /** Highest elevation in each whole tile (for skipping open water while raycasting). */
  Lmax: Int8Array
  tilesWide: number
  tilesHigh: number
}

let raster: TerrainRaster | undefined

/** The home island raster, computed once and shared by every island that uses meadow-v1. */
export function terrainRaster(): TerrainRaster {
  raster ??= buildRaster()
  return raster
}

function buildRaster(): TerrainRaster {
  const minU = ISLAND_MIN_COL - RASTER_PAD
  const minV = ISLAND_MIN_ROW - RASTER_PAD
  const tilesWide = ISLAND_MAX_COL - ISLAND_MIN_COL + 1 + 2 * RASTER_PAD
  const tilesHigh = ISLAND_MAX_ROW - ISLAND_MIN_ROW + 1 + 2 * RASTER_PAD
  const width = tilesWide * RES
  const height = tilesHigh * RES
  const cw = width / STEP + 1
  const ch = height / STEP + 1
  const coarseU = (i: number) => minU + (i * STEP) / RES
  const coarseV = (j: number) => minV + (j * STEP) / RES

  // 1. Quarter-tile signed distance, exact at every node.
  const G = new Float32Array(cw * ch)
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) G[j * cw + i] = islandSignedDistance(coarseU(i), coarseV(j))

  // 2. Coarse zones and shared heights, used where all four corners agree. Heights come from
  // islandHeightAt everywhere, so the smoothed NW/SW beach-to-cliff tapers and the curved,
  // coast-tapered Mossback risers carry straight across zone boundaries.
  const coarseZone = new Uint8Array(cw * ch)
  const coarseHeight = new Float32Array(cw * ch)
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) {
      const k = j * cw + i
      if (G[k]! <= 0) {
        coarseHeight[k] = SEA_LEVEL
        continue
      }
      const zone = islandZoneAt(coarseU(i), coarseV(j))
      coarseZone[k] = zone ? ZONE_INDEX[zone] : 0
      coarseHeight[k] = islandHeightAt(coarseU(i), coarseV(j))
    }

  // Near the shore, sample the exact signed distance every other meadow pixel (the finest
  // jitter octave spans five pixels, so bilinear between these is sub-pixel exact).
  const bw = width / 2 + 1
  const bh = height / 2 + 1
  const B = new Float32Array(bw * bh).fill(NaN)
  const coarseAt = (gx: number, gy: number) => {
    const i0 = min(cw - 2, floor(gx))
    const j0 = min(ch - 2, floor(gy))
    const tx = gx - i0
    const ty = gy - j0
    const k = j0 * cw + i0
    const a = G[k]!
    const b = G[k + 1]!
    const c = G[k + cw]!
    const d = G[k + cw + 1]!
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
  }
  const bandAt = (bi: number, bj: number) => {
    const k = bj * bw + bi
    let value = B[k]!
    if (value !== value) {
      value = islandSignedDistance(minU + (bi * 2) / RES, minV + (bj * 2) / RES)
      B[k] = value
    }
    return value
  }

  const S = new Float32Array(width * height)
  const H = new Float32Array(width * height)
  const zone = new Uint8Array(width * height)
  const ground = new Uint8Array(width * height).fill(SEA_GROUND)

  // Ground at quarter-tile cells: trails, clearings and the meadow's cells are tile aligned, so
  // this is exact for them; shore bands are re-derived from S at full resolution by the painter.
  const cgw = width / STEP
  const coarseGround = new Uint8Array(cgw * (height / STEP)).fill(SEA_GROUND)

  for (let j = 0; j < height; j++) {
    const v = minV + (j + 0.5) / RES
    const gy = (j + 0.5) / STEP
    for (let i = 0; i < width; i++) {
      const u = minU + (i + 0.5) / RES
      let s = coarseAt((i + 0.5) / STEP, gy)
      if (abs(s) < 1.3) {
        const bx = (i + 0.5) / 2
        const by = (j + 0.5) / 2
        const bi = min(bw - 2, floor(bx))
        const bj = min(bh - 2, floor(by))
        const tx = bx - bi
        const ty = by - bj
        const a = bandAt(bi, bj)
        const b = bandAt(bi + 1, bj)
        const c = bandAt(bi, bj + 1)
        const d = bandAt(bi + 1, bj + 1)
        s = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
      }
      const k = j * width + i
      S[k] = s
      if (s <= 0) {
        H[k] = SEA_LEVEL
        continue
      }
      const gx = (i + 0.5) / STEP
      const i0 = min(cw - 2, floor(gx))
      const j0 = min(ch - 2, floor(gy))
      const k00 = j0 * cw + i0
      let z: number
      const z00 = coarseZone[k00]!
      if (
        z00 &&
        z00 === coarseZone[k00 + 1] &&
        z00 === coarseZone[k00 + cw] &&
        z00 === coarseZone[k00 + cw + 1]
      )
        z = z00
      else if (u >= 0 && u < WORLD_WIDTH / RES && v >= 0) z = ZONE_INDEX.core
      else {
        const exact = islandZoneAt(u, v)
        z = exact
          ? ZONE_INDEX[exact]
          : z00 || coarseZone[k00 + 1] || coarseZone[k00 + cw] || coarseZone[k00 + cw + 1] || 1
      }
      zone[k] = z
      const h00 = coarseHeight[k00]!
      const h10 = coarseHeight[k00 + 1]!
      const h01 = coarseHeight[k00 + cw]!
      const h11 = coarseHeight[k00 + cw + 1]!
      let h =
        h00 === h10 && h00 === h01 && h00 === h11 && h00 > SEA_LEVEL ? h00 : islandHeightAt(u, v)
      if (h <= SEA_LEVEL) {
        // The interpolated distance says land where the exact one just says sea: take the
        // lowest land corner, so the waterline neither bumps up nor drops into the sea.
        h = Infinity
        for (const corner of [h00, h10, h01, h11]) if (corner > SEA_LEVEL && corner < h) h = corner
        if (h === Infinity) h = 0
      }
      H[k] = h
      const ck = floor(j / STEP) * cgw + floor(i / STEP)
      if (coarseGround[ck] === SEA_GROUND) {
        const x = minU * RES + i - (i % STEP) + STEP / 2
        const y = minV * RES + j - (j % STEP) + STEP / 2
        coarseGround[ck] = islandGroundAt(x, y)
      }
      const kind = coarseGround[ck]!
      ground[k] =
        kind === Ground.Water && !(u >= 0 && u < WORLD_WIDTH / RES && v >= 0) ? Ground.Shore : kind
    }
  }

  // 3. Coast arc length, regional style and smoothed normals on the quarter-tile grid.
  const along = new Float32Array(cw * ch).fill(-1)
  const styleA = new Uint8Array(cw * ch)
  const styleB = new Uint8Array(cw * ch)
  const styleMix = new Float32Array(cw * ch)
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) {
      const k = j * cw + i
      if (abs(G[k]!) > 3.6) continue
      const nearest = islandNearestCoast(coarseU(i), coarseV(j))
      along[k] = nearest.along
      const style = coastStyleAt(nearest.along)
      styleA[k] = style.a
      styleB[k] = style.b
      styleMix[k] = style.mix
    }
  // Spread styles outward so far inland or offshore nodes inherit their nearest coast's look.
  for (let pass = 0; pass < 24; pass++) {
    let changed = false
    for (let j = 1; j < ch - 1; j++)
      for (let i = 1; i < cw - 1; i++) {
        const k = j * cw + i
        if (along[k]! >= 0) continue
        const source = [k - 1, k + 1, k - cw, k + cw].find((n) => along[n]! >= 0 && n !== k)
        if (source === undefined) continue
        along[k] = along[source]! + 1e-4
        styleA[k] = styleA[source]!
        styleB[k] = styleB[source]!
        styleMix[k] = styleMix[source]!
        changed = true
      }
    if (!changed) break
  }

  let nu = new Float32Array(cw * ch)
  let nv = new Float32Array(cw * ch)
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) {
      const k = j * cw + i
      const left = G[j * cw + max(0, i - 1)]!
      const right = G[j * cw + min(cw - 1, i + 1)]!
      const up = G[max(0, j - 1) * cw + i]!
      const down = G[min(ch - 1, j + 1) * cw + i]!
      // Outward normal = -grad(S).
      nu[k] = -(right - left)
      nv[k] = -(down - up)
    }
  for (let pass = 0; pass < 2; pass++) {
    const bu = new Float32Array(cw * ch)
    const bv = new Float32Array(cw * ch)
    for (let j = 0; j < ch; j++)
      for (let i = 0; i < cw; i++) {
        let su = 0
        let sv = 0
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const n = min(ch - 1, max(0, j + dj)) * cw + min(cw - 1, max(0, i + di))
            su += nu[n]!
            sv += nv[n]!
          }
        bu[j * cw + i] = su
        bv[j * cw + i] = sv
      }
    nu = bu
    nv = bv
  }
  for (let k = 0; k < nu.length; k++) {
    const length = hypot(nu[k]!, nv[k]!) || 1
    nu[k] = nu[k]! / length
    nv[k] = nv[k]! / length
  }

  // The pond keeps its three-pixel dip on exactly the legacy water cells, so the pond finish,
  // its banks and glints line up with the meadow's tile census.
  for (let row = 0; row < WORLD_HEIGHT / RES; row++)
    for (let col = 0; col < WORLD_WIDTH / RES; col++) {
      if (islandCellKind(col, row) !== "water") continue
      for (let dj = 0; dj < RES; dj++)
        for (let di = 0; di < RES; di++) {
          const k = ((row - minV) * RES + dj) * width + (col - minU) * RES + di
          if (S[k]! > 0) H[k] = POND_LIFT
        }
    }

  const Lmax = new Int8Array(tilesWide * tilesHigh).fill(SEA_LEVEL)
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const t = floor(j / RES) * tilesWide + floor(i / RES)
      const h = H[j * width + i]!
      if (h > Lmax[t]!) Lmax[t] = ceil(h)
    }

  return {
    minU,
    minV,
    width,
    height,
    S,
    H,
    zone,
    ground,
    coarse: { width: cw, height: ch, along, styleA, styleB, styleMix, nu, nv },
    Lmax,
    tilesWide,
    tilesHigh,
  }
}

/** Index of the sample containing (u, v), or -1 outside the raster. */
export function sampleIndex(r: TerrainRaster, u: number, v: number) {
  const i = floor((u - r.minU) * RES)
  const j = floor((v - r.minV) * RES)
  if (i < 0 || j < 0 || i >= r.width || j >= r.height) return -1
  return j * r.width + i
}

/** Nearest quarter-tile node for a fine sample index. */
export function coarseIndex(r: TerrainRaster, index: number) {
  const i = index % r.width
  const j = floor(index / r.width)
  return round((j + 0.5) / STEP) * r.coarse.width + round((i + 0.5) / STEP)
}

export const sampleU = (r: TerrainRaster, index: number) => r.minU + ((index % r.width) + 0.5) / RES
export const sampleV = (r: TerrainRaster, index: number) =>
  r.minV + (floor(index / r.width) + 0.5) / RES

/** Signed distance (tiles) at a point, nearest sample. Sea beyond the raster. */
export function rasterSignedDistance(r: TerrainRaster, u: number, v: number) {
  const index = sampleIndex(r, u, v)
  return index < 0 ? -10 : r.S[index]!
}

/** Zone at a point, nearest sample. */
export function rasterZone(r: TerrainRaster, u: number, v: number): IslandZone | null {
  const index = sampleIndex(r, u, v)
  return index < 0 ? null : zoneOfIndex[r.zone[index]!]!
}

export function zoneIndexOf(zone: ExpansionZoneId) {
  return ZONE_INDEX[zone]
}
