// The sea around the islands: where its surface rests, the swell that moves it, the waves that
// roll in and crash on the cliffs, and the maps the lighting shader reads to know where land is.
//
// Everything is in grid cells (u, v) and art pixels of height, like the rest of the world. The
// shader (tiles/litShader.ts) evaluates the same swell, from the same numbers below, so a boat
// bobbing here rides exactly the water drawn there.

import { cellKey, parseKey } from "./terrain"
import type { WorldIsland } from "./world"

/** Resting height of the water, in px: half a block down the island's second layer. */
export const SEA_LEVEL = -4
export const MAX_WAVES = 3
const TAU = Math.PI * 2

/** One train of the resting swell: a sine wave across the grid. */
export interface SwellTrain {
  /** Unit direction it travels, in cells. */
  dir: [number, number]
  /** Wavelength in cells. */
  length: number
  /** Radians per second. */
  speed: number
  /** Height in px. */
  amp: number
  phase: number
}

export const SWELL: readonly SwellTrain[] = [
  { dir: [0.8, 0.6], length: 6.5, speed: 0.9, amp: 0.9, phase: 0 },
  { dir: [-0.5, 0.866], length: 3.7, speed: 1.3, amp: 0.6, phase: 1.7 },
  { dir: [0.966, -0.259], length: 2.3, speed: 1.9, amp: 0.35, phase: 4.1 },
  { dir: [-0.894, -0.447], length: 1.6, speed: 2.4, amp: 0.22, phase: 2.6 },
]

/** Two trains multiplied together: the choppy criss-cross where swells meet. */
export const CHOP = {
  a: { dir: [0.6, 0.8] as [number, number], length: 2.9, speed: 1.6 },
  b: { dir: [-0.8, 0.6] as [number, number], length: 3.3, speed: -1.1 },
  amp: 0.5,
}

/** The swell is taller out in the deep sea. */
export const swellScale = (deep: number) => {
  "worklet"
  return 1 + 0.8 * deep
}

/** Height of the resting swell at a grid point, in px above SEA_LEVEL. */
export function swellHeight(u: number, v: number, time: number, deep = 0) {
  "worklet"
  const m = swellScale(deep)
  let h = 0
  for (const t of SWELL)
    h +=
      t.amp *
      m *
      Math.sin(((u * t.dir[0] + v * t.dir[1]) * TAU) / t.length - t.speed * time + t.phase)
  const a = ((u * CHOP.a.dir[0] + v * CHOP.a.dir[1]) * TAU) / CHOP.a.length - CHOP.a.speed * time
  const b = ((u * CHOP.b.dir[0] + v * CHOP.b.dir[1]) * TAU) / CHOP.b.length - CHOP.b.speed * time
  return h + CHOP.amp * m * Math.sin(a) * Math.sin(b)
}

// --- Travelling waves -----------------------------------------------------------------------

/**
 * A wave rolling in as a straight segment of crest: it travels along `dir` at a constant speed,
 * its crest at distance `s0 + speed * (time - t0)` along that direction, growing to `amp` px.
 * Across its direction it spans `mid - half` to `mid + half` cells (measured along
 * (-dir.v, dir.u)), tapering at both ends. Whatever part of it runs into land or into another
 * wave is gone, in foam; the rest rolls on.
 */
export interface Wave {
  dir: [number, number]
  s0: number
  t0: number
  /** Cells per second. */
  speed: number
  amp: number
  /** The middle of the segment, across its direction. */
  mid: number
  /** Half the length of the crest, in cells. */
  half: number
  /** Past the view once the crest is beyond this distance. */
  end: number
}

/** Where the crest is, along its direction, at a time. */
export const crestAt = (wave: Wave, time: number) => wave.s0 + wave.speed * (time - wave.t0)

/** Seconds the foam of a crash lasts. */
export const FOAM_SECONDS = 3

/**
 * The shader's wave uniforms, per slot: (dir.u, dir.v, s0, t0), (speed, amp, alive, 0) and
 * (mid, half, 0, 0).
 */
export function waveUniforms(slots: readonly (Wave | undefined)[]) {
  const waveA: number[] = []
  const waveB: number[] = []
  const waveC: number[] = []
  for (let i = 0; i < MAX_WAVES; i++) {
    const w = slots[i]
    waveA.push(w?.dir[0] ?? 1, w?.dir[1] ?? 0, w?.s0 ?? 0, w?.t0 ?? 0)
    waveB.push(w?.speed ?? 1, w?.amp ?? 0, w ? 1 : 0, 0)
    waveC.push(w?.mid ?? 0, w?.half ?? 0, 0, 0)
  }
  return { waveA, waveB, waveC }
}

