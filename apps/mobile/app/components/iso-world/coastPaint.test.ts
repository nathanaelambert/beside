import {
  EXPANSION_ZONES,
  Ground,
  ISLAND_TERRACE_STAIRS,
  islandCellKind,
  type ExpansionZoneId,
} from "@beside/api-client/garden"

import { MOORING, SEA_LIFT } from "./archipelagoProps"
import { rgb, type Bitmap } from "./bitmap"
import { coastFaceRamps, coastMoss, coastWetBand, stairTread, waterlineContact } from "./coastArt"
import {
  islandSurface,
  paintIsland,
  rasterFrontEdgeY,
  stairFaceAt,
  surfacePoint,
  SURFACE_FACE,
  SURFACE_SEA,
  SURFACE_TOP,
} from "./coastPaint"
import { groundPointAt, plantableTiles, plantingTap } from "./homeWorld"
import { biomeFields, fieldAt, ISLAND_TRAILS } from "./islandBiomes"
import { lawnAccess, lawnCellAt, lawnWalk } from "./lawnWalk"
import {
  beachRamp,
  duneRamp,
  ecotoneBridge,
  fernAccents,
  graniteTop,
  gravelTrail,
  heathAccents,
  heathRamp,
  lawnAccents,
  limestoneTop,
  meadowRamps,
  mossRamp,
  riserStone,
  rockCrack,
  sandstoneTop,
  sandTrail,
  wetSandRamp,
  woodlandAccents,
  woodlandRamp,
} from "./meadowArt"
import { HALF_W, isoToScreen } from "./projection"
import { homeFrame, homeIslandMap, RIM_OUTLIERS, rimTreeSpots } from "./scene"
import { RES, sampleU, sampleV, terrainRaster } from "./terrainRaster"
import { foamTones, kelp, shallowOffing, shallowRamps, shallowRipple } from "./waterArt"

const frame = homeFrame
const surface = islandSurface(frame)
const painted = paintIsland(homeIslandMap(), frame)
const r = terrainRaster()
const ALL_ZONES = EXPANSION_ZONES.map(({ id }) => id) as ExpansionZoneId[]

const hex = (bitmap: Bitmap, i: number) =>
  "#" +
  [bitmap.rgba[i]!, bitmap.rgba[i + 1]!, bitmap.rgba[i + 2]!]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("")

it("gives every visible pixel exactly one surface, with the core meadow on top", () => {
  for (let row = 0; row < 15; row++)
    for (let col = 0; col < 18; col++) {
      const tile = homeIslandMap().tiles.find((t) => t.col === col && t.row === row)!
      const p = isoToScreen(frame, col + 0.5, row + 0.5, tile.lift)
      const i = Math.floor(p.y) * surface.width + Math.floor(p.x)
      expect(surface.kind[i]).toBe(SURFACE_TOP)
      const point = surfacePoint(frame, p.x, p.y)!
      expect(Math.floor(point.u)).toBe(col)
      expect(Math.floor(point.v)).toBe(row)
    }
  // The boat's mooring is open water.
  const mooring = isoToScreen(frame, MOORING.u, MOORING.v, SEA_LIFT)
  expect(surface.kind[Math.floor(mooring.y) * surface.width + Math.floor(mooring.x)]).toBe(
    SURFACE_SEA,
  )
})

it("owns no pixel below the raster's front edge, so open water never streaks down the frame", () => {
  const maxU = r.minU + r.width / RES
  const maxV = r.minV + r.height / RES
  const [foamA, foamB] = painted.foam
  const foamAt = (layer: typeof foamA, x: number, y: number) => {
    const fx = x - layer.x
    const fy = y - layer.y
    if (fx < 0 || fy < 0 || fx >= layer.bitmap.width || fy >= layer.bitmap.height) return 0
    return layer.bitmap.rgba[(fy * layer.bitmap.width + fx) * 4 + 3]!
  }
  let below = 0
  for (let x = 0; x < surface.width; x++) {
    const d = (x + 0.5 - frame.originX) / HALF_W
    const sHi = Math.min(2 * maxU - d, 2 * maxV + d)
    const edge = Math.ceil(rasterFrontEdgeY(frame, sHi)) + 1
    for (let y = Math.max(0, edge); y < surface.height; y++) {
      below++
      const p = y * surface.width + x
      expect(surface.owner[p]).toBe(-1)
      expect(painted.ground.rgba[p * 4 + 3]).toBe(0)
      expect(foamAt(foamA, x, y)).toBe(0)
      expect(foamAt(foamB, x, y)).toBe(0)
    }
  }
  expect(below).toBeGreaterThan(1000)
})

