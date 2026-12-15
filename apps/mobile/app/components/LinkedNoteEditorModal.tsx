import { useEffect, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"

import { world, worldShape } from "@/theme/world"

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
  const wasVisible = useRef(visible)

  // Start each opening from the saved note without clobbering an active draft if a
  // background refresh updates initialBody while the modal is already open.
  useEffect(() => {
    if (visible && !wasVisible.current) {
      setDraft(initialBody ?? "")
      setConfirmingDelete(false)
    }
    wasVisible.current = visible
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
      {initialBody && onDelete ? (
        <WorldButton
          text="Delete"
          accessibilityLabel="Delete note"
          preset="filled"
          testID="linked-note-delete"
          disabled={busy}
          style={styles.danger}
          onPress={() => setConfirmingDelete(true)}
        />
      ) : null}
      <View style={styles.spacer} />
      <WorldButton text="Cancel" testID="linked-note-cancel" disabled={busy} onPress={cancel} />
      <WorldButton
        text={busy ? "Saving…" : "Save"}
        preset="filled"
        style={styles.primary}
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
        inputWrapperStyle={styles.input}
        helper={`${draft.length} / ${LINKED_NOTE_MAX_LENGTH}`}
      />
      {error ? (
        <Text text={error} testID="linked-note-error" style={activityWorldStyles.error} />
      ) : null}
      {confirmingDelete ? (
        <Text
          text="Delete your note? Others will no longer see it."
          testID="linked-note-delete-prompt"
          style={activityWorldStyles.body}
        />
      ) : null}
    </WorldModal>
  )
}

const styles = StyleSheet.create({
  danger: {
    backgroundColor: world.error,
    borderColor: world.error,
    borderRadius: worldShape.rowRadius,
  },
  input: {
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 3,
    borderRadius: worldShape.rowRadius,
  },
  primary: {
    borderBottomColor: world.forestLip,
    borderBottomWidth: 3,
    borderRadius: worldShape.rowRadius,
  },
  spacer: { flex: 1 },
})
