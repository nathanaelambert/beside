import { useEffect, useRef, useState, type KeyboardEvent, type Ref } from "react"
import { AccessibilityInfo, BackHandler, Platform, Pressable, StyleSheet, View } from "react-native"
import type { PixelArt } from "@beside/rewards"
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"

import { PixelArtSprite } from "@/components/BesideMark"
import { languageIcon } from "@/components/LanguageSelector"
import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

const defaultWidth = 164
const rowHeight = 34
const quietRowHeight = 26
const cardPadding = 2
const cardBorder = 2
const margin = 10
const gap = 12
const tailScale = 2
const tailWidth = 7 * tailScale
const tailHeight = 4 * tailScale

// 7×4 pixel pointer drawn at scale 2 (14×8 pt) so its 2px dark outline bridges the card's
// 2px border cleanly in both above (pointing down) and below (flipped up) placements.
const tail: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, p: world.paper },
  pixels: ["opppppo", ".opppo.", "..opo..", "...o..."],
}

// 4×7 right-pointing pixel pointer (8×14 pt) for side-attached placement left of an avatar.
const tailRight: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, p: world.paper },
  pixels: ["o...", "po..", "ppo.", "pppo", "ppo.", "po..", "o..."],
}

const closeGlyphArt: PixelArt = {
  format: "pixel-art",
  palette: { m: world.muted },
  pixels: ["m....m", ".m..m.", "..mm..", "..mm..", ".m..m.", "m....m"],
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
  palette: { o: world.outline, p: world.paper, r: world.clay },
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

const doorIcon: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, r: world.error, p: world.paper },
  pixels: [
    ".ooooo..",
    ".opppo..",
    ".oppro..",
    ".oprrro.",
    ".oppro..",
    ".opppo..",
    ".ooooo..",
    "........",
  ],
}

const flowerIcon: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, p: "#e690a6", h: "#f7c7d4", g: world.leaf },
  pixels: [
    ".oo..oo.",
    "ohpoopho",
    "oppppppo",
    ".ooppoo.",
    "...og...",
    "..oggo..",
    "...og...",
    "...oo...",
  ],
}

export type WorldPopupIcon =
  "edit" | "walk" | "mail" | "sprout" | "flower" | "gift" | "account" | "language" | "logout"

const icons: Record<WorldPopupIcon, PixelArt> = {
  edit: pencil,
  walk: footsteps,
  mail: mailIcon,
  sprout: sproutIcon,
  flower: flowerIcon,
  gift: giftIcon,
  account: accountIcon,
  language: languageIcon,
  logout: doorIcon,
}

export interface WorldPopupAction {
  key: string
  label: string
  badge?: string
  testID?: string
  icon?: WorldPopupIcon
  tone?: "default" | "destructive"
  disabled?: boolean
  onPress: () => void
}

export interface PopupRect {
  left: number
  top: number
  right: number
  bottom: number
  /** Higher weight for interactive avatars/landmarks than soft tree canopies. */
  weight?: number
}

function popupBoxWidth(actions: readonly WorldPopupAction[]) {
  const longest = Math.max(
    ...actions.map((a) => a.label.length + (a.badge ? a.badge.length + 3 : 0)),
  )
  return Math.max(178, Math.min(244, 78 + longest * 7.8))
}

function popupBoxHeight(actions: readonly WorldPopupAction[]) {
  const rows = actions.reduce(
    (sum, action) => sum + (action.tone === "destructive" ? quietRowHeight : rowHeight),
    0,
  )
  return rows + Math.max(0, actions.length - 1) + cardPadding * 2 + cardBorder * 2
}