it("resolves taps on a raised terrace to the terrace itself", () => {
  const top = isoToScreen(frame, 10.5, -4.5, 16)
  const point = surfacePoint(frame, top.x, top.y)!
  expect(point.lift).toBe(16)
  expect(point.surface).toBe("top")
  expect(Math.floor(point.u)).toBe(10)
  expect(Math.floor(point.v)).toBe(-5)
})

describe("taps on cliffs, risers and the sea", () => {
  const blocked = (x: number, y: number) => {
    expect(groundPointAt(frame, x, y).ground).toBe(false)
    expect(plantingTap(frame, x, y, [], ALL_ZONES).rejection).toBe("terrain")
  }

  it("never fall through a bare Mossback face to the terrace above it (529, 135)", () => {
    const p = 135 * surface.width + 529
    expect(surface.kind[p]).toBe(SURFACE_FACE)
    expect(surface.zone[p]).toBe(3)
    expect(surfacePoint(frame, 529, 135)!.surface).toBe("face")
    blocked(529, 135)
    const access = lawnAccess(homeIslandMap(), [], undefined, ALL_ZONES)
    expect(lawnWalk(access, frame, { x: 6 * 16 + 8, y: -2 * 16 + 8 }, { x: 529, y: 135 })).toBe(
      undefined,
    )
  })

  it("never plants from a stair face (592, 207), but still walks up the steps", () => {
    const point = groundPointAt(frame, 592, 207)
    expect(point.surface).toBe("stair")
    expect(point.ground).toBe(true)
    // The upper lawn behind the steps is plantable, so a snap would have accepted it.
    expect(plantableTiles([], ALL_ZONES).some((c) => c.col === 6 && c.row === -2)).toBe(true)
    expect(plantingTap(frame, 592, 207, [], ALL_ZONES).rejection).toBe("terrain")
    expect(lawnCellAt(frame, { x: 592, y: 207 })).toEqual({ col: 6, row: -2 })
  })

  it("neither walks nor plants from the pond's sunk bank face (540, 337)", () => {
    const point = groundPointAt(frame, 540, 337)
    expect(point.surface).toBe("face")
    expect(point.ground).toBe(false)
    expect(plantingTap(frame, 540, 337, [], ALL_ZONES).rejection).toBe("terrain")
    expect(lawnCellAt(frame, { x: 540, y: 337 })).toBeUndefined()
    // The flat lawn just above the bank still takes both.
    expect(groundPointAt(frame, 540, 334).surface).toBe("top")
    expect(lawnCellAt(frame, { x: 540, y: 334 })).toBeDefined()
  })

  it("only ever plants on a flat top", () => {
    for (let y = 0; y < surface.height; y += 3)
      for (let x = 0; x < surface.width; x += 3) {
        const point = groundPointAt(frame, x, y)
        if (point.surface === "top") continue
        expect(plantingTap(frame, x, y, [], ALL_ZONES).rejection).toBe("terrain")
        if (point.surface !== "stair") expect(lawnCellAt(frame, { x, y })).toBeUndefined()
      }
  })

  it("block every tall cliff or riser face and the open sea, but keep the stone steps", () => {
    const plantable = new Set(plantableTiles([], ALL_ZONES).map((c) => `${c.col}:${c.row}`))
    const access = lawnAccess(homeIslandMap(), [], undefined, ALL_ZONES)
    let faces = 0
    let stairs = 0
    let sea = 0
    for (let y = 0; y < surface.height; y += 2)
      for (let x = 0; x < surface.width; x += 2) {
        const p = y * surface.width + x
        const point = groundPointAt(frame, x, y)
        if (surface.kind[p] === SURFACE_SEA || surface.owner[p] < 0) {
          sea++
          expect(point.ground).toBe(false)
          continue
        }
        if (surface.kind[p] !== SURFACE_FACE) continue
        const idx = surface.owner[p]!
        const stair = stairFaceAt(r, idx, surface.base[p]!)
        const height = r.H[idx]! - surface.base[p]!
        if (stair) {
          stairs++
          // A step tap lands on the flight's upper cell, which is walkable once discovered.
          expect(point.ground).toBe(true)
          const cell = { col: Math.floor(point.u), row: Math.floor(point.v) }
          expect(cell.col).toBe(stair.minU)
          expect(access.walkable(cell)).toBe(true)
        } else if (height > 3) {
          faces++
          expect(point.ground).toBe(false)
          const cell = `${Math.floor(point.u)}:${Math.floor(point.v)}`
          // Even where the cliff top is plantable, the face itself never is.
          if (plantable.has(cell)) blocked(x, y)
        }
      }
    expect(faces).toBeGreaterThan(500)
    expect(stairs).toBeGreaterThan(10)
    expect(sea).toBeGreaterThan(10000)
  })
})

