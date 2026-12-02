// The organic home island, raycast from the shared height field (terrainRaster) into one
// pixel-exact ground bitmap. Every screen column is marched front to back with a y-buffer, so
// each pixel belongs to exactly one visible surface: a sunlit top, a cliff face, or the sea.
// The core meadow keeps its legacy tile painter for its gameplay tiles (pond, blanket, cobble
// path, dock); its lawn, the woodland ring and every expansion are painted from organic biome
// fields (islandBiomes), so no zone boundary ever reads as a straight line.

import { Ground, ISLAND_TERRACE_STAIRS, type IslandTerraceStair } from "@beside/api-client/garden"

import { createBitmap, hash, isSet, noise, put, type Bitmap, type Rgb } from "./bitmap"
import { bayerAt, coastFaceColor, coastMoss, stairTread, type CoastFaceStyle } from "./coastArt"
import {
  biomeFields,
  coastPointAt,
  CORE_COLS,
  CORE_ROWS,
  fbm,
  fieldAt,
  rimZoneAt,
  trailAt,
  type BiomeFields,
  type TrailHit,
} from "./islandBiomes"
import {
  beachRamp,
  beachSandColor,
  duneGrassColor,
  duneRamp,
  ecotoneBridge,
  graniteTop,
  gravelTrail,
  heathAccents,
  heathColor,
  heathRamp,
  limestoneTop,
  meadowRamps,
  meadowSurfaceColor,
  mossGrassColor,
  mossRamp,
  riserStone,
  rockCrack,
  sandstoneTop,
  sandTrail,
  tuftedColor,
  wetSandRamp,
  woodlandFloorColor,
  woodlandRamp,
} from "./meadowArt"
import { palette, tileTopColor } from "./paint"
import { stonePathColor } from "./pavingArt"
import { HALF_H, HALF_W, screenToIso, type MapFrame } from "./projection"
import {
  COAST_STYLES,
  coarseIndex,
  POND_LIFT,
  RES,
  sampleIndex,
  sampleU,
  sampleV,
  SEA_LEVEL,
  terrainRaster,
  ZONE_INDEX,
  type TerrainRaster,
} from "./terrainRaster"
import { tileAt, type Tile, type TileMap } from "./tilemap"
import { foamTones, kelp, shallowOffing, shallowRamps, shallowRipple } from "./waterArt"

const { abs, ceil, floor, hypot, max, min, round } = Math

export const SURFACE_NONE = 0
export const SURFACE_TOP = 1
export const SURFACE_FACE = 2
export const SURFACE_SEA = 3

const CORE = ZONE_INDEX.core
const COVE = ZONE_INDEX["driftwood-cove"]
const MOSS = ZONE_INDEX["mossback-rise"]
const GULL = ZONE_INDEX["gull-point"]

export interface IslandSurface {
  frame: MapFrame
  width: number
  height: number
  /** Raster sample visible at each pixel, or -1. */
  owner: Int32Array
  /** SURFACE_* per pixel. */
  kind: Uint8Array
  /** Pixels below the owning column's top edge. */
  depth: Float32Array
  /** Face pixels: rows above the face's foot (0 = the row touching what lies in front). */
  fromBottom: Uint16Array
  /** Face pixels: elevation of the surface in front of the face (its foot). */
  base: Int8Array
  /** ZONE_INDEX of the owning land sample (0 for sea). */
  zone: Uint8Array
}

const surfaces = new WeakMap<MapFrame, IslandSurface>()

/** The screen row of the raster's front (south) edge at sea level, for march parameter `s`. */
export const rasterFrontEdgeY = (frame: MapFrame, s: number) =>
  frame.originY + s * HALF_H - SEA_LEVEL

/** Front-to-back y-buffer raycast of the island height field into `frame`. Cached per frame. */
export function islandSurface(frame: MapFrame): IslandSurface {
  const cached = surfaces.get(frame)
  if (cached) return cached
  const r = terrainRaster()
  const { width: W, height: Hh } = frame
  const owner = new Int32Array(W * Hh).fill(-1)
  const kind = new Uint8Array(W * Hh)
  const depth = new Float32Array(W * Hh)
  const fromBottom = new Uint16Array(W * Hh)
  const base = new Int8Array(W * Hh)
  const zone = new Uint8Array(W * Hh)
  const maxU = r.minU + r.width / RES
  const maxV = r.minV + r.height / RES
  const ds = 1 / RES
  for (let x = 0; x < W; x++) {
    const d = (x + 0.5 - frame.originX) / HALF_W
    // March a little past the raster's back edge so tall northern crests still meet open water.
    const sLo = max(2 * r.minU - d, 2 * r.minV + d) - 6
    const sHi = min(2 * maxU - d, 2 * maxV + d)
    if (sHi <= sLo) continue
    // Start the y-buffer at the raster's own front edge: below it lies open sea that no sample
    // covers, so it must stay unowned instead of stretching the front sample down the frame.
    let yMin = min(Hh, ceil(rasterFrontEdgeY(frame, sHi)) + 1)
    let frontH = SEA_LEVEL
    for (let s = sHi - ds / 2; s >= sLo; s -= ds) {
      const i = floor(((s + d) / 2 - r.minU) * RES)
      const j = floor(((s - d) / 2 - r.minV) * RES)
      // Beyond the raster the sea simply continues (it still occludes and frames the rim).
      const inside = i >= 0 && j >= 0 && i < r.width && j < r.height
      const idx = inside ? j * r.width + i : -1
      const h = inside ? r.H[idx]! : SEA_LEVEL
      const yTop = frame.originY + s * HALF_H - h
      const first = max(0, ceil(yTop - 0.5))
      if (first >= yMin) continue
      const foot = yMin - 1
      const z = inside ? r.zone[idx]! : 0
      for (let y = first; y < yMin; y++) {
        const p = y * W + x
        const k = y + 0.5 - yTop
        owner[p] = idx
        zone[p] = z
        depth[p] = k
        if (h <= SEA_LEVEL) kind[p] = SURFACE_SEA
        else if (k < 1.25) kind[p] = SURFACE_TOP
        else {
          kind[p] = SURFACE_FACE
          fromBottom[p] = foot - y
          base[p] = max(-128, round(frontH))
        }
      }
      yMin = first
      frontH = h
    }
  }
  const surface = { frame, width: W, height: Hh, owner, kind, depth, fromBottom, base, zone }
  surfaces.set(frame, surface)
  return surface
}

