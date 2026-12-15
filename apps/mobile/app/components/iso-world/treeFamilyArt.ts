import { growthTreeRows } from "./growthTreeRows"
import { matureTreeRows } from "./matureTreeArt"
import type { TreeArtStage } from "./worldDetailArt"

export type TreeFamilyId = keyof typeof growthTreeRows

const has = <T extends object>(record: T, key: string): key is Extract<keyof T, string> =>
  Object.prototype.hasOwnProperty.call(record, key)

/** The same stage and species select the same sprite, regardless of the placement owner. */
export function treeFamilyArt(itemId: string, stage: TreeArtStage = "mature") {
  if (!has(growthTreeRows, itemId)) return undefined
  const family = growthTreeRows[itemId]
  // Mature oak and pine have their own larger frames; the cherry's lives with its family.
  const rows: readonly number[] | undefined =
    stage !== "mature"
      ? family[stage]
      : has(matureTreeRows, itemId)
        ? matureTreeRows[itemId]
        : "mature" in family
          ? family.mature
          : undefined
  return rows && ({ id: itemId, stage, rows } as const)
}
