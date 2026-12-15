import { tileCentre } from "./homeWorld"
import { lawnAccess, lawnWalk, meadowCell } from "./lawnWalk"
import { isoToScreen, mapFrame } from "./projection"
import { homeFrame } from "./scene"
import { islandTileMap, meadowTileMap, tileAt, tileMapFromRows } from "./tilemap"

it("takes the shortest open route around water and props, across path and blanket", () => {
  const map = tileMapFromRows(["ggggg", "gbwpg", "ggpgg"])
  const frame = mapFrame(map.cols, map.rows)
  const start = { x: 20, y: 25 }
  const access = lawnAccess(map, [
    { col: 2, row: 0 },
    { col: 0, row: 1 },
  ])
  const walk = lawnWalk(access, frame, start, isoToScreen(frame, 4.6, 1.4))
  expect(walk?.cell).toEqual({ col: 4, row: 1 })
  expect(walk?.route[0]).toBe(start)
  expect(walk?.route.map(meadowCell)).toEqual([
    { col: 1, row: 1 },
    { col: 1, row: 2 },
    { col: 2, row: 2 },
    { col: 3, row: 2 },
    { col: 4, row: 2 },
    { col: 4, row: 1 },
  ])
})

it("walks on the standard island and returns from a walked position to the picnic blanket", () => {
  const map = meadowTileMap()
  const frame = mapFrame(map.cols, map.rows)
  const blanket = tileCentre(8, 8)
  const goal = tileCentre(8, 5)
  const otherMember = { col: 9, row: 8 }
  expect([map.cols, map.rows]).toEqual([18, 15])
  expect(tileAt(map, 8, 8)?.kind).toBe("blanket")
  const access = lawnAccess(map, [otherMember])
  const out = lawnWalk(access, frame, blanket, isoToScreen(frame, 8.5, 5.5))
  expect(out?.route.at(-1)).toEqual(goal)
  const back = lawnWalk(access, frame, out!.route.at(-1)!, isoToScreen(frame, 8.5, 8.5))
  expect(back?.route[0]).toEqual(goal)
  expect(back?.route.at(-1)).toEqual(blanket)
  expect(back?.route.map(meadowCell)).not.toContainEqual(otherMember)
})

it("uses the exact mid-tile starting point and can leave a shared cell", () => {
  const map = tileMapFromRows(["gbp"])
  const frame = mapFrame(map.cols, map.rows)
  const start = { x: 14, y: 6 }
  const access = lawnAccess(map, [{ col: 0, row: 0 }])
  const walk = lawnWalk(access, frame, start, isoToScreen(frame, 2.5, 0.5))
  expect(walk?.route).toEqual([start, tileCentre(1, 0), tileCentre(2, 0)])
})

it("rejects water, forest, sand, dock, vacant sea and the current cell", () => {
  const map = tileMapFromRows(["gwgfgsgdg.g"])
  const frame = mapFrame(map.cols, map.rows)
  const access = lawnAccess(map, [])
  const tap = (col: number) => isoToScreen(frame, col + 0.5, 0.5)
  for (const col of [1, 3, 5, 7, 9]) {
    expect(lawnWalk(access, frame, tileCentre(col - 1, 0), tap(col))).toBeUndefined()
  }
  expect(lawnWalk(access, frame, tileCentre(0, 0), tap(-1))).toBeUndefined()
  expect(lawnWalk(access, frame, tileCentre(0, 0), tap(0))).toBeUndefined()
  expect(lawnWalk(access, frame, tileCentre(10, 0), tap(11))).toBeUndefined()
})

it("cannot cross the raised rim or a blocked cell to disconnected grass", () => {
  const map = tileMapFromRows(["gfg", "fgf", "gpg"])
  const frame = mapFrame(map.cols, map.rows)
  const tap = (col: number, row: number) => isoToScreen(frame, col + 0.5, row + 0.5)
  const access = lawnAccess(map, [])
  const blocked = lawnAccess(map, [{ col: 1, row: 2 }])
  expect(lawnWalk(access, frame, tileCentre(0, 0), tap(1, 1))).toBeUndefined()
  expect(lawnWalk(blocked, frame, tileCentre(0, 2), tap(1, 2))).toBeUndefined()
  expect(lawnWalk(blocked, frame, tileCentre(0, 2), tap(2, 2))).toBeUndefined()
  expect(lawnWalk(access, frame, tileCentre(0, 2), tap(1, 2))?.cell).toEqual({ col: 1, row: 2 })
})

