// Where each sprite sits in the generated spritesheets (assets/isometric/albedo, normal,
// height, reflection): the pack's 115 tiles in an 11 x 11 grid of 32 px cells, then one row of
// 80 px tall extras below it (the lighthouse).

export const CELL = 32
const COLUMNS = 11
const EXTRAS_Y = COLUMNS * CELL

/** Sprite ids past the pack's tiles. */
export const LIGHTHOUSE_ON = 1000
export const LIGHTHOUSE_OFF = 1001

/** Sprites are anchored 8 px above their bottom edge: the footprint centre at ground level. */
export const BELOW_ANCHOR = 8

export function spriteSource(tile: number) {
  "worklet"
  if (tile >= 1000) return { x: (tile - 1000) * CELL, y: EXTRAS_Y, width: CELL, height: 80 }
  return {
    x: (tile % COLUMNS) * CELL,
    y: Math.floor(tile / COLUMNS) * CELL,
    width: CELL,
    height: CELL,
  }
}
