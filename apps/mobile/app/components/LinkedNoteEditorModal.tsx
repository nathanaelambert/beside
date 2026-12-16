import { useEffect, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"

import { translate } from "@/i18n/translate"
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
        text={translate("activity:keepNote")}
        testID="linked-note-delete-cancel"
        disabled={busy}
        onPress={() => setConfirmingDelete(false)}
      />
      <WorldButton
        text={translate("actions:delete")}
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
          text={translate("actions:delete")}
          accessibilityLabel={translate("activity:deleteNote")}
          preset="filled"
          testID="linked-note-delete"
          disabled={busy}
          style={styles.danger}
          onPress={() => setConfirmingDelete(true)}
        />
      ) : null}
      <View style={styles.spacer} />
      <WorldButton
        text={translate("actions:cancel")}
        testID="linked-note-cancel"
        disabled={busy}
        onPress={cancel}
      />
      <WorldButton
        text={busy ? translate("actions:saving") : translate("actions:save")}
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
      title={translate("activity:yourNoteFor", { milestone: milestoneName })}
      onRequestClose={cancel}
      dismissOnBackdropPress={false}
      footer={footer}
      testID="linked-note-editor"
    >
      <WorldTextField
        testID="linked-note-input"
        accessibilityLabel={translate("activity:yourNote")}
        placeholder={translate("activity:leaveNote")}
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
          text={translate("activity:confirmDelete")}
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
