import { useMemo, useRef, useState } from "react"
import type { HomebaseGarden } from "@beside/api-client"

import { translate } from "@/i18n/translate"
import { loadString, saveString } from "@/utils/storage"

export type TourAction =
  "plant" | "inspect" | "invite" | "account" | "start" | "visit" | "build" | "walk" | "board"
type GuideKind = "plant" | "inspect" | "create" | "visit" | "mailbox" | "walk" | "board"
const t = translate
export function tourCard(g: HomebaseGarden, guest: boolean, inspected = false) {
  const tour = g.firstTour
  const hasCottage = [...g.rewards, ...(g.unplacedRewards ?? [])].some((r) =>
    r.itemId.includes("cottage"),
  )
  if (guest) {
    if (!inspected && !hasCottage)
      return g.oak
        ? {
            title: t("islandTour:inspectTitle"),
            detail: t("islandTour:inspectDetail"),
            action: "inspect" as const,
            label: t("islandTour:inspect"),
          }
        : {
            title: t("islandTour:boardTitle"),
            detail: t("islandTour:boardDetail"),
            action: "inspect" as const,
            label: t("islandTour:board"),
          }
    return {
      title: t("islandTour:accountTitle"),
      detail: t("islandTour:accountDetail"),
      action: "account" as const,
      label: t("islandTour:account"),
    }
  }
  if (!tour) return
  if (tour.points && g.rewards.some((r) => r.rewardId === tour.rewardId))
    return {
      title: t("islandTour:finishTitle"),
      detail: t("islandTour:finishDetail", { points: tour.points }),
      action: undefined,
      label: "",
    }
  if (!tour.started && hasCottage) return
  if (!g.oak)
    return {
      title: t("islandTour:plantTitle"),
      detail: t("islandTour:plantDetail"),
      action: "plant" as const,
      label: t("islandTour:plant"),
    }
  if (!tour.started && tour.eligible < 2)
    return {
      title: t("islandTour:inviteTitle"),
      detail: t("islandTour:inviteDetail"),
      action: "invite" as const,
      label: t("islandTour:invite"),
    }
  if (!tour.started)
    return {
      title: t("islandTour:startTitle"),
      detail: t("islandTour:startDetail"),
      action: "start" as const,
      label: t("islandTour:start"),
    }
  if (!tour.milestoneId || !tour.rewardId) return
  if (tour.points)
    return {
      title: t("islandTour:buildTitle", { points: tour.points }),
      detail: t("islandTour:buildDetail"),
      action: "build" as const,
      label: t("islandTour:build"),
    }
  return {
    title: t("islandTour:visitTitle", { visits: tour.visits, required: tour.required }),
    detail: t(tour.canVisit ? "islandTour:visitDetail" : "islandTour:waiting"),
    action: tour.canVisit ? ("visit" as const) : undefined,
    label: tour.canVisit ? t("islandTour:visit") : "",
  }
}

