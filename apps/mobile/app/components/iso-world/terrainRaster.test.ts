import {
  ISLAND_MAX_COL,
  ISLAND_MAX_ROW,
  ISLAND_MIN_COL,
  ISLAND_MIN_ROW,
  islandCellKind,
  islandCoastLength,
  islandHeightAt,
  islandSignedDistance,
  islandZoneAt,
} from "@beside/api-client/garden"

import { JETTY, MOORING } from "./archipelagoProps"
import {
  COAST_STYLES,
  coastStyleAt,
  POND_LIFT,
  RASTER_PAD,
  RES,
  rasterSignedDistance,
  rasterZone,
  sampleIndex,
  SEA_LEVEL,
  terrainRaster,
} from "./terrainRaster"
import { islandTileMap, tileAt } from "./tilemap"

const r = terrainRaster()

/** A deterministic scatter of points across the whole raster. */
function points(count: number) {
  const out: { u: number; v: number }[] = []
  for (let i = 0; i < count; i++) {
    const a = (i * 0.618034) % 1
    const b = (i * 0.414214 + 0.17) % 1
    out.push({
      u: ISLAND_MIN_COL + a * (ISLAND_MAX_COL - ISLAND_MIN_COL + 1),
      v: ISLAND_MIN_ROW + b * (ISLAND_MAX_ROW - ISLAND_MIN_ROW + 1),
    })
  }
  return out
}

it("covers the signed 36 × 26 tile bounds, padded with open sea, at one sample per meadow pixel", () => {
  expect(RASTER_PAD).toBe(3)
  expect(r.minU).toBe(-10 - RASTER_PAD)
  expect(r.minV).toBe(-7 - RASTER_PAD)
  expect(r.width).toBe((36 + 2 * RASTER_PAD) * RES)
  expect(r.height).toBe((26 + 2 * RASTER_PAD) * RES)
  expect(sampleIndex(r, -13, -10)).toBe(0)
  expect(sampleIndex(r, 26 + RASTER_PAD, 0)).toBe(-1)
})

it("ends in open sea on every side, so the shallows fade out before the raster does", () => {
  for (let i = 0; i < r.width; i++)
    for (const j of [0, r.height - 1]) expect(r.S[j * r.width + i]).toBeLessThanOrEqual(-2.7)
  for (let j = 0; j < r.height; j++)
    for (const i of [0, r.width - 1]) expect(r.S[j * r.width + i]).toBeLessThanOrEqual(-2.7)
})

it("samples the shared signed distance exactly at the shore and closely inland", () => {
  for (const { u, v } of points(600)) {
    // Compare at the sample centre the raster actually stores.
    const index = sampleIndex(r, u, v)
    const cu = r.minU + ((index % r.width) + 0.5) / RES
    const cv = r.minV + (Math.floor(index / r.width) + 0.5) / RES
    const exact = islandSignedDistance(cu, cv)
    const tolerance = Math.abs(exact) < 1.2 ? 0.03 : 0.08
    expect(Math.abs(r.S[index]! - exact)).toBeLessThan(tolerance)
  }
})

it("agrees with the shared zones and heights, including the tapered beach-to-cliff coasts", () => {
  let checked = 0
  let agreed = 0
  for (const { u, v } of points(900)) {
    const index = sampleIndex(r, u, v)
    const cu = r.minU + ((index % r.width) + 0.5) / RES
    const cv = r.minV + (Math.floor(index / r.width) + 0.5) / RES
    if (Math.abs(islandSignedDistance(cu, cv)) < 0.05) continue
    checked++
    if (rasterZone(r, cu, cv) === islandZoneAt(cu, cv)) agreed++
    if (r.S[index]! > 0 && r.H[index] !== POND_LIFT)
      expect(Math.abs(r.H[index]! - islandHeightAt(cu, cv))).toBeLessThan(0.1)
  }
  expect(agreed / checked).toBeGreaterThan(0.995)
})