/** The Mossback stair flight whose stone steps a face sample belongs to, if any. */
export function stairFaceAt(
  r: TerrainRaster,
  idx: number,
  foot: number,
): IslandTerraceStair | undefined {
  const u = sampleU(r, idx)
  const v = sampleV(r, idx)
  const h = r.H[idx]!
  for (const stair of ISLAND_TERRACE_STAIRS)
    if (
      u >= stair.minU &&
      u < stair.maxU &&
      abs(v - stair.riserAt(u)) < 0.35 &&
      abs(h - stair.upperHeight) < 0.5 &&
      foot <= stair.lowerHeight + 0.5
    )
      return stair
  return undefined
}

/** Faces this short (pond banks, beach steps, moss banks) still read as their ground's edge. */
const LOW_FACE = 3

/**
 * What a tap lands on: a flat ground top, the Mossback stone steps, a bare cliff / riser / bank
 * face, or the open sea.
 */
export type SurfaceKind = "top" | "stair" | "face" | "sea"

/**
 * The visible ground point under a frame pixel: tile coordinates, elevation and what kind of
 * surface it is. Open sea (and anything off the raster) is undefined. Every drop of two or more
 * pixels (a sea cliff, a Mossback riser, the pond's sunk bank, a beach step) is "face", which
 * never counts as the ground above or behind it; only the stone steps stay walkable. Single-pixel
 * steps are just the grain of a gentle slope, so they count as its top.
 */
export function surfacePoint(frame: MapFrame, x: number, y: number) {
  const surface = islandSurface(frame)
  const px = floor(x)
  const py = floor(y)
  if (px < 0 || py < 0 || px >= surface.width || py >= surface.height) return undefined
  const p = py * surface.width + px
  const idx = surface.owner[p]!
  if (idx < 0 || surface.kind[p] === SURFACE_SEA) return undefined
  const r = terrainRaster()
  const lift = r.H[idx]!
  if (surface.kind[p] === SURFACE_FACE) {
    const foot = surface.base[p]!
    const kind: SurfaceKind = stairFaceAt(r, idx, foot)
      ? "stair"
      : lift - foot <= 1
        ? "top"
        : "face"
    return { u: sampleU(r, idx), v: sampleV(r, idx), lift, zone: surface.zone[p]!, surface: kind }
  }
  const point = screenToIso(frame, x, y, lift)
  return { ...point, lift, zone: surface.zone[p]!, surface: "top" as SurfaceKind }
}

// --- Colour ----------------------------------------------------------------------------------

type Color = string | Rgb

const smoothstep = (t: number) => {
  const c = t < 0 ? 0 : t > 1 ? 1 : t
  return c * c * (3 - 2 * c)
}

function styleAt(r: TerrainRaster, idx: number, x: number, y: number): CoastFaceStyle {
  const c = coarseIndex(r, idx)
  const { styleA, styleB, styleMix } = r.coarse
  const mix = styleMix[c]!
  const index = mix > 0 && bayerAt(x, y) < mix ? styleB[c]! : styleA[c]!
  return COAST_STYLES[index]!
}

function alongAt(r: TerrainRaster, idx: number) {
  return max(0, r.coarse.along[coarseIndex(r, idx)]!)
}

/** Lambert term for a face: light arrives from the screen's upper left (south-west faces). */
function lambert(r: TerrainRaster, idx: number) {
  const c = coarseIndex(r, idx)
  const nu = r.coarse.nu[c]!
  const nv = r.coarse.nv[c]!
  // Light direction in tile space, normalised (-0.3, 1).
  return nu * -0.287 + nv * 0.958
}

/** A screen-pixel offset on the ground plane, in tiles. */
const offsetU = (dx: number, dy: number) => dx / (2 * HALF_W) + dy / (2 * HALF_H)
const offsetV = (dx: number, dy: number) => dy / (2 * HALF_H) - dx / (2 * HALF_W)

// Worley rock: irregular 0.25-0.6 tile plates with 1px cracks, lit top-left, shaded bottom-right.
type RockKind = "limestone" | "granite" | "sandstone"
const rockTones: Record<RockKind, readonly string[]> = {
  limestone: limestoneTop,
  granite: graniteTop,
  sandstone: sandstoneTop,
}

function rockPlate(u: number, v: number, x: number, y: number) {
  const gu = (u + (noise(x, y, 7, 601) - 0.5) * 0.18) * 1.15
  const gv = (v + (noise(x + 7, y + 3, 7, 602) - 0.5) * 0.18) * 1.15
  const ci = floor(gu)
  const cj = floor(gv)
  let best = Infinity
  let id = 0
  for (let dj = -1; dj <= 1; dj++)
    for (let di = -1; di <= 1; di++) {
      const a = ci + di
      const b = cj + dj
      // Strongly weighted feature points: small chips beside broad weathered shoulders.
      const pu = a + 0.1 + hash(a, b, 611) * 0.8
      const pv = b + 0.1 + hash(a, b, 612) * 0.8
      const weight = 0.3 + hash(a, b, 613) * 1.4
      const d = ((gu - pu) ** 2 + (gv - pv) ** 2) / weight
      if (d < best) {
        best = d
        id = (a & 0xffff) * 65536 + (b & 0xffff)
      }
    }
  return id
}

function rockAt(u: number, v: number, x: number, y: number, dx: number, dy: number) {
  return rockPlate(u + offsetU(dx, dy), v + offsetV(dx, dy), x + dx, y + dy)
}

/**
 * Natural bedrock: a plate the turf has grown over (undefined) or its rock colour. Plates are
 * lit on their upper-left shoulder and shaded underneath, but the joints between them are only
 * partly open: a dark crack here, a shaded facet there, and long stretches where neighbouring
 * plates weather together, so the rock never reads as outlined paving.
 */
