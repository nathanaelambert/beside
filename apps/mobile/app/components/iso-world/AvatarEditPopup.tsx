import { useEffect, useRef, useState, type KeyboardEvent, type Ref } from "react"
import { AccessibilityInfo, BackHandler, Platform, Pressable, StyleSheet, View } from "react-native"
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
const wideWidth = 196
const rowHeight = worldShape.control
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

const mailIcon: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, p: world.paper, r: "#c8573a" },
  pixels: [
    "........",
    "oooooooo",
    "oppppppo",
    "ooppppoo",
    "opoopopo",
    "opprrppo",
    "oppppppo",
    "oooooooo",
  ],
}

const sproutIcon: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, g: world.leaf, w: "#7f5337" },
  pixels: [
    ".oo..oo.",
    "oggo.ogo",
    ".oogogo.",
    "...oo...",
    "...ow...",
    "..owwo..",
    "..oooo..",
    "........",
  ],
}

const giftIcon: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, p: world.paper, r: "#c4677b" },
  pixels: [
    ".oo..oo.",
    ".orooro.",
    "oooooooo",
    "opprrppo",
    "orrrrrro",
    "opprrppo",
    "opprrppo",
    "oooooooo",
  ],
}

const accountIcon: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, g: world.forest, p: world.paper },
  pixels: [
    "..oooo..",
    ".oppppo.",
    ".opggpo.",
    "..oooo..",
    ".oooooo.",
    "oggggggo",
    "oggggggo",
    "oooooooo",
  ],
}

export type WorldPopupIcon = "edit" | "walk" | "mail" | "sprout" | "gift" | "account"

const icons: Record<WorldPopupIcon, PixelArt> = {
  edit: pencil,
  walk: footsteps,
  mail: mailIcon,
  sprout: sproutIcon,
  gift: giftIcon,
  account: accountIcon,
}

export interface WorldPopupAction {
  key: string
  label: string
  testID?: string
  icon?: WorldPopupIcon
  disabled?: boolean
  onPress: () => void
}

