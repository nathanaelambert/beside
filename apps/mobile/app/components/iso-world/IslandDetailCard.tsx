import { useEffect, type ReactNode } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import type { PixelArt } from "@beside/rewards"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { PixelArtSprite } from "@/components/BesideMark"
import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

const closeGlyphArt: PixelArt = {
  format: "pixel-art",
  palette: { m: world.muted },
  pixels: ["m....m", ".m..m.", "..mm..", "..mm..", ".m..m.", "m....m"],
}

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
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 170 })
  }, [reduceMotion, reveal])

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 10 }],
  }))

  return (
    <Animated.View
      testID={testID}
      style={[styles.card, { bottom: Math.max(12, insets.bottom + 2) }, revealStyle]}
    >
      <View style={styles.topHighlight} pointerEvents="none" />
      {thumbnail && (
        <View style={styles.thumbnail}>
          <View style={styles.groundShadow} />
          {thumbnail}
        </View>
      )}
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
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={translate("island:closeDetails")}
          onPress={onClose}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <PixelArtSprite art={closeGlyphArt} scale={2} />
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
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderRadius: 15,
    borderWidth: 2,
    boxShadow: `0 3px 0 ${world.pixelShadow}`,
    flexDirection: "row",
    gap: 11,
    maxWidth: 420,
    overflow: "hidden",
    paddingHorizontal: 12,
    paddingVertical: 10,
    position: "absolute",
    width: "88%",
    zIndex: 4,
  },
  close: {
    alignItems: "center",
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  closePressed: { backgroundColor: world.meadow },
  groundShadow: {
    backgroundColor: world.pixelShadow,
    borderRadius: 6,
    bottom: 5,
    height: 5,
    position: "absolute",
    width: 26,
  },
  thumbnail: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderRadius: worldShape.rowRadius,
    height: 50,
    justifyContent: "center",
    paddingBottom: 4,
    width: 50,
  },
  title: { color: world.ink, fontSize: 16, lineHeight: 21 },
  topHighlight: {
    backgroundColor: world.highlight,
    height: 1,
    left: 14,
    position: "absolute",
    right: 14,
    top: 0,
  },
  trailing: { alignItems: "center", flexDirection: "row", gap: 6 },
})