function rockOutcrop(
  rock: RockKind,
  u: number,
  v: number,
  x: number,
  y: number,
  mossy: number,
): string | undefined {
  const tones = rockTones[rock]
  const here = rockPlate(u, v, x, y)
  const plate = hash(here, 0, 616)
  // Some plates are buried under turf, so the outcrop breaks up into separate boulders.
  if (plate < 0.24) return undefined
  const above = rockAt(u, v, x, y, 0, -1)
  if (above !== here || rockAt(u, v, x, y, -1, 0) !== here) {
    if (hash(above, 0, 616) < 0.24) return tones[3]
    const open = noise(x, y, 3, 615)
    // Moss and lichen tuck into the open crevices.
    const tuck = noise(x, y, 4, 614)
    if (open > 0.58) {
      if (tuck < mossy * 0.8)
        return rock === "granite" && tuck < mossy * 0.35 ? heathAccents.lichen : mossRamp[1]
      return rockCrack[rock]
    }
    // A shaded facet rather than a crack; elsewhere the joint has weathered closed.
    if (open > 0.36) return tones[0]
  }
  // Lit upper-left shoulder, a shaded underside on about half the plates.
  if (rockAt(u, v, x, y, 0, 1) !== here && plate > 0.55) return tones[0]
  if (rockAt(u, v, x, y, 0, -2) !== here || rockAt(u, v, x, y, -2, 0) !== here) return tones[3]
  const grain = noise(x, y, 3, 618)
  const body = plate > 0.78 ? 1 : plate > 0.45 ? 2 : 1
  if (grain > 0.74) return tones[min(3, body + 1)]
  if (grain < 0.2 || hash(x, y, 617) > 0.975) return tones[max(0, body - 1)]
  return tones[body]
}

/**
 * Width of the bare rock band along a coast: intermittent outcrops, from small knuckles to broad
 * weathered shoulders, separated by generous stretches where the turf drapes right to the lip.
 */
function rockBandWidth(along: number, style: CoastFaceStyle, headland = false) {
  const n = noise(along, 0, 4.5, 553) * 0.75 + noise(along, 7, 1.6, 554) * 0.25
  const bias = (style === "crag" ? 0.05 : style === "terrace" ? -0.04 : 0) - (headland ? 0.08 : 0)
  const shoulder = 1.15 * smoothstep((n + bias - 0.5) / 0.22)
  // Small knuckles of rock between the shoulders.
  const knuckle = noise(along, 3, 0.7, 555) > 0.74 ? 0.32 : 0
  return max(shoulder, knuckle)
}

// Tide pools sunk into Driftwood Cove's beach: irregular multi-lobe pools on the wet sand.
interface TidePool {
  u: number
  v: number
  lobes: { du: number; dv: number; r: number }[]
}
let pools: TidePool[] | undefined
function tidePools() {
  pools ??= [86.8, 91.9, 3.6].map((along, i) => {
    const point = coastPointAt(along, -0.5)
    return {
      u: point.u,
      v: point.v,
      lobes: [0, 1, 2].map((k) => ({
        du: k === 0 ? 0 : (hash(i, k, 571) - 0.5) * 0.6,
        dv: k === 0 ? 0 : (hash(i, k, 572) - 0.5) * 0.3,
        r: 0.27 + hash(i, k, 573) * 0.12,
      })),
    }
  })
  return pools
}

function poolField(pool: TidePool, u: number, v: number) {
  let sum = 0
  for (const { du, dv, r } of pool.lobes) {
    const d = ((u - pool.u - du) ** 2 + ((v - pool.v - dv) * 1.15) ** 2) / (r * r)
    if (d < 1) sum += (1 - d) ** 2
  }
  return sum
}

function tidePoolColor(u: number, v: number, x: number, y: number): Color | undefined {
  for (const pool of tidePools()) {
    if (abs(u - pool.u) > 0.85 || abs(v - pool.v) > 0.7) continue
    const f = poolField(pool, u, v)
    if (f < 0.2) continue
    const inside = (dx: number, dy: number) =>
      poolField(pool, u + offsetU(dx, dy), v + offsetV(dx, dy)) >= 0.42
    if (f < 0.42) {
      // A wet-sand rim with a few pebbles.
      const pebble = hash(x >> 1, y, 574)
      if (pebble > 0.9) return pebble > 0.95 ? limestoneTop[3] : limestoneTop[1]
      return f < 0.3 ? wetSandRamp[0] : wetSandRamp[1]
    }
    // Sunk below the sand: the top-left wall is in shadow, the far wall catches the light.
    if (!inside(-1, -1) || !inside(0, -1)) return shallowRamps.cove[4]
    if (!inside(1, 1) || !inside(1, 0)) return wetSandRamp[2]
    if ((!inside(-2, -2) || !inside(0, -2)) && hash(x, y, 575) > 0.45) return shallowRipple.cove
    return f > 0.75 ? shallowRamps.cove[2] : shallowRamps.cove[1]
  }
  return undefined
}

const landmarks = new Map<number, { u: number; v: number }>([
  [COVE, { u: -5.5, v: 10.5 }],
  [MOSS, { u: 10.5, v: -4 }],
  [GULL, { u: 21.5, v: 8.5 }],
])

/** Ground just around each landmark: drifted sand, mossy flags or granite. */
function landmarkPatch(zone: number, u: number, v: number, x: number, y: number) {
  const at = landmarks.get(zone)
  if (!at || hypot(u - at.u, v - at.v) > 0.95) return undefined
  if (zone === COVE) {
    if (noise(x, y, 4, 581) > 0.72) return duneRamp[hash(x, y, 582) > 0.5 ? 1 : 2]
    return beachRamp[noise(x, y, 5, 583) > 0.55 ? 2 : 1]
  }
  // Weathered flags break up into turf towards the patch's edge.
  if (hypot(u - at.u, v - at.v) + (noise(x, y, 5, 584) - 0.5) * 0.6 > 0.55) return undefined
  return rockOutcrop(zone === MOSS ? "limestone" : "granite", u, v, x, y, zone === MOSS ? 0.7 : 0.3)
}

/** Packed sand and gravel trails, and the worn footpaths that carry them into each biome. */
function trailColor(zone: number, x: number, y: number) {
  if (zone === COVE)
    return sandTrail[noise(x, y, 5, 511) > 0.6 ? 2 : hash(x, y, 512) > 0.85 ? 0 : 1]!
  if (zone === GULL) return gravelTrail[floor(hash(x >> 1, y, 513) * 3.4) % 4]!
  // Mossback: pale limestone grit with moss in the wheel ruts.
  const grit = hash(x >> 1, y, 514)
  if (noise(x, y, 4, 515) > 0.66) return mossRamp[grit > 0.5 ? 2 : 1]
  return grit > 0.82 ? limestoneTop[2] : grit > 0.3 ? gravelTrail[1] : gravelTrail[2]
}

