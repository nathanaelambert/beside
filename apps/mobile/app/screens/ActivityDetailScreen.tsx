import { useCallback, useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import {
  ApiError,
  rewardLevel,
  type ApiState,
  type MilestoneNotes,
  type MilestoneSchedule,
  type RewardAgreement,
} from "@beside/api-client"
import { hasCooperativeUpgradeRoster } from "@beside/api-client/reward-upgrades"
import type { RewardItem } from "@beside/rewards"
import { useFocusEffect } from "@react-navigation/native"

import {
  ActivityWorldHeader,
  activityWorldStyles,
  WorldButton as Button,
} from "@/components/ActivityWorld"
import { PixelArtSprite } from "@/components/BesideMark"
import { LinkedNoteEditorModal } from "@/components/LinkedNoteEditorModal"
import { LinkedNotesModal, type LinkedNote } from "@/components/LinkedNotesModal"
import { MilestoneReward, RewardLanded } from "@/components/MilestoneReward"
import { avatarsForMembers, memberAvatarAppearances } from "@/components/pixel-world/avatars"
import { avatarThumbnailScale, detailedAvatar } from "@/components/pixel-world/detailedAvatars"
import { catalogue } from "@/components/pixel-world/scene"
import {
  RewardChangeSheet,
  type MilestoneRequest,
  type MilestoneRewardChoice,
} from "@/components/RewardChangeSheet"
import { RewardChip } from "@/components/RewardChip"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { useAuth } from "@/context/AuthContext"
import { rewardName } from "@/i18n/catalog"
import { currentLanguage, useLanguage } from "@/i18n/language"
import { english } from "@/i18n/resources"
import { serverMessage } from "@/i18n/serverMessage"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import {
  attendanceMembers,
  attendanceMilestones,
  estimateServerNow,
} from "@/services/api/attendance"
import { besideApi } from "@/services/api/beside"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import { completionCopy } from "@/utils/completionCopy"
import {
  isWindowOpen,
  occurrenceLabels,
  quantityLabel,
  scheduleSummary,
} from "@/utils/milestoneSchedule"
import {
  agreedUserIds,
  cadenceFromSchedule,
  firstName,
  meadowCounts,
  namesLabel,
  rewardMemory,
  rewardStatus,
} from "@/utils/rewardChoice"

type Milestone = ApiState["milestones"][number]

export function ActivityDetailScreen({ navigation, route }: AppStackScreenProps<"ActivityDetail">) {
  useLanguage()
  const { user } = useAuth()
  const [data, setData] = useState<ApiState>()
  const [schedules, setSchedules] = useState<MilestoneSchedule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [refresh, setRefresh] = useState(0)
  const [showAllUpcoming, setShowAllUpcoming] = useState(false)
  const [submitting, setSubmitting] = useState<string>()
  const [logError, setLogError] = useState("")
  const [confirmed, setConfirmed] = useState<Record<string, string>>({})
  const [receivedAt, setReceivedAt] = useState(0)
  const [tick, setTick] = useState(() => performance.now())
  const submittingRef = useRef(false)
  const [agreements, setAgreements] = useState<RewardAgreement[]>([])
  const [placedIds, setPlacedIds] = useState<Set<string>>(new Set())
  const [rewardBusy, setRewardBusy] = useState<string>()
  const [rewardError, setRewardError] = useState<{ rewardId: string; message: string }>()
  const [editor, setEditor] = useState<"plan" | Milestone>()
  const changing = editor === "plan" ? undefined : editor
  const [changeSaving, setChangeSaving] = useState(false)
  const savingMilestone = useRef(false)
  const [changeError, setChangeError] = useState("")
  const [landed, setLanded] = useState<string>()
  // Undefined until loaded, or when the notes fetch fails: the note controls stay hidden.
  const [notes, setNotes] = useState<Map<string, MilestoneNotes>>()
  const [noteEditor, setNoteEditor] = useState<string>()
  const [noteViewer, setNoteViewer] = useState<string>()
  const [noteBusy, setNoteBusy] = useState(false)
  const [noteError, setNoteError] = useState("")
  // Rewards already earned when we last looked, to celebrate only fresh landings.
  const earnedBefore = useRef<Set<string>>(undefined)
  const activityId = route.params.activityId
  useEffect(() => {
    setNotes(undefined)
  }, [activityId])
  useFocusEffect(
    useCallback(() => {
      void refresh // Re-fetch on pull-to-refresh and retry.
      let active = true
      setLoading(true)
      setError("")
      const snapshot = besideApi.state().then((state) => ({ state, received: performance.now() }))
      // Linked notes are optional: the activity still works without them.
      const linkedNotes = besideApi.milestoneNotes(activityId).then(
        (rows) => new Map(rows.map((row) => [row.milestoneId, row])),
        (e: unknown) => {
          console.warn(translate("activity:linkedError"), e)
          return undefined
        },
      )
      Promise.all([snapshot, besideApi.schedules(activityId), linkedNotes])
        .then(async ([{ state, received }, rules, noteSummaries]) => {
          const connectionId = state.activities.find((a) => a.id === activityId)?.connectionId
          // Reward extras are optional: the activity still works without them.
          const [agreed, garden] = connectionId
            ? await Promise.all([
                besideApi.rewardAgreements(connectionId).catch(() => [] as RewardAgreement[]),
                besideApi.homebaseGarden(connectionId).catch(() => undefined),
              ])
            : [[] as RewardAgreement[], undefined]
          if (!active) return
          const ours = new Set(
            state.milestones
              .filter((m) => m.activityId === activityId && m.rewardId)
              .map((m) => m.rewardId!),
          )
          const earned = new Set(
            state.rewards.filter((r) => r.obtainedAt && ours.has(r.id)).map((r) => r.id),
          )
          const placed = new Set(garden?.rewards.map((r) => r.rewardId) ?? [])
          const fresh = earnedBefore.current
            ? [...earned].find((id) => !earnedBefore.current!.has(id) && !placed.has(id))
            : undefined
          earnedBefore.current = earned
          if (fresh) setLanded(fresh)
          setReceivedAt(received)
          setTick(performance.now())
          setData(state)
          setSchedules(rules)
          setAgreements(agreed)
          setPlacedIds(placed)
          // Keep previously loaded notes if a later refresh fails to fetch them.
          if (noteSummaries !== undefined) setNotes(noteSummaries)
        })
        .catch((e: unknown) => {
          if (active) setError(serverMessage(e, "activity:detailError"))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
      return () => {
        active = false
      }
    }, [activityId, refresh]),
  )
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => setTick(performance.now()), 1000)
      return () => clearInterval(timer)
    }, []),
  )
  const activity = data?.activities.find((a) => a.id === activityId)
  const participants = data?.participations.filter((row) => row.activityId === activityId) ?? []
  const participantIds = new Set(participants.map((row) => row.userId))
  const homebaseMemberIds =
    data?.memberships
      .filter((membership) => membership.connectionId === activity?.connectionId)
      .map((membership) => membership.userId) ?? []
  const members = homebaseMemberIds
    .filter((id) => participantIds.has(id))
    .map((id) => data?.users.find((user) => user.id === id))
    .filter((member) => member !== undefined)
  const appearances = memberAvatarAppearances(data?.memberships ?? [], activity?.connectionId)
  const memberAvatars = avatarsForMembers(members, appearances).map(detailedAvatar)
  // Note authors may have left the activity, so look them up across the whole home base.
  const homebaseMembers = homebaseMemberIds
    .map((id) => data?.users.find((user) => user.id === id))
    .filter((member) => member !== undefined)
  const authorAvatars = new Map(
    avatarsForMembers(homebaseMembers, appearances)
      .map(detailedAvatar)
      .map((avatar) => [avatar.key, avatar]),
  )
  const timeZone = schedules[0]?.configuration.timeZone ?? "America/Toronto"
  const snapshotTime = Date.parse(data?.serverTime ?? "")
  const now = Number.isFinite(snapshotTime)
    ? estimateServerNow(snapshotTime, receivedAt, tick)
    : Date.now()
  const {
    open: [currentOccurrence, ...otherOpen],
    upcoming,
  } = attendanceMilestones(data?.milestones ?? [], activityId, now)
  const currentAttendance = attendanceMembers(data?.logs ?? [], currentOccurrence?.id)
  const itemFor = (itemId: string): RewardItem | undefined =>
    data?.rewardItems.find((item) => item.id === itemId) ?? catalogue.get(itemId)
  const activeRoster = participants
    .filter((row) => row.status === "active")
    .map((row) => row.userId)
  const activeIds = new Set(activeRoster)
  const activeNames = members
    .filter((member) => activeIds.has(member.id))
    .map((member) => firstName(member.name))
  const upgradeOptions =
    editor && data
      ? data.rewards.flatMap((reward) => {
          if (!reward.obtainedAt || reward.homebaseId !== activity?.connectionId) return []
          if (!hasCooperativeUpgradeRoster(reward.requiredUserIds, homebaseMemberIds, activeRoster))
            return []
          const item = itemFor(reward.itemId)
          if (!item) return []
          const { milestone, activity: source } = rewardMemory(data, reward.id)
          const date = new Date(reward.obtainedAt).toLocaleString(currentLanguage(), {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })
          return [
            {
              id: reward.id,
              item,
              detail: [
                translate("reward:level", { level: rewardLevel(reward.upgradeCount) }),
                source?.name,
                milestone?.name,
                date,
              ]
                .filter(Boolean)
                .join(" · "),
            },
          ]
        })
      : []
  const changeable = (milestone: Milestone) =>
    !(data?.logs ?? []).some((log) => log.milestoneId === milestone.id) &&
    (!milestone.endAt || Date.parse(milestone.endAt) >= now)
  const landedReward = data?.rewards.find((r) => r.id === landed)
  const landedMilestone = data?.milestones.find((m) => m.rewardId === landed)
  const landedItem = landedReward && itemFor(landedReward.itemId)
  const listed = new Set(
    [...(currentOccurrence ? [currentOccurrence] : []), ...otherOpen, ...upcoming].map((m) => m.id),
  )
  // Earned rewards, plus near misses: occurrences someone checked in to that closed
  // before everyone did. Skipped occurrences nobody attended stay out of the list.
  const pastRewards =
    data?.milestones.filter(
      (m) =>
        m.activityId === activityId &&
        (m.rewardId || m.upgradeRewardId) &&
        !listed.has(m.id) &&
        (m.upgradeCreditedAt ||
          data.rewards.find((r) => r.id === m.rewardId)?.obtainedAt ||
          (m.endAt &&
            Date.parse(m.endAt) < now &&
            data.logs.some((log) => log.milestoneId === m.id))),
    ) ?? []

  const reached = (milestoneId: string) =>
    !!user &&
    (attendanceMembers(data?.logs ?? [], milestoneId).has(user.id) ||
      confirmed[milestoneId] === user.id)
  const unlockingNotes = (milestoneId: string) => {
    const raw = notes?.get(milestoneId)
    return reached(milestoneId) && !!raw && !raw.unlocked && raw.noteCount > 0
  }
  /** Undefined when notes are unavailable. Right after a check-in, before the refetch
   * lands, a reached milestone falls back to an empty unlocked summary. */
  const noteSummary = (milestoneId: string): MilestoneNotes | undefined => {
    if (!notes) return undefined
    const summary = notes.get(milestoneId)
    if (!reached(milestoneId)) return summary
    return summary?.unlocked
      ? summary
      : { milestoneId, noteCount: summary?.noteCount ?? 0, unlocked: true, notes: [] }
  }
  const reachedMilestones = (data?.milestones ?? [])
    .filter(
      (m) =>
        m.activityId === activityId &&
        m.kind === "achievement" &&
        !isWindowOpen(m.startAt, m.endAt, now) &&
        reached(m.id),
    )
    .sort(
      (a, b) =>
        Date.parse(b.endAt ?? b.startAt ?? b.createdAt) -
          Date.parse(a.endAt ?? a.startAt ?? a.createdAt) || a.id.localeCompare(b.id),
    )
  const editingNote = noteEditor ? noteSummary(noteEditor) : undefined
  const myNote = editingNote?.notes.find((note) => note.authorUserId === user?.id)
  const viewingNotes: LinkedNote[] = noteViewer
    ? (noteSummary(noteViewer)?.notes ?? [])
        .filter((note) => note.authorUserId !== user?.id)
        .map((note) => {
          const avatar = authorAvatars.get(note.authorUserId)
          return {
            author: avatar
              ? { name: avatar.name, avatar }
              : { name: translate("activity:formerMember") },
            body: note.body,
            updatedAt: note.updatedAt,
          }
        })
    : []
  const milestoneName = (milestoneId?: string) =>
    data?.milestones.find((m) => m.id === milestoneId)?.name ?? ""

  function openNoteEditor(milestoneId: string) {
    setNoteError("")
    setNoteEditor(milestoneId)
  }

  async function changeNote(milestoneId: string, body?: string) {
    if (noteBusy) return
    setNoteBusy(true)
    setNoteError("")
    try {
      const summary =
        body === undefined
          ? await besideApi.deleteMilestoneNote(milestoneId)
          : await besideApi.saveMilestoneNote(milestoneId, { body })
      setNotes((previous) => new Map(previous).set(milestoneId, summary))
      setNoteEditor(undefined)
    } catch (e) {
      setNoteError(
        e instanceof ApiError && e.status === 403
          ? translate("activity:needCheckIn")
          : body === undefined
            ? translate("activity:deleteError")
            : translate("activity:noteError"),
      )
    } finally {
      setNoteBusy(false)
    }
  }

  function renderNoteControls(milestoneId: string) {
    const summary = noteSummary(milestoneId)
    if (!summary?.unlocked) return null
    const mine = summary.notes.some((note) => note.authorUserId === user?.id)
    const others = unlockingNotes(milestoneId)
      ? summary.noteCount
      : summary.notes.filter((note) => note.authorUserId !== user?.id).length
    return (
      <View style={$noteButtons}>
        <Button
          text={mine ? translate("activity:editNote") : translate("activity:addNote")}
          size="small"
          testID="milestone-add-note"
          onPress={() => openNoteEditor(milestoneId)}
        />
        {others > 0 && (
          <Button
            text={translate("activity:read", {
              amount: others,
              unit: others === 1 ? translate("activity:note") : translate("activity:notes"),
            })}
            size="small"
            testID="milestone-view-notes"
            onPress={() => setNoteViewer(milestoneId)}
          />
        )}
      </View>
    )
  }

  function renderNoteTeaser(milestoneId: string) {
    const count = noteSummary(milestoneId)?.noteCount ?? 0
    if (!count) return null
    return (
      <Text
        text={translate(count === 1 ? "activity:waitingOne" : "activity:waitingMany", {
          amount: count,
        })}
        testID="milestone-notes-teaser"
        style={activityWorldStyles.muted}
      />
    )
  }

  function placeReward(rewardId: string) {
    if (!activity) return
    setLanded(undefined)
    navigation.navigate("HomeBase", { connectionId: activity.connectionId, rewardId, place: true })
  }

  function viewReward(rewardId: string) {
    if (!activity) return
    navigation.navigate("HomeBase", { connectionId: activity.connectionId, rewardId })
  }

  async function agree(rewardId: string) {
    if (rewardBusy) return
    setRewardBusy(rewardId)
    setRewardError(undefined)
    try {
      const rows = await besideApi.agreeToReward(rewardId)
      setAgreements((previous) => [...previous.filter((r) => r.rewardId !== rewardId), ...rows])
    } catch (e) {
      setRewardError({
        rewardId,
        message: serverMessage(e, "activity:agreementError"),
      })
    } finally {
      setRewardBusy(undefined)
    }
  }

  async function saveMilestone(choice: MilestoneRequest | MilestoneRewardChoice) {
    if (!editor || savingMilestone.current) return
    savingMilestone.current = true
    setChangeSaving(true)
    setChangeError("")
    try {
      if ("kind" in choice) {
        if (choice.kind === "schedule") await besideApi.createSchedule(activityId, choice.input)
        else await besideApi.createMilestone({ ...choice.input, activityId })
      } else if (changing) {
        await besideApi.updateMilestone(changing.id, choice)
      }
      setEditor(undefined)
      setRefresh((value) => value + 1)
    } catch (e) {
      setChangeError(serverMessage(e, "activity:milestoneError"))
    } finally {
      savingMilestone.current = false
      setChangeSaving(false)
    }
  }

  function renderReward(milestone: Milestone, open: boolean) {
    if (!data) return null
    const target = data.rewards.find((reward) => reward.id === milestone.upgradeRewardId)
    const upgradeItem = target && itemFor(target.itemId)
    if (target && upgradeItem) {
      const attendance = attendanceMembers(data.logs, milestone.id)
      const roster = milestone.upgradeRequiredUserIds
      const waiting = roster
        .filter((id) => !attendance.has(id))
        .map((id) =>
          firstName(
            data.users.find((member) => member.id === id)?.name ?? translate("actions:member"),
          ),
        )
      const level = rewardLevel(target.upgradeCount)
      const canEarn = hasCooperativeUpgradeRoster(
        target.requiredUserIds,
        homebaseMemberIds,
        roster.filter((id) => activeIds.has(id)),
      )
      const outcome = milestone.upgradeCreditedAt
        ? translate("reward:upgraded")
        : milestone.endAt && Date.parse(milestone.endAt) < now
          ? translate("reward:expired")
          : canEarn
            ? translate("reward:planned", {
                done: roster.length - waiting.length,
                total: roster.length,
                pending: namesLabel(waiting),
              })
            : translate("reward:needsActive")
      const chip = (
        <RewardChip
          item={upgradeItem}
          detail={translate("reward:levelStatus", { level, status: outcome })}
          upgradeCount={target.upgradeCount}
        />
      )
      if (changeable(milestone))
        return (
          <Pressable
            accessibilityRole="button"
            testID="reward-change-upgrade"
            onPress={() => setEditor(milestone)}
          >
            {chip}
          </Pressable>
        )
      if (milestone.upgradeCreditedAt)
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              placedIds.has(target.id) ? viewReward(target.id) : placeReward(target.id)
            }
          >
            {chip}
          </Pressable>
        )
      return chip
    }
    const reward = data.rewards.find((r) => r.id === milestone.rewardId)
    if (!reward)
      return changeable(milestone) ? (
        <Pressable
          accessibilityRole="button"
          testID="reward-add"
          onPress={() => setEditor(milestone)}
          style={$addReward}
        >
          <Text text={translate("activity:plusReward")} style={activityWorldStyles.body} />
        </Pressable>
      ) : null
    const item = itemFor(reward.itemId)
    if (!item) return null
    const status = rewardStatus({
      reward,
      milestone,
      logs: data.logs,
      placedRewardIds: placedIds,
      now,
    })
    const agreed = agreedUserIds(reward, agreements)
    const roster = avatarsForMembers(
      reward.requiredUserIds.map(
        (id) => data.users.find((u) => u.id === id) ?? { id, name: translate("actions:member") },
      ),
      appearances,
    )
    if (!open) {
      const detail =
        status === "proposed"
          ? translate("reward:accepted", {
              yes: agreed.length,
              total: roster.length,
              hint: changeable(milestone) ? translate("reward:tap") : "",
            })
          : status === "earned"
            ? translate("reward:ready")
            : status === "placed"
              ? translate("reward:placedStatus")
              : status === "missed"
                ? translate("reward:notEarned")
                : translate("reward:confirmedStatus")
      const level = reward.obtainedAt
        ? translate("reward:levelPrefix", { level: rewardLevel(reward.upgradeCount) })
        : ""
      const chip = (
        <RewardChip
          item={item}
          detail={level + detail}
          upgradeCount={reward.obtainedAt ? reward.upgradeCount : undefined}
        />
      )
      return changeable(milestone) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={translate("reward:status", {
            item: rewardName(item),
            status: detail,
          })}
          onPress={() => setEditor(milestone)}
        >
          {chip}
        </Pressable>
      ) : status === "earned" || status === "placed" ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => (status === "earned" ? placeReward(reward.id) : viewReward(reward.id))}
        >
          {chip}
        </Pressable>
      ) : (
        chip
      )
    }
    return (
      <MilestoneReward
        item={item}
        status={status}
        level={reward.obtainedAt ? rewardLevel(reward.upgradeCount) : undefined}
        roster={roster}
        agreed={agreed}
        checkedIn={attendanceMembers(data.logs, milestone.id)}
        currentUserId={user?.id}
        busy={rewardBusy === reward.id}
        error={rewardError?.rewardId === reward.id ? rewardError.message : undefined}
        onAgree={() => void agree(reward.id)}
        onChange={changeable(milestone) ? () => setEditor(milestone) : undefined}
        onPlace={() => placeReward(reward.id)}
        onView={() => viewReward(reward.id)}
        showCheckIns={milestone.id !== currentOccurrence?.id}
      />
    )
  }
  const confirmedAttendee = currentOccurrence && confirmed[currentOccurrence.id]
  if (confirmedAttendee) currentAttendance.add(confirmedAttendee)
  async function logAttendance(milestoneId: string, logTitle: string) {
    if (!user || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(milestoneId)
    setLogError("")
    try {
      await besideApi.recordLog({
        milestoneId,
        isSuccess: true,
        title: logTitle,
        durationMinutes: 0,
        origin: "manual",
        externalKey: `attendance:${milestoneId}`,
      })
      // The mutation is confirmed even if a subsequent refresh loses its connection.
      setConfirmed((previous) => ({ ...previous, [milestoneId]: user.id }))
      setRefresh((value) => value + 1)
    } catch (e) {
      const reason = e instanceof Error ? e.message : ""
      const closed = reason === english.activity.windowClosed
      const notStarted = reason === english.activity.notStarted
      if (closed || notStarted) setRefresh((value) => value + 1)
      setLogError(
        closed
          ? translate("activity:closed")
          : notStarted
            ? translate("activity:notOpen")
            : serverMessage(e, "activity:failed"),
      )
    } finally {
      submittingRef.current = false
      setSubmitting(undefined)
    }
  }

  function renderMilestone(milestone: ApiState["milestones"][number], open = false) {
    const { id, name, startAt, endAt, quantity } = milestone
    const primary = id === currentOccurrence?.id
    const { date, time } = occurrenceLabels(startAt, endAt, timeZone)
    const done = open && reached(id)
    const saving = submitting === id
    const copy = completionCopy(activity?.unit, !!endAt)
    const attendance = open ? attendanceMembers(data?.logs ?? [], id) : new Set<string>()
    if (primary && confirmedAttendee) attendance.add(confirmedAttendee)
    const everyone = open && members.length > 0 && members.every((m) => attendance.has(m.id))
    const when = !startAt
      ? everyone
        ? translate("actions:everyoneDone")
        : translate("actions:anytime")
      : open
        ? translate("activity:until", { time: time.split(" – ")[1] ?? translate("activity:later") })
        : `${date} · ${time}`
    return (
      <View
        key={id}
        style={[$section, primary && $active]}
        testID={primary ? "activity-active-milestone" : undefined}
      >
        <View style={$occurrenceHeading}>
          <Text
            text={name}
            weight="semiBold"
            style={[activityWorldStyles.sectionTitle, $flexShrink]}
          />
          <View style={[$badge, open && !everyone && $badgeOpen]}>
            <Text text={when} style={[$badgeText, open && !everyone && $badgeTextOpen]} />
          </View>
        </View>
        {open && !!startAt && <Text text={`${date} · ${time}`} style={activityWorldStyles.muted} />}
        {quantity > 1 && activity && (
          <Text text={quantityLabel(quantity, activity.unit)} style={activityWorldStyles.muted} />
        )}
        {open && members.length > 1 && !everyone && (
          <Text
            text={translate("actions:progress", {
              done: members.filter((m) => attendance.has(m.id)).length,
              total: members.length,
            })}
            style={activityWorldStyles.muted}
            testID={primary ? "activity-plot-caption" : undefined}
          />
        )}
        {done ? (
          <>
            <View testID="milestone-done" accessibilityLiveRegion="polite">
              <Text
                text={`✓ ${copy.done}`}
                weight="medium"
                style={{ ...activityWorldStyles.body, color: world.leaf }}
              />
            </View>
            {renderNoteControls(id)}
          </>
        ) : open && user ? (
          <>
            <Button
              text={saving ? copy.busy : copy.action}
              testID="milestone-log-success"
              preset="filled"
              disabled={!!submitting}
              onPress={() => void logAttendance(id, copy.logTitle)}
            />
            {renderNoteTeaser(id)}
          </>
        ) : null}
        {renderReward(milestone, open)}
      </View>
    )
  }
  return (
    <View style={activityWorldStyles.root}>
      <ActivityWorldHeader onPress={() => navigation.goBack()} />
      <Screen
        preset="scroll"
        safeAreaEdges={["bottom"]}
        backgroundColor={world.paper}
        contentContainerStyle={activityWorldStyles.content}
        ScrollViewProps={{
          refreshControl: (
            <RefreshControl
              tintColor={world.forest}
              colors={[world.forest]}
              refreshing={loading && !!data}
              onRefresh={() => setRefresh((v) => v + 1)}
            />
          ),
        }}
      >
        {loading && !data && (
          <ActivityIndicator
            color={world.forest}
            accessibilityLabel={translate("activity:loading")}
          />
        )}
        {!!error && (
          <>
            <Text text={error} accessibilityRole="alert" style={activityWorldStyles.error} />
            <Button text={translate("actions:retry")} onPress={() => setRefresh((v) => v + 1)} />
          </>
        )}
        {activity ? (
          <>
            <Text
              text={translate("activity:heading", {
                home:
                  data?.connections.find((c) => c.id === activity.connectionId)?.name ??
                  "Project Beside",
              }).toUpperCase()}
              style={worldEyebrow}
            />
            <Text
              text={activity.name}
              weight="semiBold"
              style={activityWorldStyles.title}
              testID="activity-detail-name"
            />
            {!!activity.description && (
              <Text text={activity.description} style={activityWorldStyles.body} />
            )}
            <View
              style={$members}
              testID="activity-members-section"
              accessibilityLabel={translate("activity:people", { amount: memberAvatars.length })}
            >
              {memberAvatars.map((avatar) => {
                const done = !!currentOccurrence && currentAttendance.has(avatar.key)
                return (
                  <View
                    key={avatar.key}
                    style={$member}
                    accessibilityLabel={`${avatar.name}${done ? translate("activity:done") : ""}`}
                  >
                    <View style={[$memberArt, done && $memberArtDone]}>
                      <View style={$memberSprite}>
                        <PixelArtSprite
                          art={avatar.frames.idle}
                          scale={avatarThumbnailScale(avatar, 2.5)}
                        />
                      </View>
                    </View>
                    {done && (
                      <View style={$memberCheck} testID={`member-done-${avatar.key}`}>
                        <Text text="✓" style={$memberCheckText} />
                      </View>
                    )}
                    <Text text={firstName(avatar.name)} numberOfLines={1} style={$memberName} />
                  </View>
                )
              })}
            </View>
            {landedReward && landedItem && landedMilestone && (
              <RewardLanded
                item={landedItem}
                milestoneName={landedMilestone.name}
                onPlace={() => placeReward(landedReward.id)}
                onDismiss={() => setLanded(undefined)}
              />
            )}
            {currentOccurrence && renderMilestone(currentOccurrence, true)}
            {otherOpen.length > 0 && (
              <View style={$milestoneList}>
                <Text text={translate("activity:alsoOpen")} style={worldEyebrow} />
                {otherOpen.map((milestone) => renderMilestone(milestone, true))}
              </View>
            )}
            {!!logError && (
              <Text
                text={logError}
                testID="milestone-log-error"
                accessibilityRole="alert"
                style={activityWorldStyles.error}
              />
            )}
            {!currentOccurrence && !upcoming.length ? (
              <View style={$empty} testID="activity-empty">
                <Text
                  text={translate("actions:nothingPlanned")}
                  weight="semiBold"
                  style={activityWorldStyles.sectionTitle}
                />
                <Text text={translate("activity:addHint")} style={activityWorldStyles.muted} />
                {user && activeIds.has(user.id) && (
                  <Button
                    text={translate("activity:add")}
                    testID="activity-plan-milestone"
                    preset="filled"
                    onPress={() => setEditor("plan")}
                  />
                )}
              </View>
            ) : (
              <View style={$milestoneList}>
                <View style={$listHeader}>
                  <Text text={translate("activity:upcoming")} style={worldEyebrow} />
                  {user && activeIds.has(user.id) && (
                    <Button
                      text={translate("activity:plusMilestone")}
                      size="small"
                      testID="activity-plan-milestone"
                      onPress={() => setEditor("plan")}
                    />
                  )}
                </View>
                {schedules.map((schedule) => (
                  <Text
                    key={schedule.id}
                    testID="activity-schedule-summary"
                    text={translate("activity:eastern", {
                      label: schedule.configuration.name,
                      time: scheduleSummary(schedule.configuration),
                    })}
                    style={activityWorldStyles.muted}
                  />
                ))}
                {(showAllUpcoming ? upcoming : upcoming.slice(0, UPCOMING_PREVIEW)).map(
                  (milestone) => renderMilestone(milestone),
                )}
                {!showAllUpcoming && upcoming.length > UPCOMING_PREVIEW && (
                  <Pressable
                    accessibilityRole="button"
                    testID="activity-upcoming-more"
                    onPress={() => setShowAllUpcoming(true)}
                  >
                    <Text
                      text={translate("actions:more", {
                        amount: upcoming.length - UPCOMING_PREVIEW,
                      })}
                      weight="semiBold"
                      style={$moreLink}
                    />
                  </Pressable>
                )}
                {!upcoming.length && (
                  <Text
                    text={translate("activity:nothingElse")}
                    style={activityWorldStyles.muted}
                  />
                )}
              </View>
            )}
            {!!pastRewards.length && (
              <View style={$milestoneList} testID="activity-earned-rewards">
                <Text text={translate("activity:earlier")} style={worldEyebrow} />
                {pastRewards.map((milestone) => (
                  <View key={milestone.id} style={$section}>
                    <Text
                      text={milestone.name}
                      weight="semiBold"
                      style={activityWorldStyles.sectionTitle}
                    />
                    {renderReward(milestone, false)}
                  </View>
                ))}
              </View>
            )}
            {!!notes && !!reachedMilestones.length && (
              <View style={$milestoneList} testID="activity-reached-milestones">
                <Text text={translate("activity:doneLabel")} style={worldEyebrow} />
                {reachedMilestones.map((milestone) => {
                  const { date, time } = occurrenceLabels(
                    milestone.startAt,
                    milestone.endAt,
                    timeZone,
                  )
                  return (
                    <View key={milestone.id} style={$section}>
                      <Text
                        text={milestone.name}
                        weight="semiBold"
                        style={activityWorldStyles.sectionTitle}
                      />
                      <View style={$reachedRow}>
                        <Text text={startAtLabel(date, time)} style={activityWorldStyles.muted} />
                        {renderNoteControls(milestone.id)}
                      </View>
                    </View>
                  )
                })}
              </View>
            )}
          </>
        ) : !loading && !error ? (
          <Text text={translate("activity:notFound")} style={activityWorldStyles.body} />
        ) : null}
      </Screen>
      <LinkedNoteEditorModal
        visible={!!noteEditor && !!editingNote}
        milestoneName={milestoneName(noteEditor)}
        initialBody={myNote?.body}
        busy={noteBusy}
        error={noteError || undefined}
        onSave={(body) => {
          if (noteEditor) void changeNote(noteEditor, body)
        }}
        onDelete={myNote && noteEditor ? () => void changeNote(noteEditor) : undefined}
        onCancel={() => {
          setNoteEditor(undefined)
          setNoteError("")
        }}
      />
      <LinkedNotesModal
        visible={!!noteViewer}
        milestoneName={milestoneName(noteViewer)}
        notes={viewingNotes}
        loading={!!noteViewer && unlockingNotes(noteViewer)}
        onClose={() => setNoteViewer(undefined)}
      />
      {data && editor && (
        <RewardChangeSheet
          {...(editor === "plan" ? { plan: true as const, unit: activity?.unit } : {})}
          visible
          milestoneName={changing?.name}
          items={data.rewardItems}
          initial={data.rewards.find((r) => r.id === changing?.rewardId)?.itemId ?? null}
          initialUpgradeId={changing?.upgradeRewardId ?? null}
          upgrades={upgradeOptions}
          upgradeRosterNames={activeNames}
          initialUpgradeRosterNames={
            changing?.upgradeRequiredUserIds?.map((id) =>
              firstName(
                data.users.find((member) => member.id === id)?.name ?? translate("actions:member"),
              ),
            ) ?? []
          }
          cadence={cadenceFromSchedule(editor === "plan" ? undefined : schedules[0]?.configuration)}
          counts={meadowCounts(data, activity?.connectionId)}
          rosterNames={activeNames}
          saving={changeSaving}
          error={changeError}
          onCancel={() => {
            if (savingMilestone.current) return
            setEditor(undefined)
            setChangeError("")
          }}
          onSave={(choice: MilestoneRequest | MilestoneRewardChoice) => void saveMilestone(choice)}
        />
      )}
    </View>
  )
}

