// Islands met in the deep sea. The API can't list other people's islands yet, so for now
// these are generated: the same starter island, grown by a few activity cells.

import { cellKey, growthCells, starterShape, type IslandShape } from "./islandLayout"

/** Small deterministic PRNG so the same seed always grows the same island. */
export function random(seed: number) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let x = Math.imul(t ^ (t >>> 15), 1 | t)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export interface Stranger {
  id: string
  shape: IslandShape
  /** Port size, which shows how many people live there. */
  portLevel: number
}

export function strangerIsland(seed: number): Stranger {
  const next = random(seed)
  const shape = starterShape()
  const growth = 2 + Math.floor(next() * 10)
  for (let i = 0; i < growth; i++) {
    const cells = growthCells(shape)
    if (!cells.length) break
    const cell = cells[Math.floor(next() * cells.length)]!
    shape.set(cellKey(cell.c, cell.r), "activity")
  }
  return { id: `stranger-${seed}`, shape, portLevel: 1 + Math.floor(next() * 4) }
}

/** Seconds until the next island shows up on the horizon: anywhere from 1 to 15. */
export const nextSighting = (roll: number) => 1 + roll * 14