function wornTrail(hit: TrailHit, x: number, y: number) {
  // Grass reclaims the trail towards its edges and its far end.
  const reclaim = hit.across * 0.75 + hit.along * 0.45 + (noise(x, y, 3, 711) - 0.5) * 0.45
  if (reclaim > 0.78) return undefined
  if (reclaim > 0.62 && hash(x, y, 712) > 0.5) return undefined
  return trailColor(ZONE_INDEX[hit.zone], x, y)
}

/** Tiles from a path sample to the nearest non-path ground, searched along u and v. */
function pathEdge(r: TerrainRaster, idx: number) {
  const i = idx % r.width
  const j = floor(idx / r.width)
  for (let k = 1; k <= 8; k++)
    for (const [di, dj] of [
      [k, 0],
      [-k, 0],
      [0, k],
      [0, -k],
    ] as const) {
      const ni = i + di
      const nj = j + dj
      if (ni < 0 || nj < 0 || ni >= r.width || nj >= r.height) return k / RES
      const n = nj * r.width + ni
      if (r.S[n]! <= 0 || r.ground[n] !== Ground.Path) return k / RES
    }
  return 9 / RES
}

/**
 * The south headland's coastal walk: worn dirt and grass, never cut pavers. Its margins wander
 * well into the turf and fray into tufts, and grass reclaims its middle here and there.
 */
function footpathColor(r: TerrainRaster, idx: number, x: number, y: number): Color {
  const edge = pathEdge(r, idx)
  const margin = 0.1 + noise(x, y, 6, 701) * 0.3
  if (edge < margin) return tuftedColor(meadowRamps.grass, x, y, -0.04, 702, 0.55)
  if (edge < margin + 0.08 && hash(x, y, 709) > 0.45)
    return meadowRamps.grass[hash(x, y, 705) > 0.5 ? 1 : 2]!
  const tuft = noise(x * 1.2, y * 1.8, 4, 703)
  if (tuft > 0.6 && hash(x, y, 704) > 0.3) return meadowRamps.grass[hash(x, y, 705) > 0.5 ? 1 : 2]!
  if (hash(x, y, 706) > 0.985) return limestoneTop[2]
  return sandTrail[noise(x, y, 5, 707) > 0.62 ? 2 : hash(x, y, 708) > 0.86 ? 0 : 1]!
}

/** The core meadow's tile under a pixel, resolved at its own lift (pond banks sink). */
function coreTile(
  map: TileMap,
  frame: MapFrame,
  r: TerrainRaster,
  idx: number,
  x: number,
  y: number,
) {
  const sampleTile = tileAt(map, floor(sampleU(r, idx)), floor(sampleV(r, idx)))
  if (!sampleTile) return undefined
  const lift = sampleTile.lift
  const p = screenToIso(frame, x + 0.5, y + 0.5, lift)
  const exact = tileAt(map, floor(p.u), floor(p.v))
  const tile: Tile = exact && exact.lift === lift ? exact : sampleTile
  return {
    tile,
    fu: max(0, min(0.999, p.u - tile.col)),
    fv: max(0, min(0.999, p.v - tile.row)),
  }
}

const rimTone: Record<number, string> = {
  [CORE]: meadowRamps.grass[4],
  [COVE]: duneRamp[4],
  [MOSS]: mossRamp[5],
  [GULL]: heathRamp[4],
}
const bridgeTones: Record<number, readonly [string, string]> = {
  [CORE]: ecotoneBridge.core,
  [COVE]: ecotoneBridge["driftwood-cove"],
  [MOSS]: ecotoneBridge["mossback-rise"],
  [GULL]: ecotoneBridge["gull-point"],
}

/**
 * The biome a plain ground pixel belongs to, after warping zone seams with fbm (up to 1.6 tiles
 * at 3- and 1.2-tile octaves, fading out near gameplay features) and a fine clumpy jitter that
 * dithers the seam itself. The core resolves to the expansion beyond its rim.
 */
function biomeZone(
  r: TerrainRaster,
  f: BiomeFields,
  x: number,
  y: number,
  u: number,
  v: number,
  zone: number,
) {
  const ju = (noise(x, y, 4, 971) - 0.5) * 0.8
  const jv = (noise(x + 17, y + 5, 4, 972) - 0.5) * 0.8
  const k = sampleIndex(r, u + fieldAt(f, f.warpU, u, v) + ju, v + fieldAt(f, f.warpV, u, v) + jv)
  let z = k >= 0 && r.S[k]! > 0 ? r.zone[k]! : zone
  if (z === CORE) z = zone !== CORE ? zone : rimZoneAt(f, u, v)
  return z
}

function biomePaint(zone: number, x: number, y: number, S: number, h: number): Color {
  switch (zone) {
    case COVE: {
      if (S < 2.6) return duneGrassColor(x, y, max(0, 1 - (S - 1.2) / 1.4))
      // Inland dunes soften into meadow, dithered between the marram and the lawn.
      const lawn = min(1, (S - 2.6) / 2.4)
      return noise(x, y * 1.6, 4, 522) * 0.7 + hash(x, y, 523) * 0.3 < lawn * 0.75
        ? tuftedColor(duneRamp, x, y, 0.02, 521, 0.45)
        : duneGrassColor(x, y, 0.1)
    }
    case MOSS:
      return mossGrassColor(x, y, h)
    case GULL:
      return heathColor(x, y)
    default:
      return meadowSurfaceColor(x, y, false, false, true)
  }
}

/** The open lawn, with scalloped canopy shadows cast down-right off the woodland's edge. */
function lawnColor(frame: MapFrame, f: BiomeFields, x: number, y: number, lawn: number): Color {
  if (lawn < 0.32) {
    const reach = 2 + floor(noise(x * 1.4, y, 5, 984) * 3)
    const q = screenToIso(frame, x + 0.5 - reach, y + 0.5 - reach * 0.75, 0)
    if (fieldAt(f, f.lawn, q.u, q.v) <= 0)
      return lawn < 0.07 ? woodlandRamp[4] : meadowRamps.grass[0]
  }
  return meadowSurfaceColor(x, y, false, false, true)
}

