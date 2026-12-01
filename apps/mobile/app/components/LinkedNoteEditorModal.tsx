import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"

import { world } from "@/theme/world"

import { activityWorldStyles, WorldButton, WorldTextField } from "./ActivityWorld"
import { Text } from "./Text"
import { WorldModal } from "./WorldModal"

export const LINKED_NOTE_MAX_LENGTH = 1000

export function LinkedNoteEditorModal({
  visible,
  milestoneName,
  initialBody,
  busy,
  error,
  onSave,
  onDelete,
  onCancel,
}: {
  visible: boolean
  milestoneName: string
  initialBody?: string
  busy: boolean
  error?: string
  onSave: (body: string) => void
  onDelete?: () => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(initialBody ?? "")
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  // Each opening starts from the saved note; a failed save keeps the draft because the
  // modal stays visible.
  useEffect(() => {
    if (visible) {
      setDraft(initialBody ?? "")
      setConfirmingDelete(false)
    }
  }, [visible, initialBody])

  const trimmed = draft.trim()
  const canSave = !busy && trimmed.length > 0 && trimmed !== (initialBody ?? "").trim()

  function cancel() {
    if (!busy) onCancel()
  }

  const footer = confirmingDelete ? (
    <>
      <WorldButton
        text="Keep note"
        testID="linked-note-delete-cancel"
        disabled={busy}
        onPress={() => setConfirmingDelete(false)}
      />
      <WorldButton
        text="Delete"
        preset="filled"
        testID="linked-note-delete-confirm"
        disabled={busy}
        style={styles.danger}
        onPress={onDelete}
      />
    </>
  ) : (
    <>
      <WorldButton text="Cancel" testID="linked-note-cancel" disabled={busy} onPress={cancel} />
      <WorldButton
        text={busy ? "Saving…" : "Save"}
        preset="filled"
        testID="linked-note-save"
        disabled={!canSave}
        onPress={() => onSave(trimmed)}
      />
    </>
  )

  return (
    <WorldModal
      visible={visible}
      title={`Linked note · ${milestoneName}`}
      onRequestClose={cancel}
      dismissOnBackdropPress={false}
      footer={footer}
      testID="linked-note-editor"
    >
      <WorldTextField
        testID="linked-note-input"
        accessibilityLabel="Linked note"
        placeholder="Leave a note for everyone who made it here"
        value={draft}
        onChangeText={setDraft}
        multiline
        maxLength={LINKED_NOTE_MAX_LENGTH}
        editable={!busy}
        autoFocus
        helper={`${draft.length} / ${LINKED_NOTE_MAX_LENGTH}`}
      />
      {error ? (
        <Text text={error} testID="linked-note-error" style={activityWorldStyles.error} />
      ) : null}
      {initialBody && onDelete ? (
        confirmingDelete ? (
          <Text
            text="Delete your note? Others will no longer see it."
            testID="linked-note-delete-prompt"
            style={activityWorldStyles.body}
          />
        ) : (
          <View style={styles.deleteRow}>
            <WorldButton
              text="Delete note"
              secondary
              testID="linked-note-delete"
              disabled={busy}
              textStyle={styles.deleteText}
              onPress={() => setConfirmingDelete(true)}
            />
          </View>
        )
      ) : null}
    </WorldModal>
  )
}

const styles = StyleSheet.create({
  danger: { backgroundColor: world.error, borderColor: world.error },
  deleteRow: { alignItems: "flex-start" },
  deleteText: { color: world.error },
})
