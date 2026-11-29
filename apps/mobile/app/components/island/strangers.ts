// Islands met in the deep sea. The API can't list other people's islands yet, so for now
// these are generated: a whole island from a random seed.

import { generateTerrain, type Terrain } from "./terrain"

export interface Stranger {
  id: string
  terrain: Terrain
}

export const strangerIsland = (seed: number): Stranger => ({
  id: `stranger-${seed}`,
  terrain: generateTerrain(seed),
})

/** Seconds until the next island shows up on the horizon: anywhere from 1 to 15. */
export const nextSighting = (roll: number) => 1 + roll * 14
