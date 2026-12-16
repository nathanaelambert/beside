import type { CreateMilestoneInput, CreateScheduleInput } from "@beside/api-client"

import { translate } from "@/i18n/translate"

import { initialScheduleForm, scheduleFormToInput, type ScheduleForm } from "./milestoneSchedule"
import { cadenceFromForm, type Cadence } from "./rewardChoice"

/** A milestone being planned: any time, or on a schedule with check-in hours. */
export type MilestoneDraft = {
  name: string
  timing: "anytime" | "scheduled"
  schedule: ScheduleForm
  quantity: string
  itemId: string | null
  rewardOpen: boolean
}

export function initialMilestoneDraft(now = new Date()): MilestoneDraft {
  return {
    name: "",
    timing: "anytime",
    schedule: initialScheduleForm(now),
    quantity: "1",
    itemId: null,
    rewardOpen: false,
  }
}

export function draftCadence(draft: MilestoneDraft): Cadence {
  return draft.timing === "scheduled"
    ? cadenceFromForm(draft.schedule)
    : { recurring: false, occurrences: 1, label: translate("reward:oneOff") }
}

export type MilestoneRequest =
  | { kind: "open"; input: Omit<CreateMilestoneInput, "activityId"> }
  | { kind: "schedule"; input: CreateScheduleInput }

/**
 * Validates a draft and shapes the API request. A blank name falls back to `fallbackName`
 * (usually the activity's), so naming a milestone is never a hurdle. Throws a readable
 * message on invalid input.
 */
export function draftToRequest(
  draft: MilestoneDraft,
  fallbackName: string,
  now = new Date(),
): MilestoneRequest {
  const name = draft.name.trim() || fallbackName.trim()
  if (!name) throw new Error(translate("activity:milestoneMissing"))
  if (name.length > 200) throw new Error(translate("activity:tooLong"))
  const quantity = Number(draft.quantity || "1")
  if (!Number.isFinite(quantity) || quantity <= 0)
    throw new Error(translate("activity:invalidAmount"))
  const itemId = draft.rewardOpen ? draft.itemId : null
  if (draft.timing === "scheduled") {
    const input = scheduleFormToInput({ ...draft.schedule, name, quantity: String(quantity) }, now)
    return { kind: "schedule", input: { ...input, itemId } }
  }
  return {
    kind: "open",
    input: {
      parentId: null,
      name,
      quantity,
      policy: "open",
      startAt: null,
      endAt: null,
      itemId,
      upgradeRewardId: null,
    },
  }
}