it("returns to the exact home seat when two of twelve picnic seats share a cell", () => {
  const map = meadowTileMap()
  const frame = mapFrame(map.cols, map.rows)
  // First seats in the second and third rows of the four-across picnic arrangement.
  const seat = { x: 117, y: 147 }
  const friendSeat = { x: 117, y: 159 }
  const cell = meadowCell(friendSeat)
  expect(meadowCell(seat)).toEqual(cell)
  const picnic = { seat, members: [cell] }
  const start = tileCentre(6, 9)
  const tap = isoToScreen(frame, cell.col + 0.5, cell.row + 0.5)
  expect(lawnWalk(lawnAccess(map, [], picnic), frame, start, tap)).toEqual({
    cell,
    route: [start, seat],
    returningHome: true,
  })
  expect(lawnWalk(lawnAccess(map, [cell], picnic), frame, start, tap)).toBeUndefined()
})

it("can leave and return to a boxed-in seat in a 16-member picnic", () => {
  const map = meadowTileMap()
  const frame = mapFrame(map.cols, map.rows)
  const seat = { x: 134, y: 147 }
  const members = [135, 147, 159, 171].flatMap((y) =>
    [117, 134, 151, 168]
      .filter((x) => x !== seat.x || y !== seat.y)
      .map((x) => meadowCell({ x, y })),
  )
  const picnic = { seat, members }
  const access = lawnAccess(map, [], picnic)
  const lawn = tileCentre(8, 5)
  const tap = (col: number, row: number) => isoToScreen(frame, col + 0.5, row + 0.5)
  const out = lawnWalk(access, frame, seat, tap(8, 5))
  const back = lawnWalk(access, frame, lawn, tap(8, 9))
  expect(out?.route).toEqual([seat, tileCentre(8, 8), tileCentre(8, 7), tileCentre(8, 6), lawn])
  expect(back?.route).toEqual([...out!.route].reverse())
  expect(lawnWalk(access, frame, lawn, tap(8, 8))).toBeUndefined()

  // Blocking every blanket exit leaves an occupied grass/path row, which may never be crossed.
  const blocked = [
    { col: 7, row: 9 },
    { col: 9, row: 9 },
    { col: 8, row: 8 },
  ]
  expect(lawnWalk(lawnAccess(map, blocked, picnic), frame, seat, tap(8, 12))).toBeUndefined()
})

it("prefers an open detour to cutting across a seated member's blanket cell", () => {
  const map = tileMapFromRows(["bbb", "ggg"])
  const frame = mapFrame(map.cols, map.rows)
  const seat = tileCentre(0, 0)
  const access = lawnAccess(map, [], { seat, members: [{ col: 1, row: 0 }] })
  const walk = lawnWalk(access, frame, seat, isoToScreen(frame, 2.5, 0.5))
  expect(walk?.route).toEqual([
    seat,
    tileCentre(0, 1),
    tileCentre(1, 1),
    tileCentre(2, 1),
    tileCentre(2, 0),
  ])
})

describe("organic island", () => {
  const map = islandTileMap()
  const frame = homeFrame
  const tap = (col: number, row: number) =>
    isoToScreen(frame, col + 0.5, row + 0.5, Math.max(0, tileAt(map, col, row)?.lift ?? 0))

  it("keeps walkers out of locked expansions and lets them through a cleared trailhead", () => {
    const start = tileCentre(2, 7)
    expect(tileAt(map, -3, 7)?.kind).toBe("grass")
    expect(lawnWalk(lawnAccess(map, []), frame, start, tap(-3, 7))).toBeUndefined()
    const walk = lawnWalk(
      lawnAccess(map, [], undefined, ["driftwood-cove"]),
      frame,
      start,
      tap(-3, 7),
    )
    expect(walk?.cell).toEqual({ col: -3, row: 7 })
    // The route leaves the meadow through the west trailhead's path.
    expect(walk?.route.map(meadowCell)).toContainEqual({ col: 0, row: 7 })
    expect(walk?.route.map(meadowCell)).toContainEqual({ col: -1, row: 7 })
  })

  it("climbs Mossback's terraces only on the north trail", () => {
    const start = tileCentre(6, 2)
    const access = lawnAccess(map, [], undefined, ["mossback-rise"])
    const walk = lawnWalk(access, frame, start, tap(6, -3))
    expect(walk?.cell).toEqual({ col: 6, row: -3 })
    expect(walk?.route.map(meadowCell).every(({ col }) => col === 6)).toBe(true)
  })
})