/** Woodland floor, in biome codes (the zones use their ZONE_INDEX; CORE is the meadow lawn). */
export const WOODS = 0

interface BiomeChoice {
  /** WOODS, CORE (open lawn or the headland meadow) or an expansion's ZONE_INDEX. */
  biome: number
  /** The expansion (or core) the ecotone leads into, for its bridge tones. */
  zone: number
  /** 0..1 across the woodland ecotone, and the dither threshold it was compared against. */
  t: number
  pick: number
  /** > 0 inside the open lawn. */
  lawn: number
  woods: number
}
const choice: BiomeChoice = { biome: 0, zone: 0, t: 0, pick: 0, lawn: 0, woods: 0 }

/**
 * Which biome paints a plain ground pixel: the meadow's open lawn, the woodland floor, or an
 * expansion's own ground across a 2-3 tile ecotone (Bayer mixed with clumpy noise, so it breaks
 * into tufts rather than a screen door). Shared by the painter and the mini-map.
 */
export function biomeAt(r: TerrainRaster, f: BiomeFields, idx: number, x: number, y: number) {
  const u = sampleU(r, idx)
  const v = sampleV(r, idx)
  const zone = r.zone[idx]!
  choice.lawn = -1
  if (zone === CORE) {
    choice.lawn = fieldAt(f, f.lawn, u, v) + 0.05 * (noise(x, y, 3, 983) * 2 - 1)
    if (choice.lawn > 0) {
      choice.biome = CORE
      choice.zone = CORE
      return choice
    }
  }
  choice.woods = fieldAt(f, f.woods, u, v)
  choice.t = smoothstep((choice.woods + 1.1) / 2.2)
  choice.zone = biomeZone(r, f, x, y, u, v, zone)
  choice.pick = 0.3 * bayerAt(x, y) + 0.7 * noise(x, y * 1.7, 4, 961)
  choice.biome = choice.t <= choice.pick ? WOODS : choice.zone
  return choice
}

function biomeColor(
  frame: MapFrame,
  r: TerrainRaster,
  f: BiomeFields,
  idx: number,
  x: number,
  y: number,
  lip: boolean,
): Color {
  const { biome, zone, t, pick, lawn, woods } = biomeAt(r, f, idx, x, y)
  if (biome === CORE && lawn > 0) return lip ? rimTone[CORE]! : lawnColor(frame, f, x, y, lawn)
  if (biome === WOODS) {
    if (lip) return woodlandRamp[4]
    // A few sunlit clearings deep in the core's woods.
    if (
      r.zone[idx] === CORE &&
      woods < -0.6 &&
      fbm(sampleU(r, idx), sampleV(r, idx), 1.3, 0.55, 991) > 0.6
    )
      return meadowSurfaceColor(x, y, false, false, true)
    if (t > 0.12 && pick - t < 0.07 && hash(x >> 1, y, 962) > 0.45) return bridgeTones[zone]![0]
    return woodlandFloorColor(x, y)
  }
  if (lip) return rimTone[biome]!
  if (t < 0.85 && t - pick < 0.08 && hash(x >> 1, y, 963) > 0.5) return bridgeTones[biome]![1]
  return biomePaint(biome, x, y, r.S[idx]!, r.H[idx]!)
}

/** What a top pixel shows, for the mini-map: the same precedence as the painter. */
export type GroundClass =
  "tile" | "path" | "beach" | "rock" | "riser" | "lawn" | "woods" | "dune" | "moss" | "heath"

export function groundClassAt(frame: MapFrame, idx: number, x: number, y: number): GroundClass {
  const r = terrainRaster()
  const f = biomeFields()
  const u = sampleU(r, idx)
  const v = sampleV(r, idx)
  const zone = r.zone[idx]!
  const ground = r.ground[idx]!
  if (zone === CORE && u >= 0 && v >= 0 && u < CORE_COLS && v < CORE_ROWS) {
    if (ground !== Ground.Lawn && ground !== Ground.Woods)
      return ground === Ground.Path ? "path" : "tile"
  }
  if (ground === Ground.Path || trailAt(u, v)) return "path"
  const S = r.S[idx]!
  if (S < 1.5 && !(zone === CORE && v < CORE_ROWS)) {
    const style = styleAt(r, idx, x, y)
    if (style === "cove") {
      if (S < 1.2) return "beach"
    } else if (S < rockBandWidth(alongAt(r, idx), style, zone === CORE)) return "rock"
  }
  if (ground === Ground.Riser) return "riser"
  const { biome } = biomeAt(r, f, idx, x, y)
  return biome === WOODS
    ? "woods"
    : biome === COVE
      ? S < 2.6
        ? "dune"
        : "lawn"
      : biome === MOSS
        ? "moss"
        : biome === GULL
          ? "heath"
          : "lawn"
}

/** Damp moss at the foot of each Mossback riser, with scree pebbles fallen from the face. */
function riserFootColor(x: number, y: number, h: number) {
  const stone = hash(x >> 1, y, 532)
  if (stone > 0.968) return riserStone[(x & 1) === 0 ? 4 : 3]
  if (stone > 0.958) return riserStone[1]
  return mossGrassColor(x, y, h - 6)
}

