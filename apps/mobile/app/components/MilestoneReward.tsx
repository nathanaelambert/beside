import { useEffect } from "react"
import { Pressable, TextStyle, View, ViewStyle } from "react-native"
import type { RewardItem } from "@beside/rewards"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated"

import type { Avatar } from "@/components/pixel-world/avatars"
import { avatarThumbnailScale } from "@/components/pixel-world/detailedAvatars"
import { footprint } from "@/components/pixel-world/scene"
import type { TxKeyPath } from "@/i18n"
import { rewardName } from "@/i18n/catalog"
import { translate } from "@/i18n/translate"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import { firstName, namesLabel, type RewardStatus } from "@/utils/rewardChoice"

import { activityWorldStyles, WorldButton } from "./ActivityWorld"
import { PixelArtSprite } from "./BesideMark"
import { RewardSprite } from "./RewardSprite"
import { Text } from "./Text"

const eyebrow: Record<RewardStatus, TxKeyPath> = {
  proposed: "reward:proposed",
  locked: "reward:locked",
  earned: "reward:earned",
  placed: "reward:placed",
  missed: "reward:missed",
}

export function rewardStatusLine({
  status,
  rosterNames,
  agreedNames,
  checkedInCount,
}: {
  status: RewardStatus
  rosterNames: string[]
  agreedNames: string[]
  checkedInCount: number
}) {
  switch (status) {
    case "proposed": {
      const waiting = rosterNames.filter((name) => !agreedNames.includes(name))
      if (!waiting.length)
        return rosterNames.length > 1 ? translate("reward:agreed") : translate("reward:first")
      return agreedNames.length
        ? translate("reward:waiting", {
            agreed: namesLabel(agreedNames),
            pending: namesLabel(waiting),
          })
        : translate("reward:pending", { names: namesLabel(waiting) })
    }
    case "locked":
      return translate("reward:progress", { done: checkedInCount, total: rosterNames.length })
    case "earned":
      return translate("reward:all")
    case "placed":
      return translate("reward:standing")
    case "missed":
      return translate("reward:windowClosed")
  }
}

