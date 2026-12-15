import { traitsOf } from "@beside/rewards/traits"

import { generatedCatalogArt } from "./catalogArt.generated"
import { cottageStage, type CottageDepthLayers } from "./cottageGrowthArt"
import { flowerFamilyArt } from "./flowerFamilyArt"
import { treeFamilyAsset } from "./matureTreeAssets"
import { treeFamilyArt, type TreeFamilyId } from "./treeFamilyArt"
import { worldArtAssets } from "./worldArtAssets"
import type { TreeArtStage } from "./worldDetailArt"

/**
 * Where an item's 3× island art comes from:
 * - `cottage`: a three-stage building, chosen by upgrade level (64 × 70 frames);
 * - `tree` / `flower`: the plant families, chosen by growth stage;
 * - `sprite`: a frame from the reward-art pipeline (scripts/reward-art); growing items also
 *   ship sprout and young frames.
 */
export type IslandArtKind = "cottage" | "tree" | "flower" | "sprite"

export interface IslandArt {
  kind: IslandArtKind
  asset: number
  /** One opaque span per logical row (start << 7 | end), for hit tests and depth. */
  rows: readonly number[]
  /** Logical frame; the PNG is 3× this size. */
  width: number
  height: number
  tree?: { id: TreeFamilyId; stage: TreeArtStage }
  depthLayers?: CottageDepthLayers
}

const cottageFrame = { width: 64, height: 70 } as const
const growthFrame = { width: 32, height: 32 } as const

type PipelineFrame = { asset: number; rows: readonly number[] }
type PipelineArt = PipelineFrame & {
  width: number
  height: number
  stages?: Record<Exclude<TreeArtStage, "mature">, PipelineFrame>
}

/**
 * The unified 3× island art for any catalog item, or undefined for items without one
 * (custom or legacy items keep their 32 × 32 catalog sprite). Traits decide whether
 * a stage applies: only `growth` items have sprout and young frames.
 */
export function islandArt(
  itemId: string,
  { stage = "mature", upgradeCount = 0 }: { stage?: TreeArtStage; upgradeCount?: number } = {},
): IslandArt | undefined {
  const traits = traitsOf(itemId)
  if (traits.upgrades === "stages") {
    const cottage = cottageStage(itemId, upgradeCount, worldArtAssets.cottages)
    return cottage && { kind: "cottage", ...cottageFrame, ...cottage }
  }
  const phase = traits.growth ? stage : "mature"
  const tree = treeFamilyArt(itemId, phase)
  if (tree) {
    const size = tree.rows.length
    return {
      kind: "tree",
      asset: treeFamilyAsset(tree.id, tree.stage),
      rows: tree.rows,
      width: size,
      height: size,
      tree: { id: tree.id, stage: tree.stage },
    }
  }
  const flower = flowerFamilyArt(itemId, phase)
  if (flower) {
    const size = flower.rows.length
    return { kind: "flower", ...flower, width: size, height: size }
  }
  if (Object.prototype.hasOwnProperty.call(generatedCatalogArt, itemId)) {
    const sprite: PipelineArt = generatedCatalogArt[itemId as keyof typeof generatedCatalogArt]
    const { stages, ...mature } = sprite
    // Growing pipeline plants ship sprout and young frames in the 32 × 32 plant cell.
    const frame = phase !== "mature" && stages ? { ...stages[phase], ...growthFrame } : undefined
    return { kind: "sprite", ...(frame ?? mature) }
  }
  return undefined
}