function overlapArea(
  left: number,
  top: number,
  width: number,
  height: number,
  avoidRects: readonly PopupRect[],
  clearance = 8,
) {
  "worklet"
  let total = 0
  const right = left + width
  const bottom = top + height + 3 // Account for the card's 3px hard drop shadow.
  for (let i = 0; i < avoidRects.length; i++) {
    const rect = avoidRects[i]!
    const pad = (rect.weight ?? 1) > 1 ? clearance : 4
    const ox = Math.max(0, Math.min(right, rect.right + pad) - Math.max(left, rect.left - pad))
    if (ox <= 0) continue
    const oy = Math.max(0, Math.min(bottom, rect.bottom + pad) - Math.max(top, rect.top - pad))
    if (oy > 0) total += ox * oy * (rect.weight ?? 1)
  }
  return total
}

/**
 * Places a world-anchored popup within the viewport while keeping its tail pointing at `x`.
 * When `avoidRects` are provided (nearby avatars or landmarks), tests above, below, and
 * tail-attached horizontal shifts so the bubble avoids covering characters or landmarks.
 */
export function avatarEditPopupPlacement(
  x: number,
  top: number,
  bottom: number,
  viewportWidth: number,
  viewportHeight: number,
  boxWidth: number = defaultWidth,
  boxHeight: number = worldShape.control,
  avoidRects?: readonly PopupRect[],
) {
  "worklet"
  const pad = boxWidth === defaultWidth && boxHeight === worldShape.control ? 8 : margin
  const effectiveGap = boxWidth === defaultWidth && boxHeight === worldShape.control ? 9 : gap
  const visible =
    viewportWidth >= boxWidth + pad * 2 &&
    viewportHeight >= boxHeight + pad * 2 &&
    x >= 0 &&
    x <= viewportWidth &&
    bottom >= 0 &&
    top <= viewportHeight
  const maxLeft = viewportWidth - pad - boxWidth
  const centerLeft = Math.max(pad, Math.min(maxLeft, Math.round(x - boxWidth / 2)))
  const aboveFits = top - effectiveGap - boxHeight >= pad
  const belowFits = bottom + effectiveGap + boxHeight <= viewportHeight - pad
  const defaultAbove = aboveFits || (!belowFits && top >= viewportHeight - bottom)
  const defaultCandidate = defaultAbove ? top - effectiveGap - boxHeight : bottom + effectiveGap
  const defaultY = Math.max(
    pad,
    Math.min(viewportHeight - pad - boxHeight, Math.round(defaultCandidate)),
  )
  const arrowInset = boxWidth === defaultWidth && boxHeight === worldShape.control ? 6 : 12

  let left = centerLeft
  let y = defaultY
  let above = defaultAbove
  let side: "above" | "below" | "left" = defaultAbove ? "above" : "below"
  let arrowTop = Math.round(boxHeight / 2 - tailWidth / 2)

  if (avoidRects && avoidRects.length > 0 && visible) {
    const yAbove = Math.round(top - effectiveGap - boxHeight)
    const yBelow = Math.round(bottom + effectiveGap)
    const shiftRight = Math.max(pad, Math.min(maxLeft, Math.round(x - arrowInset - tailWidth / 2)))
    const shiftLeft = Math.max(
      pad,
      Math.min(maxLeft, Math.round(x - (boxWidth - arrowInset - tailWidth / 2))),
    )
    const candidates: Array<{ left: number; y: number; side: "above" | "below" | "left" }> = []
    if (aboveFits) {
      candidates.push({ left: centerLeft, y: yAbove, side: "above" })
      if (shiftLeft !== centerLeft) candidates.push({ left: shiftLeft, y: yAbove, side: "above" })
      if (shiftRight !== centerLeft) candidates.push({ left: shiftRight, y: yAbove, side: "above" })
    }
    // Side placement to the left of the target (tail pointing right), great for avatars framed by oaks.
    const leftSideX = Math.round(x - 10 - tailHeight - boxWidth)
    if (leftSideX >= 6 && leftSideX + boxWidth <= x - 12) {
      const midY = Math.round((top + bottom) / 2)
      const sideYs = [
        Math.max(pad, Math.min(viewportHeight - pad - boxHeight, Math.round(top - 24))),
        Math.max(pad, Math.min(viewportHeight - pad - boxHeight, Math.round(top - 18))),
        Math.max(pad, Math.min(viewportHeight - pad - boxHeight, Math.round(midY - boxHeight / 2))),
        Math.max(pad, Math.min(viewportHeight - pad - boxHeight, Math.round(top - 10))),
      ]
      for (let i = 0; i < sideYs.length; i++) {
        candidates.push({ left: Math.max(6, leftSideX), y: sideYs[i]!, side: "left" })
      }
    }
    if (belowFits) {
      candidates.push({ left: centerLeft, y: yBelow, side: "below" })
      if (shiftLeft !== centerLeft) candidates.push({ left: shiftLeft, y: yBelow, side: "below" })
      if (shiftRight !== centerLeft) candidates.push({ left: shiftRight, y: yBelow, side: "below" })
    }
    if (!candidates.length) {
      candidates.push({ left: centerLeft, y: defaultY, side: defaultAbove ? "above" : "below" })
    }

    let best = candidates[0]!
    let bestOverlap = overlapArea(best.left, best.y, boxWidth, boxHeight, avoidRects)
    // Only relocate when the default placement genuinely covers another sprite (>24 px²).
    for (let i = 1; i < candidates.length && bestOverlap > 24; i++) {
      const next = candidates[i]!
      const nextOverlap = overlapArea(next.left, next.y, boxWidth, boxHeight, avoidRects)
      if (nextOverlap < bestOverlap) {
        best = next
        bestOverlap = nextOverlap
      }
    }
    left = best.left
    y = best.y
    side = best.side
    above = side === "above"
    if (side === "left") {
      const midY = Math.round((top + bottom) / 2)
      arrowTop = Math.max(
        arrowInset,
        Math.min(boxHeight - tailWidth - arrowInset, Math.round(midY - y - tailWidth / 2)),
      )
    }
  }

  const arrowLeft = Math.max(
    arrowInset,
    Math.min(boxWidth - tailWidth - arrowInset, Math.round(x - left - tailWidth / 2)),
  )
  return { visible, left, y, above, side, arrowLeft, arrowTop }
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

function useScreenRects(rects: readonly PopupRect[] | undefined, camera: Camera, ratio: number) {
  return useDerivedValue(() => {
    if (!rects || rects.length === 0) return [] as PopupRect[]
    const { x, y, zoom } = camera.value
    const originX = Math.round(x * ratio) / ratio
    const originY = Math.round(y * ratio) / ratio
    const out: PopupRect[] = []
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i]!
      out.push({
        left: originX + r.left * zoom,
        top: originY + r.top * zoom,
        right: originX + r.right * zoom,
        bottom: originY + r.bottom * zoom,
        weight: r.weight,
      })
    }
    return out
  })
}

