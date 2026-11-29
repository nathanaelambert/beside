// Every island in one sea, as tile sprites in painter's order, shadow casters, lights and the
// grid that says where you can walk and sail. Positions are global cells: (u, v) on the iso
// axes, with art pixels of height (z) above the water.

import { SAIL, WALK, type SeaGrid } from "./islandMotion"
import { SEA_LEVEL, seaField, type SeaField } from "./sea"
import {
  cellKey,
  columnTop,
  isBlock,
  LEVEL,
  LANTERN_HEIGHT,
  LIGHTHOUSE_HEIGHT,
  parseKey,
  standHeight,
  type Cell,
  type Terrain,
} from "./terrain"
import { BELOW_ANCHOR, LIGHTHOUSE_OFF, LIGHTHOUSE_ON, spriteSource } from "../tiles/atlas"
import type { CliffCell } from "../tiles/shadows"
import { TILE_INFO } from "../tiles/tileInfo"

export const HALF_W = 16
export const HALF_H = 8
/** Tile cells are 32 x 32 px; the bottom of a tile's footprint centre sits at (16, 24). */
export const CELL = 32

export interface WorldIsland {
  id: string
  /** Yours to walk on, or a stranger's seen from the boat. */
  kind: "mine" | "stranger"
  terrain: Terrain
  /** Global cell of the island's cell (0, 0). */
  offset: Cell
  /** The lighthouse lamp. */
  light: boolean
}

export interface Caster {
  u: number
  v: number
  /** Height of the ground it stands on, in px. */
  z: number
  /** Footprint radius in tiles. */
  radius: number
  /** Height in px. */
  height: number
}

export interface Sprite {
  key: string
  /** Tile from the pack, or one of the extra sprites (see tiles/atlas). */
  tile: number
  /** Height of the sprite image in px. */
  h: number
  /** Top-left of the 32 x 32 cell, in world art pixels. */
  x: number
  y: number
  /** Screen point of the footprint centre at water level. */
  groundY: number
  /** Height of the sprite's base above the water, in px. */
  z: number
  /** Painter's order: back to front. */
  depth: number
  /** Part of the land surface: shadows fall on it. */
  ground: boolean
  /** Fades while the player is behind it (the lighthouse). */
  fade?: boolean
  caster?: Caster
  islandId: string
  cell: Cell
  /** The item this sprite draws, if it isn't part of the column. */
  itemId?: string
}

export interface Light {
  key: string
  u: number
  v: number
  z: number
  /** 0…1 per channel. */
  color: [number, number, number]
  /** Reach in tiles. */
  radius: number
  intensity: number
  islandId: string
  itemId?: string
}

/** Global cell to world art pixels at height z. */
export function worldPoint(u: number, v: number, z = 0) {
  "worklet"
  return { x: (u - v) * HALF_W, y: (u + v) * HALF_H - z }
}