// Derive the highlighted action on every render from the same live garden as the card.
// A committed remote change removes obsolete hit targets without waiting for an animation.
export function useFirstTourGuide(
  storageKey: string,
  garden: HomebaseGarden | undefined,
  guest: boolean,
  onAction: (a: TourAction) => Promise<void>,
  canInvite = true,
  walkAvailable = false,
  soloBoardAvailable = false,
) {
  const saved = useMemo(
    () => ({
      key: storageKey,
      small: loadString(storageKey) === "hidden",
      inspected: loadString(storageKey + ":inspected") === "yes",
      learnedMailbox: loadString(storageKey + ":mailbox") === "yes",
    }),
    [storageKey],
  )
  const [local, setLocal] = useState<typeof saved>()
  const [mailboxIntent, setMailboxIntent] = useState<string>()
  const [boardIntent, setBoardIntent] = useState<string>()
  const [walkIntent, setWalkIntent] = useState<string>()
  const prefs = local?.key === storageKey ? local : saved
  const { small, inspected } = prefs
  const minimize = (value: boolean) => {
    if (value) setMailboxIntent(undefined)
    if (value) setWalkIntent(undefined)
    if (value) setBoardIntent(undefined)
    setLocal({ ...prefs, small: value })
    saveString(storageKey, value ? "hidden" : "open")
  }
  const base = garden && tourCard(garden, guest, inspected)
  const intro = garden?.introReward
  const readyToWalk =
    !!intro &&
    !intro.earned &&
    base?.action !== "plant" &&
    base?.action !== "inspect" &&
    (!!garden?.oak || guest)
  if (walkIntent && (walkIntent !== storageKey || !readyToWalk)) setWalkIntent(undefined)
  const lesson = readyToWalk && walkIntent === storageKey && walkAvailable
  const inviting = base?.action === "invite" && canInvite
  // Intent belongs to this viewer/island and expires if live eligibility changes.
  if (mailboxIntent && (mailboxIntent !== storageKey || !inviting)) setMailboxIntent(undefined)
  if (boardIntent && (boardIntent !== storageKey || !soloBoardAvailable)) setBoardIntent(undefined)
  const boardLesson = soloBoardAvailable && boardIntent === storageKey
  const card = boardLesson
    ? {
        title: t("islandTour:boardGuideTitle"),
        detail: t("islandTour:boardGuideDetail"),
        label: t("islandTour:openBoard"),
        action: "board" as const,
      }
    : lesson
      ? {
          title: t("islandTour:walkTitle"),
          detail: t("islandTour:walkDetail"),
          label: t("islandTour:walkTap"),
          action: "walk" as const,
        }
      : inviting && mailboxIntent === storageKey
        ? {
            title: t("islandTour:mailboxTitle"),
            detail: t("islandTour:mailboxDetail"),
            label: t("islandTour:mailbox"),
            action: "mailbox" as const,
          }
        : ((base?.action === "invite" && !canInvite ? undefined : base) ??
          (readyToWalk || intro?.earned
            ? {
                title: t("islandTour:walkTitle"),
                detail: t(intro?.earned ? "islandTour:exploreNow" : "islandTour:walkOfferDetail"),
                label: "",
                action: undefined,
              }
            : undefined))
  const action = card?.action
  const kind: GuideKind | undefined =
    action === "start"
      ? "create"
      : action === "plant" ||
          action === "inspect" ||
          action === "visit" ||
          action === "mailbox" ||
          action === "board" ||
          action === "walk"
        ? action
        : undefined
  const scope = storageKey + ":" + action
  const pending = useRef<string | undefined>(undefined)
  const [pendingKey, setPendingKey] = useState<string>()
  const [errorKey, setErrorKey] = useState<string>()
  const busy = pendingKey === scope
  const press = async () => {
    if (!action || pending.current === scope) return
    if (action === "invite" && !prefs.learnedMailbox) {
      setMailboxIntent(storageKey)
      return
    }
    pending.current = scope
    setPendingKey(scope)
    setErrorKey(undefined)
    try {
      await onAction(action === "mailbox" ? "invite" : action)
      if (action === "board") setBoardIntent(undefined)
      if (action === "mailbox") {
        setMailboxIntent(undefined)
        saveString(storageKey + ":mailbox", "yes")
        setLocal((current) => ({
          ...(current?.key === storageKey ? current : prefs),
          learnedMailbox: true,
        }))
      }
      if (action === "inspect") {
        saveString(storageKey + ":inspected", "yes")
        setLocal((current) => ({
          ...(current?.key === storageKey ? current : prefs),
          inspected: true,
        }))
      }
    } catch {
      setErrorKey(scope)
    } finally {
      if (pending.current === scope) {
        pending.current = undefined
        setPendingKey(undefined)
      }
    }
  }
  const highlight =
    kind && card && !small && !busy
      ? { kind, label: card.label, onPress: () => void press(), onSkip: () => minimize(true) }
      : undefined
  const offerWalk =
    readyToWalk && walkAvailable && !lesson && !mailboxIntent && !small
      ? () => setWalkIntent(storageKey)
      : undefined
  return {
    card,
    small,
    minimize,
    busy,
    error: errorKey === scope,
    press,
    highlight,
    offerWalk,
    offerBoard:
      soloBoardAvailable && !small && !boardLesson && !mailboxIntent
        ? () => setBoardIntent(storageKey)
        : undefined,
    intro,
  }
}
