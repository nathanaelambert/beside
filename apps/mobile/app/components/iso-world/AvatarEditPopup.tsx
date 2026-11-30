import { useEffect, useRef, useState, type KeyboardEvent, type Ref } from "react"
import {
  AccessibilityInfo,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  type View,
} from "react-native"
import type { PixelArt } from "@beside/rewards"
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from "react-native-reanimated"

import { PixelArtSprite } from "@/components/BesideMark"
import { Text } from "@/components/Text"
import { world, worldShape } from "@/theme/world"

const width = 164
const height = worldShape.control
const margin = 8
const gap = 9
const tailWidth = 12
const tailHeight = 8

const tail: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, p: world.paper },
  pixels: [
    "oppppppppppo",
    "oppppppppppo",
    ".oppppppppo.",
    "..oppppppo..",
    "...oppppo...",
    "....oppo....",
    ".....oo.....",
    "............",
  ],
}

const pencil: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, g: world.leaf, p: world.paper },
  pixels: [
    "......oo",
    ".....ogo",
    "....ogog",
    "...ogoo.",
    "..ogo...",
    ".ogo....",
    "opo.....",
    "oo......",
  ],
}

const footsteps: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, g: world.leaf },
  pixels: [
    "....ooo.",
    "...oggo.",
    "...oggo.",
    "oo..oo..",
    "ogo.....",
    "ogoo....",
    ".ogo....",
    "..oo....",
  ],
}

/** Keep the arrow on its target when the card is forced away from a viewport edge. */
export function avatarEditPopupPlacement(
  x: number,
  top: number,
  bottom: number,
  viewportWidth: number,
  viewportHeight: number,
) {
  "worklet"
  const visible =
    viewportWidth >= width + margin * 2 &&
    viewportHeight >= height + margin * 2 &&
    x >= 0 &&
    x <= viewportWidth &&
    bottom >= 0 &&
    top <= viewportHeight
  const left = Math.max(margin, Math.min(viewportWidth - margin - width, Math.round(x - width / 2)))
  const above =
    top - gap - height >= margin ||
    (bottom + gap + height > viewportHeight - margin && top >= viewportHeight - bottom)
  const candidate = above ? top - gap - height : bottom + gap
  const y = Math.max(margin, Math.min(viewportHeight - margin - height, Math.round(candidate)))
  const arrowLeft = Math.max(
    6,
    Math.min(width - tailWidth - 6, Math.round(x - left - tailWidth / 2)),
  )
  return { visible, left, y, above, arrowLeft }
}

type Anchor = { x: number; top: number; bottom: number }
type Viewport = { width: number; height: number }
type Camera = SharedValue<{ x: number; y: number; zoom: number }>

function useScreenAnchor(anchor: Anchor, camera: Camera, ratio: number) {
  return useDerivedValue(() => {
    const { x, y, zoom } = camera.value
    const originX = Math.round(x * ratio) / ratio
    const originY = Math.round(y * ratio) / ratio
    return {
      x: originX + anchor.x * zoom,
      top: originY + anchor.top * zoom,
      bottom: originY + anchor.bottom * zoom,
    }
  })
}

function IslandActionPopup({
  viewport,
  anchor,
  buttonRef,
  action,
  onPress,
  onDismiss,
}: {
  viewport: Viewport
  anchor: SharedValue<Anchor>
  buttonRef?: Ref<View>
  action: "edit" | "walk"
  onPress: () => void
  onDismiss: () => void
}) {
  const [focused, setFocused] = useState<"action" | "dismiss">()
  const moving = action === "walk"
  const label = moving ? "Move here" : "Edit avatar"
  const position = useDerivedValue(() => {
    const { x, top, bottom } = anchor.value
    return avatarEditPopupPlacement(x, top, bottom, viewport.width, viewport.height)
  })
  const cardStyle = useAnimatedStyle(() => ({
    display: position.value.visible ? "flex" : "none",
    left: position.value.left,
    top: position.value.y,
  }))
  const tailStyle = useAnimatedStyle(() => ({
    left: position.value.arrowLeft,
    top: position.value.above ? height - 2 : 2 - tailHeight,
    transform: [{ scaleY: position.value.above ? 1 : -1 }],
  }))
  const webKeyboard = !moving &&
    Platform.OS === "web" && {
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault()
          onDismiss()
        }
      },
    }
  return (
    <Animated.View
      {...webKeyboard}
      pointerEvents="box-none"
      testID={moving ? "lawn-walk-popup" : "avatar-edit-popup"}
      style={[styles.root, cardStyle]}
    >
      <Pressable
        ref={buttonRef}
        accessible
        focusable
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={moving ? "homebase-walk-here" : "homebase-edit-avatar"}
        onPress={onPress}
        onAccessibilityEscape={onDismiss}
        onFocus={() => setFocused("action")}
        onBlur={() => setFocused(undefined)}
        style={({ pressed }) => [
          styles.button,
          (pressed || focused === "action") && styles.pressed,
        ]}
      >
        <PixelArtSprite art={moving ? footsteps : pencil} scale={2} />
        <Text text={label} weight="semiBold" style={styles.label} />
      </Pressable>
      <Pressable
        accessible
        focusable
        accessibilityRole="button"
        accessibilityLabel={moving ? "Cancel move" : "Close avatar options"}
        onPress={onDismiss}
        onAccessibilityEscape={onDismiss}
        onFocus={() => setFocused("dismiss")}
        onBlur={() => setFocused(undefined)}
        style={({ pressed }) => [
          styles.button,
          styles.dismiss,
          (pressed || focused === "dismiss") && styles.pressed,
        ]}
      >
        <Text text="×" style={styles.label} />
      </Pressable>
      <Animated.View pointerEvents="none" style={[styles.tail, tailStyle]}>
        <PixelArtSprite art={tail} scale={1} />
      </Animated.View>
    </Animated.View>
  )
}

