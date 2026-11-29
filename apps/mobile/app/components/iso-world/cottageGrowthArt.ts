import type { RoofColor } from "./props"

export type CottageDepthLayers = {
  rear: number
  /** Omit when the main texture already contains only the facade. */
  front?: number
  /** Visible rear bounds in logical pixels, right and bottom exclusive. */
  bounds: readonly [left: number, top: number, right: number, bottom: number]
}

export type CottageImage = {
  asset: number
  /** One horizontal occupied span per logical row, encoded as start << 7 | end. */
  rows: readonly number[]
  /** Visual layers for a rear extension when another cottage overlaps its projection. */
  depthLayers?: CottageDepthLayers
}

export type CottageArtStage = 1 | 2 | 3
export type CottageArtSeries = Readonly<Record<CottageArtStage, CottageImage>>

/**
 * Selectable `Buildings` rewards with detailed growth art, and the roof family of each
 * style's procedural fallback. `cozy-cottage` keeps its id for existing rewards and
 * placements and is drawn as the Terracotta cottage.
 */
export const cottageStyles = {
  "cozy-cottage": "clay",
  "woodland-cottage": "teal",
  "plum-cottage": "plum",
  "moss-cottage": "moss",
  "clubhouse-cottage": "slate",
} as const satisfies Record<string, RoofColor>

export type CottageItemId = keyof typeof cottageStyles
export type CottageGrowthArt = Readonly<Partial<Record<CottageItemId, CottageArtSeries>>>

export const isCottageItem = (itemId: string): itemId is CottageItemId =>
  Object.prototype.hasOwnProperty.call(cottageStyles, itemId)

/**
 * Visual only. Level 1 is the starter cottage, level 2 adds the wing and level 3 the loft.
 * Upgrades stay unbounded: level 4 and beyond keep their true level and the loft art.
 */
export function cottageArtStage(upgradeCount = 0): CottageArtStage {
  return upgradeCount <= 0 ? 1 : upgradeCount === 1 ? 2 : 3
}

export function cottageStage(itemId: string, upgradeCount: number, art?: CottageGrowthArt) {
  return isCottageItem(itemId) ? art?.[itemId]?.[cottageArtStage(upgradeCount)] : undefined
}