/** "Any time" milestones have no date; show them as such once done. */
function startAtLabel(date: string, time: string) {
  return time ? `${date} · ${time}` : translate("activity:unlimited")
}

const $milestoneList: ViewStyle = { gap: 12 }
const $flexShrink: ViewStyle = { flexShrink: 1 }
const $listHeader: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
}
const $empty: ViewStyle = {
  gap: 10,
  padding: 18,
  borderRadius: worldShape.radius,
  borderWidth: 1,
  borderStyle: "dashed",
  borderColor: world.line,
}
const $badge: ViewStyle = {
  paddingHorizontal: 8,
  paddingVertical: 2,
  borderRadius: worldShape.smallRadius,
  backgroundColor: world.meadow,
}
const $badgeOpen: ViewStyle = { backgroundColor: world.forest }
const $badgeText: TextStyle = { color: world.text, fontSize: 12, lineHeight: 18 }
const $badgeTextOpen: TextStyle = { color: world.onForest }
const $memberArt: ViewStyle = {
  width: 52,
  height: 52,
  borderRadius: 26,
  overflow: "hidden",
  alignItems: "center",
  backgroundColor: world.meadow,
  borderWidth: 2,
  borderColor: world.meadowBorder,
}
const $memberSprite: ViewStyle = { marginTop: 4 }
const $memberCheck: ViewStyle = {
  position: "absolute",
  top: 34,
  right: 2,
  width: 20,
  height: 20,
  borderRadius: 10,
  backgroundColor: world.leaf,
  borderWidth: 2,
  borderColor: world.paper,
  alignItems: "center",
  justifyContent: "center",
}
const $memberCheckText: TextStyle = { color: world.onForest, fontSize: 10, lineHeight: 12 }
const $memberArtDone: ViewStyle = { borderColor: world.leaf }
const $memberName: TextStyle = { color: world.muted, fontSize: 12, lineHeight: 16 }
const $noteButtons: ViewStyle = { flexDirection: "row", flexWrap: "wrap", gap: 8 }
const $reachedRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  flexWrap: "wrap",
  justifyContent: "space-between",
  gap: 8,
}
const $addReward: ViewStyle = {
  minHeight: 44,
  justifyContent: "center",
  paddingHorizontal: 12,
  borderWidth: 1,
  borderStyle: "dashed",
  borderColor: world.line,
  borderRadius: worldShape.radius,
}
const $section: ViewStyle = { borderTopWidth: 1, borderColor: world.line, paddingTop: 16, gap: 8 }
const UPCOMING_PREVIEW = 3
const $moreLink: TextStyle = { color: world.forest, paddingVertical: 6 }
const $active: ViewStyle = {
  backgroundColor: world.panel,
  borderWidth: 1,
  borderRadius: worldShape.radius,
  padding: 16,
}
const $occurrenceHeading: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 8,
}
const $members: ViewStyle = { flexDirection: "row", flexWrap: "wrap", gap: 12 }
const $member: ViewStyle = { width: 64, alignItems: "center", gap: 4 }
