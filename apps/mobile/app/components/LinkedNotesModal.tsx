import { StyleSheet, View } from "react-native"

import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

import { activityWorldStyles, WorldButton } from "./ActivityWorld"
import { PixelArtSprite } from "./BesideMark"
import type { Avatar } from "./pixel-world/avatars"
import { avatarThumbnailScale } from "./pixel-world/detailedAvatars"
import { Text } from "./Text"
import { WorldModal } from "./WorldModal"

export interface LinkedNote {
  author: { name: string; avatar?: Avatar }
  body: string
  updatedAt: string
}

export function LinkedNotesModal({
  visible,
  milestoneName,
  notes,
  loading = false,
  onClose,
}: {
  visible: boolean
  milestoneName: string
  notes: LinkedNote[]
  loading?: boolean
  onClose: () => void
}) {
  return (
    <WorldModal
      visible={visible}
      title={translate("activity:notesFor", { milestone: milestoneName })}
      onRequestClose={onClose}
      dismissOnBackdropPress
      footer={
        <WorldButton
          text={translate("actions:close")}
          preset="filled"
          style={styles.primary}
          testID="linked-notes-close"
          onPress={onClose}
        />
      }
      testID="linked-notes"
    >
      <View testID="linked-notes-list" style={styles.list}>
        {loading ? (
          <View style={styles.statusCard}>
            <Text
              text={translate("activity:loadingNotes")}
              testID="linked-notes-loading"
              style={activityWorldStyles.muted}
            />
          </View>
        ) : notes.length === 0 ? (
          <View style={styles.statusCard}>
            <Text
              text={translate("activity:noNotes")}
              testID="linked-notes-empty"
              style={activityWorldStyles.muted}
            />
          </View>
        ) : (
          notes.map((note, index) => (
            <View
              key={`${note.author.name}-${note.updatedAt}-${index}`}
              style={styles.row}
              testID="linked-note-row"
            >
              {note.author.avatar ? (
                <View style={styles.avatar}>
                  <PixelArtSprite
                    art={note.author.avatar.frames.idle}
                    scale={avatarThumbnailScale(note.author.avatar, 2)}
                  />
                </View>
              ) : null}
              <View style={styles.text}>
                <Text
                  text={note.author.name}
                  weight="semiBold"
                  style={activityWorldStyles.sectionTitle}
                />
                <Text text={note.body} style={activityWorldStyles.body} />
              </View>
            </View>
          ))
        )}
      </View>
    </WorldModal>
  )
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.line,
    borderRadius: worldShape.tileRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: 52,
    minWidth: 46,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  list: { gap: 10 },
  primary: {
    borderBottomColor: world.forestLip,
    borderBottomWidth: 3,
    borderRadius: worldShape.rowRadius,
  },
  row: {
    alignItems: "flex-start",
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 3,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusCard: {
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 3,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: worldShape.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  text: { flex: 1, gap: 2 },
})