function IslandActionPopup({
  viewport,
  anchor,
  avoidRects,
  buttonRef,
  testID,
  dismissLabel,
  actions,
  boxWidth,
  onDismiss,
  webEscapeOnCard = false,
}: {
  viewport: Viewport
  anchor: SharedValue<Anchor>
  avoidRects?: SharedValue<PopupRect[]>
  buttonRef?: Ref<View>
  testID: string
  dismissLabel: string
  actions: readonly WorldPopupAction[]
  boxWidth?: number
  onDismiss: () => void
  webEscapeOnCard?: boolean
}) {
  const [focused, setFocused] = useState<string>()
  const reduceMotion = useReducedMotion()
  const reveal = useSharedValue(reduceMotion ? 1 : 0)
  useEffect(() => {
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 140 })
  }, [reduceMotion, reveal])

  const cardWidth = boxWidth ?? popupBoxWidth(actions)
  const cardHeight = popupBoxHeight(actions)
  const primary = actions[0]!
  const extras = actions.slice(1)

  const position = useDerivedValue(() => {
    const { x, top, bottom } = anchor.value
    return avatarEditPopupPlacement(
      x,
      top,
      bottom,
      viewport.width,
      viewport.height,
      cardWidth,
      cardHeight,
      avoidRects?.value,
    )
  })
  const rootStyle = useAnimatedStyle(() => ({
    display: position.value.visible ? "flex" : "none",
    left: position.value.left,
    top: position.value.y,
    width: cardWidth,
    opacity: reveal.value,
    transform: [{ scale: reduceMotion ? 1 : 0.94 + 0.06 * reveal.value }],
  }))
  const tailStyle = useAnimatedStyle(() => ({
    display: position.value.side === "left" ? "none" : "flex",
    left: position.value.arrowLeft,
    top: position.value.above ? cardHeight - cardBorder : cardBorder - tailHeight,
    transform: [{ scaleY: position.value.above ? 1 : -1 }],
  }))
  const sideTailStyle = useAnimatedStyle(() => ({
    display: position.value.side === "left" ? "flex" : "none",
    left: cardWidth - cardBorder,
    top: position.value.arrowTop,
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
      style={[styles.root, rootStyle]}
    >
      <View style={styles.card}>
        <View style={styles.highlight} pointerEvents="none" />
        <View style={styles.primaryRow}>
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
              styles.rowButton,
              styles.primaryButton,
              (pressed || focused === primary.key) && styles.pressed,
              primary.disabled && styles.disabled,
            ]}
          >
            {primary.icon && (
              <View style={styles.iconTile}>
                <PixelArtSprite art={icons[primary.icon]} scale={2} />
              </View>
            )}
            <Text
              text={primary.label}
              weight="semiBold"
              style={styles.primaryLabel}
              numberOfLines={1}
            />
            {primary.badge && (
              <View style={styles.countBadge}>
                <Text text={primary.badge} weight="semiBold" style={styles.countBadgeText} />
              </View>
            )}
          </Pressable>
          <Pressable
            accessible
            focusable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={dismissLabel}
            onPress={onDismiss}
            onAccessibilityEscape={onDismiss}
            onFocus={() => setFocused("dismiss")}
            onBlur={() => setFocused(undefined)}
            style={({ pressed }) => [
              styles.dismiss,
              (pressed || focused === "dismiss") && styles.dismissPressed,
            ]}
          >
            <PixelArtSprite art={closeGlyphArt} scale={1.5} />
          </Pressable>
        </View>
        {extras.map((item) => {
          const destructive = item.tone === "destructive"
          return (
            <View key={item.key}>
              <View style={styles.divider} />
              <Pressable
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
                  styles.rowButton,
                  destructive && styles.quietRowButton,
                  (pressed || focused === item.key) && styles.pressed,
                  item.disabled && styles.disabled,
                ]}
              >
                {item.icon && (
                  <View style={destructive ? styles.quietIconSlot : styles.iconTile}>
                    <PixelArtSprite art={icons[item.icon]} scale={destructive ? 1.5 : 2} />
                  </View>
                )}
                <Text
                  text={item.label}
                  weight={destructive ? "normal" : "medium"}
                  style={[styles.extraLabel, destructive && styles.destructiveLabel]}
                  numberOfLines={1}
                />
              </Pressable>
            </View>
          )
        })}
      </View>
      <Animated.View pointerEvents="none" style={[styles.tail, tailStyle]}>
        <PixelArtSprite art={tail} scale={tailScale} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.tail, sideTailStyle]}>
        <PixelArtSprite art={tailRight} scale={tailScale} />
      </Animated.View>
    </Animated.View>
  )
}

