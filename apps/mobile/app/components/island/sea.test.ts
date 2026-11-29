import {
  crestAt,
  FIELD_REACH,
  FOAM_SECONDS,
  MAX_WAVES,
  seaField,
  shelterPixels,
  spawnWave,
  swellHeight,
  waveSettled,
  waveUniforms,
  type Wave,
} from "./sea"
import { cellKey, type Terrain } from "./terrain"
import type { WorldIsland } from "./world"

/** A 4 x 4 block of land at cells 10…13, with the sea all around. */
function block(): WorldIsland {
  const columns: Terrain["columns"] = {}
  for (let c = 10; c < 14; c++)
    for (let r = 10; r < 14; r++) columns[cellKey(c, r)] = { tile: 0, height: 1 }
  return {
    id: "block",
    kind: "mine",
    terrain: { columns, items: {}, port: { c: 13, r: 13 }, lighthouse: { c: 10, r: 10 } },
    offset: { c: 0, r: 0 },
    light: true,
  }
}

/** A wave heading along +u, its crest reaching u = 0 at t = 0, spanning v = 10.1…13.9. */
const eastward: Wave = {
  dir: [1, 0],
  s0: -4,
  t0: -4,
  speed: 1,
  amp: 4,
  mid: 12,
  half: 1.9,
  end: 30,
}

describe("the sea", () => {
  it("swells gently around its resting level", () => {
    for (let t = 0; t < 10; t += 0.7) expect(Math.abs(swellHeight(3.2, -1.7, t))).toBeLessThan(3.5)
    // Taller in the deep sea.
    const calm = Math.max(...[0, 1, 2, 3].map((t) => Math.abs(swellHeight(0.4, 0.9, t))))
    const deep = Math.max(...[0, 1, 2, 3].map((t) => Math.abs(swellHeight(0.4, 0.9, t, 1))))
    expect(deep).toBeGreaterThan(calm)
  })

  it("knows how far every sea cell is from land", () => {
    const field = seaField([block()])
    const at = (c: number, r: number) => (r - field.r0) * field.cols + (c - field.c0)
    expect(field.land[at(11, 11)]).toBe(1)
    expect(field.distance[at(11, 11)]).toBe(0)
    expect(field.distance[at(14, 11)]).toBe(1)
    expect(field.distance[at(16, 11)]).toBe(3)
    expect(field.distance[at(field.c0, field.r0)]).toBe(FIELD_REACH)
  })
})

describe("travelling waves", () => {
  it("roll in as straight segments at a constant speed", () => {
    expect(crestAt(eastward, 0)).toBe(0)
    expect(crestAt(eastward, 3)).toBe(3)
  })

  it("pack into the shader's three uniform arrays", () => {
    const { waveA, waveB, waveC } = waveUniforms([eastward])
    expect(waveA).toHaveLength(MAX_WAVES * 4)
    expect(waveA.slice(0, 4)).toEqual([1, 0, -4, -4])
    expect(waveB.slice(0, 4)).toEqual([1, 4, 1, 0])
    expect(waveC.slice(0, 4)).toEqual([12, 1.9, 0, 0])
    // Empty slots are switched off.
    expect(waveB[4 + 2]).toBe(0)
  })

  it("start out of view and cross it", () => {
    const rolls = [0.13, 0.5, 0.8, 0.4, 0.66]
    let i = 0
    const wave = spawnWave({ u: 5, v: 5 }, 2, () => rolls[i++ % rolls.length]!)
    const here = 5 * wave.dir[0] + 5 * wave.dir[1]
    expect(wave.s0).toBeLessThan(here)
    expect(wave.end).toBeGreaterThan(here)
    expect(wave.t0).toBe(2)
    expect(wave.half).toBeGreaterThan(2)
    expect(Math.hypot(...wave.dir)).toBeCloseTo(1)
  })

  it("can't come out behind an island: land takes all of it", () => {
    const field = seaField([block()])
    const shelter = shelterPixels(field, [eastward])
    const at = (c: number, r: number) => ((r - field.r0) * field.cols + (c - field.c0)) * 4
    // Behind the block (east of it), any distance away: fully sheltered.
    expect(shelter[at(14, 11)]).toBe(255)
    expect(shelter[at(25, 12)]).toBe(255)
    // In front of it, or beside its path: open water.
    expect(shelter[at(8, 11)]).toBe(0)
    expect(shelter[at(20, 16)]).toBe(0)
    // The other slots are empty.
    expect(shelter[at(14, 11) + 1]).toBe(0)
  })

  it("free their slot once every part has crashed and its foam settled", () => {
    const field = seaField([block()])
    // The whole segment runs into the block at u = 10, ten seconds after t = 0.
    expect(waveSettled(eastward, field, 9)).toBe(false)
    expect(waveSettled(eastward, field, 10 + FOAM_SECONDS - 0.5)).toBe(false)
    expect(waveSettled(eastward, field, 10 + FOAM_SECONDS + 0.5)).toBe(true)
    // A wave that misses the island lasts until it's out of view.
    const missing = { ...eastward, mid: 20 }
    expect(waveSettled(missing, field, 20)).toBe(false)
    expect(waveSettled(missing, field, 31)).toBe(true)
  })
})
