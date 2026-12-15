import { ReactNode } from "react"
import { View, ViewStyle } from "react-native"
import type { RewardItem } from "@beside/rewards"

import { completionCopy, isCountedUnit } from "@/utils/completionCopy"
import { draftCadence, type MilestoneDraft } from "@/utils/milestoneDraft"

import { WorldTextField } from "./ActivityWorld"
import { MilestoneScheduleFields, NumberField } from "./MilestoneScheduleFields"
import { RewardPicker } from "./RewardPicker"
import { Text } from "./Text"
import { Disclosure, formStyles, SegmentedControl } from "./WorldForm"

/**
 * Everything needed to plan one milestone, most important first: its name, when it
 * happens, and only then the extras (an amount for counted activities, an optional reward).
 */
export function MilestoneDraftFields({
  value,
  onChange,
  unit,
  fallbackName,
  items,
  counts,
  rosterNames,
  proposerNote,
  rewardTitle,
  rewardContent,
  disabled,
  testIDPrefix = "milestone",
}: {
  value: MilestoneDraft
  onChange: (value: MilestoneDraft) => void
  unit?: string
  /** Used when the name is left blank. */
  fallbackName?: string
  items: RewardItem[]
  counts: Map<string, number>
  rosterNames: string[]
  proposerNote?: string
  /** Overrides the reward row's title, e.g. when an upgrade is chosen. */
  rewardTitle?: string
  /** Replaces the default reward picker, e.g. to offer upgrades. */
  rewardContent?: ReactNode
  disabled?: boolean
  testIDPrefix?: string
}) {
  const update = <K extends keyof MilestoneDraft>(key: K, next: MilestoneDraft[K]) =>
    onChange({ ...value, [key]: next })
  const scheduled = value.timing === "scheduled"
  const copy = completionCopy(unit, scheduled)
  const picked = items.find((item) => item.id === value.itemId)
  const cadence = draftCadence(value)
  return (
    <View style={$fields} pointerEvents={disabled ? "none" : "auto"}>
      <View style={$field}>
        <WorldTextField
          label="Name"
          testID={`${testIDPrefix}-name`}
          accessibilityLabel="Milestone name"
          maxLength={200}
          autoCorrect={false}
          spellCheck={false}
          value={value.name}
          onChangeText={(v) => update("name", v)}
          placeholder={fallbackName ? fallbackName : copy.placeholder}
        />
        {!!fallbackName && !value.name.trim() && (
          <Text text={`Leave blank to call it “${fallbackName}”.`} style={formStyles.hint} />
        )}
      </View>

      <View style={$field}>
        <SegmentedControl
          testID={`${testIDPrefix}-timing`}
          accessibilityLabel="When"
          value={value.timing}
          options={[
            { value: "anytime", label: "Any time" },
            { value: "scheduled", label: "On a schedule" },
          ]}
          onChange={(v) => update("timing", v)}
        />
        {!scheduled && (
          <Text
            text="No deadline. Everyone marks it done whenever they get to it."
            style={formStyles.hint}
            testID={`${testIDPrefix}-anytime-hint`}
          />
        )}
      </View>

      {scheduled && (
        <MilestoneScheduleFields value={value.schedule} onChange={(v) => update("schedule", v)} />
      )}

      {isCountedUnit(unit) && (
        <NumberField
          label="Counts for"
          optional
          testID={`${testIDPrefix}-quantity`}
          value={value.quantity}
          unit={unit}
          onChangeText={(v) => update("quantity", v)}
          hint={`How many ${unit} this milestone adds to everyone's progress.`}
        />
      )}

      <Disclosure
        testID={`${testIDPrefix}-reward`}
        open={value.rewardOpen}
        onToggle={() => onChange({ ...value, rewardOpen: !value.rewardOpen, itemId: null })}
        title={rewardTitle ?? (picked ? `Reward: ${picked.name}` : "Add a reward")}
        summary={
          value.rewardOpen ? undefined : "For the big ones. Everyone earns a keepsake together."
        }
        removeLabel="Remove"
      >
        {rewardContent ?? (
          <RewardPicker
            items={items}
            value={value.itemId}
            onChange={(v) => update("itemId", v)}
            cadence={cadence}
            counts={counts}
            rosterNames={rosterNames}
            proposerNote={proposerNote}
            showNone={false}
          />
        )}
      </Disclosure>
    </View>
  )
}

const $fields: ViewStyle = { gap: 22 }
const $field: ViewStyle = { gap: 8 }
