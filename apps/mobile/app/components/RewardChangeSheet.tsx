import { useEffect, useState } from "react"
import { Modal, Pressable, ScrollView, TextStyle, View, ViewStyle } from "react-native"
import type { RewardItem } from "@beside/rewards"
import { SafeAreaView } from "react-native-safe-area-context"

import { rewardName } from "@/i18n/catalog"
import { translate } from "@/i18n/translate"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import {
  draftCadence,
  draftToRequest,
  initialMilestoneDraft,
  type MilestoneRequest,
} from "@/utils/milestoneDraft"
import { namesLabel, type Cadence } from "@/utils/rewardChoice"

import { activityWorldStyles, WorldButton } from "./ActivityWorld"
import { MilestoneDraftFields } from "./MilestoneDraftFields"
import { RewardChip } from "./RewardChip"
import { RewardPicker } from "./RewardPicker"
import { Text } from "./Text"
import { formStyles, SegmentedControl } from "./WorldForm"

export type MilestoneRewardChoice = { itemId: string | null; upgradeRewardId: string | null }
export type { MilestoneRequest }

type Upgrade = { id: string; item: RewardItem; detail: string }

type Props = {
  visible: boolean
  milestoneName?: string
  items: RewardItem[]
  initial: string | null
  initialUpgradeId: string | null
  upgrades: Upgrade[]
  upgradeRosterNames: string[]
  initialUpgradeRosterNames: string[]
  cadence: Cadence
  counts: Map<string, number>
  rosterNames: string[]
  saving: boolean
  error?: string
  onCancel: () => void
} & (
  | { plan: true; unit?: string; onSave: (request: MilestoneRequest) => void }
  | { plan?: false; onSave: (choice: MilestoneRewardChoice) => void }
)

function UpgradeChoices({
  upgrades,
  value,
  onChange,
  rosterNote,
}: {
  upgrades: Upgrade[]
  value: string | null
  onChange: (id: string) => void
  rosterNote: string
}) {
  return (
    <>
      <Text text={rosterNote} style={activityWorldStyles.body} />
      {upgrades.map(({ id, item, detail }) => (
        <Pressable
          key={id}
          accessibilityRole="radio"
          accessibilityState={{ checked: id === value }}
          accessibilityLabel={`${rewardName(item)}, ${detail}`}
          onPress={() => onChange(id)}
          style={[$choice, id === value && $selected]}
          testID={`reward-upgrade-option-${id}`}
        >
          <RewardChip item={item} detail={detail} />
        </Pressable>
      ))}
    </>
  )
}

/**
 * Plan a new milestone (`plan`), or change the reward of a milestone before its first
 * check-in. Planning leads with the milestone itself; its reward stays folded away.
 */
