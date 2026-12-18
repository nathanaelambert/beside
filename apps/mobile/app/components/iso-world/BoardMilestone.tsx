import { useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import type { HomebaseGarden } from "@beside/api-client"

import { Text } from "@/components/Text"
import { TextField } from "@/components/TextField"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

export type BoardDraft = { save: (name: string) => Promise<void>; cancel: () => void }

export function BoardMilestoneNote({
  milestone,
  onOpen,
}: {
  milestone: NonNullable<HomebaseGarden["introMilestone"]>
  onOpen?: () => void
}) {
  const testID = milestone.completed ? "intro-milestone-completed" : "intro-milestone-pending"
  const body = (
    <>
      <View style={s.badgeRow}>
        <View style={[s.badge, milestone.completed && s.badgeDone]}>
          <Text
            tx={
              milestone.completed ? "islandTour:milestoneComplete" : "islandTour:milestonePending"
            }
            accessibilityLiveRegion="polite"
            weight="semiBold"
            style={[s.badgeText, milestone.completed && s.badgeTextDone]}
          />
        </View>
      </View>
      <Text text={milestone.name} weight="semiBold" style={s.title} />
      {onOpen && <Text tx="islandTour:milestoneOpenActivity" style={s.hint} />}
    </>
  )
  return onOpen ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={milestone.name}
      accessibilityHint={translate("islandTour:milestoneOpenActivity")}
      testID={testID}
      style={({ pressed }) => [s.note, pressed && s.notePressed]}
      onPress={onOpen}
    >
      {body}
    </Pressable>
  ) : (
    <View style={s.note} testID={testID}>
      {body}
    </View>
  )
}

export function BoardMilestoneDraft({ save, cancel }: BoardDraft) {
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const lock = useRef(false)
  const value = name.trim()
  const unavailable = saving || !value || value.length > 80
  async function submit() {
    if (lock.current || unavailable) return
    lock.current = true
    setSaving(true)
    setFailed(false)
    try {
      await save(value)
    } catch {
      setFailed(true)
    } finally {
      lock.current = false
      setSaving(false)
    }
  }
  return (
    <View style={s.note}>
      <Text
        tx="islandTour:newMilestone"
        weight="semiBold"
        accessibilityRole="header"
        style={s.title}
      />
      <Text tx="islandTour:milestoneHint" style={s.hint} />
      <Text tx="islandTour:milestoneName" weight="semiBold" style={s.status} />
      <TextField
        accessibilityLabel={translate("islandTour:milestoneName")}
        testID="intro-milestone-name"
        value={name}
        editable={!saving}
        maxLength={80}
        placeholder={translate("islandTour:milestoneDefault")}
        placeholderTextColor={world.muted}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        inputWrapperStyle={s.field}
        style={s.fieldText}
      />
      {failed && <Text tx="islandTour:milestoneError" accessibilityRole="alert" style={s.error} />}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: unavailable, busy: saving }}
        disabled={unavailable}
        onPress={() => void submit()}
        testID="intro-milestone-save"
        style={({ pressed }) => [
          s.primary,
          unavailable && s.disabled,
          pressed && !unavailable && s.primaryPressed,
        ]}
      >
        <Text
          tx={saving ? "islandTour:saving" : "islandTour:milestoneSave"}
          weight="semiBold"
          style={s.primaryLabel}
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: saving }}
        disabled={saving}
        onPress={cancel}
        testID="intro-milestone-cancel"
        style={s.secondary}
      >
        <Text tx="islandTour:milestoneCancel" style={s.status} />
      </Pressable>
    </View>
  )
}

const s = StyleSheet.create({
  badge: {
    backgroundColor: world.meadow,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeDone: { backgroundColor: world.forest },
  badgeRow: { alignItems: "flex-start" },
  badgeText: { color: world.forest, fontSize: 12 },
  badgeTextDone: { color: world.onForest },
  disabled: { opacity: 0.6 },
  error: { color: world.error, fontSize: 14 },
  field: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    minHeight: 46,
  },
  fieldText: {
    color: world.ink,
    fontSize: 16,
    marginHorizontal: 12,
    marginVertical: 0,
    minHeight: 42,
    textAlignVertical: "center",
  },
  hint: { color: world.text, fontSize: 14, lineHeight: 20, marginBottom: 4 },
  note: {
    backgroundColor: world.highlight,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    gap: 6,
    padding: 14,
  },
  notePressed: { backgroundColor: world.meadow },
  primary: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    marginTop: 4,
    minHeight: 44,
  },
  primaryLabel: { color: world.onForest, fontSize: 15 },
  primaryPressed: { backgroundColor: world.forestLip },
  secondary: { alignItems: "center", justifyContent: "center", minHeight: 40 },
  status: { color: world.forest, fontSize: 14 },
  title: { color: world.ink, fontSize: 18, lineHeight: 24 },
})
