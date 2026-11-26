import {
  assignActivityCells,
  cellKey,
  findCell,
  growthCells,
  isWalkable,
  islandShape,
  nearestGrowthCell,
  portReachesOpenSea,
  shapeBounds,
  shapeFromRows,
  starterShape,
} from "./islandLayout"

describe("starter island", () => {
  it("is a 3 × 3 meadow with a central lighthouse and a 5 × 5 port", () => {
    const shape = starterShape()
    const kinds = [...shape.values()]
    expect(findCell(shape, "lighthouse")).toEqual({ c: 2, r: 1 })
    expect(findCell(shape, "entrance")).toEqual({ c: 3, r: 3 })
    expect(kinds.filter((k) => k === "port" || k === "entrance")).toHaveLength(25)
    expect(kinds.filter((k) => k === "grass")).toHaveLength(13)
    expect(shapeBounds(shape)).toMatchObject({ minC: 1, minR: 0, cols: 6, rows: 8 })
  })

  it("lets the player walk on land and the port entrance, not on the port's water", () => {
    const shape = starterShape()
    expect(isWalkable(shape.get(cellKey(2, 1)))).toBe(true)
    expect(isWalkable(shape.get(cellKey(3, 3)))).toBe(true)
    expect(isWalkable(shape.get(cellKey(4, 4)))).toBe(false)
    expect(isWalkable(shape.get(cellKey(0, 0)))).toBe(false)
  })
})

describe("port access", () => {
  it("is open on the starter island", () => {
    expect(portReachesOpenSea(starterShape())).toBe(true)
  })

  it("does not count diagonal gaps", () => {
    // The port's only water exit is the cell to its east, between two land cells... then
    // that exit is filled, leaving only a diagonal gap.
    const open = shapeFromRows(["OOO", "OP.", "OOO"])
    expect(portReachesOpenSea(open)).toBe(true)
    const sealed = shapeFromRows(["OOOO", "OP.O", "OOOO"])
    expect(portReachesOpenSea(sealed)).toBe(false)
    const diagonal = shapeFromRows(["OOO.", "OPO.", "OO.O", "...."])
    expect(portReachesOpenSea(diagonal)).toBe(false)
  })

  it("never offers a growth cell that would seal the port", () => {
    // Land wraps the port except for one channel cell at (2,1).
    const shape = shapeFromRows([".OOO.", ".OP..", ".OOO."])
    shape.set(cellKey(3, 0), "grass")
    shape.set(cellKey(3, 2), "grass")
    const cells = growthCells(shape).map(({ c, r }) => cellKey(c, r))
    expect(cells).not.toContain(cellKey(3, 1))
    for (const key of cells) {
      const grown = new Map(shape)
      grown.set(key, "activity")
      expect(portReachesOpenSea(grown)).toBe(true)
    }
  })
})

describe("growth", () => {
  it("offers sea cells beside land, not beside the port's water", () => {
    const cells = growthCells(starterShape()).map(({ c, r }) => cellKey(c, r))
    expect(cells).toContain(cellKey(0, 0))
    expect(cells).toContain(cellKey(4, 1))
    expect(cells).toContain(cellKey(2, -1))
    // East of the port's water.
    expect(cells).not.toContain(cellKey(7, 5))
    // Below the port: only beside the west grass strip.
    expect(cells).toContain(cellKey(1, 8))
    expect(cells).not.toContain(cellKey(3, 8))
  })

  it("picks the closest cell centre to the player", () => {
    const cells = growthCells(starterShape())
    expect(nearestGrowthCell(cells, 4.9, 1.5)).toEqual({ c: 4, r: 1 })
    expect(nearestGrowthCell(cells, 1.5, 7.9)).toEqual({ c: 1, r: 8 })
  })

  it("gives existing activities stable cells next to the lighthouse", () => {
    const first = assignActivityCells(["a", "b"], {})
    expect(Object.keys(first)).toEqual(["a", "b"])
    expect(first.a).not.toEqual(first.b)
    const again = assignActivityCells(["a", "b", "c"], first)
    expect(Object.keys(again)).toEqual(["c"])
    const shape = islandShape({ ...first, ...again })
    expect([...shape.values()].filter((k) => k === "activity")).toHaveLength(3)
    expect(portReachesOpenSea(shape)).toBe(true)
  })
})