export function hexColor(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Blocks of rock under the island's visible edges: deep enough that the water hides the end. */
export const ROCK_DEPTH = 3
const ROCKS = [11, 12, 13]

/** A rocky block for one spot in a cliff, mixed so the column doesn't repeat. */
function rockTile(c: number, r: number, depth: number) {
  const n =
    Math.abs(Math.imul((c * 73856093) ^ (r * 19349663) ^ (depth * 83492791), 2654435761)) >>> 0
  return ROCKS[n % ROCKS.length]!
}

/** The block under a grassy or bushy top: plain soil. */
const fillTile = (tile: number) => (tile >= 22 && tile <= 40 ? 21 : tile)

function sprite(
  island: WorldIsland,
  cell: Cell,
  tile: number,
  z: number,
  extra: Partial<Sprite> & { key: string },
): Sprite {
  const u = cell.c + island.offset.c
  const v = cell.r + island.offset.r
  const ground = worldPoint(u + 0.5, v + 0.5)
  const h = spriteSource(tile).height
  return {
    tile,
    h,
    x: ground.x - CELL / 2,
    y: ground.y - (h - BELOW_ANCHOR) - z,
    groundY: ground.y,
    z,
    depth: u + v,
    ground: false,
    islandId: island.id,
    cell,
    ...extra,
    key: `${island.id}:${extra.key}`,
  }
}

/** A prop's footprint and height, guessed from how much of its cell it fills. */
function propCaster(tile: number, u: number, v: number, z: number): Caster {
  const info = TILE_INFO[tile]!
  return {
    u,
    v,
    z,
    radius: Math.max(0.12, (info.width / CELL) * 0.42),
    height: Math.max(3, 28 - info.top),
  }
}

export interface World {
  sprites: Sprite[]
  lights: Light[]
  grid: SeaGrid
  /** Where land is, for the water. */
  field: SeaField
  /** Land cells at the islands' edges, which throw the islands' shadows onto the water. */
  cliffs: CliffCell[]
}

export function buildWorld(islands: readonly WorldIsland[]): World {
  const sprites: Sprite[] = []
  const lights: Light[] = []
  const cliffs: CliffCell[] = []
  for (const island of islands) {
    const { terrain } = island
    const lighthouseKey = cellKey(terrain.lighthouse.c, terrain.lighthouse.r)
    for (const [key, column] of Object.entries(terrain.columns)) {
      const cell = parseKey(key)
      const u = cell.c + island.offset.c + 0.5
      const v = cell.r + island.offset.r + 0.5
      if (column.height <= 0) continue
      const sea = (dc: number, dr: number) =>
        (terrain.columns[cellKey(cell.c + dc, cell.r + dr)]?.height ?? 0) <= 0
      if (sea(1, 0) || sea(-1, 0) || sea(0, 1) || sea(0, -1) || sea(1, 1) || sea(-1, -1))
        cliffs.push({ u: u - 0.5, v: v - 0.5, rise: columnTop(column) - SEA_LEVEL })
      // Below the waterline the island is a column of rock going down out of sight, so even
      // big waves never show its bottom. Only the edges you can see (front faces) need it.
      const land = (dc: number, dr: number) =>
        (terrain.columns[cellKey(cell.c + dc, cell.r + dr)]?.height ?? 0) > 0
      if (!land(1, 0) || !land(0, 1) || !land(1, 1))
        for (let depth = 1; depth <= ROCK_DEPTH; depth++)
          sprites.push(
            sprite(island, cell, rockTile(cell.c, cell.r, depth), -depth * LEVEL, {
              key: `${key}:rock:${depth}`,
              ground: true,
            }),
          )
      for (let level = 0; level < column.height; level++) {
        const top = level === column.height - 1
        sprites.push(
          sprite(island, cell, top ? column.tile : fillTile(column.tile), level * LEVEL, {
            key: `${key}:${level}`,
            ground: true,
          }),
        )
      }
      const base = columnTop(column)
      if (key === lighthouseKey) {
        sprites.push(
          sprite(island, cell, island.light ? LIGHTHOUSE_ON : LIGHTHOUSE_OFF, base, {
            key: `${key}:lighthouse`,
            fade: true,
            caster: { u, v, z: base, radius: 0.4, height: LIGHTHOUSE_HEIGHT },
          }),
        )
        if (island.light)
          lights.push({
            key: `${island.id}:lamp`,
            u,
            v,
            z: base + LANTERN_HEIGHT,
            color: [1, 0.82, 0.52],
            radius: 9,
            intensity: 0.95,
            islandId: island.id,
          })
      }
      for (const item of terrain.items[key] ?? []) {
        if (item.kind === "light") {
          lights.push({
            key: `${island.id}:${item.id}`,
            u,
            v,
            z: base + item.z,
            color: hexColor(item.color),
            radius: item.radius,
            intensity: 1.2,
            islandId: island.id,
            itemId: item.id,
          })
          continue
        }
        const block = isBlock(item.tile)
        const z = base + item.z
        sprites.push(
          sprite(island, cell, item.tile, z, {
            key: `${key}:${item.id}`,
            itemId: item.id,
            // Props stand in the middle of their cell: in front of whoever's behind it.
            depth: cell.c + island.offset.c + cell.r + island.offset.r + (block ? 0 : 1),
            caster: block
              ? { u, v, z, radius: 0.45, height: TILE_INFO[item.tile]!.block }
              : propCaster(item.tile, u, v, z),
          }),
        )
      }
    }
  }
  sprites.sort((a, b) => a.depth - b.depth || a.z - b.z || a.x - b.x)
  return { sprites, lights, grid: worldGrid(islands), field: seaField(islands), cliffs }
}

/**
 * Walk and sail flags for every cell around the islands. Your land is for walking (with the
 * height of each cell, so you can't climb cliffs), open water for sailing. Strangers' land and
 * rocks in the water are for neither.
 */
export function worldGrid(islands: readonly WorldIsland[], margin = 3): SeaGrid {
  if (!islands.length) return { c0: 0, r0: 0, cols: 0, rows: 0, cells: [], heights: [] }
  let minC = Infinity
  let minR = Infinity
  let maxC = -Infinity
  let maxR = -Infinity
  for (const island of islands)
    for (const key of Object.keys(island.terrain.columns)) {
      const { c, r } = parseKey(key)
      minC = Math.min(minC, c + island.offset.c)
      minR = Math.min(minR, r + island.offset.r)
      maxC = Math.max(maxC, c + island.offset.c)
      maxR = Math.max(maxR, r + island.offset.r)
    }
  const c0 = minC - margin
  const r0 = minR - margin
  const cols = maxC + margin - c0 + 1
  const rows = maxR + margin - r0 + 1
  const cells = new Array<number>(cols * rows).fill(SAIL)
  const heights = new Array<number>(cols * rows).fill(0)
  for (const island of islands)
    for (const [key, column] of Object.entries(island.terrain.columns)) {
      const { c, r } = parseKey(key)
      const index = (r + island.offset.r - r0) * cols + (c + island.offset.c - c0)
      if (column.height > 0 && island.kind === "mine") {
        cells[index] = WALK
        heights[index] = standHeight(island.terrain, c, r)
      } else cells[index] = 0
    }
  return { c0, r0, cols, rows, cells, heights }
}

/** Which island, and which of its cells, holds a global cell. */
export function islandAt(islands: readonly WorldIsland[], u: number, v: number) {
  const c = Math.floor(u)
  const r = Math.floor(v)
  for (const island of islands) {
    const cell = { c: c - island.offset.c, r: r - island.offset.r }
    const column = island.terrain.columns[cellKey(cell.c, cell.r)]
    if (column) return { island, cell, column }
  }
  return undefined
}

/** An island's painted area in world art pixels. */
export function islandRect(island: WorldIsland) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const key of Object.keys(island.terrain.columns)) {
    const { c, r } = parseKey(key)
    const p = worldPoint(c + island.offset.c + 0.5, r + island.offset.r + 0.5)
    minX = Math.min(minX, p.x - HALF_W)
    maxX = Math.max(maxX, p.x + HALF_W)
    minY = Math.min(minY, p.y - 48)
    maxY = Math.max(maxY, p.y + HALF_H)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/** The island whose land is nearest a global point, within a reach in tiles. */
export function islandNear(islands: readonly WorldIsland[], u: number, v: number, reach = 1.5) {
  let best: WorldIsland | undefined
  let bestDistance = reach
  for (const island of islands)
    for (const key of Object.keys(island.terrain.columns)) {
      const { c, r } = parseKey(key)
      const d = Math.hypot(c + island.offset.c + 0.5 - u, r + island.offset.r + 0.5 - v)
      if (d < bestDistance) {
        best = island
        bestDistance = d
      }
    }
  return best
}

/** Does a world point land on a sprite's opaque-ish shape? Blocks are hexagons, props boxes. */
export function spriteHit(s: Sprite, x: number, y: number) {
  const lx = x - s.x
  const ly = y - s.y
  if (lx < 0 || lx >= CELL || ly < 0 || ly >= s.h) return false
  // The lighthouse: a tower about 24 px wide.
  if (s.tile >= LIGHTHOUSE_ON) return ly >= s.h - 66 && Math.abs(lx - 16) <= 12
  const info = TILE_INFO[s.tile]!
  if (info.kind === "block" || info.kind === "water") {
    const a = Math.abs(lx - 16) / 16
    const top = 24 - info.block - 8 * (1 - a)
    return ly >= top && ly <= 24 + 8 * (1 - a)
  }
  return ly >= info.top && Math.abs(lx - 16) <= info.width / 2 + 1
}

/** The front-most sprite under a world point (the island's deep layer doesn't count). */
export function pickSprite(sprites: readonly Sprite[], x: number, y: number) {
  for (let i = sprites.length - 1; i >= 0; i--) {
    const s = sprites[i]!
    if (s.z >= 0 && spriteHit(s, x, y)) return s
  }
  return undefined
}
