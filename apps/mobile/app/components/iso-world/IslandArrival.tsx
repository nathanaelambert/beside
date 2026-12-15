import { useEffect } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"

import { PixelArtSprite } from "@/components/BesideMark"
import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { spacing } from "@/theme/spacing"
import { world, worldShape } from "@/theme/world"

import { greetingHopMs, greetingLift, greetingProgress } from "./islandArrivalArt"
import type { IslandArrival } from "./useHomebaseLive"
import type { Avatar } from "../pixel-world/avatars"
import { avatarThumbnailScale } from "../pixel-world/detailedAvatars"

export const memberCountLabel = (count: number) =>
  translate(count === 1 ? "islandLive:memberSingular" : "islandLive:memberPlural", { count })
export const arrivalAnnouncement = ({ name }: Pick<IslandArrival, "name">) =>
  translate("islandLive:joinedIsland", { name })

/** Permanently discoverable shortcut to the existing lighthouse member panel. */
export function IslandRosterBadge({
  count,
  arrival,
  top,
  disabled,
  onPress,
}: {
  count: number
  arrival?: IslandArrival
  top: number
  disabled: boolean
  onPress: () => void
}) {
  const label = memberCountLabel(count)
  return (
    <View pointerEvents="box-none" style={[styles.badgePosition, { top }]}>
      <Pressable
        testID="homebase-roster"
        accessibilityRole="button"
        accessibilityLabel={translate("islandLive:showMembers", { label })}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.badge, pressed && styles.pressed]}
      >
        <View style={styles.dot} />
        <Text text={label} weight="medium" style={styles.count} />
      </Pressable>
      {arrival && (
        <Text
          text={arrivalAnnouncement(arrival)}
          testID="homebase-live-arrival"
          accessibilityLiveRegion="polite"
          role="status"
          numberOfLines={2}
          style={styles.announcement}
        />
      )}
    </View>
  )
}

/** The total follows the roster, independently of the queued greetings. */
export function InviteRosterStatus({
  count,
  arrival,
  avatar,
}: {
  count: number
  arrival?: IslandArrival
  avatar?: Avatar
}) {
  return (
    <View style={styles.inviteStatus}>
      <Text
        text={memberCountLabel(count)}
        accessibilityLiveRegion="polite"
        role="status"
        weight="medium"
        style={styles.count}
      />
      <View style={styles.inviteGreeting}>
        {arrival && avatar && (
          <InviteWave key={arrival.id} avatar={avatar} startedAt={arrival.startedAt} />
        )}
        {/* Keep both text lines reserved at the current font scale without announcing blanks. */}
        <View
          style={styles.inviteCopy}
          aria-hidden={!arrival}
          accessibilityElementsHidden={!arrival}
        >
          <Text
            tx={arrival ? "islandLive:hello" : undefined}
            text=" "
            numberOfLines={1}
            weight="semiBold"
            style={styles.count}
          />
          <Text
            text={arrival ? arrivalAnnouncement(arrival) : " "}
            testID={arrival ? "invite-live-arrival" : undefined}
            accessibilityLiveRegion="polite"
            role="status"
            numberOfLines={1}
            style={styles.statusText}
          />
        </View>
      </View>
    </View>
  )
}

function InviteWave({ avatar, startedAt }: { avatar: Avatar; startedAt: number }) {
  const reduced = useReducedMotion()
  const progress = useSharedValue(1)
  useEffect(() => {
    if (reduced) {
      progress.value = 1
      return
    }
    const initial = greetingProgress(startedAt)
    progress.value = initial
    progress.value = withTiming(1, {
      duration: greetingHopMs * (1 - initial),
      easing: Easing.linear,
    })
    return () => cancelAnimation(progress)
  }, [progress, reduced, startedAt])
  const hop = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.round(greetingLift(progress.value, 5)) }],
  }))
  return (
    <Animated.View style={hop}>
      <PixelArtSprite
        art={avatar.frames.wave ?? avatar.frames.idle}
        scale={avatarThumbnailScale(avatar, 1.6)}
      />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  announcement: {
    alignSelf: "flex-end",
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    color: world.ink,
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  badge: {
    alignItems: "center",
    alignSelf: "flex-end",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: 7,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 12,
  },
  badgePosition: {
    alignItems: "flex-end",
    gap: 6,
    maxWidth: "64%",
    position: "absolute",
    right: 16,
    zIndex: 5,
  },
  count: { color: world.ink, fontSize: 14, lineHeight: 20 },
  dot: { backgroundColor: world.leaf, height: 6, width: 6 },
  inviteCopy: { flex: 1, minWidth: 0 },
  inviteGreeting: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: worldShape.control,
  },
  inviteStatus: {
    borderTopColor: world.line,
    borderTopWidth: worldShape.border,
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.xxs,
  },
  pressed: { backgroundColor: world.meadow },
  statusText: { color: world.muted, fontSize: 13, lineHeight: 18 },
})