export function LawnWalkPopup({
  viewport,
  anchor,
  camera,
  ratio,
  onPress,
  onDismiss,
}: {
  viewport: Viewport
  anchor: Anchor
  camera: Camera
  ratio: number
  onPress: () => void
  onDismiss: () => void
}) {
  const screenAnchor = useScreenAnchor(anchor, camera, ratio)
  useEffect(() => {
    if (Platform.OS === "android") {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        onDismiss()
        return true
      })
      return () => subscription.remove()
    }
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const onKeyDown = (event: globalThis.KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return
        event.preventDefault()
        onDismiss()
      }
      document.addEventListener("keydown", onKeyDown)
      return () => document.removeEventListener("keydown", onKeyDown)
    }
    return undefined
  }, [onDismiss])
  return (
    <IslandActionPopup
      viewport={viewport}
      anchor={screenAnchor}
      action="walk"
      onPress={onPress}
      onDismiss={onDismiss}
    />
  )
}

function focusControl(control: View | null) {
  if (!control) return
  control.focus()
  if (Platform.OS !== "web") AccessibilityInfo.sendAccessibilityEvent(control, "focus")
}

export function AvatarEditControl({
  viewport,
  anchor,
  camera,
  ratio,
  expanded,
  onToggle,
  onEdit,
}: {
  viewport: Viewport
  anchor: Anchor
  camera: Camera
  ratio: number
  expanded: boolean
  onToggle: () => void
  onEdit: () => void
}) {
  const trigger = useRef<View>(null)
  const editButton = useRef<View>(null)
  const wasExpanded = useRef(false)
  const navigating = useRef(false)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    const returnFocus = wasExpanded.current && !expanded && !navigating.current
    wasExpanded.current = expanded
    if (!expanded) navigating.current = false
    if (expanded || returnFocus) {
      const frame = requestAnimationFrame(() => {
        focusControl(expanded ? editButton.current : trigger.current)
      })
      return () => cancelAnimationFrame(frame)
    }
    return undefined
  }, [expanded])

  const screenAnchor = useScreenAnchor(anchor, camera, ratio)
  const triggerPosition = useAnimatedStyle(() => {
    const { x, top, bottom } = screenAnchor.value
    const targetWidth = Math.min(44, viewport.width)
    const targetHeight = Math.min(Math.max(44, bottom - top), viewport.height)
    return {
      display:
        x >= 0 && x <= viewport.width && bottom >= 0 && top <= viewport.height ? "flex" : "none",
      left: Math.max(0, Math.min(viewport.width - targetWidth, x - targetWidth / 2)),
      top: Math.max(0, Math.min(viewport.height - targetHeight, (top + bottom - targetHeight) / 2)),
      width: targetWidth,
      height: targetHeight,
    }
  })

  return (
    <>
      {/* Pointer gestures still go to the canvas. This control handles keyboard and assistive activation. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.trigger, triggerPosition]}
        testID="avatar-edit-trigger"
      >
        <Pressable
          ref={trigger}
          accessible
          focusable
          accessibilityRole="button"
          accessibilityLabel="Your avatar"
          accessibilityHint="Shows avatar editing options"
          accessibilityState={{ expanded }}
          onPress={onToggle}
          onAccessibilityTap={onToggle}
          onAccessibilityEscape={expanded ? onToggle : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.triggerButton, focused && styles.triggerFocused]}
        />
      </Animated.View>
      {expanded && (
        <IslandActionPopup
          viewport={viewport}
          anchor={screenAnchor}
          buttonRef={editButton}
          action="edit"
          onPress={() => {
            navigating.current = true
            onEdit()
          }}
          onDismiss={onToggle}
        />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderWidth: 2,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
  },
  dismiss: { flex: 0, width: 44 },
  label: { color: world.ink, fontSize: 14, lineHeight: 20 },
  pressed: { backgroundColor: world.meadow },
  root: { flexDirection: "row", height, position: "absolute", width, zIndex: 3 },
  tail: { position: "absolute" },
  trigger: { position: "absolute", zIndex: 2 },
  triggerButton: { flex: 1 },
  triggerFocused: { borderColor: world.outline, borderRadius: worldShape.radius, borderWidth: 2 },
})
