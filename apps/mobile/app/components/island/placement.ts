// Where each of your islands sits in the sea. Islands keep at least MARGIN sea cells between
// them. Among valid layouts we minimise:
//
//   sparse  = sea cells inside the cluster's bounding box
//   shuffle = Σ over island pairs of (areaA + areaB) · (|a|·|b| − a·b)
//
// where a and b are the vectors between the pair's lighthouses before and after. A pair that
// keeps its bearing costs nothing; turning it around costs the most. The previous layout is
// the starting point, so islands only move when they must (joining, leaving, growing).

import type { Cell } from "./islandLayout"

export const MARGIN = 5

export interface PlacementIsland {
  id: string
  /** Island cells (land and port), in the island's own coordinates. */
  cells: readonly Cell[]
  lighthouse: Cell
}

/** Global cell of each island's cell (0, 0). */
export type Placement = Record<string, Cell>

interface Prepared {
  id: string
  cells: readonly Cell[]
  area: number
  lighthouse: Cell
  minC: number
  minR: number
  maxC: number
  maxR: number
  /** Cells closer than the margin, as "c,r" in island coordinates. */
  halo: Set<string>
}

function prepare(island: PlacementIsland): Prepared {
  let minC = Infinity
  let minR = Infinity
  let maxC = -Infinity
  let maxR = -Infinity
  const halo = new Set<string>()
  for (const { c, r } of island.cells) {
    minC = Math.min(minC, c)
    minR = Math.min(minR, r)
    maxC = Math.max(maxC, c)
    maxR = Math.max(maxR, r)
    for (let dc = -MARGIN; dc <= MARGIN; dc++)
      for (let dr = -MARGIN; dr <= MARGIN; dr++) halo.add(`${c + dc},${r + dr}`)
  }
  return {
    id: island.id,
    cells: island.cells,
    area: island.cells.length,
    lighthouse: island.lighthouse,
    minC,
    minR,
    maxC,
    maxR,
    halo,
  }
}

/** True when the two islands are closer than the margin (or overlap). */
function tooClose(a: Prepared, at: Cell, b: Prepared, bt: Cell) {
  if (
    b.minC + bt.c > a.maxC + at.c + MARGIN ||
    b.maxC + bt.c < a.minC + at.c - MARGIN ||
    b.minR + bt.r > a.maxR + at.r + MARGIN ||
    b.maxR + bt.r < a.minR + at.r - MARGIN
  )
    return false
  const dc = bt.c - at.c
  const dr = bt.r - at.r
  return b.cells.some(({ c, r }) => a.halo.has(`${c + dc},${r + dr}`))
}

const VIOLATION = 1e9

function score(islands: Prepared[], at: Placement, previous: Placement | undefined) {
  let minC = Infinity
  let minR = Infinity
  let maxC = -Infinity
  let maxR = -Infinity
  let area = 0
  let total = 0
  for (const island of islands) {
    const o = at[island.id]!
    minC = Math.min(minC, island.minC + o.c)
    minR = Math.min(minR, island.minR + o.r)
    maxC = Math.max(maxC, island.maxC + o.c)
    maxR = Math.max(maxR, island.maxR + o.r)
    area += island.area
  }
  total += (maxC - minC + 1) * (maxR - minR + 1) - area
  for (let i = 0; i < islands.length; i++)
    for (let j = i + 1; j < islands.length; j++) {
      const a = islands[i]!
      const b = islands[j]!
      if (tooClose(a, at[a.id]!, b, at[b.id]!)) total += VIOLATION
      total += shufflePair(a, b, at, previous)
    }
  return total
}

function shufflePair(a: Prepared, b: Prepared, at: Placement, previous: Placement | undefined) {
  const pa = previous?.[a.id]
  const pb = previous?.[b.id]
  if (!pa || !pb) return 0
  const before = {
    c: b.lighthouse.c + pb.c - (a.lighthouse.c + pa.c),
    r: b.lighthouse.r + pb.r - (a.lighthouse.r + pa.r),
  }
  const after = {
    c: b.lighthouse.c + at[b.id]!.c - (a.lighthouse.c + at[a.id]!.c),
    r: b.lighthouse.r + at[b.id]!.r - (a.lighthouse.r + at[a.id]!.r),
  }
  const dot = before.c * after.c + before.r * after.r
  const norms = Math.hypot(before.c, before.r) * Math.hypot(after.c, after.r)
  return (a.area + b.area) * (norms - dot)
}

