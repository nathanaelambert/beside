// All islands in one sea. Each island keeps its own map and painted ground; this module puts
// them at their placement offsets on a shared iso grid, merges their sprites into one painter's
// order, and builds the grid that says where you can walk and where you can sail.

import { cellKey, type Cell, type IslandShape } from "./islandLayout"
import { HARBOUR, SAIL, WALK, type SeaGrid } from "./islandMotion"
import type { IslandScene } from "./islandScene"
import { HALF_H, HALF_W } from "../iso-world/projection"
import type { Drawable } from "../iso-world/scene"

export interface SeaIsland {
  id: string
  /** Yours to walk on, or a stranger's seen from the deep sea. */
  kind: "mine" | "stranger"
  shape: IslandShape
  scene: IslandScene
  /** Global cell of the island's cell (0, 0). */
  offset: Cell
}

/** Global cell to global art pixels (the sea's own frame). */
export function seaPoint(u: number, v: number, lift = 0) {
  "worklet"
  return { x: (u - v) * HALF_W, y: (u + v) * HALF_H - lift }
}

/** Where to draw an island's map frame so its tiles land on their global cells. */
export function islandTranslate(island: Pick<SeaIsland, "scene" | "offset">) {
  const { scene, offset } = island
  const c = scene.origin.c + offset.c
  const r = scene.origin.r + offset.r
  return {
    x: (c - r) * HALF_W - scene.frame.originX,
    y: (c + r) * HALF_H - scene.frame.originY,
  }
}

/** Global cell of the island's map cell (col, row) shift: the depth every sprite gains. */
const depthShift = (island: SeaIsland) =>
  island.scene.origin.c + island.offset.c + island.scene.origin.r + island.offset.r

/** Every island's sprites in one painter's order, in global art pixels. */
export function seaDrawables(islands: readonly SeaIsland[]): Drawable[] {
  return islands
    .flatMap((island) => {
      const t = islandTranslate(island)
      const shift = depthShift(island)
      return island.scene.drawables.map((d) => ({
        ...d,
        key: `${island.id}:${d.key}`,
        depth: d.depth + shift,
        x: d.x + t.x,
        y: d.y + t.y,
        baseX: d.baseX + t.x,
        baseY: d.baseY + t.y,
        top: d.top + t.y,
      }))
    })
    .sort((a, b) => a.depth - b.depth || a.baseX - b.baseX)
}

/** Which island (and which of its cells) is at a global cell. */
export function islandAt(islands: readonly SeaIsland[], u: number, v: number) {
  const c = Math.floor(u)
  const r = Math.floor(v)
  for (const island of islands) {
    const cell = { c: c - island.offset.c, r: r - island.offset.r }
    const kind = island.shape.get(cellKey(cell.c, cell.r))
    if (kind) return { island, cell, kind }
  }
  return undefined
}

export function islandBounds(island: SeaIsland) {
  const { origin, map } = island.scene
  return {
    minC: origin.c + island.offset.c,
    minR: origin.r + island.offset.r,
    maxC: origin.c + island.offset.c + map.cols - 1,
    maxR: origin.r + island.offset.r + map.rows - 1,
  }
}

/** The island whose bounding box (with a little slack) contains a global point. */
export function islandNear(islands: readonly SeaIsland[], u: number, v: number, slack = 0.5) {
  return islands.find((island) => {
    const b = islandBounds(island)
    return (
      u >= b.minC - slack &&
      v >= b.minR - slack &&
      u <= b.maxC + 1 + slack &&
      v <= b.maxR + 1 + slack
    )
  })
}

/** An island's painted area in global art pixels, for "is anything on screen" checks. */
export function islandRect(island: SeaIsland) {
  const t = islandTranslate(island)
  return { x: t.x, y: t.y, width: island.scene.frame.width, height: island.scene.frame.height }
}

/**
 * Walk and sail flags for every cell around the islands. Land and the port entrance are for
 * walking; open sea and the harbour's open water (not its piers) are for sailing.
 */
export function seaGrid(islands: readonly SeaIsland[], margin = 2): SeaGrid {
  if (!islands.length) return { c0: 0, r0: 0, cols: 0, rows: 0, cells: [] }
  const bounds = islands.map(islandBounds)
  const c0 = Math.min(...bounds.map((b) => b.minC)) - margin
  const r0 = Math.min(...bounds.map((b) => b.minR)) - margin
  const cols = Math.max(...bounds.map((b) => b.maxC)) + margin - c0 + 1
  const rows = Math.max(...bounds.map((b) => b.maxR)) + margin - r0 + 1
  const cells = new Array<number>(cols * rows).fill(SAIL)
  for (const island of islands)
    for (const [key, kind] of island.shape) {
      const [c, r] = key.split(",").map(Number) as [number, number]
      const index = (r + island.offset.r - r0) * cols + (c + island.offset.c - c0)
      if (kind === "port") cells[index] = island.scene.piers.has(key) ? 0 : SAIL | HARBOUR
      else if (island.kind === "mine") cells[index] = WALK
      // Strangers' land can't be walked on: you only see it from the water.
      else cells[index] = 0
    }
  return { c0, r0, cols, rows, cells }
}

/** A harbour cell next to an island's entrance, to launch the boat from. */
export function launchCell(island: SeaIsland): Cell | undefined {
  const { entrance, piers } = island.scene
  const candidates = [...island.shape.entries()]
    .filter(([key, kind]) => kind === "port" && !piers.has(key))
    .map(([key]) => {
      const [c, r] = key.split(",").map(Number) as [number, number]
      return { c, r }
    })
    .sort(
      (a, b) =>
        Math.hypot(a.c - entrance.c, a.r - entrance.r) -
          Math.hypot(b.c - entrance.c, b.r - entrance.r) ||
        a.r - b.r ||
        a.c - b.c,
    )
  const cell = candidates[0]
  return cell && { c: cell.c + island.offset.c, r: cell.r + island.offset.r }
}
