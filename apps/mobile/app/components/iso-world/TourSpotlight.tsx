import { useEffect } from "react"
import { BackHandler, Image, Platform, Pressable, StyleSheet, View } from "react-native"
import type { PixelArt } from "@beside/rewards"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { PixelArtSprite } from "@/components/BesideMark"
import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

import { islandPoint, type IslandLayer } from "./archipelago"
import { fixtureKey } from "./scene"
import { tileAt } from "./tilemap"

export interface TourGuide {
  kind: "plant" | "inspect" | "create" | "visit" | "walk" | "board"
  label: string
  onPress: () => void
  onSkip: () => void
}

type Point = { x: number; y: number }
type TilePoint = { col: number; row: number }
type Camera = SharedValue<{ x: number; y: number; zoom: number }>

export function tourWorldAnchor(island: IslandLayer, kind: TourGuide["kind"], tile?: TilePoint) {
  if ((kind === "plant" || kind === "walk") && tile) {
    const lift = Math.max(0, tileAt(island.map, tile.col, tile.row)?.lift ?? 0)
    return islandPoint(island, tile.col + 0.5, tile.row + 0.5, lift)
  }
  if (kind === "walk") return undefined
  const key =
    kind === "plant"
      ? fixtureKey("crate")
      : kind === "board"
        ? fixtureKey("bulletin")
        : "starter-oak"
  const target =
    island.drawables.find((item) => item.key === key) ??
    (kind === "inspect"
      ? island.drawables.find((item) => item.key === fixtureKey("bulletin"))
      : undefined)
  if (!target) return undefined
  return { x: island.offset.x + target.baseX, y: island.offset.y + (target.top + target.baseY) / 2 }
}

const radius = 37
/** Draw in world coordinates so the mask moves on exactly the same camera as the object. */
export function tourMaskPath({ x, y }: Point, zoom: number, cover: number) {
  const r = radius / zoom
  // Opposite winding makes the central circle transparent with the default winding rule.
  return `M${x - cover} ${y - cover}h${2 * cover}v${2 * cover}h${-2 * cover}zM${x + r} ${y}a${r} ${r} 0 1 0 ${-2 * r} 0a${r} ${r} 0 1 0 ${2 * r} 0z`
}

const gloveSource = require("@assets/icons/tour-glove.png")

const sprout: PixelArt = {
  format: "pixel-art",
  palette: { o: world.forestLip, l: world.leaf, p: world.meadow },
  pixels: [
    ".ooo...ooo.",
    ".oplo.ollo.",
    "..olloolo..",
    "...olloo...",
    ".....oo....",
    ".....oo....",
    "...oooooo..",
  ],
}

export function TourSpotlight({
  anchor,
  guide,
  camera,
  ratio,
  width,
  reduceMotion,
}: {
  anchor: Point
  guide: TourGuide
  camera: Camera
  ratio: number
  width: number
  reduceMotion: boolean
}) {
  const insets = useSafeAreaInsets()
  const beat = useSharedValue(0)
  const hand = useSharedValue(reduceMotion ? 1 : 0)
  useEffect(() => {
    if (!reduceMotion) {
      beat.value = withRepeat(
        withSequence(withTiming(1, { duration: 560 }), withTiming(0, { duration: 560 })),
        2,
      )
      hand.value = withDelay(620, withTiming(1, { duration: 230 }))
    } else {
      beat.value = 0
      hand.value = 1
    }
    return () => {
      cancelAnimation(beat)
      cancelAnimation(hand)
    }
  }, [beat, hand, reduceMotion])

  const skip = guide.onSkip
  useEffect(() => {
    if (Platform.OS === "android") {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        skip()
        return true
      })
      return () => sub.remove()
    }
    if (Platform.OS !== "web" || typeof document === "undefined") return
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault()
        skip()
      }
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [skip])

  const w = Math.min(198, width - 12)
  const position = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          Math.round(camera.value.x * ratio) / ratio + anchor.x * camera.value.zoom - w / 2,
      },
      {
        translateY:
          Math.round(camera.value.y * ratio) / ratio + anchor.y * camera.value.zoom - radius,
      },
    ],
  }))
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: 1 + beat.value * 0.09 }] }))
  const pointer = useAnimatedStyle(() => ({
    opacity: hand.value,
    transform: [{ translateX: (1 - hand.value) * 6 }, { translateY: (1 - hand.value) * 6 }],
  }))

  return (
    <View style={StyleSheet.absoluteFill} testID="tour-world-spotlight" pointerEvents="box-none">
      <Animated.View style={[styles.target, { width: w }, position]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={guide.label}
          onAccessibilityEscape={skip}
          onPress={guide.onPress}
          testID="tour-world-target"
          style={styles.action}
        >
          <Animated.View pointerEvents="none" style={[styles.ring, pulse]}>
            {guide.kind === "plant" && <PixelArtSprite art={sprout} scale={2} />}
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            accessible={false}
            style={[styles.finger, { left: w / 2 + 20 }, pointer]}
          >
            <Image
              accessible={false}
              source={gloveSource}
              resizeMode="contain"
              style={styles.glove}
            />
          </Animated.View>
          <View style={styles.label}>
            <Text text={guide.label} weight="semiBold" style={styles.labelText} />
          </View>
        </Pressable>
      </Animated.View>
      <Pressable
        accessibilityRole="button"
        testID="tour-world-skip"
        onPress={skip}
        style={({ pressed }) => [
          styles.skip,
          { top: Math.max(16, insets.top + 8) },
          pressed && styles.skipPressed,
        ]}
      >
        <Text text={translate("islandTour:skip")} weight="medium" style={styles.skipText} />
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  action: { alignItems: "center" },
  finger: { position: "absolute", top: radius - 19 },
  glove: { height: 59, width: 76 },
  label: {
    backgroundColor: world.forest,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    marginTop: 11,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  labelText: { color: world.onForest, fontSize: 15, lineHeight: 20, textAlign: "center" },
  ring: {
    alignItems: "center",
    borderColor: world.highlight,
    borderRadius: radius,
    borderWidth: 3,
    height: radius * 2,
    justifyContent: "center",
    width: radius * 2,
  },
  skip: {
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    left: 16,
    minHeight: 44,
    paddingHorizontal: 12,
    position: "absolute",
  },
  skipPressed: { backgroundColor: world.meadow },
  skipText: { color: world.ink, fontSize: 14 },
  target: { left: 0, position: "absolute", top: 0 },
})
