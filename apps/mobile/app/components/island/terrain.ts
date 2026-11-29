// An island built from the isometric tile pack. Each land cell is a column of stacked blocks;
// on top of a column sit items (more tiles, props, lights). The lighthouse and the port are
// special cells. Everything here is plain data, saved on the device and edited in the app.

import { random } from "./random"
import { TILE_INFO } from "../tiles/tileInfo"

export interface Cell {
  c: number
  r: number
}

/** Island cells span 0…ISLAND_SIZE - 1 on both axes. */
export const ISLAND_SIZE = 30
/** Screen height of one block, in art pixels. */
export const LEVEL = 8
export const PORT_TILE = 61
/** Art pixels from the lighthouse's base to the top of its roof. */
export const LIGHTHOUSE_HEIGHT = 54
/** Height of the lantern's centre above the base. */
export const LANTERN_HEIGHT = 42
/** Bumped when generated islands change shape, so saved ones are made again. */
export const TERRAIN_VERSION = 2

export interface Column {
  tile: number
  /** Blocks stacked from the water up. 0 sits in the water (rocks in the shallows). */
  height: number
}

export interface TileItem {
  id: string
  kind: "tile"
  tile: number
  /** Art pixels above the top of the column. */
  z: number
}

export interface LightItem {
  id: string
  kind: "light"
  z: number
  /** "#rrggbb". */
  color: string
  /** Reach in tiles. */
  radius: number
}

export type Item = TileItem | LightItem

export interface Terrain {
  version?: number
  columns: Record<string, Column>
  items: Record<string, Item[]>
  port: Cell
  lighthouse: Cell
}

export const cellKey = (c: number, r: number) => `${c},${r}`
export function parseKey(key: string): Cell {
  const [c, r] = key.split(",").map(Number) as [number, number]
  return { c, r }
}

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

export const isLand = (terrain: Terrain, c: number, r: number) =>
  (terrain.columns[cellKey(c, r)]?.height ?? 0) > 0

export const isBlock = (tile: number) => TILE_INFO[tile]?.kind === "block"

/** Art pixels from the water to the top of a column. */
export const columnTop = (column: Column | undefined) => (column ? column.height * LEVEL : 0)

/** Height of a tile item's own block (0 for props, flowers and flat tiles). */
const itemBlock = (item: Item) => (item.kind === "tile" ? (TILE_INFO[item.tile]?.block ?? 0) : 0)

/** Where feet rest on a cell, in art pixels above the water: the column plus any blocks on it. */
export function standHeight(terrain: Terrain, c: number, r: number) {
  const key = cellKey(c, r)
  const top = columnTop(terrain.columns[key])
  let stand = top
  for (const item of terrain.items[key] ?? [])
    if (item.kind === "tile" && isBlock(item.tile))
      stand = Math.max(stand, top + item.z + itemBlock(item))
  return stand
}

/** Top of everything stacked on a cell, so a new tile lands on the pile. */
export function stackTop(terrain: Terrain, c: number, r: number) {
  const key = cellKey(c, r)
  let top = 0
  for (const item of terrain.items[key] ?? [])
    if (item.kind === "tile") top = Math.max(top, item.z + Math.max(itemBlock(item), LEVEL))
  if (key === cellKey(terrain.lighthouse.c, terrain.lighthouse.r)) top += LIGHTHOUSE_HEIGHT
  return top
}

export const landCells = (terrain: Terrain) =>
  Object.entries(terrain.columns)
    .filter(([, column]) => column.height > 0)
    .map(([key]) => parseKey(key))

/** Every cell the island takes up, rocks in the shallows included (for placement). */
export const footprint = (terrain: Terrain) => Object.keys(terrain.columns).map(parseKey)

const isOpen = (terrain: Terrain, c: number, r: number) => !terrain.columns[cellKey(c, r)]

/**
 * Sea cells beside the island where a new tile may go. Never next to the port, so boats can
 * always reach it.
 */
export function shoreCells(terrain: Terrain): Cell[] {
  const found = new Map<string, Cell>()
  for (const { c, r } of landCells(terrain))
    for (const [dc, dr] of NEIGHBOURS) {
      const n = { c: c + dc, r: r + dr }
      if (!isOpen(terrain, n.c, n.r)) continue
      if (Math.abs(n.c - terrain.port.c) + Math.abs(n.r - terrain.port.r) <= 2) continue
      found.set(cellKey(n.c, n.r), n)
    }
  return [...found.values()]
}

