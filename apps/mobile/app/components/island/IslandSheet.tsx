import { useEffect, type ReactNode } from "react"
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native"
import { Gesture, GestureDetector } from "react-native-gesture-handler"
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { Text } from "@/components/Text"
import { world, worldEyebrow, worldShape } from "@/theme/world"

/**
 * The footer card for whatever the player is inside (lighthouse, port, an activity). It slides
 * up on open; swiping it down out of the screen is how you leave, everywhere on the island.
 */
export function IslandSheet({
  eyebrow,
  title,
  onClose,
  children,
  testID,
}: {
  eyebrow: string
  title: string
  onClose: () => void
  children: ReactNode
  testID?: string
}) {
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const offset = useSharedValue(height)
  useEffect(() => {
    offset.value = withTiming(0, { duration: 260 })
  }, [offset])

  const close = () => {
    offset.value = withTiming(height, { duration: 220 }, (done) => {
      if (done) runOnJS(onClose)()
    })
  }
  const drag = Gesture.Pan()
    .activeOffsetY(6)
    .onUpdate((e) => {
      offset.value = Math.max(0, e.translationY)
    })
    .onEnd((e) => {
      if (e.translationY > 90 || e.velocityY > 900)
        offset.value = withTiming(height, { duration: 200 }, (done) => {
          if (done) runOnJS(onClose)()
        })
      else offset.value = withTiming(0, { duration: 160 })
    })
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }))

  return (
    <Animated.View
      testID={testID}
      style={[styles.sheet, { maxHeight: height * 0.62, paddingBottom: insets.bottom + 16 }, style]}
    >
      <GestureDetector gesture={drag}>
        <View style={styles.header} accessibilityHint="Swipe down to leave">
          <View style={styles.handle} />
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <Text text={eyebrow} style={worldEyebrow} />
              <Text text={title} weight="semiBold" style={styles.title} numberOfLines={1} />
            </View>
            <Pressable
              testID="island-sheet-leave"
              accessibilityRole="button"
              accessibilityLabel="Leave"
              onPress={close}
              style={styles.leave}
            >
              <Text text="Leave" style={styles.leaveText} />
            </Pressable>
          </View>
        </View>
      </GestureDetector>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingHorizontal: 20, paddingTop: 4 },
  handle: {
    alignSelf: "center",
    backgroundColor: world.line,
    borderRadius: 2,
    height: 4,
    marginBottom: 12,
    width: 44,
  },
  header: { paddingBottom: 12, paddingHorizontal: 20, paddingTop: 10 },
  leave: { justifyContent: "center", minHeight: 44, paddingLeft: 16 },
  leaveText: { color: world.text, fontSize: 13, lineHeight: 20 },
  sheet: {
    backgroundColor: world.paper,
    borderColor: world.line,
    borderTopLeftRadius: worldShape.radius * 2,
    borderTopRightRadius: worldShape.radius * 2,
    borderWidth: worldShape.border,
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
  },
  title: { color: world.ink, fontSize: 22, lineHeight: 28 },
  titleRow: { alignItems: "center", flexDirection: "row" },
  titleText: { flex: 1, gap: 2 },
})
