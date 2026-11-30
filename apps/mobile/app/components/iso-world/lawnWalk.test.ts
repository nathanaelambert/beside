import { tileCentre } from "./homeWorld"
import { lawnWalk, meadowCell } from "./lawnWalk"
import { isoToScreen, mapFrame } from "./projection"
import { meadowTileMap, tileAt, tileMapFromRows } from "./tilemap"

it("takes the shortest open route around water and props, across path and blanket", () => {
  const map = tileMapFromRows(["ggggg", "gbwpg", "ggpgg"])
  const frame = mapFrame(map.cols, map.rows)
  const start = { x: 20, y: 25 }
  const walk = lawnWalk(map, frame, start, isoToScreen(frame, 4.6, 1.4), [
    { col: 2, row: 0 },
    { col: 0, row: 1 },
  ])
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
  const out = lawnWalk(map, frame, blanket, isoToScreen(frame, 8.5, 5.5), [otherMember])
  expect(out?.route.at(-1)).toEqual(goal)
  const back = lawnWalk(map, frame, out!.route.at(-1)!, isoToScreen(frame, 8.5, 8.5), [otherMember])
  expect(back?.route[0]).toEqual(goal)
  expect(back?.route.at(-1)).toEqual(blanket)
  expect(back?.route.map(meadowCell)).not.toContainEqual(otherMember)
})

it("uses the exact mid-tile starting point and can leave a shared cell", () => {
  const map = tileMapFromRows(["gbp"])
  const frame = mapFrame(map.cols, map.rows)
  const start = { x: 14, y: 6 }
  const walk = lawnWalk(map, frame, start, isoToScreen(frame, 2.5, 0.5), [{ col: 0, row: 0 }])
  expect(walk?.route).toEqual([start, tileCentre(1, 0), tileCentre(2, 0)])
})

it("rejects water, forest, sand, dock, vacant sea and the current cell", () => {
  const map = tileMapFromRows(["gwgfgsgdg.g"])
  const frame = mapFrame(map.cols, map.rows)
  const tap = (col: number) => isoToScreen(frame, col + 0.5, 0.5)
  for (const col of [1, 3, 5, 7, 9]) {
    expect(lawnWalk(map, frame, tileCentre(col - 1, 0), tap(col), [])).toBeUndefined()
  }
  expect(lawnWalk(map, frame, tileCentre(0, 0), tap(-1), [])).toBeUndefined()
  expect(lawnWalk(map, frame, tileCentre(0, 0), tap(0), [])).toBeUndefined()
  expect(lawnWalk(map, frame, tileCentre(10, 0), tap(11), [])).toBeUndefined()
})

it("cannot cross the raised rim or a blocked cell to disconnected grass", () => {
  const map = tileMapFromRows(["gfg", "fgf", "gpg"])
  const frame = mapFrame(map.cols, map.rows)
  const tap = (col: number, row: number) => isoToScreen(frame, col + 0.5, row + 0.5)
  expect(lawnWalk(map, frame, tileCentre(0, 0), tap(1, 1), [])).toBeUndefined()
  expect(lawnWalk(map, frame, tileCentre(0, 2), tap(1, 2), [{ col: 1, row: 2 }])).toBeUndefined()
  expect(lawnWalk(map, frame, tileCentre(0, 2), tap(2, 2), [{ col: 1, row: 2 }])).toBeUndefined()
  expect(lawnWalk(map, frame, tileCentre(0, 2), tap(1, 2), [])?.cell).toEqual({ col: 1, row: 2 })
})
