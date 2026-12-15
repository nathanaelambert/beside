import { translate } from "@/i18n/translate"

import { hasGrowthArt, type TreeArtStage } from "./worldDetailArt"

type GrowingPlacement = {
  itemId: string
  placedAt?: string
  upgradeCount?: number
  buildReadyAt?: string | null
}

/**
 * Visual only. A first planting of a tree or flower grows during its existing construction
 * window: a sprout for the first half, then young (a bud for flowers), mature at
 * `buildReadyAt`. Returns the server time of the halfway point, or undefined when the plant
 * renders mature: legacy and finished placements, non-plants, and upgrades (an upgraded plant
 * never shrinks back into a sprout).
 */
export function plantGrowthMidpoint(placement: GrowingPlacement, serverNow: number) {
  if (placement.upgradeCount || !hasGrowthArt(placement.itemId)) return undefined
  const ready = Date.parse(placement.buildReadyAt ?? "")
  if (!Number.isFinite(ready) || !Number.isFinite(serverNow) || serverNow >= ready) return undefined
  const placed = Date.parse(placement.placedAt ?? "")
  // The remaining window, from planting when known. The island keeps the earliest midpoint
  // it has seen, so a move or refresh never turns a young plant back into a sprout.
  const start = Math.min(serverNow, Number.isFinite(placed) ? placed : serverNow)
  return start + (ready - start) / 2
}

/** Stage at a monotonic client time, from the scene's client deadlines. */
export function plantArtStage(
  growth: { buildDeadline?: number; youngAt?: number },
  now: number,
): TreeArtStage {
  const { buildDeadline, youngAt } = growth
  if (youngAt === undefined || buildDeadline === undefined || now >= buildDeadline) return "mature"
  return now < youngAt ? "sprout" : "young"
}

export function plantStageLabel(stage: TreeArtStage, flower: boolean) {
  return stage === "sprout"
    ? translate("island:sprout")
    : stage === "young"
      ? flower
        ? translate("island:bud")
        : translate("island:young")
      : flower
        ? translate("island:bloom")
        : translate("island:mature")
}
