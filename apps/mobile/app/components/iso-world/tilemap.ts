import {
  Ground,
  groundAt,
  ISLAND_MAX_COL,
  ISLAND_MAX_ROW,
  ISLAND_MIN_COL,
  ISLAND_MIN_ROW,
  islandCellKind,
  islandHeightAt,
  MEADOW_LAYOUT_ID,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "@beside/api-client/garden"

import { hash } from "./bitmap"
import { CELL, LEVEL } from "./projection"

export type TileKind = "grass" | "forest" | "path" | "water" | "sand" | "dock" | "blanket" | "void"
export type CoastMaterial = "sandstone" | "granite" | "slate"

export interface Tile {
  col: number
  row: number
  kind: TileKind
  /** Elevation of the top face in art pixels: forest blocks rise, the pond sinks. */
  lift: number
  /** Stable per-tile random value for texture and prop variety. */
  seed: number
}

export interface TileMap {
  cols: number
  rows: number
  /** Signed origin of the tile grid; tiles[0] is (minCol, minRow). Defaults to (0, 0). */
  minCol?: number
  minRow?: number
  tiles: Tile[]
  /** The shared organic island layout, painted by the raycast coast renderer. */
  layout?: typeof MEADOW_LAYOUT_ID
  coast?: CoastMaterial
  coastFinish?: "picnic-headland"
  /** Opt-in surface art; tile shape, elevations and placement are unchanged. */
  art?: "detailed"
  /** Native detail over the existing home picnic and pond pixels. */
  surfaceFinish?: "fine-grain"
}

/** Inclusive-exclusive tile extents of a map, honouring signed origins. */
export function mapBounds(map: Pick<TileMap, "cols" | "rows" | "minCol" | "minRow">) {
  const minCol = map.minCol ?? 0
  const minRow = map.minRow ?? 0
  return { minCol, minRow, endCol: minCol + map.cols, endRow: minRow + map.rows }
}

export function tileAt(map: TileMap, col: number, row: number): Tile | undefined {
  const c = col - (map.minCol ?? 0)
  const r = row - (map.minRow ?? 0)
  if (c < 0 || r < 0 || c >= map.cols || r >= map.rows) return undefined
  const tile = map.tiles[r * map.cols + c]
  return tile?.kind === "void" ? undefined : tile
}

export const liftFor = (kind: TileKind) => (kind === "forest" ? LEVEL : kind === "water" ? -3 : 0)

export function makeTile(col: number, row: number, kind: TileKind): Tile {
  return { col, row, kind, lift: liftFor(kind), seed: hash(col, row, 41) }
}

/** Classify one meadow cell from its pixel census. Order matters: rarer features win. */
export function classifyCell(counts: Record<number, number>, total: number): TileKind {
  const share = (kind: number) => (counts[kind] ?? 0) / total
  if (share(Ground.Water) >= 0.5) return "water"
  if (share(Ground.Dock) >= 0.2) return "dock"
  if (share(Ground.Blanket) >= 0.35) return "blanket"
  if (share(Ground.Woods) >= 0.5) return "forest"
  if (share(Ground.Path) >= 0.22) return "path"
  if (share(Ground.Water) + share(Ground.Shore) >= 0.3) return "sand"
  return "grass"
}

let meadow: TileMap | undefined

/**
 * The home base island: the shared meadow terrain sampled into 16 × 16 pixel cells. Placement
 * rules still read the meadow itself (the same code the API runs), so what is plantable never
 * depends on this rendering.
 */
export function meadowTileMap(): TileMap {
  if (meadow) return meadow
  const cols = WORLD_WIDTH / CELL
  const rows = WORLD_HEIGHT / CELL
  const tiles: Tile[] = []
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const counts: Record<number, number> = {}
      for (let y = 0; y < CELL; y++)
        for (let x = 0; x < CELL; x++) {
          const kind = groundAt(col * CELL + x, row * CELL + y, "group")
          counts[kind] = (counts[kind] ?? 0) + 1
        }
      tiles.push(makeTile(col, row, classifyCell(counts, CELL * CELL)))
    }
  meadow = { cols, rows, tiles }
  return meadow
}

let island: TileMap | undefined

/**
 * The whole organic home island (meadow-v1), from (-10, -7) to (25, 18). Cells come straight from
 * the shared layout, so the core meadow keeps its exact census, and every expansion cell is
 * classified by the same rules the API uses. Woodland now sits at ground level (its canopy is
 * drawn as trees), the pond stays sunk, and Mossback's terraces rise in eight-pixel steps.
 */
export function islandTileMap(): TileMap {
  if (island) return island
  const cols = ISLAND_MAX_COL - ISLAND_MIN_COL + 1
  const rows = ISLAND_MAX_ROW - ISLAND_MIN_ROW + 1
  const tiles: Tile[] = []
  for (let row = ISLAND_MIN_ROW; row <= ISLAND_MAX_ROW; row++)
    for (let col = ISLAND_MIN_COL; col <= ISLAND_MAX_COL; col++) {
      const kind = islandCellKind(col, row)
      const tile = makeTile(col, row, kind)
      if (kind === "forest") tile.lift = 0
      else if (kind !== "void" && kind !== "water")
        tile.lift = Math.max(0, islandHeightAt(col + 0.5, row + 0.5))
      tiles.push(tile)
    }
  island = {
    cols,
    rows,
    minCol: ISLAND_MIN_COL,
    minRow: ISLAND_MIN_ROW,
    tiles,
    layout: MEADOW_LAYOUT_ID,
  }
  return island
}

/** Build a small hand-authored map from rows of characters (used by the activity vignette). */
export function tileMapFromRows(rows: string[]): TileMap {
  const kinds: Record<string, TileKind> = {
    ".": "void",
    "g": "grass",
    "f": "forest",
    "p": "path",
    "w": "water",
    "s": "sand",
    "d": "dock",
    "b": "blanket",
  }
  const tiles = rows.flatMap((line, row) =>
    [...line].map((char, col) => makeTile(col, row, kinds[char] ?? "grass")),
  )
  return { cols: rows[0]!.length, rows: rows.length, tiles }
}