/** How far the view reaches from its centre along a direction in cells. */
function viewReach(dir: readonly [number, number], reach: { across: number; down: number }) {
  // Screen right is (1, -1)/√2 in cells, screen down (1, 1)/√2.
  return (
    (Math.abs(dir[0] - dir[1]) / Math.SQRT2) * reach.across +
    (Math.abs(dir[0] + dir[1]) / Math.SQRT2) * reach.down
  )
}

/**
 * A new wave just off screen, heading across the view. `centre` is the grid point the camera
 * looks at; `reach` how far the view extends from it (cells, along screen right and screen
 * down). `roll` gives random numbers in 0…1.
 */
export function spawnWave(
  centre: { u: number; v: number },
  time: number,
  roll: () => number,
  reach = { across: 7, down: 18 },
): Wave {
  const angle = roll() * TAU
  const dir: [number, number] = [Math.cos(angle), Math.sin(angle)]
  const side: [number, number] = [-dir[1], dir[0]]
  const along = viewReach(dir, reach)
  const wide = viewReach(side, reach)
  const here = centre.u * dir[0] + centre.v * dir[1]
  const across = centre.u * side[0] + centre.v * side[1]
  return {
    dir,
    s0: here - along - 3,
    t0: time,
    speed: 1.4 + 0.5 * roll(),
    amp: 3.5 + 2.5 * roll(),
    // Somewhere across the view, so it's seen and often meets the island.
    mid: across + (roll() * 2 - 1) * wide * 0.6,
    half: 2.5 + 5 * roll(),
    end: here + along + 4,
  }
}

/**
 * Has every part of a wave run its course: crashed into land long enough ago for the foam to
 * settle, or rolled out of view? Then its slot can take a new wave.
 */
export function waveSettled(wave: Wave, field: SeaField, time: number) {
  const crest = crestAt(wave, time)
  const side = [-wave.dir[1], wave.dir[0]] as const
  for (let l = wave.mid - wave.half; l <= wave.mid + wave.half + 1e-6; l += 0.5) {
    let settled = crest > wave.end
    // March along this part's path up to the crest: did it run into land?
    for (let s = wave.s0; s <= Math.min(crest, wave.end); s += 0.5) {
      const u = wave.dir[0] * s + side[0] * l
      const v = wave.dir[1] * s + side[1] * l
      const c = Math.floor(u) - field.c0
      const r = Math.floor(v) - field.r0
      if (c < 0 || r < 0 || c >= field.cols || r >= field.rows) continue
      if (field.land[r * field.cols + c]) {
        settled = time > wave.t0 + (s - wave.s0) / wave.speed + FOAM_SECONDS
        break
      }
    }
    if (!settled) return false
  }
  return true
}

// --- What the shader knows about land --------------------------------------------------------

/** Land and distance to land on a grid around the islands, one value per cell. */
export interface SeaField {
  c0: number
  r0: number
  cols: number
  rows: number
  /** 1 where there is land. */
  land: Uint8Array
  /** Steps to the nearest land (0 on land), capped at FIELD_REACH. */
  distance: Uint8Array
  /** 1 within COAST_REACH steps of the coastline, on either side. */
  coast: Uint8Array
}

/** How far around a coastline crashes can throw spray, in cells. */
export const COAST_REACH = 3

export const FIELD_REACH = 16