it("paints Mossback's stone steps exactly on the shared stair crossings", () => {
  // Sunlit treads, dark riser shadows, lit and shaded cheek stones.
  const stairColours = new Set<string>([
    ...stairTread,
    riserStone[0],
    riserStone[1],
    riserStone[3],
    coastMoss.light,
  ])
  const flights = new Set<number>()
  for (let p = 0; p < surface.kind.length; p++) {
    if (surface.kind[p] !== SURFACE_FACE) continue
    const idx = surface.owner[p]!
    const stair = stairFaceAt(r, idx, surface.base[p]!)
    const u = sampleU(r, idx)
    const color = hex(painted.ground, p * 4)
    if (stair) {
      flights.add(ISLAND_TERRACE_STAIRS.indexOf(stair))
      expect(u).toBeGreaterThanOrEqual(stair.minU)
      expect(u).toBeLessThan(stair.maxU)
      expect(stairColours.has(color)).toBe(true)
    } else if ((stairTread as readonly string[]).includes(color)) {
      throw new Error(`Stair tread painted off the shared stairs at u=${u}`)
    }
  }
  expect([...flights].sort()).toEqual([0, 1])
})

it("draws capped, stratified risers, sea cliffs with a waterline, and broken foam", () => {
  let risers = 0
  let cliffs = 0
  const contact = rgb(waterlineContact)
  // Risers: a sunlit moss / limestone cap over stratified limestone courses.
  const riserTones = new Set<string>([
    ...riserStone,
    ...Object.values(coastMoss),
    limestoneTop[2],
    limestoneTop[3],
  ])
  for (let p = 0; p < surface.kind.length; p++) {
    if (surface.kind[p] !== SURFACE_FACE) continue
    const idx = surface.owner[p]!
    const i = p * 4
    if (surface.base[p]! >= 0 && r.H[idx]! >= 8 && !stairFaceAt(r, idx, surface.base[p]!)) {
      risers++
      expect(riserTones.has(hex(painted.ground, i))).toBe(true)
    }
    if (surface.base[p]! <= -13 && surface.fromBottom[p] === 0 && r.zone[idx] !== 2) {
      cliffs++
      expect([
        painted.ground.rgba[i],
        painted.ground.rgba[i + 1],
        painted.ground.rgba[i + 2],
      ]).toEqual([...contact])
    }
  }
  expect(risers).toBeGreaterThan(200)
  expect(cliffs).toBeGreaterThan(400)
  // Two breathing frames, each only foam, and not identical.
  const [a, b] = painted.foam
  expect(a.bitmap.rgba).not.toEqual(b.bitmap.rgba)
  const foam = new Set<string>(Object.values(foamTones))
  for (const { bitmap } of painted.foam)
    for (let i = 0; i < bitmap.rgba.length; i += 4)
      if (bitmap.rgba[i + 3]) expect(foam.has(hex(bitmap, i))).toBe(true)
})

it("paints the expansions from exact palette colours only, so seams dither instead of blending", () => {
  const allowed = new Set<string>([
    ...meadowRamps.grass,
    ...Object.values(lawnAccents),
    ...woodlandRamp,
    ...Object.values(woodlandAccents),
    ...duneRamp,
    ...mossRamp,
    ...heathRamp,
    ...Object.values(heathAccents),
    ...Object.values(fernAccents),
    ...Object.values(ecotoneBridge).flat(),
    ...beachRamp,
    ...wetSandRamp,
    ...limestoneTop,
    ...graniteTop,
    ...sandstoneTop,
    ...Object.values(rockCrack),
    ...riserStone,
    ...sandTrail,
    ...gravelTrail,
    ...Object.values(coastFaceRamps).flat(),
    ...Object.values(coastWetBand).flat(),
    ...Object.values(coastMoss),
    ...stairTread,
    // Tide pools sunk into the cove's beach.
    ...shallowRamps.cove,
    shallowRipple.cove,
    waterlineContact,
    "#f6efe0",
    "#bfae86",
    "#a99d77",
  ])
  const sea = new Set<string>([
    ...Object.values(shallowRamps).flat(),
    ...Object.values(shallowRipple),
    ...shallowOffing,
    ...kelp,
    "#cfe8dc",
  ])
  let checked = 0
  for (let p = 0; p < surface.kind.length; p++) {
    const idx = surface.owner[p]!
    if (idx < 0 || !painted.ground.rgba[p * 4 + 3]) continue
    const color = hex(painted.ground, p * 4)
    if (surface.kind[p] === SURFACE_SEA) {
      if (r.S[idx]! > -1.5) expect(sea.has(color)).toBe(true)
      continue
    }
    if (r.zone[idx]! < 2 || r.ground[idx] === Ground.Path) continue
    checked++
    if (!allowed.has(color)) throw new Error(`Unexpected colour ${color} at pixel ${p}`)
  }
  expect(checked).toBeGreaterThan(20000)
})

