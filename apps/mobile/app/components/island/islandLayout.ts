// The island as a set of tiles on the 16 px grid (one iso tile per cell). Coordinates are
// island cells: `c` runs along the iso u axis, `r` along v. They may go negative as the island
// grows into the sea on its north and west sides.

export type IslandCell = "grass" | "lighthouse" | "port" | "entrance" | "activity"

export interface Cell {
  c: number
  r: number
}

export type IslandShape = ReadonlyMap<string, IslandCell>

export const cellKey = (c: number, r: number) => `${c},${r}`
export const parseKey = (key: string): Cell => {
  const [c, r] = key.split(",").map(Number)
  return { c: c!, r: r! }
}

/**
 * Every island starts as a 3 × 3 meadow with the lighthouse in its middle, and a level 1 port
 * (5 × 5, entered from its top row) attached below.
 */
export const STARTER_ROWS = [
  ".OOO...",
  ".OLO...",
  ".OOO...",
  ".OPEPPP",
  ".OPPPPP",
  ".OPPPPP",
  ".OPPPPP",
  ".OPPPPP",
] as const

const legend: Record<string, IslandCell> = {
  O: "grass",
  L: "lighthouse",
  P: "port",
  E: "entrance",
}

export function shapeFromRows(rows: readonly string[]): Map<string, IslandCell> {
  const shape = new Map<string, IslandCell>()
  rows.forEach((line, r) =>
    [...line].forEach((char, c) => {
      const cell = legend[char]
      if (cell) shape.set(cellKey(c, r), cell)
    }),
  )
  return shape
}

export const starterShape = () => shapeFromRows(STARTER_ROWS)

export function findCell(shape: IslandShape, kind: IslandCell): Cell | undefined {
  for (const [key, cell] of shape) if (cell === kind) return parseKey(key)
  return undefined
}

/** Where the player can stand. The port's water is only for boats. */
export const isWalkable = (cell: IslandCell | undefined) => !!cell && cell !== "port"

export function shapeBounds(shape: IslandShape) {
  let minC = Infinity
  let minR = Infinity
  let maxC = -Infinity
  let maxR = -Infinity
  for (const key of shape.keys()) {
    const { c, r } = parseKey(key)
    minC = Math.min(minC, c)
    minR = Math.min(minR, r)
    maxC = Math.max(maxC, c)
    maxR = Math.max(maxR, r)
  }
  return { minC, minR, maxC, maxR, cols: maxC - minC + 1, rows: maxR - minR + 1 }
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/**
 * The port must always reach the open sea through side-by-side sea cells (diagonals don't
 * connect). The open sea is anything outside the island's bounding box.
 */
export function portReachesOpenSea(shape: IslandShape) {
  const { minC, minR, maxC, maxR } = shapeBounds(shape)
  const outside = (c: number, r: number) => c < minC || r < minR || c > maxC || r > maxR
  const queue: Cell[] = []
  const seen = new Set<string>()
  for (const [key, cell] of shape) {
    if (cell !== "port") continue
    seen.add(key)
    queue.push(parseKey(key))
  }
  if (!queue.length) return true
  while (queue.length) {
    const { c, r } = queue.shift()!
    for (const [dc, dr] of SIDES) {
      const nc = c + dc
      const nr = r + dr
      if (outside(nc, nr)) return true
      const key = cellKey(nc, nr)
      if (seen.has(key)) continue
      const cell = shape.get(key)
      // Port water connects to port water and to open sea cells, never through land.
      if (cell !== undefined && cell !== "port") continue
      seen.add(key)
      queue.push({ c: nc, r: nr })
    }
  }
  return false
}

/**
 * Sea cells where the island can grow: beside a land cell (not the port's water), and never
 * one that would cut the port off from the open sea.
 */
export function growthCells(shape: IslandShape): Cell[] {
  const result: Cell[] = []
  const seen = new Set<string>()
  for (const [key, cell] of shape) {
    if (cell === "port") continue
    const { c, r } = parseKey(key)
    for (const [dc, dr] of SIDES) {
      const nk = cellKey(c + dc, r + dr)
      if (shape.has(nk) || seen.has(nk)) continue
      seen.add(nk)
      const grown = new Map(shape)
      grown.set(nk, "activity")
      if (portReachesOpenSea(grown)) result.push({ c: c + dc, r: r + dr })
    }
  }
  return result
}

/** The growth cell whose centre is closest to a point in cell units. */
export function nearestGrowthCell(cells: readonly Cell[], u: number, v: number) {
  let best: Cell | undefined
  let bestDistance = Infinity
  for (const cell of cells) {
    const d = Math.hypot(cell.c + 0.5 - u, cell.r + 0.5 - v)
    if (d < bestDistance - 1e-9) {
      best = cell
      bestDistance = d
    }
  }
  return best
}

/** The island with each activity standing on its own cell. */
export function islandShape(activityCells: Readonly<Record<string, Cell>> = {}) {
  const shape = starterShape()
  for (const cell of Object.values(activityCells)) {
    const key = cellKey(cell.c, cell.r)
    if (!shape.has(key)) shape.set(key, "activity")
  }
  return shape
}

/**
 * Give every activity without a saved cell one, nearest to the lighthouse first, so islands
 * from before cells existed keep their activities. Returns only the new assignments.
 */
export function assignActivityCells(
  activityIds: readonly string[],
  saved: Readonly<Record<string, Cell>>,
): Record<string, Cell> {
  const cells: Record<string, Cell> = {}
  for (const id of activityIds) if (saved[id]) cells[id] = saved[id]
  const added: Record<string, Cell> = {}
  const light = findCell(starterShape(), "lighthouse")!
  for (const id of activityIds) {
    if (cells[id]) continue
    const cell = nearestGrowthCell(growthCells(islandShape(cells)), light.c + 0.5, light.r + 0.5)
    if (!cell) break
    cells[id] = cell
    added[id] = cell
  }
  return added
}
