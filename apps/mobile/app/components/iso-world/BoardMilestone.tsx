import { useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import type { HomebaseGarden } from "@beside/api-client"

import { Text } from "@/components/Text"
import { TextField } from "@/components/TextField"
import { translate } from "@/i18n/translate"
import { world } from "@/theme/world"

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
      <Text
        tx={milestone.completed ? "islandTour:milestoneComplete" : "islandTour:milestonePending"}
        accessibilityLiveRegion="polite"
        weight="semiBold"
        style={s.status}
      />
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
      style={s.note}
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
  const [name, setName] = useState(() => translate("islandTour:milestoneDefault"))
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
        selectTextOnFocus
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
        style={[s.primary, unavailable && s.disabled]}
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
  disabled: { opacity: 0.6 },
  error: { color: world.error, fontSize: 14 },
  field: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.muted,
    borderRadius: 6,
    borderWidth: 1,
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
    borderColor: world.paperEdge,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
    padding: 14,
  },
  primary: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderRadius: 8,
    justifyContent: "center",
    marginTop: 4,
    minHeight: 46,
  },
  primaryLabel: { color: world.onForest, fontSize: 16 },
  secondary: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  status: { color: world.forest, fontSize: 14 },
  title: { color: world.ink, fontSize: 19, lineHeight: 25 },
})
