import {
  canStand,
  HARBOUR,
  move,
  SAIL,
  screenStep,
  stickVector,
  WALK,
  type SeaGrid,
} from "./islandMotion"

// 3 × 2 at the origin: land on top, then harbour water in the middle with land around it.
const grid: SeaGrid = {
  c0: 0,
  r0: 0,
  cols: 3,
  rows: 2,
  cells: [WALK, WALK, WALK, WALK, SAIL | HARBOUR, WALK],
}

describe("walking", () => {
  it("only stands where the whole footprint is on walkable tiles", () => {
    expect(canStand(grid, 1.5, 0.5)).toBe(true)
    expect(canStand(grid, 1.5, 1.5)).toBe(false)
    // Half off the island's edge, into open sea.
    expect(canStand(grid, 0.05, 0.5)).toBe(false)
  })

  it("moves straight up the screen when the stick is pushed up", () => {
    const step = screenStep(0, -1, 16)
    expect(step.u).toBeCloseTo(-1)
    expect(step.v).toBeCloseTo(-1)
    const right = screenStep(1, 0, 32)
    expect(right.u).toBeCloseTo(1)
    expect(right.v).toBeCloseTo(-1)
  })

  it("slides along a wall instead of stopping", () => {
    const next = move(grid, { u: 0.5, v: 0.5 }, -0.7, 0.7, 0.5)
    expect(canStand(grid, next.u, next.v)).toBe(true)
    expect(next).not.toEqual({ u: 0.5, v: 0.5 })
  })

  it("never leaves walkable ground", () => {
    let at = { u: 1.5, v: 0.5 }
    for (let i = 0; i < 200; i++) {
      at = move(grid, at, Math.cos(i), Math.sin(i * 1.7), 1 / 30)
      expect(canStand(grid, at.u, at.v)).toBe(true)
    }
  })
})

describe("sailing", () => {
  it("floats on open sea outside the grid and never on land", () => {
    expect(canStand(grid, -3, -3, "sail")).toBe(true)
    expect(canStand(grid, 1.5, 0.5, "sail")).toBe(false)
  })

  it("never runs aground", () => {
    let at = { u: -2, v: 1.5 }
    for (let i = 0; i < 300; i++) {
      at = move(grid, at, Math.cos(i * 0.3), Math.sin(i * 0.7), 1 / 20, "sail")
      expect(canStand(grid, at.u, at.v, "sail")).toBe(true)
    }
  })
})

it("clamps the stick to its ring with a dead zone", () => {
  expect(stickVector(2, 1, 40)).toMatchObject({ x: 0, y: 0 })
  expect(stickVector(80, 0, 40)).toMatchObject({ x: 1, y: 0, knobX: 40 })
})
