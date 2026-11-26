import { lighthouse, pierCells, portPost } from "./islandArt"
import {
  cellKey,
  findCell,
  isWalkable,
  parseKey,
  shapeBounds,
  type Cell,
  type IslandShape,
} from "./islandLayout"
import { mapFrame, type MapFrame } from "../iso-world/projection"
import { roofColorOrder } from "../iso-world/props"
import {
  avatarDrawable,
  houseDrawable,
  sortDrawables,
  spriteDrawable,
  type Drawable,
} from "../iso-world/scene"
import { makeTile, type TileKind, type TileMap } from "../iso-world/tilemap"
import type { Avatar } from "../pixel-world/avatars"

export interface IslandActivity {
  id: string
  name: string
  open?: boolean
  cell: Cell
}

export interface IslandScene extends IslandGround {
  /** Everything standing on the island except the player, in painter's order. */
  drawables: Drawable[]
}

const LIGHTHOUSE_KEY = "lighthouse"
export const isLighthouse = (drawable: Drawable) =>
  drawable.key === LIGHTHOUSE_KEY || drawable.key.endsWith(`:${LIGHTHOUSE_KEY}`)

/** Map tile kinds: land is meadow, the harbour is water with plank piers, the entrance a dock. */
function tileKind(cell: string | undefined, pier: boolean): TileKind {
  if (!cell) return "void"
  if (cell === "port") return pier ? "dock" : "water"
  if (cell === "entrance") return "quay"
  return "grass"
}

/** Other members stand on the meadow around the lighthouse, nearest first. */
export function memberSpots(shape: IslandShape, count: number) {
  const light = findCell(shape, "lighthouse")!
  const spots = [...shape.entries()]
    .filter(([, cell]) => cell === "grass")
    .map(([key]) => parseKey(key))
    .sort(
      (a, b) =>
        Math.hypot(a.c - light.c, a.r - light.r) - Math.hypot(b.c - light.c, b.r - light.r) ||
        a.r - b.r ||
        a.c - b.c,
    )
  return spots.slice(0, count).map(({ c, r }) => ({ u: c + 0.5, v: r + 0.6 }))
}

export interface IslandGround {
  map: TileMap
  frame: MapFrame
  /** Island cell of map column/row 0. */
  origin: Cell
  /** One byte per map tile: 1 where the player may stand. */
  walkable: number[]
  lighthouse: Cell
  entrance: Cell
  /** Port cells covered by pier planks ("c,r"): boats can't cross them. */
  piers: Set<string>
}

/** The painted ground: rebuilt only when the island's shape or port level changes. */
export function buildIslandGround(shape: IslandShape, portLevel: number): IslandGround {
  const bounds = shapeBounds(shape)
  const origin = { c: bounds.minC, r: bounds.minR }
  const piers = new Set(pierCells(portLevel).map(([c, r]) => cellKey(c, r)))
  const tiles = []
  const walkable: number[] = []
  for (let row = 0; row < bounds.rows; row++)
    for (let col = 0; col < bounds.cols; col++) {
      const key = cellKey(col + origin.c, row + origin.r)
      const cell = shape.get(key)
      tiles.push(makeTile(col, row, tileKind(cell, piers.has(key))))
      walkable.push(isWalkable(cell) ? 1 : 0)
    }
  const map: TileMap = { cols: bounds.cols, rows: bounds.rows, tiles }
  return {
    map,
    frame: mapFrame(map.cols, map.rows, { top: 72, side: 40, bottom: 28 }),
    origin,
    walkable,
    lighthouse: findCell(shape, "lighthouse")!,
    entrance: findCell(shape, "entrance")!,
    piers,
  }
}

/** Map tile coordinates of an island cell. */
export const toMap = (ground: Pick<IslandGround, "origin">, cell: Cell) => ({
  col: cell.c - ground.origin.c,
  row: cell.r - ground.origin.r,
})

export function buildIslandScene({
  ground,
  shape,
  portLevel,
  light,
  doorOpen,
  members,
  activities,
}: {
  ground: IslandGround
  shape: IslandShape
  portLevel: number
  light: boolean
  doorOpen: boolean
  /** Members other than the player. */
  members: Avatar[]
  activities: IslandActivity[]
}): IslandScene {
  const { map, frame, origin } = ground
  const lh = toMap(ground, ground.lighthouse)
  const en = toMap(ground, ground.entrance)
  const spots = memberSpots(shape, members.length)
  const drawables: Drawable[] = [
    spriteDrawable(frame, LIGHTHOUSE_KEY, lighthouse({ light, doorOpen }), {
      u: lh.col + 0.5,
      v: lh.row + 0.5,
      lift: 0,
    }),
    // At the far end of the first dock, out of the way of anyone at the entrance.
    spriteDrawable(frame, "port-post", portPost(portLevel), {
      u: en.col + 0.5,
      v: en.row + 1.85,
      lift: 0,
    }),
    ...activities.map(({ id, open, cell }, index) => {
      const { col, row } = toMap(ground, cell)
      const roof = roofColorOrder[index % roofColorOrder.length]!
      return houseDrawable(frame, map, id, col, row, roof, !!open)
    }),
    ...members.map((avatar, index) => {
      const spot = spots[index] ?? { u: ground.lighthouse.c + 0.5, v: ground.lighthouse.r + 1.6 }
      return avatarDrawable(frame, map, avatar, spot.u - origin.c, spot.v - origin.r)
    }),
  ]
  return { ...ground, drawables: sortDrawables(drawables) }
}
