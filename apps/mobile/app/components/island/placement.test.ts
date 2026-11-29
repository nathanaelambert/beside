import {
  conflicts,
  MARGIN,
  needsPlacement,
  placeIslands,
  placementScore,
  type PlacementIsland,
} from "./placement"
import { cellKey } from "./terrain"

/** A small test island (7 x 8 with its lighthouse at 2,1), plus any extra cells. */
function island(id: string, extra: Record<string, { c: number; r: number }> = {}): PlacementIsland {
  const cells = new Map<string, { c: number; r: number }>()
  for (let r = 0; r < 8; r++)
    for (let c = 1; c < 7; c++) if (r >= 3 || c <= 3) cells.set(cellKey(c, r), { c, r })
  for (const cell of Object.values(extra)) cells.set(cellKey(cell.c, cell.r), cell)
  return { id, cells: [...cells.values()], lighthouse: { c: 2, r: 1 } }
}

describe("island placement", () => {
  it("keeps every pair at least the margin apart", () => {
    const islands = ["a", "b", "c", "d"].map((id) => island(id))
    const at = placeIslands(islands)
    expect(conflicts(islands, at).size).toBe(0)
    // Tight: no pair is further apart than it needs to be on every side.
    const lights = islands.map((i) => ({
      c: i.lighthouse.c + at[i.id]!.c,
      r: i.lighthouse.r + at[i.id]!.r,
    }))
    const spread = Math.max(...lights.map((l) => l.c)) - Math.min(...lights.map((l) => l.c))
    expect(spread).toBeLessThan(4 * (6 + MARGIN + 1))
  })

  it("places the first island with its lighthouse at the origin", () => {
    const only = island("solo")
    const at = placeIslands([only])
    expect(at.solo).toEqual({ c: -only.lighthouse.c, r: -only.lighthouse.r })
  })

  it("leaves a valid saved layout alone", () => {
    const islands = ["a", "b", "c"].map((id) => island(id))
    const saved = placeIslands(islands)
    expect(needsPlacement(islands, saved)).toBe(false)
    expect(placeIslands(islands, saved)).toEqual(saved)
  })

  it("reruns when islands join or leave", () => {
    const islands = ["a", "b"].map((id) => island(id))
    const saved = placeIslands(islands)
    expect(needsPlacement([...islands, island("c")], saved)).toBe(true)
    expect(needsPlacement(islands.slice(1), saved)).toBe(true)
  })

  it("moves islands apart when one grows into the margin, keeping their bearings", () => {
    const islands = [island("a"), island("b")]
    const saved = placeIslands(islands)
    // Grow "a" in a line of activity cells straight towards b's lighthouse.
    const lightA = islands[0]!.lighthouse
    const target = {
      c: islands[1]!.lighthouse.c + saved.b!.c - saved.a!.c,
      r: islands[1]!.lighthouse.r + saved.b!.r - saved.a!.r,
    }
    const cells: Record<string, { c: number; r: number }> = {}
    const steps = Math.max(Math.abs(target.c - lightA.c), Math.abs(target.r - lightA.r))
    for (let i = 2; i < steps * 0.6; i++)
      cells[`x${i}`] = {
        c: Math.round(lightA.c + ((target.c - lightA.c) * i) / steps),
        r: Math.round(lightA.r + ((target.r - lightA.r) * i) / steps),
      }
    const grown = [island("a", cells), islands[1]!]
    expect(needsPlacement(grown, saved)).toBe(true)
    const next = placeIslands(grown, saved)
    expect(conflicts(grown, next).size).toBe(0)
    // b stays on the same side of a.
    const before = { c: saved.b!.c - saved.a!.c, r: saved.b!.r - saved.a!.r }
    const after = { c: next.b!.c - next.a!.c, r: next.b!.r - next.a!.r }
    expect(before.c * after.c + before.r * after.r).toBeGreaterThan(0)
  })

  it("prefers keeping bearings over a slightly tighter box", () => {
    const islands = ["a", "b", "c"].map((id) => island(id))
    const saved = placeIslands(islands)
    const withNew = [...islands, island("d")]
    const next = placeIslands(withNew, saved)
    expect(placementScore(withNew, next, saved)).toBeLessThanOrEqual(
      placementScore(withNew, { ...saved, d: next.d! }, saved),
    )
    for (const id of ["a", "b", "c"]) expect(cellKey(next[id]!.c, next[id]!.r)).toBeTruthy()
  })
})
