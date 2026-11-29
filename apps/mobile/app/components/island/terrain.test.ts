import {
  cellKey,
  doorstep,
  generateTerrain,
  ISLAND_SIZE,
  isLand,
  landCells,
  launchCell,
  nearestShore,
  parseKey,
  PORT_TILE,
  shoreAhead,
  shoreCells,
  stackTop,
  standHeight,
  type Terrain,
} from "./terrain"

const seeds = [1, 2, 3, 7, 99, 1234]

function connected(terrain: Terrain) {
  const land = new Set(landCells(terrain).map(({ c, r }) => cellKey(c, r)))
  const [first] = land
  const seen = new Set([first!])
  const queue = [first!]
  for (let i = 0; i < queue.length; i++) {
    const { c, r } = parseKey(queue[i]!)
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const key = cellKey(c + dc, r + dr)
      if (land.has(key) && !seen.has(key)) {
        seen.add(key)
        queue.push(key)
      }
    }
  }
  return seen.size === land.size
}

describe("generated islands", () => {
  it.each(seeds)("seed %i fits in 30 x 30 and is one piece", (seed) => {
    const terrain = generateTerrain(seed)
    for (const key of Object.keys(terrain.columns)) {
      const { c, r } = parseKey(key)
      expect(c).toBeGreaterThanOrEqual(0)
      expect(r).toBeGreaterThanOrEqual(0)
      expect(c).toBeLessThan(ISLAND_SIZE)
      expect(r).toBeLessThan(ISLAND_SIZE)
    }
    expect(landCells(terrain).length).toBeGreaterThan(150)
    expect(connected(terrain)).toBe(true)
  })

  it.each(seeds)("seed %i has a one-tile port on the shore and a lighthouse", (seed) => {
    const terrain = generateTerrain(seed)
    const { port, lighthouse } = terrain
    expect(terrain.columns[cellKey(port.c, port.r)]).toEqual({ tile: PORT_TILE, height: 1 })
    expect(isLand(terrain, lighthouse.c, lighthouse.r)).toBe(true)
    // The boat launches from open water right next to the port.
    const launch = launchCell(terrain)!
    expect(terrain.columns[cellKey(launch.c, launch.r)]).toBeUndefined()
    expect(Math.hypot(launch.c - port.c, launch.r - port.r)).toBeLessThan(1.5)
    expect(isLand(terrain, doorstep(terrain).c, doorstep(terrain).r)).toBe(true)
  })

  it.each(seeds)("seed %i is flat", (seed) => {
    const terrain = generateTerrain(seed)
    for (const column of Object.values(terrain.columns))
      expect(column.height).toBeLessThanOrEqual(1)
  })

  it("is the same island every time for the same seed", () => {
    expect(generateTerrain(5)).toEqual(generateTerrain(5))
  })

  it("never offers sea next to the port for new tiles", () => {
    const terrain = generateTerrain(3)
    for (const cell of shoreCells(terrain))
      expect(Math.abs(cell.c - terrain.port.c) + Math.abs(cell.r - terrain.port.r)).toBeGreaterThan(
        2,
      )
  })

  it("offers the nearest shore cell only when you're close to the edge", () => {
    const terrain = generateTerrain(3)
    const cell = shoreCells(terrain)[0]!
    expect(nearestShore(terrain, cell.c + 0.5, cell.r + 0.5)).toEqual(cell)
    expect(nearestShore(terrain, 14.5, 14.5)).toBeUndefined()
  })
})

describe("the sea cell ahead", () => {
  // A 3 x 3 square of land at cells 5…7, port far away.
  const square: Terrain = {
    columns: Object.fromEntries(
      [5, 6, 7].flatMap((c) => [5, 6, 7].map((r) => [cellKey(c, r), { tile: 0, height: 1 }])),
    ),
    items: {},
    port: { c: 20, r: 20 },
    lighthouse: { c: 6, r: 6 },
  }

  it("follows where you look on screen", () => {
    // Standing on the right-hand corner (7, 5) and looking right: the sea to the right.
    const right = shoreAhead(square, 7.5, 5.5, 0)!
    expect(right.c - right.r).toBeGreaterThan(7 - 5)
    // The same spot, looking down-right: the sea in front, along +u.
    expect(shoreAhead(square, 7.5, 5.5, 1)).toEqual({ c: 8, r: 5 })
    // Looking up-left from (7, 5): along -v.
    expect(shoreAhead(square, 7.5, 5.5, 7)).toEqual({ c: 7, r: 4 })
    // From the left-hand corner (5, 7), looking left: the sea on the left.
    const left = shoreAhead(square, 5.5, 7.5, 4)!
    expect(left.c - left.r).toBeLessThan(5 - 7)
  })

  it("offers nothing when the sea is out of reach", () => {
    const big: Terrain = { ...generateTerrain(3) }
    expect(shoreAhead(big, 14.5, 14.5, 0)).toBeUndefined()
  })
})

describe("heights", () => {
  const terrain: Terrain = {
    columns: { "0,0": { tile: 0, height: 2 }, "1,0": { tile: 22, height: 1 } },
    items: {
      "0,0": [
        { id: "block", kind: "tile", tile: 0, z: 0 },
        { id: "flower", kind: "tile", tile: 41, z: 8 },
      ],
    },
    port: { c: 5, r: 5 },
    lighthouse: { c: 1, r: 0 },
  }

  it("stands on the column plus any blocks stacked on it, not on props", () => {
    expect(standHeight(terrain, 0, 0)).toBe(24)
    expect(standHeight(terrain, 1, 0)).toBe(8)
  })

  it("stacks new tiles on top of the pile and the lighthouse", () => {
    expect(stackTop(terrain, 0, 0)).toBe(16)
    expect(stackTop(terrain, 1, 0)).toBe(54)
  })
})
