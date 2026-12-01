import { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native"
import type { ApiState } from "@beside/api-client"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { RewardSprite } from "@/components/RewardSprite"
import { Text } from "@/components/Text"
import { activityScheduleSummary } from "@/services/api/activitySummary"
import { attendanceMilestones } from "@/services/api/attendance"
import { besideApi } from "@/services/api/beside"
import { world, worldEyebrow, worldShape } from "@/theme/world"

type ActivityRow = {
  activity: ApiState["activities"][number]
  summary: string
  item?: ApiState["rewardItems"][number]
  open: boolean
}

export function BulletinBoardSheet({
  connectionId,
  homebaseName,
  state,
  onSelectActivity,
  onCreateActivity,
  onClose,
}: {
  connectionId: string
  homebaseName: string
  state: ApiState
  onSelectActivity: (activityId: string) => void
  onCreateActivity: () => void
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  const reveal = useSharedValue(reduceMotion ? 1 : 0)
  const [rows, setRows] = useState<ActivityRow[]>()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 210 })
  }, [reduceMotion, reveal])

  useEffect(() => {
    let active = true
    const serverNow = Date.parse(state.serverTime ?? "")
    const now = Number.isFinite(serverNow) ? serverNow : Date.now()
    const activities = state.activities
      .filter((activity) => activity.connectionId === connectionId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const items = new Map(state.rewardItems.map((item) => [item.id, item]))
    const rewards = new Map(state.rewards.map((reward) => [reward.id, reward]))

    const initial: ActivityRow[] = activities.map((activity) => {
      const { open, upcoming } = attendanceMilestones(state.milestones, activity.id, now)
      const preferred = [
        ...open,
        ...upcoming,
        ...state.milestones.filter((m) => m.activityId === activity.id),
      ]
        .map((m) => rewards.get(m.upgradeRewardId ?? m.rewardId ?? ""))
        .find((reward) => reward && items.has(reward.itemId))
      return {
        activity,
        item: preferred && items.get(preferred.itemId),
        open: open.length > 0,
        summary: "",
      }
    })
    setRows(initial)
    if (!activities.length) {
      setLoading(false)
      return () => {
        active = false
      }
    }

    setLoading(true)
    Promise.all(
      initial.map(async (row) => {
        const summary = await besideApi
          .schedules(row.activity.id)
          .then(activityScheduleSummary)
          .catch(() => "Open activity to view schedule.")
        return { ...row, summary }
      }),
    )
      .then((next) => {
        if (active) setRows(next)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [connectionId, state])

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 16 }],
  }))

  return (
    <View style={styles.overlay} pointerEvents="box-none" testID="bulletin-board-sheet">
      <Pressable accessible={false} style={styles.scrim} onPress={onClose} />
      <Animated.View
        style={[styles.sheet, { paddingBottom: Math.max(16, insets.bottom + 12) }, revealStyle]}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text text="BULLETIN BOARD" style={worldEyebrow} />
            <Text
              text="Activities"
              weight="semiBold"
              accessibilityRole="header"
              style={styles.title}
            />
            <Text text={homebaseName} style={styles.subtitle} numberOfLines={1} />
          </View>
          <Pressable
            testID="bulletin-close"
            accessibilityRole="button"
            accessibilityLabel="Close bulletin board"
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <Text text="×" style={styles.closeText} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {!rows?.length ? (
            <View style={styles.empty}>
              <Text text="Nothing pinned yet" weight="semiBold" style={styles.emptyTitle} />
              <Text
                text="Pin your first shared activity to start earning keepsakes together."
                style={styles.body}
              />
            </View>
          ) : (
            rows.map(({ activity, summary, item, open }) => (
              <Pressable
                key={activity.id}
                testID={`bulletin-activity-${activity.id}`}
                accessibilityRole="button"
                onPress={() => onSelectActivity(activity.id)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.thumbnail}>
                  {item ? (
                    <RewardSprite item={item} scale={1.35} />
                  ) : (
                    <Text text="◇" style={styles.indicator} />
                  )}
                </View>
                <View style={styles.rowContent}>
                  <Text text={activity.name} weight="semiBold" style={styles.rowTitle} />
                  {summary !== "" ? (
                    <Text text={summary} style={styles.summary} numberOfLines={1} />
                  ) : loading ? (
                    <ActivityIndicator size="small" color={world.muted} style={styles.spinner} />
                  ) : null}
                  {open && <Text text="● Open now" style={styles.open} />}
                </View>
                <Text text="›" style={styles.chevron} />
              </Pressable>
            ))
          )}
        </ScrollView>

        <Pressable
          testID="homebase-create-activity"
          accessibilityRole="button"
          onPress={onCreateActivity}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
        >
          <Text text="Post new activity" weight="medium" style={styles.primaryText} />
        </Pressable>
      </Animated.View>
    </View>
  )
}

const sheetScrim = "rgba(31, 52, 39, 0.24)"

const styles = StyleSheet.create({
  body: { color: world.muted, fontSize: 13, lineHeight: 20 },
  chevron: { color: world.muted, fontSize: 22, lineHeight: 26 },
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
  empty: {
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    gap: 6,
    padding: 16,
  },
  emptyTitle: { color: world.ink, fontSize: 16, lineHeight: 22 },
  header: { alignItems: "flex-start", flexDirection: "row", gap: 12 },
  headerText: { flex: 1, gap: 2 },
  indicator: { color: world.forest, fontSize: 22, lineHeight: 26 },
  list: { maxHeight: 310 },
  listContent: { gap: 10 },
  open: { color: world.leaf, fontSize: 12, lineHeight: 16 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 8,
  },
  pressed: { opacity: 0.78 },
  primary: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderRadius: worldShape.radius,
    justifyContent: "center",
    minHeight: worldShape.control,
    paddingHorizontal: 16,
  },
  primaryText: { color: world.onForest, fontSize: 14, lineHeight: 20 },
  row: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: 12,
    padding: 12,
  },
  rowContent: { flex: 1, gap: 3 },
  rowTitle: { color: world.ink, fontSize: 16, lineHeight: 22 },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: sheetScrim,
  },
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
  spinner: { alignSelf: "flex-start" },
  subtitle: { color: world.muted, fontSize: 12, lineHeight: 18 },
  summary: { color: world.muted, fontSize: 12, lineHeight: 18 },
  thumbnail: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.meadowBorder,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  title: { color: world.ink, fontSize: 22, lineHeight: 28 },
})