it("dissolves the woodland ring into each expansion instead of stopping at the core's edge", () => {
  const woods = new Set<string>([...woodlandRamp, ...Object.values(woodlandAccents)])
  const counts = { woodsOutside: 0, biomeInside: 0 }
  const biome = new Set<string>([...duneRamp, ...mossRamp, ...heathRamp])
  for (let p = 0; p < surface.kind.length; p++) {
    if (surface.kind[p] !== SURFACE_TOP) continue
    const idx = surface.owner[p]!
    const u = sampleU(r, idx)
    const v = sampleV(r, idx)
    const color = hex(painted.ground, p * 4)
    const inCore = u >= 0 && v >= 0 && u < 18 && v < 15
    if (!inCore && r.zone[idx]! >= 2 && woods.has(color)) counts.woodsOutside++
    if (inCore && r.zone[idx] === 1 && biome.has(color)) counts.biomeInside++
  }
  expect(counts.woodsOutside).toBeGreaterThan(2000)
  expect(counts.biomeInside).toBeGreaterThan(500)
})

it("keeps every gameplay path exact while carrying each trail into its biome", () => {
  expect(ISLAND_TRAILS.map(({ zone }) => zone).sort()).toEqual([...ALL_ZONES].sort())
  // Every gate cell still reads as path ground, whatever the seams do around it.
  for (const { trailhead } of EXPANSION_ZONES)
    for (const { col, row } of trailhead.gateCells) expect(islandCellKind(col, row)).toBe("path")
})

it("keeps every rim tree trunk off plantable lawn, paths and walkable cells", () => {
  const plantable = new Set(plantableTiles([], ALL_ZONES).map((c) => `${c.col}:${c.row}`))
  const access = lawnAccess(homeIslandMap(), [], undefined, ALL_ZONES)
  const spots = rimTreeSpots(homeIslandMap(), 0, new Set(ALL_ZONES))
  expect(spots.length).toBeGreaterThan(30)
  expect(RIM_OUTLIERS.length).toBeGreaterThanOrEqual(3)
  expect(RIM_OUTLIERS.length).toBeLessThanOrEqual(5)
  for (const { u, v } of [...spots, ...RIM_OUTLIERS]) {
    const cell = { col: Math.floor(u), row: Math.floor(v) }
    expect(plantable.has(`${cell.col}:${cell.row}`)).toBe(false)
    expect(islandCellKind(cell.col, cell.row)).not.toBe("path")
    expect(access.walkable(cell)).toBe(false)
  }
})

it("shapes the sunlit lawn as an organic clearing that still holds every plantable cell", () => {
  const f = biomeFields()
  for (const { col, row } of plantableTiles([], ALL_ZONES))
    if (col >= 0 && row >= 0 && col < 18 && row < 15)
      expect(fieldAt(f, f.lawn, col + 0.5, row + 0.5)).toBeGreaterThan(0)
  // Scan in from each side of the core: the clearing's edge must wander, never run straight.
  const spread = (edges: number[]) => {
    const mean = edges.reduce((a, b) => a + b, 0) / edges.length
    return Math.sqrt(edges.reduce((a, b) => a + (b - mean) ** 2, 0) / edges.length)
  }
  const edge = (from: number, step: number, at: (t: number) => number) => {
    for (let t = from; Math.abs(t - from) < 8; t += step) if (at(t) > 0) return t
    return from + 8 * Math.sign(step)
  }
  const west: number[] = []
  const east: number[] = []
  for (let v = 2; v <= 12; v += 0.5) {
    west.push(edge(-2, 0.05, (u) => fieldAt(f, f.lawn, u, v)))
    east.push(edge(20, -0.05, (u) => fieldAt(f, f.lawn, u, v)))
  }
  const north: number[] = []
  const south: number[] = []
  for (let u = 2; u <= 15; u += 0.5) {
    north.push(edge(-2, 0.05, (v) => fieldAt(f, f.lawn, u, v)))
    south.push(edge(17, -0.05, (v) => fieldAt(f, f.lawn, u, v)))
  }
  for (const side of [west, east, north, south]) expect(spread(side)).toBeGreaterThan(0.25)
})
