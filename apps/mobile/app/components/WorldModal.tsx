import type { ReactNode } from "react"
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"

import { world, worldShape } from "@/theme/world"

import { activityWorldStyles } from "./ActivityWorld"
import { Text } from "./Text"

/**
 * A centred dialog over a dimmed backdrop, in the world's palette. Escape (web) and the
 * Android back button call `onRequestClose`; a backdrop tap does too unless disabled.
 */
export function WorldModal({
  visible,
  title,
  onRequestClose,
  dismissOnBackdropPress = true,
  children,
  footer,
  testID,
}: {
  visible: boolean
  title: string
  onRequestClose: () => void
  dismissOnBackdropPress?: boolean
  children?: ReactNode
  /** Pinned below the scrollable content, for the action buttons. */
  footer?: ReactNode
  testID?: string
}) {
  const { height } = useWindowDimensions()
  return (
    <Modal
      transparent
      animationType="fade"
      visible={visible}
      onRequestClose={onRequestClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={
          Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined
        }
        style={styles.root}
      >
        <Pressable
          testID={testID ? `${testID}-backdrop` : "world-modal-backdrop"}
          accessible={false}
          importantForAccessibility="no"
          style={styles.backdrop}
          onPress={dismissOnBackdropPress ? onRequestClose : undefined}
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          aria-modal
          role="dialog"
          aria-label={title}
          style={[styles.card, { maxHeight: Math.round(height * 0.8) }]}
        >
          <View pointerEvents="none" style={styles.highlight} />
          <Text
            text={title}
            accessibilityRole="header"
            weight="semiBold"
            style={[activityWorldStyles.sectionTitle, styles.title]}
          />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: world.scrim },
  card: {
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderRadius: worldShape.popupRadius,
    borderWidth: 2,
    boxShadow: `0 3px 0 ${world.pixelShadow}`,
    maxWidth: 420,
    overflow: "hidden",
    width: "100%",
  },
  content: { gap: 12, paddingBottom: 16, paddingHorizontal: 20 },
  footer: {
    borderColor: world.line,
    borderTopWidth: worldShape.border,
    flexDirection: "row",
    gap: 10,
    justifyContent: "flex-end",
    padding: 16,
  },
  highlight: {
    backgroundColor: world.highlight,
    height: 1,
    left: 10,
    position: "absolute",
    right: 10,
    top: 0,
  },
  root: { alignItems: "center", flex: 1, justifyContent: "center", padding: 20 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  title: { paddingBottom: 12, paddingHorizontal: 20, paddingTop: 18 },
})
