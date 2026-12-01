import { useEffect } from "react"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import type { ApiHomebase } from "@beside/api-client"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { firstNamesLabel, type Avatar } from "@/components/pixel-world/avatars"
import { avatarThumbnailScale } from "@/components/pixel-world/detailedAvatars"
import { RewardSprite } from "@/components/RewardSprite"
import { Text } from "@/components/Text"
import { world, worldEyebrow, worldShape } from "@/theme/world"

import { IslandSwitcher } from "./IslandSwitcher"

export function HomeBaseInfoSheet({
  homebase,
  members,
  avatars,
  bases,
  activityCount,
  placedCount,
  hasOak,
  travelDisabled,
  onTravel,
  onRecenter,
  onClose,
}: {
  homebase: ApiHomebase
  members: readonly { id: string; name: string }[]
  avatars: readonly Avatar[]
  bases: ApiHomebase[]
  activityCount: number
  placedCount: number
  hasOak: boolean
  travelDisabled: boolean
  onTravel: (id: string) => void
  onRecenter: () => void
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  const reveal = useSharedValue(reduceMotion ? 1 : 0)

  useEffect(() => {
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 210 })
  }, [reduceMotion, reveal])

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 16 }],
  }))

  const stats = [
    `${members.length} ${members.length === 1 ? "member" : "members"}`,
    `${activityCount} ${activityCount === 1 ? "activity" : "activities"}`,
    `${placedCount} ${placedCount === 1 ? "keepsake" : "keepsakes"}`,
  ].join(" · ")

  return (
    <View style={styles.overlay} pointerEvents="box-none" testID="homebase-info-sheet">
      <Pressable accessible={false} style={styles.scrim} onPress={onClose} />
      <Animated.View
        style={[styles.sheet, { paddingBottom: Math.max(16, insets.bottom + 12) }, revealStyle]}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text
              text={bases.length > 1 ? "YOUR ISLANDS" : "YOUR HOME BASE"}
              style={worldEyebrow}
            />
            <Text
              testID="homebase-name"
              text={homebase.name}
              weight="semiBold"
              accessibilityRole="header"
              style={styles.title}
            />
            {!!members.length && (
              <Text text={firstNamesLabel([...members])} style={styles.subtitle} />
            )}
          </View>
          <Pressable
            testID="homebase-info-close"
            accessibilityRole="button"
            accessibilityLabel="Close home base details"
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <Text text="×" style={styles.closeText} />
          </Pressable>
        </View>

        <View style={styles.summaryCard}>
          <Text testID="homebase-member-count" text={stats} style={styles.stats} />
          {hasOak && (
            <Text
              testID="homebase-starter-oak"
              text="Shared starter oak planted"
              style={styles.oakBadge}
            />
          )}
          {!!avatars.length && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.roster}
            >
              {avatars.map((avatar) => (
                <View key={avatar.key} style={styles.memberChip}>
                  <View style={styles.avatarBox}>
                    <RewardSprite
                      item={{
                        id: avatar.key,
                        name: avatar.name,
                        category: "Friends",
                        artifact: avatar.frames.idle,
                      }}
                      scale={avatarThumbnailScale(avatar, 2.2)}
                    />
                  </View>
                  <Text
                    text={avatar.name.split(" ")[0] ?? avatar.name}
                    style={styles.memberName}
                    numberOfLines={1}
                  />
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {bases.length > 1 && (
          <View style={styles.section}>
            <Text text="SAIL TO ANOTHER ISLAND" style={worldEyebrow} />
            <IslandSwitcher
              bases={bases}
              focusedId={homebase.id}
              disabled={travelDisabled}
              onTravel={(id) => {
                onClose()
                onTravel(id)
              }}
            />
          </View>
        )}

        <Pressable
          testID="homebase-recenter"
          accessibilityRole="button"
          accessibilityLabel="Recenter on your friends"
          onPress={() => {
            onRecenter()
            onClose()
          }}
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
        >
          <Text text="Recenter on your friends" weight="medium" style={styles.secondaryText} />
        </Pressable>
      </Animated.View>
    </View>
  )
}

const sheetScrim = "rgba(31, 52, 39, 0.24)"

const styles = StyleSheet.create({
  avatarBox: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.meadowBorder,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  close: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  closeText: { color: world.ink, fontSize: 20, lineHeight: 22 },
  header: { alignItems: "flex-start", flexDirection: "row", gap: 12 },
  headerText: { flex: 1, gap: 2 },
  memberChip: { alignItems: "center", gap: 4, width: 58 },
  memberName: { color: world.text, fontSize: 11, lineHeight: 15, textAlign: "center" },
  oakBadge: {
    alignSelf: "flex-start",
    backgroundColor: world.meadow,
    borderColor: world.meadowBorder,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    color: world.ink,
    fontSize: 11,
    lineHeight: 16,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 8,
  },
  pressed: { opacity: 0.78 },
  roster: { gap: 8, paddingTop: 4 },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: sheetScrim,
  },
  secondary: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: worldShape.control,
    paddingHorizontal: 14,
  },
  secondaryText: { color: world.text, fontSize: 14, lineHeight: 20 },
  section: { gap: 2 },
  sheet: {
    alignSelf: "center",
    backgroundColor: world.panel,
    borderBottomWidth: 0,
    borderColor: world.outline,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 2,
    boxShadow: "0 -6px 24px rgba(31, 52, 39, 0.22)",
    gap: 14,
    maxWidth: 520,
    paddingHorizontal: 18,
    paddingTop: 16,
    width: "100%",
  },
  stats: { color: world.text, fontSize: 13, lineHeight: 18 },
  subtitle: { color: world.muted, fontSize: 12, lineHeight: 18, marginTop: 2 },
  summaryCard: {
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    gap: 10,
    padding: 12,
  },
  title: { color: world.ink, fontSize: 24, lineHeight: 30 },
})
