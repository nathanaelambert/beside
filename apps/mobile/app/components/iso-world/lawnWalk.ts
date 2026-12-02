import { islandZoneAt, type ExpansionZoneId, type MeadowPoint } from "@beside/api-client/garden"

import { groundPointAt, tileCentre } from "./homeWorld"
import { CELL, type MapFrame, type ScreenPoint } from "./projection"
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

/**
 * The ground cell under a tap: flat tops and the stone steps (you walk up and down them).
 * Undefined over open sea and bare cliff, riser or pond-bank faces.
 */
export function lawnCellAt(frame: MapFrame, { x, y }: ScreenPoint): LawnCell | undefined {
  const { u, v, surface } = groundPointAt(frame, x, y)
  return surface === "top" || surface === "stair"
    ? { col: Math.floor(u), row: Math.floor(v) }
    : undefined
}

export function lawnAccess(
  map: TileMap,
  blocked: readonly LawnCell[],
  picnic?: { seat: MeadowPoint; members: readonly LawnCell[] },
  unlockedZones: Iterable<ExpansionZoneId> = [],
) {
  const scenery = new Set(blocked.map(keyOf))
  const members = new Set(picnic?.members.map(keyOf))
  const homeKey = picnic && keyOf(meadowCell(picnic.seat))
  const unlocked = new Set(unlockedZones)
  // On the organic island, locked expansions stay behind their trailhead barriers.
  const zones = new Map<string, boolean>()
  const open = ({ col, row }: LawnCell) => {
    if (!map.layout) return true
    const key = `${col}:${row}`
    let result = zones.get(key)
    if (result === undefined) {
      const zone = islandZoneAt(col + 0.5, row + 0.5)
      result = !!zone && (zone === "core" || unlocked.has(zone))
      zones.set(key, result)
    }
    return result
  }
  const walkable = (cell: LawnCell) => {
    const kind = tileAt(map, cell.col, cell.row)?.kind
    return (kind === "grass" || kind === "path" || kind === "blanket") && open(cell)
  }
  function canEnter(cell: LawnCell, sharing?: "home" | "blanket") {
    const key = keyOf(cell)
    return (
      walkable(cell) &&
      !scenery.has(key) &&
      (!members.has(key) ||
        (sharing === "home" && key === homeKey) ||
        (sharing === "blanket" && tileAt(map, cell.col, cell.row)?.kind === "blanket"))
    )
  }
  return { seat: picnic?.seat, homeKey, walkable, canEnter }
}

export type LawnAccess = ReturnType<typeof lawnAccess>
export type LawnWalk = NonNullable<ReturnType<typeof lawnWalk>>

export function canFollowWalk(
  access: LawnAccess,
  walk: LawnWalk,
  point: MeadowPoint,
  allowHome: boolean,
) {
  const cell = meadowCell(point)
  const key = keyOf(cell)
  if (allowHome && key === access.homeKey) return access.canEnter(cell, "home")
  return access.canEnter(cell, walk.sharedBlanket?.has(key) ? "blanket" : undefined)
}

/** Find a shortest route through the meadow's edge-connected, unoccupied cells. */
export function lawnWalk(
  access: LawnAccess,
  frame: MapFrame,
  start: MeadowPoint,
  tap: ScreenPoint,
) {
  const cell = lawnCellAt(frame, tap)
  if (!cell) return undefined
  const origin = meadowCell(start)
  const originKey = keyOf(origin)
  const goalKey = keyOf(cell)
  const seat = goalKey === access.homeKey ? access.seat : undefined
  const returningHome = !!seat
  if (!access.walkable(origin) || !access.canEnter(cell, returningHome ? "home" : undefined))
    return undefined
  if (originKey === goalKey) {
    if (!seat || (start.x === seat.x && start.y === seat.y)) return undefined
    return { cell, route: [start, seat], returningHome, sharedBlanket: undefined }
  }

  function search(throughBlanket: boolean) {
    const queue = [origin]
    const parents = new Map<string, LawnCell>([[originKey, origin]])
    for (let i = 0; i < queue.length; i++) {
      const here = queue[i]!
      for (const [dc, dr] of neighbours) {
        const next = { col: here.col + dc, row: here.row + dr }
        const key = keyOf(next)
        if (key === goalKey) return { parent: here, parents }
        if (parents.has(key) || !access.canEnter(next, throughBlanket ? "blanket" : undefined))
          continue
        parents.set(key, here)
        queue.push(next)
      }
    }
    return undefined
  }

  const openPath = search(false)
  const path = openPath ?? search(true)
  if (!path) return undefined
  // Allow only the shared blanket cells that were needed when the route was chosen.
  const sharedBlanket = openPath ? undefined : new Set<string>()
  const route = [seat ?? tileCentre(cell.col, cell.row)]
  for (let at = path.parent; at !== origin; at = path.parents.get(keyOf(at))!) {
    route.push(tileCentre(at.col, at.row))
    if (sharedBlanket && !access.canEnter(at)) sharedBlanket.add(keyOf(at))
  }
  // Start at the actual feet, including when a walk was interrupted between tile centres.
  route.push(start)
  return { cell, route: route.reverse(), returningHome, sharedBlanket }
}