function coastBand(
  r: TerrainRaster,
  idx: number,
  x: number,
  y: number,
  u: number,
  v: number,
  zone: number,
): Color | undefined {
  const S = r.S[idx]!
  if (S > 1.5) return undefined
  // The meadow's own rim (its woods) never turns to shore rock.
  if (zone === CORE && u >= 0 && v >= 0 && u < CORE_COLS && v < CORE_ROWS) return undefined
  const style = styleAt(r, idx, x, y)
  if (style === "cove") {
    if (S >= 1.2 + (noise(x, y, 6, 516) - 0.5) * 0.25) return undefined
    return tidePoolColor(u, v, x, y) ?? beachSandColor(x, y, S, alongAt(r, idx))
  }
  const along = alongAt(r, idx)
  const rock: RockKind =
    style === "crag" ? "granite" : style === "sandstone" ? "sandstone" : "limestone"
  const mossy = style === "terrace" ? 0.45 : style === "crag" ? 0.25 : 0.3
  // Back coasts face away from the viewer: only a sliver of their rim shows, so a band would read
  // as a ruled line. They get scattered clusters of shoreline rocks in the turf instead.
  const c = coarseIndex(r, idx)
  if (r.coarse.nu[c]! + r.coarse.nv[c]! < -0.35) {
    if (S < 0.5 && noise(x, y * 1.5, 6, 558) > 0.56) return rockOutcrop(rock, u, v, x, y, mossy)
    return undefined
  }
  const width = rockBandWidth(along, style, zone === CORE)
  if (S < width + (noise(x, y, 4, 552) - 0.5) * 0.22) return rockOutcrop(rock, u, v, x, y, mossy)
  // Little clusters of shoreline rocks right at the water's edge, even where turf reaches the
  // lip, so no stretch of coast meets the sea as a bare line.
  if (S < 0.3 && noise(along * 2, 0, 1.1, 556) > 0.66 && noise(x, y, 3, 557) > 0.42)
    return rockOutcrop(rock, u, v, x, y, mossy)
  return undefined
}

function topColor(
  map: TileMap,
  frame: MapFrame,
  r: TerrainRaster,
  f: BiomeFields,
  idx: number,
  x: number,
  y: number,
  lip: boolean,
): Color {
  const u = sampleU(r, idx)
  const v = sampleV(r, idx)
  const zone = r.zone[idx]!
  const ground = r.ground[idx]!
  // 1. The meadow's gameplay tiles stay exact.
  if (zone === CORE && u >= 0 && v >= 0 && u < CORE_COLS && v < CORE_ROWS) {
    const hit = coreTile(map, frame, r, idx, x, y)
    if (hit && hit.tile.kind !== "grass" && hit.tile.kind !== "forest") {
      // The two old crossings through the south woods lead onto the headland's footpath.
      if (hit.tile.kind === "path" && hit.tile.row === CORE_ROWS - 1)
        return footpathColor(r, idx, x, y)
      return tileTopColor(map, hit.tile, hit.fu, hit.fv, x, y + hit.tile.lift)
    }
  }
  // 2. Trailheads, stair landings and the worn footpaths beyond them.
  if (ground === Ground.Path) {
    if (zone === MOSS) return stonePathColor(u, v, x, y, false)
    if (zone === CORE) return footpathColor(r, idx, x, y)
    return trailColor(zone, x, y)
  }
  const trail = trailAt(u, v)
  if (trail) {
    const color = wornTrail(trail, x, y)
    if (color) return color
  }
  // 3. Beaches and bare rock along the coast.
  const band = coastBand(r, idx, x, y, u, v, zone)
  if (band) return band
  // 4. Mossback's riser feet and the ground around each landmark.
  if (ground === Ground.Riser) return riserFootColor(x, y, r.H[idx]!)
  if (ground === Ground.Shore && zone !== CORE) {
    const patch = landmarkPatch(zone, u, v, x, y)
    if (patch) return patch
  }
  // 5. Lawn, woodland and the expansions' own grounds.
  return biomeColor(frame, r, f, idx, x, y, lip)
}

function bankColor(map: TileMap, r: TerrainRaster, idx: number, depth: number, x: number) {
  // The pond's sunk banks: the lawn or sand lip, then warm earth, as on the legacy blocks.
  const tile = tileAt(map, floor(sampleU(r, idx)), floor(sampleV(r, idx)))
  const left = r.H[min(r.H.length - 1, idx + r.width)]! < r.H[idx]!
  if (depth < 2)
    return tile?.kind === "sand"
      ? palette.sand[0]
      : tile?.kind === "path"
        ? palette.dirt[0]
        : palette.grass[0]
  const tones = left ? palette.sideLeft : palette.sideRight
  return hash(x, floor(depth), 19) > 0.8 ? tones[1]! : tones[0]!
}

/** Light on a riser: its curve's outward normal (towards the lower terrace) against the sun. */
function riserLit(u: number, v: number) {
  let stair = ISLAND_TERRACE_STAIRS[0]!
  for (const candidate of ISLAND_TERRACE_STAIRS)
    if (abs(v - candidate.riserAt(u)) < abs(v - stair.riserAt(u))) stair = candidate
  const slope = (stair.riserAt(u + 0.05) - stair.riserAt(u - 0.05)) / 0.1
  const length = hypot(slope, 1)
  return (-slope / length) * -0.287 + (1 / length) * 0.958
}

/**
 * Mossback's risers as unmistakable stepped terraces: a crisp 1-2px sunlit cap of moss and pale
 * limestone along the lip (with the odd overhanging moss drip), then a clearly lit, stratified
 * limestone face whose courses are picked out by broken shaded seams, sitting on a dark contact
 * line. The ground at the foot takes a soft shadow in a later pass.
 */
function riserFaceColor(
  x: number,
  depth: number,
  fromBottom: number,
  height: number,
  top: number,
  lit: number,
  u: number,
): string {
  const group = hash(x >> 2, floor(top), 621)
  const capRows = height >= 5 ? 2 : 1
  if (depth < 1) return group > 0.45 ? coastMoss.light : limestoneTop[3]
  if (depth < capRows) return group > 0.45 ? coastMoss.mid : limestoneTop[2]
  if (fromBottom === 0) return riserStone[0]
  // Moss drips hang off the cap here and there.
  const drip = hash(x, floor(top), 622)
  if (depth < capRows + 1 && drip > 0.72) return coastMoss.shadow
  if (depth < capRows + 2 && drip > 0.93) return coastMoss.base
  // Stratified limestone: courses offset by elevation so neighbouring columns share ledges.
  const elevation = top - depth + (noise(x, u * 8, 7, 623) - 0.5) * 1.2
  const course = floor(elevation / 2.5)
  const inCourse = elevation - course * 2.5
  let level = lit > 0.55 ? 4 : lit > 0.1 ? 3 : 2
  if (inCourse < 0.8) {
    // A shaded seam under each course, broken where the beds have weathered together.
    if (noise(x, course * 5, 4, 624) > 0.3) return riserStone[1]
    level -= 1
  } else if (inCourse > 1.8) level = min(4, level)
  else level -= 1
  // Vertical joints, a few per course.
  if (hash(x >> 1, course, 625) < 0.08 && x & 1) level = 1
  // The face darkens a little towards its shaded foot.
  if (fromBottom === 1) level = min(level, 2)
  return riserStone[max(0, min(4, level))]!
}