/** Islands that are too close to another one in this layout. */
export function conflicts(islands: readonly PlacementIsland[], at: Placement) {
  const prepared = islands.map(prepare)
  const clashing = new Set<string>()
  for (let i = 0; i < prepared.length; i++)
    for (let j = i + 1; j < prepared.length; j++) {
      const a = prepared[i]!
      const b = prepared[j]!
      if (!at[a.id] || !at[b.id]) continue
      if (tooClose(a, at[a.id]!, b, at[b.id]!)) {
        clashing.add(a.id)
        clashing.add(b.id)
      }
    }
  return clashing
}

/** Rerun the layout when islands came or went, or one grew into another's margin. */
export function needsPlacement(islands: readonly PlacementIsland[], saved: Placement | undefined) {
  if (!saved) return true
  const ids = islands.map((island) => island.id)
  if (ids.some((id) => !saved[id]) || Object.keys(saved).some((id) => !ids.includes(id)))
    return true
  return conflicts(islands, saved).size > 0
}

/** Search offsets in a window, keeping the best; ties keep the current spot. */
function bestSpot(
  islands: Prepared[],
  moving: Prepared,
  at: Placement,
  previous: Placement | undefined,
  window: { minC: number; maxC: number; minR: number; maxR: number },
) {
  let best = at[moving.id]
  let bestScore = best ? score(islands, at, previous) : Infinity
  for (let r = window.minR; r <= window.maxR; r++)
    for (let c = window.minC; c <= window.maxC; c++) {
      const trial = { ...at, [moving.id]: { c, r } }
      const value = score(islands, trial, previous)
      if (value < bestScore - 1e-9) {
        bestScore = value
        best = { c, r }
      }
    }
  return best!
}

/**
 * Lay the islands out. `previous` is the saved layout: islands keep their place unless moving
 * makes the whole layout better, and new islands are fitted in around them.
 */
export function placeIslands(
  islands: readonly PlacementIsland[],
  previous?: Placement,
  { rounds = 6, reach = 8 }: { rounds?: number; reach?: number } = {},
): Placement {
  if (!islands.length) return {}
  const prepared = islands.map(prepare)
  const at: Placement = {}
  const kept = prepared.filter((island) => previous?.[island.id])
  for (const island of kept) at[island.id] = previous![island.id]!
  // Newcomers, largest first, into the best free spot around what's already placed.
  const newcomers = prepared
    .filter((island) => !previous?.[island.id])
    .sort((a, b) => b.area - a.area || a.id.localeCompare(b.id))
  for (const island of newcomers) {
    const placed = prepared.filter((p) => at[p.id])
    if (!placed.length) {
      // The first island puts its lighthouse at the origin of the sea.
      at[island.id] = { c: -island.lighthouse.c, r: -island.lighthouse.r }
      continue
    }
    let minC = Infinity
    let minR = Infinity
    let maxC = -Infinity
    let maxR = -Infinity
    for (const p of placed) {
      minC = Math.min(minC, p.minC + at[p.id]!.c)
      minR = Math.min(minR, p.minR + at[p.id]!.r)
      maxC = Math.max(maxC, p.maxC + at[p.id]!.c)
      maxR = Math.max(maxR, p.maxR + at[p.id]!.r)
    }
    const pad = MARGIN + 1
    at[island.id] = bestSpot(placed.concat(island), island, at, previous, {
      minC: minC - (island.maxC + pad),
      maxC: maxC - island.minC + pad,
      minR: minR - (island.maxR + pad),
      maxR: maxR - island.minR + pad,
    })
  }
  // Then nudge islands one at a time while the layout keeps improving.
  for (let round = 0; round < rounds; round++) {
    let improved = false
    for (const island of prepared) {
      const here = at[island.id]!
      const before = score(prepared, at, previous)
      const spot = bestSpot(prepared, island, at, previous, {
        minC: here.c - reach,
        maxC: here.c + reach,
        minR: here.r - reach,
        maxR: here.r + reach,
      })
      at[island.id] = spot
      if (score(prepared, at, previous) < before - 1e-9) improved = true
    }
    if (!improved) break
  }
  return at
}

/** The score of a layout, exposed for tests and tuning. */
export function placementScore(
  islands: readonly PlacementIsland[],
  at: Placement,
  previous?: Placement,
) {
  return score(islands.map(prepare), at, previous)
}