it("follows the shared heights across the NW and SW beach-to-cliff tapers", () => {
  let checked = 0
  for (let u = -9; u < 1; u += 0.37)
    for (let v = -4; v < 15; v += 0.29) {
      const index = sampleIndex(r, u, v)
      const cu = r.minU + ((index % r.width) + 0.5) / RES
      const cv = r.minV + (Math.floor(index / r.width) + 0.5) / RES
      if (islandSignedDistance(cu, cv) < 0.05 || r.H[index] === POND_LIFT) continue
      checked++
      expect(Math.abs(r.H[index]! - islandHeightAt(cu, cv))).toBeLessThan(0.1)
    }
  expect(checked).toBeGreaterThan(500)
})

it("raises Mossback's two terraces, dips the cove beach and sinks the meadow pond", () => {
  expect(r.H[sampleIndex(r, 10, -4.6)]).toBe(16)
  expect(r.H[sampleIndex(r, 10, -2.5)]).toBe(8)
  expect(r.H[sampleIndex(r, 10, -0.5)]).toBe(0)
  // The cove slopes down to the water within a tile of the shore.
  const beach = sampleIndex(r, -7.6, 9)
  expect(r.S[beach]).toBeLessThan(1.2)
  expect(r.H[beach]).toBeLessThan(0)
  const pond = islandTileMap().tiles.find((tile) => tile.kind === "water")!
  expect(r.H[sampleIndex(r, pond.col + 0.5, pond.row + 0.5)]).toBe(POND_LIFT)
  // Open water everywhere off the coast, and a coarse ceiling per tile for raycasting.
  expect(r.H[sampleIndex(r, -9.5, -6.5)]).toBe(SEA_LEVEL)
  expect(Math.max(...r.Lmax)).toBe(16)
  expect(Math.min(...r.Lmax)).toBe(SEA_LEVEL)
})

it("keeps the jetty on the harbor shore and its mooring in open water", () => {
  expect(Math.abs(rasterSignedDistance(r, JETTY.u, JETTY.v))).toBeLessThan(0.3)
  expect(rasterSignedDistance(r, MOORING.u, MOORING.v)).toBeLessThan(-1)
})

it("assigns every coastline one of five regional styles, blending at each boundary", () => {
  const seen = new Set<string>()
  for (let along = 0; along < islandCoastLength; along += 0.25) {
    const style = coastStyleAt(along)
    seen.add(COAST_STYLES[style.a]!)
    expect(style.mix).toBeGreaterThanOrEqual(0)
    expect(style.mix).toBeLessThanOrEqual(1)
  }
  expect([...seen].sort()).toEqual([...COAST_STYLES].sort())
  expect(COAST_STYLES[coastStyleAt(4).a]).toBe("cove")
  expect(COAST_STYLES[coastStyleAt(15).a]).toBe("harbor")
  expect(COAST_STYLES[coastStyleAt(26).a]).toBe("sandstone")
  expect(COAST_STYLES[coastStyleAt(40).a]).toBe("crag")
  expect(COAST_STYLES[coastStyleAt(66).a]).toBe("terrace")
})

it("gives the island map the shared cell census, with woodland flat and terraces raised", () => {
  const map = islandTileMap()
  expect([map.minCol, map.minRow, map.cols, map.rows]).toEqual([-10, -7, 36, 26])
  for (let row = ISLAND_MIN_ROW; row <= ISLAND_MAX_ROW; row++)
    for (let col = ISLAND_MIN_COL; col <= ISLAND_MAX_COL; col++) {
      const kind = islandCellKind(col, row)
      expect(tileAt(map, col, row)?.kind).toBe(kind === "void" ? undefined : kind)
    }
  expect(map.tiles.filter((tile) => tile.kind === "forest").every((tile) => tile.lift === 0)).toBe(
    true,
  )
  expect(tileAt(map, 10, -5)?.lift).toBe(16)
  expect(tileAt(map, 10, -3)?.lift).toBe(8)
})
