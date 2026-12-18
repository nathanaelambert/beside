import { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native"
import type { ApiState, HomebaseGarden } from "@beside/api-client"
import type { PixelArt } from "@beside/rewards"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { PixelArtSprite } from "@/components/BesideMark"
import { RewardSprite } from "@/components/RewardSprite"
import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { activityScheduleSummary } from "@/services/api/activitySummary"
import { attendanceMilestones } from "@/services/api/attendance"
import { besideApi } from "@/services/api/beside"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import { useWideLayout } from "@/utils/useWideLayout"

import { BoardMilestoneDraft, BoardMilestoneNote, type BoardDraft } from "./BoardMilestone"
import { SheetScrim } from "./SheetScrim"
import { wideSheet } from "./wideSheet"

type ActivityRow = {
  activity: ApiState["activities"][number]
  summary: string
  item?: ApiState["rewardItems"][number]
  open: boolean
  /** Of the first open milestone: who's done out of the active roster. */
  done: number
  total: number
  /** A reward from this activity that everyone earned. */
  earned?: { id: string; name: string }
}

// Crisp miniature notice-board emblem: terracotta roof over sunlit cream board & bright notes.
const boardCrestArt: PixelArt = {
  format: "pixel-art",
  palette: {
    o: world.outline,
    r: world.clay,
    h: "#e58958",
    w: "#8c623d",
    c: "#efe4c8",
    p: "#fffaf0",
    g: "#9ec480",
    y: "#f7dc7e",
    b: "#e8a598",
  },
  pixels: [
    "..oooooooo..",
    ".ohhhhhhhro.",
    "orrrrrrrrrro",
    "oooooooooooo",
    ".owccccccwo.",
    ".owcppcbbwo.",
    ".owcppcbbwo.",
    ".owcggcyywo.",
    ".owcggcyywo.",
    ".oooooooooo.",
    "..ow....wo..",
    "..oo....oo..",
  ],
}

// Hand-pinned 6×6 pixel pushpin with terracotta head, top-left highlight, and shadow.
const pushpinArt: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, r: world.clay, h: "#f5b59d", s: world.pixelShadow },
  pixels: [".oooo.", "ohrrro", "orrrro", ".oooo.", "..oo..", "..ss.."],
}

// Full-size colorful pixel field journal fallback (12×12) matching tulip & star sprite weight.
const pinnedNoteArt: PixelArt = {
  format: "pixel-art",
  palette: {
    o: world.outline,
    y: "#e7b94f",
    h: "#f7de8a",
    d: "#be872e",
    r: world.clay,
    b: "#9e3c26",
    p: "#fffaf0",
    s: "#d9ccb0",
    g: world.leaf,
  },
  pixels: [
    "..oooooooo..",
    ".ohhhhhhhdo.",
    ".ohyyrryydo.",
    ".ohyrbrrydo.",
    ".ohyrbrrydo.",
    ".ohppppppdo.",
    ".ohpggpppdo.",
    ".ohppppppdo.",
    ".ohssssssdo.",
    ".oddddddddo.",
    "..oooorroo..",
    "......oooo..",
  ],
}

const closeGlyphArt: PixelArt = {
  format: "pixel-art",
  palette: { m: world.muted },
  pixels: ["m....m", ".m..m.", "..mm..", "..mm..", ".m..m.", "m....m"],
}

const chevronArt: PixelArt = {
  format: "pixel-art",
  palette: { m: world.muted },
  pixels: ["m...", ".m..", "..m.", "...m", "..m.", ".m..", "m..."],
}

