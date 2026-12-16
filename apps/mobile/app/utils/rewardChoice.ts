import type { ApiState, CreateScheduleInput, RewardAgreement } from "@beside/api-client"
import { guideFor, type RewardRole } from "@beside/rewards/guidance"

import { rewardName } from "@/i18n/catalog"
import { translate } from "@/i18n/translate"

import type { ScheduleForm } from "./milestoneSchedule"

type Milestone = ApiState["milestones"][number]
type Reward = ApiState["rewards"][number]
type Item = ApiState["rewardItems"][number]

/** How often a milestone happens. Equal-value rewards land once per occurrence. */
export interface Cadence {
  recurring: boolean
  /** Known number of occurrences, or null for an open-ended series. */
  occurrences: number | null
  /** "weekly milestone", "one-off milestone"… */
  label: string
}

function cadenceLabel(frequency: string) {
  switch (frequency) {
    case "daily":
      return translate("reward:daily")
    case "weekly":
      return translate("reward:weekly")
    case "monthly":
    case "monthly-weekday":
      return translate("reward:monthly")
    default:
      return translate("reward:repeating")
  }
}

export function cadenceFromForm(form: Pick<ScheduleForm, "repeat" | "end" | "count">): Cadence {
  if (form.repeat === "none")
    return { recurring: false, occurrences: 1, label: translate("reward:oneOff") }
  const count = Number(form.count)
  return {
    recurring: true,
    occurrences: form.end === "count" && Number.isInteger(count) && count > 0 ? count : null,
    label: cadenceLabel(form.repeat),
  }
}

export function cadenceFromSchedule(
  configuration?: Pick<CreateScheduleInput, "recurrence" | "count">,
): Cadence {
  // "Does not repeat" is saved as a daily series with a single occurrence.
  if (!configuration || configuration.count === 1)
    return { recurring: false, occurrences: 1, label: translate("reward:oneOff") }
  return {
    recurring: true,
    occurrences: configuration.count ?? null,
    label: cadenceLabel(configuration.recurrence.frequency),
  }
}

/** Which kinds of reward fit this milestone's shape, and why. Never a price. */
export function suggestion(cadence: Cadence): { roles: RewardRole[]; text: string } {
  return cadence.recurring
    ? {
        roles: ["collection"],
        text: translate("reward:collectionsHint", { cadence: cadence.label }),
      }
    : {
        roles: ["landmark", "marker"],
        text: translate("reward:landmarkHint", { cadence: cadence.label }),
      }
}

/**
 * Hold up a mirror instead of a price tag: say what the choice will look like in
 * the meadow, and let the group decide. Returns null when the choice already fits.
 */
export function rewardMirror(
  item: Pick<Item, "name" | "category"> & Partial<Pick<Item, "id">>,
  cadence: Cadence,
) {
  const { role } = guideFor(item.category)
  if (role === "landmark" && cadence.recurring)
    return cadence.occurrences
      ? translate("reward:repeatHint", {
          times: cadence.occurrences,
          amount: cadence.occurrences,
          item: rewardName(item),
        })
      : translate("reward:forever", { item: rewardName(item) })
  if (role === "collection" && !cadence.recurring)
    return translate("reward:small", { item: rewardName(item) })
  return null
}

/** How many of each item this home base has already earned. */
export function meadowCounts(state: Pick<ApiState, "rewards">, homebaseId: string | undefined) {
  const counts = new Map<string, number>()
  for (const reward of state.rewards)
    if (reward.homebaseId === homebaseId && reward.obtainedAt)
      counts.set(reward.itemId, (counts.get(reward.itemId) ?? 0) + 1)
  return counts
}

export function namesLabel(names: string[]) {
  if (names.length <= 1) return names[0] ?? ""
  return translate("reward:names", { first: names.slice(0, -1).join(", "), last: names.at(-1) })
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name
}

export type RewardStatus = "proposed" | "locked" | "earned" | "placed" | "missed"

/**
 * - proposed: still changeable; nobody has checked in yet.
 * - locked: someone checked in, so the item is fixed (an API rule).
 * - earned: everyone on the roster completed it; waiting to be placed.
 * - placed: standing in the meadow.
 * - missed: the window closed before everyone checked in.
 */
export function rewardStatus({
  reward,
  milestone,
  logs,
  placedRewardIds,
  now,
}: {
  reward: Reward
  milestone: Milestone
  logs: Pick<ApiState["logs"][number], "milestoneId">[]
  placedRewardIds: Set<string>
  now: number
}): RewardStatus {
  if (reward.obtainedAt) return placedRewardIds.has(reward.id) ? "placed" : "earned"
  if (milestone.endAt && Date.parse(milestone.endAt) < now) return "missed"
  if (logs.some((log) => log.milestoneId === milestone.id)) return "locked"
  return "proposed"
}

/** Agreements to the reward's current item, roster order. */
export function agreedUserIds(reward: Reward, agreements: RewardAgreement[]) {
  const agreed = new Set(
    agreements
      .filter((row) => row.rewardId === reward.id && row.itemId === reward.itemId)
      .map((row) => row.userId),
  )
  return reward.requiredUserIds.filter((userId) => agreed.has(userId))
}

/** Earned rewards in this home base that are not standing in the meadow yet, oldest first. */
export function rewardsToPlace(
  state: Pick<ApiState, "rewards">,
  homebaseId: string | undefined,
  placedRewardIds: Set<string>,
) {
  return state.rewards
    .filter((r) => r.homebaseId === homebaseId && r.obtainedAt && !placedRewardIds.has(r.id))
    .sort((a, b) => Date.parse(a.obtainedAt!) - Date.parse(b.obtainedAt!))
}

/** The story an earned reward carries: which milestone and activity earned it. */
export function rewardMemory(state: Pick<ApiState, "milestones" | "activities">, rewardId: string) {
  const milestone = state.milestones.find((m) => m.rewardId === rewardId)
  const activity = milestone && state.activities.find((a) => a.id === milestone.activityId)
  return { milestone, activity }
}