/** Keep the arrow on its target when the card is forced away from a viewport edge. */
export function avatarEditPopupPlacement(
  x: number,
  top: number,
  bottom: number,
  viewportWidth: number,
  viewportHeight: number,
  boxWidth: number = width,
  boxHeight: number = rowHeight,
) {
  "worklet"
  const visible =
    viewportWidth >= boxWidth + margin * 2 &&
    viewportHeight >= boxHeight + margin * 2 &&
    x >= 0 &&
    x <= viewportWidth &&
    bottom >= 0 &&
    top <= viewportHeight
  const left = Math.max(
    margin,
    Math.min(viewportWidth - margin - boxWidth, Math.round(x - boxWidth / 2)),
  )
  const above =
    top - gap - boxHeight >= margin ||
    (bottom + gap + boxHeight > viewportHeight - margin && top >= viewportHeight - bottom)
  const candidate = above ? top - gap - boxHeight : bottom + gap
  const y = Math.max(margin, Math.min(viewportHeight - margin - boxHeight, Math.round(candidate)))
  const arrowLeft = Math.max(
    6,
    Math.min(boxWidth - tailWidth - 6, Math.round(x - left - tailWidth / 2)),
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

function useDismissListeners(enabled: boolean, onDismiss: () => void) {
  useEffect(() => {
    if (!enabled) return undefined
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
  }, [enabled, onDismiss])
}

function IslandActionPopup({
  viewport,
  anchor,
  buttonRef,
  testID,
  dismissLabel,
  actions,
  boxWidth = width,
  onDismiss,
  webEscapeOnCard = false,
}: {
  viewport: Viewport
  anchor: SharedValue<Anchor>
  buttonRef?: Ref<View>
  testID: string
  dismissLabel: string
  actions: readonly WorldPopupAction[]
  boxWidth?: number
  onDismiss: () => void
  webEscapeOnCard?: boolean
}) {
  const [focused, setFocused] = useState<string>()
  const primary = actions[0]!
  const extras = actions.slice(1)
  const totalHeight = rowHeight + extras.length * (rowHeight - 2)

  const position = useDerivedValue(() => {
    const { x, top, bottom } = anchor.value
    return avatarEditPopupPlacement(
      x,
      top,
      bottom,
      viewport.width,
      viewport.height,
      boxWidth,
      totalHeight,
    )
  })
  const cardStyle = useAnimatedStyle(() => ({
    display: position.value.visible ? "flex" : "none",
    left: position.value.left,
    top: position.value.y,
    width: boxWidth,
    height: totalHeight,
  }))
  const tailStyle = useAnimatedStyle(() => ({
    left: position.value.arrowLeft,
    top: position.value.above ? totalHeight - 2 : 2 - tailHeight,
    transform: [{ scaleY: position.value.above ? 1 : -1 }],
  }))
  const webKeyboard = webEscapeOnCard &&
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
      testID={testID}
      style={[styles.root, cardStyle]}
    >
      <View style={styles.topRow}>
        <Pressable
          ref={buttonRef}
          accessible
          focusable
          disabled={primary.disabled}
          accessibilityRole="button"
          accessibilityLabel={primary.label}
          testID={primary.testID}
          onPress={primary.onPress}
          onAccessibilityEscape={onDismiss}
          onFocus={() => setFocused(primary.key)}
          onBlur={() => setFocused(undefined)}
          style={({ pressed }) => [
            styles.button,
            (pressed || focused === primary.key) && styles.pressed,
            primary.disabled && styles.disabled,
          ]}
        >
          {primary.icon && <PixelArtSprite art={icons[primary.icon]} scale={2} />}
          <Text text={primary.label} weight="semiBold" style={styles.label} numberOfLines={1} />
        </Pressable>
        <Pressable
          accessible
          focusable
          accessibilityRole="button"
          accessibilityLabel={dismissLabel}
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
      </View>
      {extras.map((item) => (
        <Pressable
          key={item.key}
          accessible
          focusable
          disabled={item.disabled}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          testID={item.testID}
          onPress={item.onPress}
          onAccessibilityEscape={onDismiss}
          onFocus={() => setFocused(item.key)}
          onBlur={() => setFocused(undefined)}
          style={({ pressed }) => [
            styles.extraButton,
            (pressed || focused === item.key) && styles.pressed,
            item.disabled && styles.disabled,
          ]}
        >
          {item.icon && <PixelArtSprite art={icons[item.icon]} scale={2} />}
          <Text text={item.label} weight="medium" style={styles.extraLabel} numberOfLines={1} />
        </Pressable>
      ))}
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
  useDismissListeners(true, onDismiss)
  return (
    <IslandActionPopup
      viewport={viewport}
      anchor={screenAnchor}
      testID="lawn-walk-popup"
      dismissLabel="Cancel move"
      actions={[
        {
          key: "walk",
          label: "Move here",
          testID: "homebase-walk-here",
          icon: "walk",
          onPress,
        },
      ]}
      onDismiss={onDismiss}
    />
  )
}

export function WorldActionPopup({
  viewport,
  anchor,
  camera,
  ratio,
  testID,
  dismissLabel,
  actions,
  onDismiss,
}: {
  viewport: Viewport
  anchor: Anchor
  camera: Camera
  ratio: number
  testID: string
  dismissLabel: string
  actions: readonly WorldPopupAction[]
  onDismiss: () => void
}) {
  const screenAnchor = useScreenAnchor(anchor, camera, ratio)
  useDismissListeners(true, onDismiss)
  const needsWide = actions.some((action) => action.label.length > 12)
  return (
    <IslandActionPopup
      viewport={viewport}
      anchor={screenAnchor}
      testID={testID}
      dismissLabel={dismissLabel}
      actions={actions}
      boxWidth={needsWide ? wideWidth : width}
      onDismiss={onDismiss}
    />
  )
}

export function WorldFixtureTrigger({
  viewport,
  anchor,
  camera,
  ratio,
  testID,
  label,
  hint,
  onPress,
}: {
  viewport: Viewport
  anchor: Anchor
  camera: Camera
  ratio: number
  testID: string
  label: string
  hint?: string
  onPress: () => void
}) {
  const [focused, setFocused] = useState(false)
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
    <Animated.View pointerEvents="none" style={[styles.trigger, triggerPosition]} testID={testID}>
      <Pressable
        accessible
        focusable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        onPress={onPress}
        onAccessibilityTap={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.triggerButton, focused && styles.triggerFocused]}
      />
    </Animated.View>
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
  extraActions = [],
  onToggle,
  onEdit,
}: {
  viewport: Viewport
  anchor: Anchor
  camera: Camera
  ratio: number
  expanded: boolean
  extraActions?: readonly WorldPopupAction[]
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

  const actions: WorldPopupAction[] = [
    {
      key: "edit",
      label: "Edit avatar",
      testID: "homebase-edit-avatar",
      icon: "edit",
      onPress: () => {
        navigating.current = true
        onEdit()
      },
    },
    ...extraActions,
  ]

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
          accessibilityHint="Shows avatar and account options"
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
          testID="avatar-edit-popup"
          dismissLabel="Close avatar options"
          actions={actions}
          boxWidth={width}
          onDismiss={onToggle}
          webEscapeOnCard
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
    paddingHorizontal: 8,
  },
  disabled: { opacity: 0.55 },
  dismiss: { flex: 0, paddingHorizontal: 0, width: 44 },
  extraButton: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderTopWidth: 0,
    borderWidth: 2,
    flexDirection: "row",
    gap: 8,
    height: rowHeight - 2,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  extraLabel: { color: world.text, fontSize: 13, lineHeight: 18 },
  label: { color: world.ink, fontSize: 14, lineHeight: 20 },
  pressed: { backgroundColor: world.meadow },
  root: { position: "absolute", zIndex: 3 },
  tail: { position: "absolute" },
  topRow: { flexDirection: "row", height: rowHeight },
  trigger: { position: "absolute", zIndex: 2 },
  triggerButton: { flex: 1 },
  triggerFocused: { borderColor: world.outline, borderRadius: worldShape.radius, borderWidth: 2 },
})
