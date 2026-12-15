import {
  checkMeadowPlacement,
  type ExpansionZoneId,
  type MeadowPoint,
} from "@beside/api-client/garden"

import { tileCentre } from "./homeWorld"
import { lawnWalk, meadowCell, type LawnAccess } from "./lawnWalk"
import { isoToScreen, type MapFrame } from "./projection"
import { opaqueAt, type Drawable } from "./scene"
import { tileAt, type TileMap } from "./tilemap"

/** Try nearby legal lawn tiles; never point through scenery or over an inaccessible gap. */
export function introWalkSpot(
  map: TileMap,
  frame: MapFrame,
  drawables: readonly Drawable[],
  access: LawnAccess,
  start: MeadowPoint,
  occupied: readonly MeadowPoint[],
  zones: readonly ExpansionZoneId[],
) {
  const origin = meadowCell(start)
  const distance = (p: typeof origin) => Math.abs(p.col - origin.col) + Math.abs(p.row - origin.row)
  const choices: (typeof origin)[] = []
  for (let row = origin.row - 7; row <= origin.row + 7; row++) {
    for (let col = origin.col - 7; col <= origin.col + 7; col++) {
      const p = { col, row }
      if (distance(p) >= 2 && distance(p) <= 7 && access.canEnter(p)) choices.push(p)
    }
  }
  choices.sort((a, b) => Math.abs(distance(a) - 3) - Math.abs(distance(b) - 3))
  for (const tile of choices) {
    if (checkMeadowPlacement(tileCentre(tile.col, tile.row), occupied, zones)) continue
    const tap = isoToScreen(
      frame,
      tile.col + 0.5,
      tile.row + 0.5,
      tileAt(map, tile.col, tile.row)?.lift ?? 0,
    )
    if (drawables.some((d) => opaqueAt(d, tap.x, tap.y))) continue
    const route = lawnWalk(access, frame, start, tap)
    if (route && route.cell.col === tile.col && route.cell.row === tile.row) return { tile, tap }
  }
  return undefined
}
