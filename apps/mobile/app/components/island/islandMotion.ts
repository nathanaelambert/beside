// Walking on islands and sailing between them. Pure worklets: they run on the UI thread every
// frame and in tests. Positions are global sea cells (u along the iso u axis, v along v).

import { HALF_H, HALF_W } from "../iso-world/projection"

/** Cell flags in a SeaGrid. */
export const WALK = 1
export const SAIL = 2
/** Sheltered harbour water: boats float higher, and letting go here docks. */
export const HARBOUR = 4

export interface SeaGrid {
  /** Global cell of grid column/row 0. */
  c0: number
  r0: number
  cols: number
  rows: number
  /** Flags per cell, row-major. Outside the grid is open sea. */
  cells: number[]
}

export interface Position {
  u: number
  v: number
}

export type Mode = "walk" | "sail"

/** Screen speed in art pixels per second, the same in every direction. */
export const WALK_SPEED = 56
export const SAIL_SPEED = 84
/** Half the footprint, in tiles, so feet and hulls never hang over what they can't cross. */
export const FOOT = 0.14
export const HULL = 0.28

export function cellFlags(grid: SeaGrid, u: number, v: number) {
  "worklet"
  const col = Math.floor(u) - grid.c0
  const row = Math.floor(v) - grid.r0
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return SAIL
  return grid.cells[row * grid.cols + col]!
}

export function canStand(grid: SeaGrid, u: number, v: number, mode: Mode = "walk") {
  "worklet"
  const mask = mode === "walk" ? WALK : SAIL
  const r = mode === "walk" ? FOOT : HULL
  return (
    (cellFlags(grid, u - r, v - r) & mask) !== 0 &&
    (cellFlags(grid, u + r, v - r) & mask) !== 0 &&
    (cellFlags(grid, u - r, v + r) & mask) !== 0 &&
    (cellFlags(grid, u + r, v + r) & mask) !== 0
  )
}

/**
 * Screen direction (joystick, y down) to a tile-space step of `distance` art pixels. Up on the
 * stick is up on the screen, so the iso axes never feel rotated.
 */
export function screenStep(x: number, y: number, distance: number): Position {
  "worklet"
  const sx = x * distance
  const sy = y * distance
  return { u: (sx / HALF_W + sy / HALF_H) / 2, v: (sy / HALF_H - sx / HALF_W) / 2 }
}

/** One frame of movement: slide along walls and shores instead of stopping dead. */
export function move(
  grid: SeaGrid,
  from: Position,
  x: number,
  y: number,
  seconds: number,
  mode: Mode = "walk",
) {
  "worklet"
  const speed = mode === "walk" ? WALK_SPEED : SAIL_SPEED
  const { u: du, v: dv } = screenStep(x, y, speed * seconds)
  let u = from.u
  let v = from.v
  if (canStand(grid, u + du, v + dv, mode)) return { u: u + du, v: v + dv }
  if (canStand(grid, u + du, v, mode)) u += du
  if (canStand(grid, u, v + dv, mode)) v += dv
  return { u, v }
}

/** Joystick vector from a drag, clamped to the ring, with a small dead zone. */
export function stickVector(dx: number, dy: number, radius: number) {
  "worklet"
  const length = Math.hypot(dx, dy)
  if (length < radius * 0.18) return { x: 0, y: 0, knobX: dx, knobY: dy }
  const scale = Math.min(1, radius / length)
  return {
    x: (dx * scale) / radius,
    y: (dy * scale) / radius,
    knobX: dx * scale,
    knobY: dy * scale,
  }
}