/**
 * Stone steps on exactly the shared stair crossing: alternating sunlit warm-stone treads and dark
 * 1px riser shadows, between lit and shaded cheek stones.
 */
function stairFaceColor(
  stair: IslandTerraceStair,
  u: number,
  depth: number,
  height: number,
  x: number,
) {
  const across = (u - stair.minU) / (stair.maxU - stair.minU)
  if (across < 0.1) return riserStone[3]
  if (across > 0.9) return riserStone[1]
  // Rows down from the face's top edge. The step edges run 2:1 along the riser, so each step
  // needs three rows (two of sunlit tread, one of riser shadow) or the bands merge into a checker.
  const row = max(0, floor(depth) - 1)
  if (row >= height - 1) return riserStone[0]
  const phase = row % 3
  if (phase === 2) return riserStone[1]
  if (phase === 0) return hash(x >> 2, row, 591) > 0.92 ? coastMoss.light : stairTread[0]
  return stairTread[1]
}

function seaColor(r: TerrainRaster, idx: number, x: number, y: number): Color | undefined {
  const depth = -r.S[idx]!
  if (depth > 2.7) return undefined
  const style = styleAt(r, idx, x, y)
  const ramp = shallowRamps[style]
  const along = alongAt(r, idx)
  const scale = style === "cove" ? 0.5 : style === "crag" ? 0.34 : 0.42
  // Past the ramp, two offing tones carry the shallows into the open sea, broken up by clumpy
  // noise rather than an ordered pattern.
  const offing = depth - scale * 4.6
  if (offing > 0) {
    const clump = noise(x, y * 2, 6, 566) * 0.7 + hash(x, y, 567) * 0.3
    const step = offing / max(0.2, 2.7 - scale * 4.6)
    if (clump < step * 1.25 - 0.25) return undefined
    return clump < step * 1.25 + 0.15 ? shallowOffing[1] : shallowOffing[0]
  }
  const level = min(4, floor(depth / scale + (bayerAt(x, y) - 0.5) * 0.9))
  if (depth < 1.3 && hash(x, y, 561) > 0.9985) return "#cfe8dc"
  if ((style === "crag" || style === "terrace") && depth > 0.5 && depth < 1.45) {
    // A few compact kelp beds, solid in the middle with a lit fringe.
    const patch = noise(x * 0.8 + y * 0.5, y * 1.4, 11, 562)
    if (patch > 0.79) return patch > 0.83 ? kelp[0] : kelp[1]
    if (patch > 0.77 && hash(x, y, 563) > 0.5) return kelp[2]
  }
  // Shore-parallel ripples over the sandy shallows, thinning out with depth.
  const phase = depth * (style === "cove" ? 7.5 : 5) + noise(along * 3, depth * 4, 3, 564) * 1.3
  const density = style === "cove" ? 0.25 + depth * 0.35 : 0.55
  if (depth < 1.5 && phase % 1 < 0.11 && hash(x >> 1, y, 565) > density)
    return style === "cove" ? shallowRipple.cove : shallowRipple.other
  return ramp[max(0, level)]!
}

function foamColor(
  r: TerrainRaster,
  idx: number,
  x: number,
  y: number,
  frame: 0 | 1,
): Color | undefined {
  const depth = -r.S[idx]!
  if (depth > 0.75) return undefined
  const style = styleAt(r, idx, x, y)
  const along = alongAt(r, idx)
  if (style === "crag") {
    // Gull Point: surging spray pockets where the swell finds a gully, calm dark water between.
    const surge = noise(along + frame * 0.45, 0, 1.4, 576)
    if (surge < 0.5) {
      if (depth < 0.05 && hash(x, y, 577 + frame) > 0.8) return foamTones.wash
      return undefined
    }
    const strength = (surge - 0.5) * 2
    const reach = 0.1 + strength * (frame ? 0.34 : 0.26)
    if (depth < 0.06) return hash(x, y, 578 + frame) > 0.25 ? foamTones.crest : foamTones.foam
    if (depth < reach && hash(x, y, 579 + frame) > 0.55 + depth * 1.2)
      return hash(x, y, 580) > 0.5 ? foamTones.foam : foamTones.wash
    return undefined
  }
  const breaking = style === "cove" ? 1.25 : 1
  const contact = (frame ? 0.075 : 0.12) * breaking
  if (depth < contact) return hash(x, y, 571 + frame) > 0.3 ? foamTones.crest : foamTones.foam
  if (depth < contact + 0.05 && hash(x, y, 573) > 0.5) return foamTones.wash
  // A broken breaker line that breathes outward between the two frames.
  const ring = (frame ? 0.4 : 0.28) * breaking
  const dash = hash(floor(along * 9 + frame * 2), 0, 574)
  if (abs(depth - ring) < 0.055 && dash > 0.32) return dash > 0.7 ? foamTones.foam : foamTones.wash
  if (style === "cove" && abs(depth - ring * 1.7) < 0.04 && dash > 0.55) return foamTones.breaker
  return undefined
}

export interface CroppedBitmap {
  bitmap: Bitmap
  x: number
  y: number
}

export function cropBitmap(source: Bitmap): CroppedBitmap {
  const { width, height, rgba } = source
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (rgba[(y * width + x) * 4 + 3]) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
  if (maxX < 0) return { bitmap: createBitmap(1, 1), x: 0, y: 0 }
  const out = createBitmap(maxX - minX + 1, maxY - minY + 1)
  for (let y = minY; y <= maxY; y++)
    out.rgba.set(
      rgba.subarray((y * width + minX) * 4, (y * width + maxX + 1) * 4),
      (y - minY) * out.width * 4,
    )
  return { bitmap: out, x: minX, y: minY }
}

export interface PaintedIsland {
  ground: Bitmap
  /** Two breathing frames of shoreline foam, drawn over the ground. */
  foam: [CroppedBitmap, CroppedBitmap]
}

const painted = new WeakMap<TileMap, PaintedIsland>()