/** The reward attached to a milestone, its roster, and the one next step that fits. */
export function MilestoneReward({
  item,
  status,
  level,
  roster,
  agreed,
  checkedIn,
  currentUserId,
  busy,
  error,
  onAgree,
  onChange,
  onPlace,
  onView,
  showCheckIns = true,
}: {
  item: RewardItem
  status: RewardStatus
  level?: number
  roster: Avatar[]
  agreed: string[]
  checkedIn: Set<string>
  currentUserId?: string
  busy?: boolean
  error?: string
  onAgree?: () => void
  onChange?: () => void
  onPlace?: () => void
  onView?: () => void
  /** False where the page already shows who's done, so only agreement rosters repeat. */
  showCheckIns?: boolean
}) {
  const names = roster.map((member) => firstName(member.name))
  const agreedNames = roster
    .filter((member) => agreed.includes(member.key))
    .map((member) => firstName(member.name))
  const canAgree =
    status === "proposed" &&
    !!currentUserId &&
    roster.some((member) => member.key === currentUserId) &&
    !agreed.includes(currentUserId)
  return (
    <View style={[$card, status === "earned" && $earned]} testID="milestone-reward">
      <View style={$heading}>
        <View style={[$art, status === "missed" && $missedArt]}>
          <RewardSprite
            item={item}
            scale={2}
            detailed={level !== undefined}
            upgradeCount={level === undefined ? 0 : level - 1}
          />
        </View>
        <View style={$flex}>
          <Text
            text={translate(eyebrow[status])}
            style={worldEyebrow}
            testID="milestone-reward-status"
          />
          <Text
            text={
              level
                ? translate("reward:namedLevel", { item: rewardName(item), level })
                : rewardName(item)
            }
            weight="semiBold"
            style={activityWorldStyles.sectionTitle}
            testID="milestone-reward-name"
          />
          <Text
            text={rewardStatusLine({
              status,
              rosterNames: names,
              agreedNames,
              checkedInCount: roster.filter((member) => checkedIn.has(member.key)).length,
            })}
            style={activityWorldStyles.muted}
            accessibilityLiveRegion="polite"
          />
        </View>
      </View>
      {status !== "placed" && roster.length > 1 && (status === "proposed" || showCheckIns) && (
        <View style={$roster} accessibilityRole="list">
          {roster.map((member) => {
            const done =
              status === "proposed" ? agreed.includes(member.key) : checkedIn.has(member.key)
            return (
              <View
                key={member.key}
                style={$member}
                accessibilityLabel={`${member.name}: ${
                  status === "proposed"
                    ? done
                      ? "agreed"
                      : translate("reward:notAgreed")
                    : done
                      ? translate("reward:checked")
                      : translate("reward:unchecked")
                }`}
              >
                <View style={!done && $faded}>
                  <PixelArtSprite
                    art={member.frames.idle}
                    scale={avatarThumbnailScale(member, 2)}
                  />
                </View>
                <Text
                  text={
                    done
                      ? status === "proposed"
                        ? translate("reward:confirmed")
                        : translate("reward:joined")
                      : firstName(member.name)
                  }
                  style={[$memberLabel, done && $done]}
                  numberOfLines={1}
                />
              </View>
            )
          })}
        </View>
      )}
      {!!error && <Text text={error} accessibilityRole="alert" style={activityWorldStyles.error} />}
      {status === "proposed" && (canAgree || onChange) && (
        <View style={$actions}>
          {canAgree && onAgree && (
            <WorldButton
              text={busy ? translate("actions:saving") : translate("reward:agree")}
              testID="reward-agree"
              preset="filled"
              disabled={busy}
              onPress={onAgree}
              style={$flex}
            />
          )}
          {onChange && (
            <WorldButton
              text={translate("reward:suggest")}
              testID="reward-change"
              disabled={busy}
              onPress={onChange}
              style={$flex}
            />
          )}
        </View>
      )}
      {status === "earned" && onPlace && (
        <WorldButton
          text={translate("reward:place")}
          testID="reward-place"
          preset="filled"
          onPress={onPlace}
        />
      )}
      {status === "placed" && onView && (
        <WorldButton text={translate("reward:see")} testID="reward-view" onPress={onView} />
      )}
    </View>
  )
}

const sparkles = [
  { x: -46, y: -30, delay: 260 },
  { x: 40, y: -40, delay: 340 },
  { x: 52, y: 6, delay: 420 },
  { x: -54, y: 12, delay: 380 },
]

function Sparkle({ x, y, delay }: { x: number; y: number; delay: number }) {
  const reduceMotion = useReducedMotion()
  const opacity = useSharedValue(reduceMotion ? 0 : 0)
  useEffect(() => {
    if (reduceMotion) return
    opacity.value = withDelay(
      delay,
      withSequence(withTiming(1, { duration: 120 }), withTiming(0, { duration: 700 })),
    )
  }, [delay, opacity, reduceMotion])
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[$sparkle, { transform: [{ translateX: x }, { translateY: y }] }, style]}
    />
  )
}

/** A ground shadow under the sprite's actual base, like the meadow draws it. */
function shadowFor(item: RewardItem): ViewStyle {
  const { left, right, bottom } = footprint(item.artifact)
  const width = (right - left + 1) * 4 + 12
  return {
    width,
    left: ((left + right + 1) / 2) * 4 - width / 2,
    top: (bottom + 1) * 4 - 6,
  }
}

