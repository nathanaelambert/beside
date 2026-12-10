import {
  checkMeadowPlacement,
  meadowPlacements,
  type ExpansionZoneId,
  type MeadowPoint,
  type PlacementRejection,
} from "@beside/api-client/garden"

import { surfacePoint, type SurfaceKind } from "./coastPaint"
import { CELL, screenToIso, type MapFrame } from "./projection"

export interface GroundPoint {
  u: number
  v: number
  /**
   * What the pixel shows: a flat ground top, a stone stair face, a cliff / riser / bank face, or
   * the open sea. Off the organic island every tap is on the flat lawn plane ("top").
   */
  surface: SurfaceKind
  /**
   * True where you can stand: a flat top or a stair face. False over open sea and bare cliff,
   * riser or bank faces, so a tap never falls through to a tile behind or above that pixel.
   */
  ground: boolean
}

/**
 * The ground point under a frame pixel. On the organic island this is the visible surface from
 * the raycast (so a tap on a raised terrace lands on that terrace, and a tap on its stone steps
 * stays walkable); elsewhere the lawn plane.
 */
export function groundPointAt(frame: MapFrame, x: number, y: number): GroundPoint {
  if (frame.layout) {
    const point = surfacePoint(frame, x, y)
    if (!point) return { ...screenToIso(frame, x, y), surface: "sea", ground: false }
    const { u, v, surface } = point
    return { u, v, surface, ground: surface === "top" || surface === "stair" }
  }
  return { ...screenToIso(frame, x, y), surface: "top", ground: true }
}

const mod = (n: number, m: number) => ((n % m) + m) % m

/** The picnic blanket where friends gather. */
export const homeFocus = { u: 7.2, v: 7.9 }

/**
 * In the iso view an oak or reward goes in the middle of a tile. Tile centres are on PR #14's 8-pixel
 * meadow grid, so the API's shared placement rule decides, exactly as for the flat meadow.
 */
export function tileCentre(col: number, row: number) {
  return { x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 }
}

export function plantingTap(
  frame: MapFrame,
  x: number,
  y: number,
  occupied: readonly MeadowPoint[] = [],
  unlockedZones: readonly ExpansionZoneId[] = [],
  /** The item being placed: landmarks need a roomier spot. */
  itemId?: string,
) {
  const { u, v, surface } = groundPointAt(frame, x, y)
  const col = Math.floor(u)
  const row = Math.floor(v)
  const point = tileCentre(col, row)
  // Only a genuine flat top takes a planting: a stair, bank, cliff or riser face (or the sea)
  // never snaps onto the lawn tile above or beside it.
  const rejection: PlacementRejection | null =
    surface === "top"
      ? checkMeadowPlacement({ ...point, itemId }, occupied, unlockedZones)
      : "terrain"
  return { col, row, point, rejection }
}

/** Tile centres accepted by the same oak/reward rule the API enforces, in unlocked land. */
export function plantableTiles(
  occupied: readonly MeadowPoint[] = [],
  unlockedZones: readonly ExpansionZoneId[] = [],
  itemId?: string,
) {
  return (
    meadowPlacements(occupied, unlockedZones, itemId)
      // Signed coordinates: a remainder in [0, CELL) also for tiles west and north of the meadow.
      .filter(({ x, y }) => mod(x, CELL) === CELL / 2 && mod(y, CELL) === CELL / 2)
      .map(({ x, y }) => ({ col: (x - CELL / 2) / CELL, row: (y - CELL / 2) / CELL }))
  )
}

/** Cycle through the guide, nearest to the friends first, for a gesture-free path. */
export function nextSuggestion(
  points: readonly MeadowPoint[],
  center: MeadowPoint,
  current?: MeadowPoint,
) {
  const sorted = [...points].sort(
    (a, b) =>
      Math.hypot(a.x - center.x, a.y - center.y) - Math.hypot(b.x - center.x, b.y - center.y),
  )
  const index = sorted.findIndex((point) => point.x === current?.x && point.y === current.y)
  return sorted[(index + 1) % sorted.length]
}

export const rewardKey = (rewardId: string) => `reward-${rewardId}`
