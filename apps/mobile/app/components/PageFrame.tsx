import { ReactNode, useEffect, useRef } from "react"
import { AccessibilityInfo, Animated, StyleSheet, View } from "react-native"

import { world, worldShape } from "@/theme/world"
import { useWideLayout } from "@/utils/useWideLayout"

/** Gap kept around a framed page, so the island stays visible behind it. */
const FRAME_GUTTER = 32
/** Tallest a framed page grows on very tall windows. */
const FRAME_MAX_HEIGHT = 980

/** Frame widths per page: forms read best around 640–720; the avatar editor needs two columns. */
export const ACTIVITY_FORM_MAX_WIDTH = 680
export const ACTIVITY_PAGE_MAX_WIDTH = 720
export const AVATAR_EDITOR_MAX_WIDTH = 920

/** Inner width a page gets inside its frame (the full window on phones). */
export function framedPageWidth(windowWidth: number, maxWidth: number, wide: boolean) {
  return wide ? Math.min(maxWidth, windowWidth - FRAME_GUTTER * 2) : windowWidth
}

/**
 * Holds a full-screen page (activity forms, the activity page, the avatar editor). On phones it
 * renders the page as is. In a wide browser window it floats the page as a paper card over the
 * dimmed island, so forms keep a readable measure instead of stretching across the screen.
 */
export function PageFrame({
  children,
  maxWidth = ACTIVITY_FORM_MAX_WIDTH,
  testID,
}: {
  children: ReactNode
  /** Widest the card grows; forms read best around 640–720. */
  maxWidth?: number
  testID?: string
}) {
  const { wide } = useWideLayout()
  if (!wide) return <>{children}</>
  return (
    <FramedCard maxWidth={maxWidth} testID={testID}>
      {children}
    </FramedCard>
  )
}

function FramedCard({
  children,
  maxWidth,
  testID,
}: {
  children: ReactNode
  maxWidth: number
  testID?: string
}) {
  // Plain Animated (not Reanimated) keeps this wrapper light for the navigator and its tests.
  const reveal = useRef(new Animated.Value(0)).current
  useEffect(() => {
    let cancelled = false
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return
        if (reduce) reveal.setValue(1)
        else Animated.timing(reveal, { toValue: 1, duration: 200, useNativeDriver: false }).start()
      })
    return () => {
      cancelled = true
    }
  }, [reveal])
  const backdropStyle = { opacity: reveal }
  const cardStyle = {
    opacity: reveal,
    transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  }

  return (
    <View style={styles.root} testID={testID ?? "page-frame"}>
      <Animated.View style={[styles.backdrop, backdropStyle]} pointerEvents="none" />
      <Animated.View style={[styles.card, { maxWidth }, cardStyle]}>
        {children}
        <View style={styles.topHighlight} pointerEvents="none" />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: world.pageScrim,
  },
  card: {
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderRadius: worldShape.sheetRadius,
    borderWidth: 2,
    boxShadow: "0 18px 48px rgba(23, 38, 28, 0.38), 0 4px 0 rgba(59, 42, 46, 0.18)",
    flex: 1,
    maxHeight: FRAME_MAX_HEIGHT,
    overflow: "hidden",
    width: "100%",
  },
  root: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: FRAME_GUTTER,
  },
  topHighlight: {
    backgroundColor: world.highlight,
    height: 1,
    left: 18,
    position: "absolute",
    right: 18,
    top: 0,
  },
})
