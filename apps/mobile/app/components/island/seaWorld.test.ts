import { cellKey, starterShape } from "./islandLayout"
import { canStand, cellFlags, HARBOUR, SAIL, WALK } from "./islandMotion"
import { buildIslandGround, buildIslandScene } from "./islandScene"
import {
  islandAt,
  islandTranslate,
  launchCell,
  seaDrawables,
  seaGrid,
  type SeaIsland,
} from "./seaWorld"
import { isoToScreen } from "../iso-world/projection"

function island(id: string, offset: { c: number; r: number }, kind: SeaIsland["kind"] = "mine") {
  const shape = starterShape()
  const ground = buildIslandGround(shape, 1)
  const scene = buildIslandScene({
    ground,
    shape,
    portLevel: 1,
    light: true,
    doorOpen: false,
    members: [],
    activities: [],
  })
  return { id, kind, shape, scene, offset } satisfies SeaIsland
}

describe("the sea", () => {
  const home = island("home", { c: 0, r: 0 })
  const far = island("far", { c: 20, r: 0 })

  it("draws each island's tiles on their global cells", () => {
    const t = islandTranslate(far)
    const local = isoToScreen(far.scene.frame, 0, 0)
    const c = far.scene.origin.c + 20
    const r = far.scene.origin.r
    expect(local.x + t.x).toBe((c - r) * 16)
    expect(local.y + t.y).toBe((c + r) * 8)
  })

  it("lets you walk on your land, sail the open sea and the harbour, but not the piers", () => {
    const grid = seaGrid([home, far])
    expect(cellFlags(grid, 2.5, 1.5)).toBe(WALK) // lighthouse
    expect(cellFlags(grid, 3.5, 3.5)).toBe(WALK) // entrance
    expect(cellFlags(grid, 4.5, 5.5)).toBe(SAIL | HARBOUR)
    expect(cellFlags(grid, 3.5, 4.5)).toBe(0) // level 1 pier
    expect(cellFlags(grid, 10.5, 3.5)).toBe(SAIL)
    expect(cellFlags(grid, -50, -50)).toBe(SAIL)
    expect(canStand(grid, 22.5, 1.5)).toBe(true)
  })

  it("never lets you walk on a stranger's island", () => {
    const stranger = island("s", { c: 0, r: 20 }, "stranger")
    const grid = seaGrid([home, stranger])
    expect(cellFlags(grid, 2.5, 21.5)).toBe(0)
    expect(cellFlags(grid, 4.5, 25.5)).toBe(SAIL | HARBOUR)
  })

  it("finds islands by cell and launches boats beside the entrance", () => {
    expect(islandAt([home, far], 22.5, 1.5)).toMatchObject({ kind: "lighthouse" })
    expect(islandAt([home, far], 10.5, 1.5)).toBeUndefined()
    const launch = launchCell(far)!
    expect(far.shape.get(cellKey(launch.c - 20, launch.r))).toBe("port")
    expect(Math.abs(launch.c - 23) + Math.abs(launch.r - 3)).toBe(1)
  })

  it("merges every island's sprites into one painter's order", () => {
    const drawables = seaDrawables([home, far])
    expect(drawables.filter((d) => d.key.endsWith(":lighthouse"))).toHaveLength(2)
    const depths = drawables.map((d) => d.depth)
    expect([...depths].sort((a, b) => a - b)).toEqual(depths)
  })
})