/** The organic island ground and its foam frames. Cached per map. */
export function paintIsland(map: TileMap, frame: MapFrame): PaintedIsland {
  const cached = painted.get(map)
  if (cached) return cached
  const r = terrainRaster()
  const f = biomeFields()
  const surface = islandSurface(frame)
  const { width: W, height: Hh } = frame
  const ground = createBitmap(W, Hh)
  const foamA = createBitmap(W, Hh)
  const foamB = createBitmap(W, Hh)
  for (let y = 0; y < Hh; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x
      const idx = surface.owner[p]!
      if (idx < 0) continue
      const kind = surface.kind[p]!
      if (kind === SURFACE_SEA) {
        const color = seaColor(r, idx, x, y)
        if (color) put(ground, x, y, color)
        const a = foamColor(r, idx, x, y, 0)
        const b = foamColor(r, idx, x, y, 1)
        if (a) put(foamA, x, y, a)
        if (b) put(foamB, x, y, b)
        continue
      }
      if (kind === SURFACE_TOP) {
        // A crisp lit rim where the ground breaks over a cliff or riser.
        const below = p + W
        const lip =
          y + 1 < Hh &&
          surface.kind[below] === SURFACE_FACE &&
          r.H[surface.owner[below]!]! - surface.base[below]! > LOW_FACE
        put(ground, x, y, topColor(map, frame, r, f, idx, x, y, lip))
        continue
      }
      // Faces.
      const h = r.H[idx]!
      const foot = surface.base[p]!
      const depth = surface.depth[p]!
      const zone = r.zone[idx]!
      let color: Color
      if (foot <= SEA_LEVEL + 1 && h > foot) {
        color = coastFaceColor({
          height: h - foot,
          style: styleAt(r, idx, x, y),
          x,
          y,
          depth,
          fromBottom: surface.fromBottom[p]!,
          top: h,
          lit: lambert(r, idx),
          along: alongAt(r, idx),
          sea: true,
        })
      } else if (foot === POND_LIFT && h <= 0 && zone === CORE) {
        color = bankColor(map, r, idx, depth, x)
      } else {
        const stair = stairFaceAt(r, idx, foot)
        const u = sampleU(r, idx)
        if (stair) color = stairFaceColor(stair, u, depth, h - foot, x)
        else if (zone === MOSS && h - foot > 1)
          color = riserFaceColor(
            x,
            depth,
            surface.fromBottom[p]!,
            h - foot,
            h,
            riserLit(u, sampleV(r, idx)),
            u,
          )
        else if (h - foot <= LOW_FACE) color = depth < 1.8 ? "#bfae86" : "#a99d77"
        else
          color = coastFaceColor({
            height: h - foot,
            style: styleAt(r, idx, x, y),
            x,
            y,
            depth,
            fromBottom: surface.fromBottom[p]!,
            top: h,
            lit: lambert(r, idx),
            along: alongAt(r, idx),
            sea: false,
          })
      }
      put(ground, x, y, color)
    }
  // A soft shadow along the foot of every Mossback riser, so each terrace reads as a step.
  for (let y = 0; y < Hh - 2; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x
      if (surface.kind[p] !== SURFACE_FACE || surface.fromBottom[p] !== 0) continue
      const idx = surface.owner[p]!
      const foot = surface.base[p]!
      if (r.zone[idx] !== MOSS || foot < 0 || r.H[idx]! - foot < 4) continue
      if (stairFaceAt(r, idx, foot)) continue
      for (let k = 1; k <= 2; k++) {
        const q = p + k * W
        if (surface.kind[q] !== SURFACE_TOP) break
        const below = surface.owner[q]!
        if (r.zone[below] !== MOSS || r.ground[below] === Ground.Path) break
        if (k === 1) put(ground, x, y + k, mossRamp[0])
        else if (hash(x, y, 633) > 0.4) put(ground, x, y + k, mossRamp[1])
      }
    }
  // Back coasts face away from the viewer, so their shallows hide behind the rim. Give every
  // rim a thin band of teal shallows and a foam halo that breathes in and out.
  const backShallows = shallowRamps.terrace
  for (let x = 0; x < W; x++)
    for (let y = 1; y < Hh - 7; y++) {
      const p = y * W + x
      if (surface.kind[p] !== SURFACE_SEA) continue
      let k = 1
      while (k <= 6 && surface.kind[p + k * W] === SURFACE_SEA) k++
      if (k > 6) continue
      const landIdx = surface.owner[p + k * W]!
      if (landIdx < 0 || r.S[landIdx]! > 1.6) continue
      const own = surface.owner[p]!
      // Shallows only where the sea's own would be hidden or faded; foam pockets everywhere.
      const hidden = own < 0 || -r.S[own]! >= 1.5
      if (hidden && (k <= 4 || bayerAt(x, y) > (k - 4) / 3))
        put(ground, x, y, backShallows[min(4, 2 + (k >> 1))]!)
      if (!hidden && (isSet(foamA, x, y) || isSet(foamB, x, y))) continue
      // Broken foam pockets where the swell piles against the rim, calm water between.
      const pocket = noise(x, 0, 9, 593)
      const breathe = noise(x + 40, 0, 9, 594)
      if (k === 1) {
        const dash = hash(x >> 1, 0, 591)
        if (pocket > 0.45) put(foamA, x, y, dash > 0.3 ? foamTones.crest : foamTones.foam)
        else if (dash > 0.6) put(foamA, x, y, foamTones.wash)
        if (breathe > 0.4) put(foamB, x, y, dash > 0.35 ? foamTones.crest : foamTones.foam)
        else if (dash > 0.55) put(foamB, x, y, foamTones.wash)
      } else if (k === 2) {
        const dash = hash(x >> 1, 1, 592)
        if (pocket > 0.58 && dash > 0.25)
          put(foamA, x, y, dash > 0.7 ? foamTones.foam : foamTones.wash)
        if (breathe > 0.55 && dash > 0.3)
          put(foamB, x, y, dash > 0.75 ? foamTones.foam : foamTones.wash)
      } else if (k === 3) {
        const dash = hash(x, 2, 595)
        if (pocket > 0.7 && dash > 0.55) put(foamA, x, y, foamTones.wash)
        if (breathe > 0.7 && dash > 0.55) put(foamB, x, y, foamTones.wash)
      }
    }
  const result: PaintedIsland = { ground, foam: [cropBitmap(foamA), cropBitmap(foamB)] }
  painted.set(map, result)
  return result
}
