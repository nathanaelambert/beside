import { useCallback, useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, StatusBar, StyleSheet, View } from "react-native"
import type { ApiState, MilestoneSchedule } from "@beside/api-client"
import { useFocusEffect } from "@react-navigation/native"
import { SafeAreaView } from "react-native-safe-area-context"

import { RewardSprite } from "@/components/RewardSprite"
import { Text } from "@/components/Text"
import { useLanguage } from "@/i18n/language"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { activityScheduleSummary } from "@/services/api/activitySummary"
import { attendanceMilestones } from "@/services/api/attendance"
import { besideApi } from "@/services/api/beside"
import { world, worldEyebrow, worldShape } from "@/theme/world"

type ActivityRow = {
  activity: ApiState["activities"][number]
  schedules: MilestoneSchedule[] | null
  item?: ApiState["rewardItems"][number]
  open: boolean
}

export function ActivitiesScreen({ navigation, route }: AppStackScreenProps<"Activities">) {
  useLanguage()
  const [rows, setRows] = useState<ActivityRow[]>([])
  const [homeName, setHomeName] = useState<string | null>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useFocusEffect(
    useCallback(() => {
      void attempt
      let active = true
      setLoading(true)
      setError(false)
      async function load() {
        try {
          const state = await besideApi.state()
          const serverNow = Date.parse(state.serverTime ?? "")
          const now = Number.isFinite(serverNow) ? serverNow : Date.now()
          const activities = state.activities
            .filter((activity) => activity.connectionId === route.params.connectionId)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
          const items = new Map(state.rewardItems.map((item) => [item.id, item]))
          const rewards = new Map(state.rewards.map((reward) => [reward.id, reward]))
          const next = await Promise.all(
            activities.map(async (activity) => {
              const { open, upcoming } = attendanceMilestones(state.milestones, activity.id, now)
              const preferred = [
                ...open,
                ...upcoming,
                ...state.milestones.filter((m) => m.activityId === activity.id),
              ]
                .map((m) => rewards.get(m.upgradeRewardId ?? m.rewardId ?? ""))
                .find((reward) => reward && items.has(reward.itemId))
              const schedules = await besideApi.schedules(activity.id).catch(() => null)
              return {
                activity,
                item: preferred && items.get(preferred.itemId),
                open: open.length > 0,
                schedules,
              }
            }),
          )
          if (active) {
            setRows(next)
            setHomeName(
              state.connections.find((base) => base.id === route.params.connectionId)?.name ?? null,
            )
          }
        } catch {
          if (active) setError(true)
        } finally {
          if (active) setLoading(false)
        }
      }
      void load()
      return () => {
        active = false
      }
    }, [route.params.connectionId, attempt]),
  )

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom", "left", "right"]}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable
          testID="activities-back"
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.back}
        >
          <Text text={translate("activity:backHome")} style={styles.backText} />
        </Pressable>
        <Text text={translate("activity:shared")} style={worldEyebrow} />
        <Text text={translate("actions:activities")} weight="semiBold" style={styles.title} />
        {homeName !== undefined && (
          <Text text={homeName ?? translate("activity:home")} style={styles.subtitle} />
        )}
      </View>
      <ScrollView testID="activities-screen" contentContainerStyle={styles.content}>
        {loading ? (
          <View style={styles.empty}>
            <ActivityIndicator color={world.forest} />
            <Text text={translate("activity:opening")} style={styles.body} />
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Text tx="activity:loadError" accessibilityRole="alert" style={styles.error} />
            <Pressable
              accessibilityRole="button"
              style={styles.retry}
              onPress={() => setAttempt((value) => value + 1)}
            >
              <Text text={translate("actions:retry")} style={styles.body} />
            </Pressable>
          </View>
        ) : !rows.length ? (
          <View style={styles.empty}>
            <Text text={translate("activity:empty")} weight="semiBold" style={styles.emptyTitle} />
            <Text text={translate("activity:start")} style={styles.body} />
          </View>
        ) : (
          rows.map(({ activity, schedules, item, open }) => (
            <Pressable
              key={activity.id}
              testID={`activity-row-${activity.id}`}
              accessibilityRole="button"
              onPress={() => navigation.navigate("ActivityDetail", { activityId: activity.id })}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.calendar}>
                {item ? (
                  <RewardSprite item={item} scale={1.5} />
                ) : (
                  <Text text="◇" style={styles.indicator} />
                )}
              </View>
              <View style={styles.rowContent}>
                <Text text={activity.name} weight="semiBold" style={styles.activityName} />
                <Text
                  text={
                    schedules
                      ? activityScheduleSummary(schedules)
                      : translate("activity:unavailable")
                  }
                  style={styles.summary}
                />
                {open && <Text text={translate("activity:openNow")} style={styles.open} />}
              </View>
              <Text text="›" style={styles.chevron} />
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  activityName: { color: world.ink, fontSize: 17, lineHeight: 24 },
  back: {
    alignSelf: "flex-start",
    justifyContent: "center",
    marginBottom: 20,
    minHeight: worldShape.control,
  },
  backText: { color: world.text, fontSize: 14, lineHeight: 22 },
  body: { color: world.muted, fontSize: 14, lineHeight: 22 },
  calendar: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderRadius: worldShape.smallRadius,
    height: 72,
    justifyContent: "center",
    overflow: "hidden",
    width: 72,
  },
  chevron: { color: world.muted, fontSize: 24, lineHeight: 30 },
  content: { flexGrow: 1, gap: 12, paddingBottom: 24, paddingHorizontal: 20 },
  empty: { gap: 12, paddingVertical: 48 },
  emptyTitle: { color: world.ink, fontSize: 18, lineHeight: 24 },
  error: { color: world.error, fontSize: 14, lineHeight: 22 },
  header: { paddingBottom: 24, paddingHorizontal: 20 },
  indicator: { color: world.forest, fontSize: 24, lineHeight: 28 },
  open: { color: world.leaf, fontSize: 12, lineHeight: 18 },
  pressed: { opacity: 0.75 },
  retry: {
    alignSelf: "flex-start",
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: worldShape.control,
    paddingHorizontal: 16,
  },
  row: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: 16,
    padding: 16,
  },
  rowContent: { flex: 1, gap: 8 },
  screen: { backgroundColor: world.paper, flex: 1 },
  subtitle: { color: world.muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  summary: { color: world.muted, fontSize: 13, lineHeight: 20 },
  title: { color: world.ink, fontSize: 27, lineHeight: 34, marginTop: 8 },
})
