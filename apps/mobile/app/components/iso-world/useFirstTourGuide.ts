import { useMemo, useRef, useState } from "react"
import type { HomebaseGarden } from "@beside/api-client"

import { translate } from "@/i18n/translate"
import { loadString, saveString } from "@/utils/storage"

export type TourAction =
  | "plant"
  | "inspect"
  | "invite"
  | "account"
  | "start"
  | "visit"
  | "build"
  | "walk"
  | "board"

type GuideKind = "plant" | "inspect" | "create" | "visit" | "walk" | "board"

export interface TourCard {
  title: string
  detail: string
  action: TourAction | undefined
  label: string
  finish?: boolean
}

const t = translate

export function tourCard(
  g: HomebaseGarden,
  guest: boolean,
  inspected = false,
): TourCard | undefined {
  const tour = g.firstTour
  const hasAnyReward = g.rewards.length > 0 || (g.unplacedRewards?.length ?? 0) > 0
  if (guest) {
    if (!inspected && !hasAnyReward)
      return g.oak
        ? {
            title: t("islandTour:inspectTitle"),
            detail: t("islandTour:inspectDetail"),
            action: "inspect",
            label: t("islandTour:inspect"),
          }
        : {
            title: t("islandTour:boardTitle"),
            detail: t("islandTour:boardDetail"),
            action: "inspect",
            label: t("islandTour:board"),
          }
    return {
      title: t("islandTour:accountTitle"),
      detail: t("islandTour:accountDetail"),
      action: "account",
      label: t("islandTour:account"),
    }
  }
  if (!tour) return undefined
  if (tour.awarded && tour.rewardId && g.rewards.some((r) => r.rewardId === tour.rewardId))
    return {
      title: t("islandTour:finishTitle"),
      detail: t("islandTour:finishDetail"),
      action: undefined,
      label: "",
      finish: true,
    }
  if (!tour.started && hasAnyReward) return undefined
  if (!g.oak)
    return {
      title: t("islandTour:plantTitle"),
      detail: t("islandTour:plantDetail"),
      action: "plant",
      label: t("islandTour:plant"),
    }
  if (!tour.started && tour.eligible < 2)
    return {
      title: t("islandTour:inviteTitle"),
      detail: t("islandTour:inviteDetail"),
      action: "invite",
      label: t("islandTour:invite"),
    }
  if (!tour.started)
    return {
      title: t("islandTour:startTitle"),
      detail: t("islandTour:startDetail"),
      action: "start",
      label: t("islandTour:start"),
    }
  if (!tour.milestoneId || !tour.rewardId) return undefined
  if (tour.awarded)
    return {
      title: t("islandTour:buildTitle"),
      detail: t("islandTour:buildDetail"),
      action: "build",
      label: t("islandTour:build"),
    }
  return {
    title: t("islandTour:visitTitle", { visits: tour.visits, required: tour.required }),
    detail: t(tour.canVisit ? "islandTour:visitDetail" : "islandTour:waiting"),
    action: tour.canVisit ? "visit" : undefined,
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
      done: loadString(storageKey + ":done") === "yes",
      inspected: loadString(storageKey + ":inspected") === "yes",
    }),
    [storageKey],
  )
  const [local, setLocal] = useState<typeof saved>()
  const [boardIntent, setBoardIntent] = useState<string>()
  const [walkIntent, setWalkIntent] = useState<string>()
  const prefs = local?.key === storageKey ? local : saved
  const { small, done, inspected } = prefs

  const minimize = (value: boolean) => {
    if (value) {
      setWalkIntent(undefined)
      setBoardIntent(undefined)
    }
    setLocal({ ...prefs, small: value })
    saveString(storageKey, value ? "hidden" : "open")
  }

  const retire = () => {
    setWalkIntent(undefined)
    setBoardIntent(undefined)
    setLocal({ ...prefs, done: true })
    saveString(storageKey + ":done", "yes")
  }

  const base = garden && tourCard(garden, guest, inspected)
  const retired = done && !!base?.finish
  const walkCompleted = garden?.introWalkCompleted !== false
  const readyToWalk =
    !retired &&
    !walkCompleted &&
    !!base &&
    !base.finish &&
    base.action !== "plant" &&
    base.action !== "inspect" &&
    (!!garden?.oak || guest)

  const lesson = readyToWalk && walkIntent === storageKey && walkAvailable
  const boardLesson = !retired && soloBoardAvailable && boardIntent === storageKey

  const visibleBase = retired || (base?.action === "invite" && !canInvite) ? undefined : base
  const card: TourCard | undefined = boardLesson
    ? {
        title: t("islandTour:boardGuideTitle"),
        detail: t("islandTour:boardGuideDetail"),
        label: t("islandTour:openBoard"),
        action: "board",
      }
    : lesson
      ? {
          title: t("islandTour:walkTitle"),
          detail: t("islandTour:walkDetail"),
          label: t("islandTour:walkTap"),
          action: "walk",
        }
      : visibleBase

  const action = card?.action
  const kind: GuideKind | undefined =
    action === "start"
      ? "create"
      : action === "plant" ||
          action === "inspect" ||
          action === "visit" ||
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
    pending.current = scope
    setPendingKey(scope)
    setErrorKey(undefined)
    try {
      await onAction(action)
      if (action === "board") setBoardIntent(undefined)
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

  // Offer at most one secondary action at a time: walk first, then solo board milestone.
  const offerWalk =
    readyToWalk && walkAvailable && !lesson && !boardLesson && !small && !highlight
      ? () => setWalkIntent(storageKey)
      : undefined
  const offerBoard =
    !offerWalk &&
    !retired &&
    soloBoardAvailable &&
    !small &&
    !boardLesson &&
    !lesson &&
    !highlight
      ? () => setBoardIntent(storageKey)
      : undefined

  return {
    card,
    small,
    minimize,
    retire,
    busy,
    error: errorKey === scope,
    press,
    highlight,
    offerWalk,
    offerBoard,
  }
}
