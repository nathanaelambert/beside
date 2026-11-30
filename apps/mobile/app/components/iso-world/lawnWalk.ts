import type { MeadowPoint } from "@beside/api-client/garden"

import { tileCentre } from "./homeWorld"
import { CELL, screenToIso, type MapFrame, type ScreenPoint } from "./projection"
import { tileAt, type TileMap } from "./tilemap"

type LawnCell = { col: number; row: number }

const neighbours = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const

const keyOf = ({ col, row }: LawnCell) => `${col}:${row}`

export const meadowCell = ({ x, y }: MeadowPoint): LawnCell => ({
  col: Math.floor(x / CELL),
  row: Math.floor(y / CELL),
})

/** Find a shortest route through the meadow's edge-connected, unoccupied cells. */
export function lawnWalk(
  map: TileMap,
  frame: MapFrame,
  start: MeadowPoint,
  tap: ScreenPoint,
  blocked: readonly LawnCell[],
) {
  const { u, v } = screenToIso(frame, tap.x, tap.y)
  const cell = { col: Math.floor(u), row: Math.floor(v) }
  const origin = meadowCell(start)
  const originKey = keyOf(origin)
  const goalKey = keyOf(cell)
  const obstacles = new Set(blocked.map(keyOf))
  const walkable = ({ col, row }: LawnCell) => {
    const kind = tileAt(map, col, row)?.kind
    return kind === "grass" || kind === "path" || kind === "blanket"
  }
  if (originKey === goalKey || !walkable(origin) || !walkable(cell) || obstacles.has(goalKey))
    return undefined

  // The avatar can leave its current cell even if another member shares it at the picnic.
  const queue = [origin]
  const parents = new Map<string, LawnCell>([[originKey, origin]])
  for (let i = 0; i < queue.length && !parents.has(goalKey); i++) {
    const here = queue[i]!
    for (const [dc, dr] of neighbours) {
      const next = { col: here.col + dc, row: here.row + dr }
      const key = keyOf(next)
      if (parents.has(key) || obstacles.has(key) || !walkable(next)) continue
      parents.set(key, here)
      queue.push(next)
    }
  }
  if (!parents.has(goalKey)) return undefined

  const route: MeadowPoint[] = []
  for (let at = cell; at !== origin; at = parents.get(keyOf(at))!) {
    route.push(tileCentre(at.col, at.row))
  }
  // Start at the actual feet, including when a walk was interrupted between tile centres.
  route.push(start)
  return { cell, route: route.reverse() }
}
