import { StyleSheet, View } from "react-native"

import { world } from "@/theme/world"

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
      title={`Linked notes · ${milestoneName}`}
      onRequestClose={onClose}
      dismissOnBackdropPress
      footer={
        <WorldButton text="Close" preset="filled" testID="linked-notes-close" onPress={onClose} />
      }
      testID="linked-notes"
    >
      <View testID="linked-notes-list" style={styles.list}>
        {loading ? (
          <Text
            text="Loading linked notes…"
            testID="linked-notes-loading"
            style={activityWorldStyles.muted}
          />
        ) : notes.length === 0 ? (
          <Text
            text="No one else has left a note yet."
            testID="linked-notes-empty"
            style={activityWorldStyles.muted}
          />
        ) : (
          notes.map((note, index) => (
            <View
              key={`${note.author.name}-${note.updatedAt}-${index}`}
              style={[styles.row, index > 0 && styles.divided]}
              testID="linked-note-row"
            >
              <View style={styles.avatar}>
                {note.author.avatar ? (
                  <PixelArtSprite
                    art={note.author.avatar.frames.idle}
                    scale={avatarThumbnailScale(note.author.avatar, 2)}
                  />
                ) : null}
              </View>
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
  avatar: { alignItems: "center", minWidth: 36 },
  divided: { borderColor: world.line, borderTopWidth: 1, paddingTop: 12 },
  list: { gap: 12 },
  row: { flexDirection: "row", gap: 12 },
  text: { flex: 1, gap: 2 },
})