/** The closest shore cell to a point, if it's within reach. */
export function nearestShore(terrain: Terrain, u: number, v: number, reach = 1.6) {
  let best: Cell | undefined
  let bestDistance = reach
  for (const cell of shoreCells(terrain)) {
    const d = Math.hypot(cell.c + 0.5 - u, cell.r + 0.5 - v)
    if (d < bestDistance) {
      best = cell
      bestDistance = d
    }
  }
  return best
}

/** A screen direction (0 right, then clockwise in eighths) as a unit step in cells. */
export function lookStep(look: number) {
  const angle = (look * Math.PI) / 4
  const sx = Math.cos(angle)
  const sy = Math.sin(angle)
  // Screen x is (u - v) * 16 and screen y is (u + v) * 8.
  const u = (sx / 16 + sy / 8) / 2
  const v = (sy / 8 - sx / 16) / 2
  const length = Math.hypot(u, v)
  return { u: u / length, v: v / length }
}

/**
 * The sea cell in front of someone looking one way: of the shore cells within reach, the one
 * that lines up best with where they look (and, among those, the nearest).
 */
export function shoreAhead(terrain: Terrain, u: number, v: number, look: number, reach = 3) {
  const dir = lookStep(look)
  let best: Cell | undefined
  let bestScore = -Infinity
  for (const cell of shoreCells(terrain)) {
    const du = cell.c + 0.5 - u
    const dv = cell.r + 0.5 - v
    const distance = Math.hypot(du, dv)
    if (distance > reach || distance < 0.01) continue
    const along = (du * dir.u + dv * dir.v) / distance
    // Within 46 degrees of the line of sight (screen left and right run diagonally across
    // the grid, so the cells beside them sit at 45); lining up matters more than distance.
    if (along < 0.69) continue
    const score = 2 * along - 0.3 * distance
    if (score > bestScore) {
      best = cell
      bestScore = score
    }
  }
  return best
}

/** Open water next to the port, nearest the island's edge: where the boat is launched. */
export function launchCell(terrain: Terrain): Cell | undefined {
  const { c, r } = terrain.port
  const options: Cell[] = []
  for (const [dc, dr] of [...NEIGHBOURS, [1, 1], [-1, 1], [1, -1], [-1, -1]] as const)
    if (isOpen(terrain, c + dc, r + dr)) options.push({ c: c + dc, r: r + dr })
  // Prefer the front (the bottom of the screen) so the boat is in view.
  return options.sort((a, b) => b.c + b.r - (a.c + a.r))[0]
}

/** Smooth 2D value noise in 0…1, from a lattice of random values. */
function valueNoise(next: () => number, size: number) {
  const lattice = Array.from({ length: (size + 2) * (size + 2) }, next)
  const at = (x: number, y: number) => lattice[y * (size + 2) + x]!
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (x: number, y: number) => {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const tx = smooth(x - x0)
    const ty = smooth(y - y0)
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx
    return a + (b - a) * ty
  }
}

const pick = <T>(next: () => number, list: readonly T[]) => list[Math.floor(next() * list.length)]!

const COAST_TILES = [0, 1, 2, 4, 5, 9, 10]
const MEADOW_TILES = [22, 23, 24, 37, 38, 39]
const FIELD_TILES = [22, 24, 27, 28, 37, 38, 39, 40]
const HILL_TILES = [29, 30, 31, 32, 33, 34, 35, 36]
const FLOWERS = [41, 42, 44, 46, 47, 45, 43]
const LOGS = [48, 49, 50, 51, 52]
const SHORE_ROCKS = [53, 54, 56, 58, 64, 65, 67]

/** Land cells in one piece: the biggest group of land touching sideways. */
function largestComponent(land: Set<string>) {
  const seen = new Set<string>()
  let best: string[] = []
  for (const start of land) {
    if (seen.has(start)) continue
    const group = [start]
    seen.add(start)
    for (let i = 0; i < group.length; i++) {
      const { c, r } = parseKey(group[i]!)
      for (const [dc, dr] of NEIGHBOURS) {
        const key = cellKey(c + dc, r + dr)
        if (land.has(key) && !seen.has(key)) {
          seen.add(key)
          group.push(key)
        }
      }
    }
    if (group.length > best.length) best = group
  }
  return new Set(best)
}

