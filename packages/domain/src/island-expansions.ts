import type { ExpansionRequirementProgress, IslandExpansion } from "./api.ts";
import { EXPANSION_ZONES, type ExpansionZoneId } from "./island-layout.ts";

export type SavedIslandExpansion = Pick<
  IslandExpansion,
  "zoneId" | "unlockedAt" | "unlockedByUserId"
>;

export function islandExpansionProgress(
  saved: readonly SavedIslandExpansion[],
  counts: { starterOak: number; earnedRewards: number; placedRewards: number },
): IslandExpansion[] {
  const unlocked = new Map(saved.map((row) => [row.zoneId, row]));
  return EXPANSION_ZONES.map(({ id, requirements }) => {
    const progress = requirements.map(
      (requirement): ExpansionRequirementProgress =>
        requirement.kind === "zoneUnlocked"
          ? {
              ...requirement,
              current: unlocked.has(requirement.zoneId) ? 1 : 0,
            }
          : { ...requirement, current: counts[requirement.kind] },
    );
    const row = unlocked.get(id);
    const eligible = progress.every(
      ({ current, required }) => current >= required,
    );
    return {
      zoneId: id,
      status: row ? "unlocked" : eligible ? "eligible" : "locked",
      requirements: progress,
      unlockedAt: row?.unlockedAt ?? null,
      unlockedByUserId: row?.unlockedByUserId ?? null,
    };
  });
}

export function unlockedIslandZones(
  expansions: readonly IslandExpansion[],
): ExpansionZoneId[] {
  return expansions
    .filter(({ status }) => status === "unlocked")
    .map(({ zoneId }) => zoneId);
}