export function BulletinBoardSheet({
  connectionId,
  homebaseName,
  state,
  waiting,
  onSaveGuest,
  onPin,
  draft,
  milestone,
  onSelectActivity,
  onCreateActivity,
  onClose,
}: {
  connectionId: string
  homebaseName: string
  state: ApiState
  waiting: readonly { id: string }[]
  onSaveGuest?: () => void
  onPin?: () => void
  draft?: BoardDraft
  milestone?: HomebaseGarden["introMilestone"]
  onSelectActivity: (activityId: string) => void
  onCreateActivity: () => void
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const { wide } = useWideLayout()
  const reduceMotion = useReducedMotion()
  const reveal = useSharedValue(reduceMotion ? 1 : 0)
  const milestoneActivityId =
    milestone?.activityId ??
    (milestone ? state.milestones.find((m) => m.id === milestone.id)?.activityId : undefined)
  const [rows, setRows] = useState<ActivityRow[]>()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 190 })
  }, [reduceMotion, reveal])

  useEffect(() => {
    let active = true
    const serverNow = Date.parse(state.serverTime ?? "")
    const now = Number.isFinite(serverNow) ? serverNow : Date.now()
    const activities = state.activities
      .filter(
        (activity) => activity.connectionId === connectionId && activity.id !== milestoneActivityId,
      )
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
      const roster = new Set(
        state.participations
          .filter((row) => row.activityId === activity.id && row.status === "active")
          .map((row) => row.userId),
      )
      const current = open[0]
      const done = current
        ? new Set(
            state.logs
              .filter((log) => log.milestoneId === current.id && log.isSuccess)
              .map((log) => log.authorUserId)
              .filter((id) => roster.has(id)),
          ).size
        : 0
      const earnedReward = current ? rewards.get(current.rewardId ?? "") : undefined
      return {
        activity,
        item: preferred && items.get(preferred.itemId),
        open: open.length > 0,
        summary: "",
        done,
        total: roster.size,
        earned: earnedReward?.obtainedAt
          ? { id: earnedReward.id, name: items.get(earnedReward.itemId)?.name ?? "Reward" }
          : undefined,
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
  }, [connectionId, state, milestoneActivityId])

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 16 }],
  }))

  return (
    <View style={styles.overlay} pointerEvents="box-none" testID="bulletin-board-sheet">
      <SheetScrim onClose={onClose} />
      <Animated.View
        style={[
          styles.sheet,
          { paddingBottom: Math.max(14, insets.bottom + 2) },
          wide && wideSheet,
          revealStyle,
        ]}
      >
        <View style={styles.topHighlight} pointerEvents="none" />
        {!wide && <View style={styles.grabber} />}
        <View style={styles.header}>
          <View style={styles.crest}>
            <View style={styles.crestShadow} />
            <PixelArtSprite art={boardCrestArt} scale={2.5} />
          </View>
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
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close bulletin board"
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
          >
            <PixelArtSprite art={closeGlyphArt} scale={2} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {draft ? (
            <BoardMilestoneDraft {...draft} />
          ) : (
            <>
              {milestone && (
                <BoardMilestoneNote
                  milestone={milestone}
                  onOpen={
                    milestoneActivityId ? () => onSelectActivity(milestoneActivityId) : undefined
                  }
                />
              )}
              {!rows?.length
                ? !milestone && (
                    <View style={styles.empty}>
                      <View style={styles.tack} pointerEvents="none">
                        <PixelArtSprite art={pushpinArt} scale={2} />
                      </View>
                      <PixelArtSprite art={pinnedNoteArt} scale={2.5} />
                      <View style={styles.emptyCopy}>
                        <Text
                          text={
                            onSaveGuest ? translate("islandTour:guestBoard") : "Nothing pinned yet"
                          }
                          weight="semiBold"
                          style={styles.emptyTitle}
                        />
                        <Text
                          text={
                            onSaveGuest
                              ? translate("islandTour:guestBoardDetail")
                              : "Pin your first shared activity to start earning keepsakes together."
                          }
                          style={styles.body}
                        />
                      </View>
                    </View>
                  )
                : rows.map(
                    ({ activity, summary, item, open: anyOpen, done, total, earned }, index) => {
                      const hasSchedule = summary !== "" && summary !== "No schedule yet"
                      const everyone = anyOpen && total > 0 && done >= total
                      // "Open now" means there's something left to do; once everyone's in, say so.
                      const open = anyOpen && !everyone && !earned
                      const unscheduledLine = earned
                        ? waiting.some((r) => r.id === earned.id)
                          ? `${earned.name} ready to place`
                          : `${earned.name} earned`
                        : everyone
                          ? "Everyone's done"
                          : open
                            ? total > 1
                              ? `${done} of ${total} done`
                              : "Not done yet"
                            : item
                              ? `Earns ${item.name}`
                              : summary === "No schedule yet"
                                ? "Nothing planned yet"
                                : summary
                      return (
                        <Pressable
                          key={activity.id}
                          testID={`bulletin-activity-${activity.id}`}
                          accessibilityRole="button"
                          onPress={() => onSelectActivity(activity.id)}
                          style={({ pressed }) => [styles.noteCard, pressed && styles.notePressed]}
                        >
                          <View
                            style={[
                              styles.tack,
                              index % 2 === 0 ? styles.tackLeft : styles.tackRight,
                            ]}
                            pointerEvents="none"
                          >
                            <PixelArtSprite art={pushpinArt} scale={2} />
                          </View>
                          <View style={styles.thumbnail}>
                            {item ? (
                              <RewardSprite item={item} scale={1.3} />
                            ) : (
                              <PixelArtSprite art={pinnedNoteArt} scale={2.5} />
                            )}
                          </View>
                          <View style={styles.rowContent}>
                            <Text text={activity.name} weight="semiBold" style={styles.rowTitle} />
                            {hasSchedule ? (
                              <>
                                <Text text={summary} style={styles.summary} numberOfLines={1} />
                                {open && (
                                  <View style={styles.openPill}>
                                    <View style={styles.openDot} />
                                    <Text text="Open now" weight="medium" style={styles.openText} />
                                  </View>
                                )}
                              </>
                            ) : unscheduledLine ? (
                              <View style={styles.statusLine}>
                                {open && <View style={styles.openDot} />}
                                <Text
                                  text={unscheduledLine}
                                  style={styles.summary}
                                  numberOfLines={1}
                                />
                              </View>
                            ) : loading ? (
                              <ActivityIndicator
                                size="small"
                                color={world.muted}
                                style={styles.spinner}
                              />
                            ) : null}
                          </View>
                          <PixelArtSprite art={chevronArt} scale={2} />
                        </Pressable>
                      )
                    },
                  )}
            </>
          )}
        </ScrollView>

        {!draft && onPin && (
          <Pressable
            testID="board-pin-goal"
            accessibilityRole="button"
            onPress={onPin}
            style={({ pressed }) => [styles.pin, pressed && styles.notePressed]}
          >
            <Text tx="islandTour:board" weight="semiBold" style={styles.rowTitle} />
          </Pressable>
        )}
        {!draft && (
          <Pressable
            testID={onSaveGuest ? "board-save-guest" : "homebase-create-activity"}
            accessibilityRole="button"
            onPress={onSaveGuest ?? onCreateActivity}
            style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed]}
          >
            <Text
              tx={onSaveGuest ? "islandTour:account" : "islandTour:postNewActivity"}
              weight="semiBold"
              style={styles.primaryText}
            />
          </Pressable>
        )}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  body: { color: world.muted, fontSize: 13, lineHeight: 19 },
  close: {
    alignItems: "center",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  closePressed: { backgroundColor: world.meadow },
  crest: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.outline,
    borderRadius: worldShape.rowRadius,
    borderWidth: 2,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  crestShadow: {
    backgroundColor: world.pixelShadow,
    borderRadius: 4,
    bottom: 5,
    height: 4,
    position: "absolute",
    width: 26,
  },
  empty: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 3,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    padding: 16,
    paddingTop: 18,
  },
  emptyCopy: { flex: 1, gap: 4 },
  emptyTitle: { color: world.ink, fontSize: 16, lineHeight: 22 },
  grabber: {
    alignSelf: "center",
    backgroundColor: world.meadowBorder,
    borderRadius: 3,
    height: 5,
    marginBottom: 4,
    width: 36,
  },
  header: { alignItems: "center", flexDirection: "row", gap: 12 },
  headerText: { flex: 1, gap: 1 },
  list: { maxHeight: 320 },
  listContent: { gap: 12, paddingTop: 7 },
  noteCard: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 3,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  notePressed: { backgroundColor: world.meadow },
  openDot: { backgroundColor: world.leaf, borderRadius: 3, height: 6, width: 6 },
  openPill: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: world.meadow,
    borderRadius: 6,
    flexDirection: "row",
    gap: 5,
    marginTop: 2,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  openText: { color: world.forest, fontSize: 11, lineHeight: 15 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 8,
  },
  pin: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  primary: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderBottomColor: world.forestLip,
    borderBottomWidth: 3,
    borderRadius: worldShape.rowRadius,
    justifyContent: "center",
    minHeight: worldShape.control,
    paddingHorizontal: 16,
  },
  primaryPressed: {
    borderBottomWidth: 1,
    transform: [{ translateY: 2 }],
  },
  primaryText: { color: world.onForest, fontSize: 15, lineHeight: 20 },
  rowContent: { flex: 1, gap: 3 },
  rowTitle: { color: world.ink, fontSize: 16, lineHeight: 22 },
  sheet: {
    alignSelf: "center",
    backgroundColor: world.paper,
    borderBottomWidth: 0,
    borderColor: world.outline,
    borderTopLeftRadius: worldShape.sheetRadius,
    borderTopRightRadius: worldShape.sheetRadius,
    borderWidth: 2,
    boxShadow: "0 -6px 20px rgba(23, 38, 28, 0.24)",
    gap: 14,
    maxWidth: 520,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingTop: 10,
    width: "100%",
  },
  spinner: { alignSelf: "flex-start" },
  statusLine: { alignItems: "center", flexDirection: "row", gap: 6 },
  subtitle: { color: world.muted, fontSize: 12, lineHeight: 17 },
  summary: { color: world.muted, flexShrink: 1, fontSize: 12.5, lineHeight: 18 },
  tack: {
    left: "50%",
    marginLeft: -6,
    position: "absolute",
    top: -6,
  },
  tackLeft: { left: "47%" },
  tackRight: { left: "53%" },
  thumbnail: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.line,
    borderRadius: worldShape.tileRadius,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  title: { color: world.ink, fontSize: 22, lineHeight: 27 },
  topHighlight: {
    backgroundColor: world.highlight,
    height: 1,
    left: 18,
    position: "absolute",
    right: 18,
    top: 0,
  },
})