/** Steps to the nearest water for every land cell (1 on the shore). */
function shoreDistance(land: Set<string>) {
  const distance = new Map<string, number>()
  const queue: Cell[] = []
  for (const key of land) {
    const { c, r } = parseKey(key)
    if (NEIGHBOURS.some(([dc, dr]) => !land.has(cellKey(c + dc, r + dr)))) {
      distance.set(key, 1)
      queue.push({ c, r })
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const { c, r } = queue[i]!
    const d = distance.get(cellKey(c, r))!
    for (const [dc, dr] of NEIGHBOURS) {
      const key = cellKey(c + dc, r + dr)
      if (land.has(key) && !distance.has(key)) {
        distance.set(key, d + 1)
        queue.push({ c: c + dc, r: r + dr })
      }
    }
  }
  return distance
}

/**
 * A new island inside a 30 x 30 square: a lumpy coast with a cape and a bay, sand on the
 * shore, meadows inland and bushy hills in the middle, a lighthouse on the cape and a port on
 * the near shore.
 */
export function generateTerrain(seed: number): Terrain {
  const next = random(seed)
  const noise = valueNoise(next, 8)
  const coastNoise = valueNoise(next, 8)
  const centre = (ISLAND_SIZE - 1) / 2
  const capeAngle = Math.PI * (1.05 + next() * 0.5) // toward the back of the screen
  const bayAngle = capeAngle + Math.PI * (0.7 + next() * 0.6)
  const bay = {
    c: centre + Math.cos(bayAngle) * 9,
    r: centre + Math.sin(bayAngle) * 9,
    radius: 3 + next() * 2,
  }

  // Two overlapping lobes with a wobbly coast, a long cape and a bay bitten out of one side.
  const lobeAngle = next() * Math.PI * 2
  const lobes = [
    { c: centre + Math.cos(lobeAngle) * 4, r: centre + Math.sin(lobeAngle) * 4, size: 9.5 },
    {
      c: centre - Math.cos(lobeAngle) * 5,
      r: centre - Math.sin(lobeAngle) * 5,
      size: 6.5 + next() * 2,
    },
  ]
  const cape = { c: centre + Math.cos(capeAngle) * 12, r: centre + Math.sin(capeAngle) * 12 }
  const toSegment = (c: number, r: number) => {
    const ax = cape.c - centre
    const ay = cape.r - centre
    const t = Math.max(
      0,
      Math.min(1, ((c - centre) * ax + (r - centre) * ay) / (ax * ax + ay * ay)),
    )
    return { d: Math.hypot(c - centre - ax * t, r - centre - ay * t), t }
  }
  let land = new Set<string>()
  for (let r = 1; r < ISLAND_SIZE - 1; r++)
    for (let c = 1; c < ISLAND_SIZE - 1; c++) {
      const lobe = Math.max(...lobes.map((l) => 1 - Math.hypot(c - l.c, r - l.r) / l.size))
      const arm = toSegment(c, r)
      const capeField = 1 - arm.d / (2.2 - arm.t * 1.2)
      const wobble = 0.55 * (noise(c / 4, r / 4) - 0.5) + 0.25 * (coastNoise(c / 2, r / 2) - 0.5)
      const inBay = Math.hypot(c - bay.c, r - bay.r) < bay.radius
      if (Math.max(lobe + wobble, capeField) > 0 && !inBay) land.add(cellKey(c, r))
    }
  land = largestComponent(land)
  // Fill puddles too small to be a pond.
  const sea = new Set<string>()
  for (let r = 0; r < ISLAND_SIZE; r++)
    for (let c = 0; c < ISLAND_SIZE; c++) if (!land.has(cellKey(c, r))) sea.add(cellKey(c, r))
  const open = new Set<string>()
  const queue = [cellKey(0, 0)]
  open.add(queue[0]!)
  for (let i = 0; i < queue.length; i++) {
    const { c, r } = parseKey(queue[i]!)
    for (const [dc, dr] of NEIGHBOURS) {
      const key = cellKey(c + dc, r + dr)
      if (sea.has(key) && !open.has(key)) {
        open.add(key)
        queue.push(key)
      }
    }
  }
  for (const key of sea) if (!open.has(key)) land.add(key)

  const distance = shoreDistance(land)
  const columns: Record<string, Column> = {}
  const items: Record<string, Item[]> = {}
  for (const key of land) {
    const { c, r } = parseKey(key)
    const d = distance.get(key)!
    // Flat land: one block everywhere. Inland the ground turns from meadow to field to bush.
    const bush = noise(c / 4 + 3, r / 4 + 3)
    const tile =
      d === 1
        ? pick(next, COAST_TILES)
        : d <= 2
          ? pick(next, MEADOW_TILES)
          : d > 4 && bush > 0.45
            ? pick(next, HILL_TILES)
            : pick(next, FIELD_TILES)
    columns[key] = { tile, height: 1 }
  }

  // The lighthouse stands on the cape: the shore cell with the most sea around it.
  const shore = [...land].filter((key) => distance.get(key) === 1).map(parseKey)
  const seaAround = ({ c, r }: Cell) => {
    let count = 0
    for (let dr = -2; dr <= 2; dr++)
      for (let dc = -2; dc <= 2; dc++) if (!land.has(cellKey(c + dc, r + dr))) count++
    return count
  }
  const lighthouse = [...shore].sort(
    (a, b) => seaAround(b) - seaAround(a) || a.c + a.r - (b.c + b.r),
  )[0]!
  // The port is on the near shore (bottom of the screen), facing open water.
  const port = [...shore]
    .filter(({ c, r }) => !land.has(cellKey(c + 1, r)) || !land.has(cellKey(c, r + 1)))
    .filter(({ c, r }) => Math.hypot(c - lighthouse.c, r - lighthouse.r) > 6)
    .sort((a, b) => b.c + b.r - (a.c + a.r) || a.c - b.c)[0]!
  columns[cellKey(port.c, port.r)] = { tile: PORT_TILE, height: 1 }
  // Give the lighthouse firm ground.
  columns[cellKey(lighthouse.c, lighthouse.r)] = { tile: 63, height: 1 }

  // Flowers, logs and rocks, kept clear of the lighthouse door and the port.
  let id = 0
  for (const key of land) {
    const { c, r } = parseKey(key)
    if (Math.hypot(c - lighthouse.c, r - lighthouse.r) < 2.5) continue
    if (Math.hypot(c - port.c, r - port.r) < 2.5) continue
    const roll = next()
    const d = distance.get(key)!
    const tile =
      d === 1
        ? roll < 0.12
          ? pick(next, SHORE_ROCKS)
          : undefined
        : roll < 0.16
          ? pick(next, FLOWERS)
          : roll < 0.2
            ? pick(next, LOGS)
            : roll < 0.23
              ? pick(next, SHORE_ROCKS)
              : undefined
    if (tile !== undefined) items[key] = [{ id: `prop-${id++}`, kind: "tile", tile, z: 0 }]
  }
  return { version: TERRAIN_VERSION, columns, items, port, lighthouse }
}

/**
 * Drop what the tile pack no longer has (the partly submerged tiles were removed) and cells
 * that sat in the water, keeping everything else as it was.
 */
export function sanitizeTerrain(terrain: Terrain): Terrain {
  const known = (tile: number) => tile >= 0 && tile < TILE_INFO.length
  let changed = false
  const columns: Record<string, Column> = {}
  for (const [key, column] of Object.entries(terrain.columns)) {
    if (column.height < 1 || !known(column.tile)) changed = true
    else columns[key] = column
  }
  const items: Record<string, Item[]> = {}
  for (const [key, list] of Object.entries(terrain.items)) {
    const kept = columns[key] ? list.filter((item) => item.kind !== "tile" || known(item.tile)) : []
    if (kept.length !== list.length) changed = true
    if (kept.length) items[key] = kept
  }
  return changed ? { ...terrain, columns, items } : terrain
}

/** The land cell in front of the lighthouse door, where you start. */
export function doorstep(terrain: Terrain): Cell {
  const { c, r } = terrain.lighthouse
  const options = [
    { c: c + 1, r: r + 1 },
    { c: c + 1, r },
    { c, r: r + 1 },
    { c: c - 1, r: r + 1 },
    { c: c + 1, r: r - 1 },
    { c: c - 1, r },
    { c, r: r - 1 },
  ]
  return options.find((cell) => isLand(terrain, cell.c, cell.r)) ?? terrain.lighthouse
}

let itemCount = 0
export const newItemId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${itemCount++}`