export function seaField(islands: readonly WorldIsland[], margin = 18): SeaField {
  let minC = Infinity
  let minR = Infinity
  let maxC = -Infinity
  let maxR = -Infinity
  const landKeys = new Set<string>()
  for (const island of islands)
    for (const [key, column] of Object.entries(island.terrain.columns)) {
      if (column.height <= 0) continue
      const { c, r } = parseKey(key)
      const gc = c + island.offset.c
      const gr = r + island.offset.r
      landKeys.add(cellKey(gc, gr))
      minC = Math.min(minC, gc)
      minR = Math.min(minR, gr)
      maxC = Math.max(maxC, gc)
      maxR = Math.max(maxR, gr)
    }
  if (!landKeys.size)
    return {
      c0: 0,
      r0: 0,
      cols: 1,
      rows: 1,
      land: new Uint8Array(1),
      distance: new Uint8Array([FIELD_REACH]),
      coast: new Uint8Array(1),
    }
  const c0 = minC - margin
  const r0 = minR - margin
  const cols = maxC - minC + 1 + margin * 2
  const rows = maxR - minR + 1 + margin * 2
  const land = new Uint8Array(cols * rows)
  const distance = new Uint8Array(cols * rows).fill(FIELD_REACH)
  const queue: number[] = []
  for (const key of landKeys) {
    const { c, r } = parseKey(key)
    const index = (r - r0) * cols + (c - c0)
    land[index] = 1
    distance[index] = 0
    queue.push(index)
  }
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i]!
    const c = index % cols
    const r = Math.floor(index / cols)
    const d = distance[index]! + 1
    if (d > FIELD_REACH) continue
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nc = c + dc
      const nr = r + dr
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue
      const next = nr * cols + nc
      if (distance[next]! > d) {
        distance[next] = d
        queue.push(next)
      }
    }
  }
  // The coastline (cells with the other of land and sea beside them), and a few cells around it.
  const coast = new Uint8Array(cols * rows)
  const steps = new Int16Array(cols * rows).fill(-1)
  const ring: number[] = []
  const sides = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const
  for (let index = 0; index < cols * rows; index++) {
    const c = index % cols
    const r = Math.floor(index / cols)
    const shore = sides.some(([dc, dr]) => {
      const nc = c + dc
      const nr = r + dr
      return nc >= 0 && nr >= 0 && nc < cols && nr < rows && land[nr * cols + nc] !== land[index]
    })
    if (shore) {
      steps[index] = 0
      ring.push(index)
    }
  }
  for (let i = 0; i < ring.length; i++) {
    const index = ring[i]!
    coast[index] = 1
    if (steps[index]! >= COAST_REACH) continue
    const c = index % cols
    const r = Math.floor(index / cols)
    for (const [dc, dr] of sides) {
      const nc = c + dc
      const nr = r + dr
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue
      const next = nr * cols + nc
      if (steps[next] !== -1) continue
      steps[next] = steps[index]! + 1
      ring.push(next)
    }
  }
  return { c0, r0, cols, rows, land, distance, coast }
}

/**
 * RGBA pixels for the shader: R = land, G = nearness to land (1 on land, 0 far), B = near a
 * coastline, opaque.
 */
export function fieldPixels(field: SeaField) {
  const rgba = new Uint8Array(field.cols * field.rows * 4)
  for (let i = 0; i < field.cols * field.rows; i++) {
    rgba[i * 4] = field.land[i] ? 255 : 0
    rgba[i * 4 + 1] = Math.round(255 * (1 - field.distance[i]! / FIELD_REACH))
    rgba[i * 4 + 2] = field.coast[i] ? 255 : 0
    rgba[i * 4 + 3] = 255
  }
  return rgba
}

/**
 * How sheltered each cell is from each wave (R, G, B for wave slots 0, 1, 2): 1 anywhere land
 * stands between it and where the wave comes from. An island takes the whole of a wave: the
 * part that hits it is gone, and nothing comes out the other side.
 */
export function shelterPixels(field: SeaField, slots: readonly (Wave | undefined)[]) {
  const rgba = new Uint8Array(field.cols * field.rows * 4)
  const isLand = (c: number, r: number) =>
    c >= 0 && r >= 0 && c < field.cols && r < field.rows && field.land[r * field.cols + c] === 1
  for (let r = 0; r < field.rows; r++)
    for (let c = 0; c < field.cols; c++) {
      const index = r * field.cols + c
      rgba[index * 4 + 3] = 255
      if (field.land[index]) continue
      for (let slot = 0; slot < MAX_WAVES; slot++) {
        const wave = slots[slot]
        if (!wave) continue
        // Look back upstream for land, all the way out of the map.
        for (let t = 0.75; ; t += 0.5) {
          const bc = Math.floor(c + 0.5 - wave.dir[0] * t)
          const br = Math.floor(r + 0.5 - wave.dir[1] * t)
          if (bc < 0 || br < 0 || bc >= field.cols || br >= field.rows) break
          if (isLand(bc, br)) {
            rgba[index * 4 + slot] = 255
            break
          }
        }
      }
    }
  return rgba
}