export function LawnWalkPopup({
  viewport,
  anchor,
  avoidRects,
  camera,
  ratio,
  onPress,
  onDismiss,
}: {
  viewport: Viewport
  anchor: Anchor
  avoidRects?: readonly PopupRect[]
  camera: Camera
  ratio: number
  onPress: () => void
  onDismiss: () => void
}) {
  const screenAnchor = useScreenAnchor(anchor, camera, ratio)
  const screenAvoid = useScreenRects(avoidRects, camera, ratio)
  useDismissListeners(true, onDismiss)
  return (
    <IslandActionPopup
      viewport={viewport}
      anchor={screenAnchor}
      avoidRects={screenAvoid}
      testID="lawn-walk-popup"
      dismissLabel={translate("islandTour:cancelMove")}
      boxWidth={160}
      actions={[
        {
          key: "walk",
          label: translate("islandTour:moveHere"),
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
  avoidRects,
  camera,
  ratio,
  testID,
  dismissLabel,
  actions,
  onDismiss,
}: {
  viewport: Viewport
  anchor: Anchor
  avoidRects?: readonly PopupRect[]
  camera: Camera
  ratio: number
  testID: string
  dismissLabel: string
  actions: readonly WorldPopupAction[]
  onDismiss: () => void
}) {
  const screenAnchor = useScreenAnchor(anchor, camera, ratio)
  const screenAvoid = useScreenRects(avoidRects, camera, ratio)
  useDismissListeners(true, onDismiss)
  return (
    <IslandActionPopup
      viewport={viewport}
      anchor={screenAnchor}
      avoidRects={screenAvoid}
      testID={testID}
      dismissLabel={dismissLabel}
      actions={actions}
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
  avoidRects,
  camera,
  ratio,
  expanded,
  extraActions = [],
  onToggle,
  onEdit,
}: {
  viewport: Viewport
  anchor: Anchor
  avoidRects?: readonly PopupRect[]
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
  const screenAvoid = useScreenRects(avoidRects, camera, ratio)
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
      label: translate("island:editAvatar"),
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
          accessibilityLabel={translate("island:yourAvatar")}
          accessibilityHint={translate("island:avatarOptions")}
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
          avoidRects={screenAvoid}
          buttonRef={editButton}
          testID="avatar-edit-popup"
          dismissLabel={translate("island:closeAvatar")}
          actions={actions}
          boxWidth={160}
          onDismiss={onToggle}
          webEscapeOnCard
        />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderRadius: worldShape.popupRadius,
    borderWidth: cardBorder,
    boxShadow: `0 3px 0 ${world.pixelShadow}`,
    overflow: "hidden",
    padding: cardPadding,
  },
  countBadge: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderRadius: 6,
    justifyContent: "center",
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  countBadgeText: { color: world.forest, fontSize: 11, lineHeight: 15 },
  destructiveLabel: { color: world.error, fontSize: 12.5, lineHeight: 17, opacity: 0.88 },
  disabled: { opacity: 0.5 },
  dismiss: {
    alignItems: "center",
    borderRadius: 12,
    height: 26,
    justifyContent: "center",
    marginRight: 2,
    width: 24,
  },
  dismissPressed: { backgroundColor: world.meadow },
  divider: {
    backgroundColor: world.line,
    height: 1,
    marginHorizontal: 10,
  },
  extraLabel: { color: world.text, flex: 1, fontSize: 14, lineHeight: 19 },
  highlight: {
    backgroundColor: world.highlight,
    height: 1,
    left: 10,
    position: "absolute",
    right: 10,
    top: 0,
  },
  iconTile: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderRadius: 7,
    height: 26,
    justifyContent: "center",
    width: 26,
  },
  pressed: { backgroundColor: world.meadow },
  primaryButton: { flex: 1 },
  primaryLabel: { color: world.ink, flex: 1, fontSize: 13.5, lineHeight: 19 },
  primaryRow: { alignItems: "center", flexDirection: "row" },
  quietIconSlot: {
    alignItems: "center",
    height: 22,
    justifyContent: "center",
    opacity: 0.82,
    width: 26,
  },
  quietRowButton: { height: quietRowHeight },
  root: { position: "absolute", zIndex: 3 },
  rowButton: {
    alignItems: "center",
    borderRadius: worldShape.tileRadius,
    flexDirection: "row",
    gap: 7,
    height: rowHeight,
    paddingHorizontal: 5,
  },
  tail: { position: "absolute" },
  trigger: { position: "absolute", zIndex: 2 },
  triggerButton: { flex: 1 },
  triggerFocused: { borderColor: world.outline, borderRadius: worldShape.radius, borderWidth: 2 },
})
