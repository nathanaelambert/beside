import { useEffect, type ReactNode } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { Text } from "@/components/Text"
import { world, worldShape } from "@/theme/world"

export function IslandDetailCard({
  testID,
  thumbnail,
  title,
  titleTestID,
  children,
  action,
  onClose,
}: {
  testID?: string
  thumbnail?: ReactNode
  title: string
  titleTestID?: string
  children: ReactNode
  action?: ReactNode
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  const reveal = useSharedValue(reduceMotion ? 1 : 0)

  useEffect(() => {
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 190 })
  }, [reduceMotion, reveal])

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 10 }],
  }))

  return (
    <Animated.View
      testID={testID}
      style={[styles.card, { bottom: Math.max(14, insets.bottom + 10) }, revealStyle]}
    >
      {thumbnail && <View style={styles.thumbnail}>{thumbnail}</View>}
      <View style={styles.body}>
        <Text
          testID={titleTestID}
          text={title}
          weight="semiBold"
          style={styles.title}
          accessibilityLiveRegion="polite"
        />
        {children}
      </View>
      <View style={styles.trailing}>
        {action}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close details"
          onPress={onClose}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <Text text="×" style={styles.closeText} />
        </Pressable>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 2 },
  card: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: 14,
    borderWidth: 2,
    boxShadow: "0 6px 20px rgba(31, 52, 39, 0.22)",
    flexDirection: "row",
    gap: 12,
    maxWidth: 460,
    padding: 12,
    position: "absolute",
    width: "92%",
    zIndex: 4,
  },
  close: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  closeText: { color: world.ink, fontSize: 18, lineHeight: 20 },
  pressed: { opacity: 0.75 },
  thumbnail: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.meadowBorder,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    height: 58,
    justifyContent: "center",
    width: 58,
  },
  title: { color: world.ink, fontSize: 17, lineHeight: 22 },
  trailing: { alignItems: "center", flexDirection: "row", gap: 6 },
})