export function RewardChangeSheet(props: Props) {
  const {
    visible,
    milestoneName,
    items,
    initial,
    initialUpgradeId,
    upgrades,
    upgradeRosterNames,
    initialUpgradeRosterNames,
    cadence,
    counts,
    rosterNames,
    saving,
    error,
    onCancel,
  } = props
  const [draft, setDraft] = useState(() => initialMilestoneDraft())
  const [draftError, setDraftError] = useState("")
  const [value, setValue] = useState(initial)
  const [upgradeId, setUpgradeId] = useState(initialUpgradeId)
  const [mode, setMode] = useState<"item" | "upgrade">(initialUpgradeId ? "upgrade" : "item")
  useEffect(() => {
    if (!visible) return
    setValue(initial)
    setUpgradeId(initialUpgradeId)
    setMode(initialUpgradeId ? "upgrade" : "item")
    setDraft(initialMilestoneDraft())
    setDraftError("")
  }, [visible, initial, initialUpgradeId])
  const itemId = mode === "item" ? value : null
  const upgradeRewardId = mode === "upgrade" ? upgradeId : null
  const unchanged = itemId === initial && upgradeRewardId === initialUpgradeId
  const selectedUpgrade = upgrades.find((upgrade) => upgrade.id === upgradeRewardId)
  const upgradeRoster =
    upgradeId && upgradeId === initialUpgradeId ? initialUpgradeRosterNames : upgradeRosterNames
  const rosterNote =
    upgradeRewardId && !selectedUpgrade
      ? translate("reward:inactive")
      : upgradeRoster.length
        ? translate("reward:required", { names: namesLabel(upgradeRoster) })
        : translate("reward:roster")
  // Upgrades attach to a single milestone, so they're offered for any-time milestones only.
  const canUpgrade =
    (upgrades.length > 0 || !!initialUpgradeId) && (!props.plan || draft.timing === "anytime")
  const upgrading = canUpgrade && mode === "upgrade"
  const proposerNote = rosterNames.length > 1 ? translate("reward:agreeHint") : undefined

  function save() {
    if (props.plan) {
      let request: MilestoneRequest
      try {
        request = draftToRequest(draft, "")
      } catch (e) {
        setDraftError((e as Error).message)
        return
      }
      if (upgrading && request.kind === "open") {
        if (!upgradeId) {
          setDraftError(translate("reward:pickUpgrade"))
          return
        }
        request = {
          ...request,
          input: { ...request.input, itemId: null, upgradeRewardId: upgradeId },
        }
      }
      setDraftError("")
      props.onSave(request)
      return
    }
    const choice = { itemId, upgradeRewardId }
    if (unchanged) onCancel()
    else props.onSave(choice)
  }

  const modeSwitch = canUpgrade && (
    <SegmentedControl
      testID="reward-choice-mode"
      accessibilityLabel={translate("reward:type")}
      value={mode}
      options={[
        { value: "item", label: translate("reward:new") },
        { value: "upgrade", label: translate("reward:upgrade") },
      ]}
      onChange={setMode}
    />
  )

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onCancel}
    >
      <SafeAreaView style={$root} edges={["top", "bottom"]} testID="reward-change-sheet">
        <View style={$bar}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={$barButton}>
            <Text text={translate("actions:cancel")} style={activityWorldStyles.body} />
          </Pressable>
          <Text
            text={props.plan ? translate("reward:milestone") : translate("reward:milestoneReward")}
            weight="semiBold"
            style={$barTitle}
          />
          <View style={$barButton} />
        </View>
        <ScrollView contentContainerStyle={$content} keyboardShouldPersistTaps="handled">
          {props.plan ? (
            <MilestoneDraftFields
              testIDPrefix="plan-milestone"
              value={draft}
              onChange={(next) => {
                setDraft(next)
                if (draftError) setDraftError("")
                if (!next.rewardOpen) setMode("item")
              }}
              unit={props.unit}
              items={items}
              counts={counts}
              rosterNames={rosterNames}
              proposerNote={proposerNote}
              disabled={saving}
              rewardTitle={
                upgrading
                  ? selectedUpgrade
                    ? translate("reward:upgradeLabel", { item: rewardName(selectedUpgrade.item) })
                    : translate("reward:improve")
                  : undefined
              }
              rewardContent={
                canUpgrade ? (
                  <>
                    {modeSwitch}
                    {mode === "item" ? (
                      <RewardPicker
                        items={items}
                        value={draft.itemId}
                        onChange={(id) => setDraft({ ...draft, itemId: id })}
                        cadence={draftCadence(draft)}
                        counts={counts}
                        rosterNames={rosterNames}
                        proposerNote={proposerNote}
                        showNone={false}
                      />
                    ) : (
                      <UpgradeChoices
                        upgrades={upgrades}
                        value={upgradeId}
                        onChange={setUpgradeId}
                        rosterNote={rosterNote}
                      />
                    )}
                  </>
                ) : undefined
              }
            />
          ) : (
            <>
              <View style={$heading}>
                <Text text={milestoneName?.toUpperCase()} style={worldEyebrow} />
                <Text text={translate("reward:pick")} style={formStyles.hint} />
              </View>
              {modeSwitch}
              {mode === "item" ? (
                <RewardPicker
                  items={items}
                  value={value}
                  onChange={setValue}
                  cadence={cadence}
                  counts={counts}
                  rosterNames={rosterNames}
                  proposerNote={proposerNote}
                />
              ) : (
                <UpgradeChoices
                  upgrades={upgrades}
                  value={upgradeId}
                  onChange={setUpgradeId}
                  rosterNote={rosterNote}
                />
              )}
            </>
          )}
          {!!(draftError || error) && (
            <Text
              text={draftError || error}
              accessibilityRole="alert"
              testID="reward-change-error"
              style={activityWorldStyles.error}
            />
          )}
        </ScrollView>
        <View style={$footer}>
          <WorldButton
            text={
              saving
                ? translate("actions:saving")
                : props.plan
                  ? translate("reward:add")
                  : unchanged
                    ? translate("reward:keep")
                    : translate("reward:save")
            }
            testID={props.plan ? "plan-milestone-save" : "reward-change-save"}
            preset="filled"
            disabled={saving || (!props.plan && mode === "upgrade" && !selectedUpgrade)}
            onPress={save}
          />
        </View>
      </SafeAreaView>
    </Modal>
  )
}

const $root: ViewStyle = { flex: 1, backgroundColor: world.paper }
const $bar: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingHorizontal: 12,
  borderBottomWidth: worldShape.border,
  borderColor: world.line,
  minHeight: 52,
}
const $barButton: ViewStyle = {
  minWidth: 72,
  minHeight: 44,
  justifyContent: "center",
  paddingHorizontal: 8,
}
const $barTitle: TextStyle = { color: world.ink, fontSize: 16, lineHeight: 22 }
const $content: ViewStyle = { padding: 20, gap: 16, paddingBottom: 32 }
const $heading: ViewStyle = { gap: 4 }
const $choice: ViewStyle = {
  padding: 2,
  borderRadius: worldShape.smallRadius,
  borderColor: "transparent",
  borderWidth: worldShape.border,
}
const $selected: ViewStyle = { borderColor: world.forest }
const $footer: ViewStyle = {
  padding: 16,
  borderTopWidth: worldShape.border,
  borderColor: world.line,
  backgroundColor: world.paper,
}