/** Shown once, right after the last check-in completes a reward. */
export function RewardLanded({
  item,
  milestoneName,
  onPlace,
  onDismiss,
}: {
  item: RewardItem
  milestoneName: string
  onPlace: () => void
  onDismiss: () => void
}) {
  const reduceMotion = useReducedMotion()
  const drop = useSharedValue(reduceMotion ? 0 : -60)
  const fade = useSharedValue(reduceMotion ? 1 : 0)
  useEffect(() => {
    if (reduceMotion) return
    fade.value = withTiming(1, { duration: 180 })
    drop.value = withSpring(0, { damping: 9, stiffness: 160, mass: 0.8 })
  }, [drop, fade, reduceMotion])
  const spriteStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drop.value }] }))
  const cardStyle = useAnimatedStyle(() => ({ opacity: fade.value }))
  return (
    <Animated.View style={[$landed, cardStyle]} testID="reward-landed" accessibilityRole="alert">
      <View style={$landedStage}>
        {sparkles.map((sparkle) => (
          <Sparkle key={`${sparkle.x}${sparkle.y}`} {...sparkle} />
        ))}
        <View style={$landedSprite}>
          <View style={[$landedShadow, shadowFor(item)]} />
          <Animated.View style={spriteStyle}>
            <PixelArtSprite art={item.artifact} scale={4} />
          </Animated.View>
        </View>
      </View>
      <Text text={translate("reward:everyone")} style={[worldEyebrow, $center]} />
      <Text
        text={translate("reward:yours", { item: rewardName(item) })}
        weight="semiBold"
        style={[activityWorldStyles.title, $center]}
      />
      <Text
        text={translate("reward:together", { milestone: milestoneName })}
        style={[activityWorldStyles.body, $center]}
      />
      <WorldButton
        text={translate("reward:place")}
        testID="reward-landed-place"
        preset="filled"
        onPress={onPlace}
      />
      <Pressable accessibilityRole="button" onPress={onDismiss} style={$later}>
        <Text text={translate("reward:later")} style={activityWorldStyles.body} />
      </Pressable>
    </Animated.View>
  )
}

const $flex: ViewStyle = { flex: 1 }
const $center: TextStyle = { textAlign: "center" }
const $card: ViewStyle = {
  backgroundColor: world.meadow,
  borderColor: world.meadowBorder,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
  padding: 12,
  gap: 12,
}
const $earned: ViewStyle = { borderColor: world.leaf }
const $heading: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 12 }
const $art: ViewStyle = {
  width: 72,
  height: 72,
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: world.paper,
  borderColor: world.meadowBorder,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
}
const $missedArt: ViewStyle = { opacity: 0.45 }
const $roster: ViewStyle = { flexDirection: "row", flexWrap: "wrap", gap: 10 }
const $member: ViewStyle = { width: 56, alignItems: "center", gap: 2 }
const $faded: ViewStyle = { opacity: 0.4 }
const $memberLabel: TextStyle = { color: world.muted, fontSize: 11, lineHeight: 15 }
const $done: TextStyle = { color: world.forest }
const $actions: ViewStyle = { flexDirection: "row", gap: 10 }
const $landed: ViewStyle = {
  backgroundColor: world.panel,
  borderColor: world.leaf,
  borderWidth: 2,
  borderRadius: worldShape.radius,
  padding: 18,
  gap: 10,
}
const $landedStage: ViewStyle = {
  height: 150,
  alignItems: "center",
  justifyContent: "flex-end",
  backgroundColor: world.meadow,
  borderRadius: worldShape.radius,
  paddingBottom: 6,
}
const $landedSprite: ViewStyle = { width: 128, height: 128 }
const $landedShadow: ViewStyle = {
  position: "absolute",
  height: 8,
  borderRadius: 4,
  backgroundColor: "rgba(30, 52, 34, 0.18)",
}
const $sparkle: ViewStyle = {
  position: "absolute",
  top: 70,
  width: 6,
  height: 6,
  backgroundColor: "#fff4cf",
  borderColor: world.forest,
  borderWidth: 1,
}
const $later: ViewStyle = { alignSelf: "center", minHeight: 40, justifyContent: "center" }
