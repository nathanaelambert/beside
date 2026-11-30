import type { MeadowPoint } from "@beside/api-client/garden"

import { tileCentre } from "./homeWorld"
import { CELL, screenToIso, type MapFrame, type ScreenPoint } from "./projection"
import { tileAt, type TileMap } from "./tilemap"

export type LawnCell = { col: number; row: number }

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

export function lawnCellAt(frame: MapFrame, { x, y }: ScreenPoint): LawnCell {
  const { u, v } = screenToIso(frame, x, y)
  return { col: Math.floor(u), row: Math.floor(v) }
}

export function lawnAccess(
  map: TileMap,
  blocked: readonly LawnCell[],
  picnic?: { seat: MeadowPoint; members: readonly LawnCell[] },
) {
  const scenery = new Set(blocked.map(keyOf))
  const members = new Set(picnic?.members.map(keyOf))
  const homeKey = picnic && keyOf(meadowCell(picnic.seat))
  const walkable = ({ col, row }: LawnCell) => {
    const kind = tileAt(map, col, row)?.kind
    return kind === "grass" || kind === "path" || kind === "blanket"
  }
  function canEnter(cell: LawnCell, allowSharedSeat = false) {
    const key = keyOf(cell)
    return (
      walkable(cell) &&
      !scenery.has(key) &&
      (!members.has(key) || (allowSharedSeat && key === homeKey))
    )
  }
  return { seat: picnic?.seat, homeKey, walkable, canEnter }
}

export type LawnAccess = ReturnType<typeof lawnAccess>
export type LawnWalk = NonNullable<ReturnType<typeof lawnWalk>>

/** Find a shortest route through the meadow's edge-connected, unoccupied cells. */
export function lawnWalk(
  access: LawnAccess,
  frame: MapFrame,
  start: MeadowPoint,
  tap: ScreenPoint,
) {
  const cell = lawnCellAt(frame, tap)
  const origin = meadowCell(start)
  const originKey = keyOf(origin)
  const goalKey = keyOf(cell)
  const seat = goalKey === access.homeKey ? access.seat : undefined
  const returningHome = !!seat
  if (!access.walkable(origin) || !access.canEnter(cell, returningHome)) return undefined
  if (originKey === goalKey) {
    if (!seat || (start.x === seat.x && start.y === seat.y)) return undefined
    return { cell, route: [start, seat], returningHome }
  }

  // The avatar can leave its current cell even if another member shares it at the picnic.
  const queue = [origin]
  const parents = new Map<string, LawnCell>([[originKey, origin]])
  for (let i = 0; i < queue.length && !parents.has(goalKey); i++) {
    const here = queue[i]!
    for (const [dc, dr] of neighbours) {
      const next = { col: here.col + dc, row: here.row + dr }
      const key = keyOf(next)
      if (parents.has(key) || !access.canEnter(next, returningHome)) continue
      parents.set(key, here)
      queue.push(next)
    }
  }
  if (!parents.has(goalKey)) return undefined

  const parent = parents.get(goalKey)!
  const route = [seat ?? tileCentre(cell.col, cell.row)]
  for (let at = parent; at !== origin; at = parents.get(keyOf(at))!) {
    route.push(tileCentre(at.col, at.row))
  }
  // Start at the actual feet, including when a walk was interrupted between tile centres.
  route.push(start)
  return { cell, route: route.reverse(), returningHome }
}
