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
import { world, worldShape } from "@/theme/world"

import { greetingHopMs, greetingLift, greetingProgress } from "./islandArrivalArt"
import type { IslandArrival } from "./useHomebaseLive"
import type { Avatar } from "../pixel-world/avatars"
import { avatarThumbnailScale } from "../pixel-world/detailedAvatars"

export const memberCountLabel = (count: number) =>
  translate(count === 1 ? "islandLive:memberSingular" : "islandLive:memberPlural", { count })
export const arrivalAnnouncement = ({ name }: Pick<IslandArrival, "name">) =>
  translate("islandLive:joinedIsland", { name })

/** Passive version badge matching the roster badge on the opposite corner. */
export function IslandVersionBadge({ version, top }: { version: string; top: number }) {
  const label = `v${version}`
  return (
    <View pointerEvents="none" style={[styles.versionPosition, { top }]}>
      <View
        testID="homebase-version"
        accessible
        accessibilityLabel={`Version ${version}`}
        style={styles.versionBadge}
      >
        <Text text={label} weight="medium" style={styles.versionText} />
      </View>
    </View>
  )
}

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

/** Reserved strip below the QR and its controls; arriving friends never nudge the code. */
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
      {arrival && avatar && (
        <InviteWave key={arrival.id} avatar={avatar} startedAt={arrival.startedAt} />
      )}
      <View style={styles.inviteCopy}>
        {arrival ? (
          <>
            <Text tx="islandLive:hello" weight="semiBold" style={styles.count} />
            <Text
              text={arrivalAnnouncement(arrival)}
              testID="invite-live-arrival"
              accessibilityLiveRegion="polite"
              role="status"
              numberOfLines={1}
              style={styles.statusText}
            />
          </>
        ) : (
          <Text
            text={memberCountLabel(count)}
            accessibilityLiveRegion="polite"
            style={styles.statusText}
          />
        )}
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
  inviteStatus: {
    alignItems: "center",
    borderTopColor: world.line,
    borderTopWidth: worldShape.border,
    flexDirection: "row",
    gap: 9,
    minHeight: 56,
    paddingHorizontal: 6,
  },
  pressed: { backgroundColor: world.meadow },
  statusText: { color: world.muted, fontSize: 13, lineHeight: 18 },
  versionBadge: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 12,
  },
  versionPosition: {
    left: 16,
    position: "absolute",
    zIndex: 5,
  },
  versionText: { color: world.muted, fontSize: 13, lineHeight: 18 },
})
