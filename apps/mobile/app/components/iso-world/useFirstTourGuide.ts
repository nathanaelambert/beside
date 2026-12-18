import { useEffect, useMemo, useRef, useState } from "react"
import type { HomebaseGarden } from "@beside/api-client"

import { translate } from "@/i18n/translate"
import { loadString, saveString } from "@/utils/storage"

export type TourAction =
  "plant" | "board" | "invite" | "members" | "activities" | "start" | "visit" | "build"

type Context = {
  guest: boolean
  canInvite: boolean
  canPin: boolean
  hasActivities: boolean
  invited: boolean
  hasGuest: boolean
}

export interface TourCard {
  action: TourAction
  label: string
  detail: string
  alternative?: "invite"
}

const t = translate

// A registration with an invitation has exactly one island. Subsequent joins
// have a known island id. Duplicate links should never restart onboarding.
export const invitationKey = (userId: string) => "island-invitation:" + userId

export function tourCard(g: HomebaseGarden, ctx: Context): TourCard | undefined {
  if (ctx.guest)
    return {
      action: "members",
      label: t("islandTour:members"),
      detail: t("islandTour:guestDetail"),
    }

  const tour = g.firstTour
  if (!tour) return undefined
  const established = ctx.hasActivities || !!g.introMilestone
  const welcome: TourCard | undefined = ctx.invited
    ? {
        action: "activities",
        label: t("islandTour:activities"),
        detail: t("islandTour:activitiesDetail"),
      }
    : undefined

  if (tour.started) {
    if (!tour.rewardId || !tour.milestoneId) return welcome
    if (tour.awarded) {
      if (g.rewards.some((r) => r.rewardId === tour.rewardId)) return welcome
      return { action: "build", label: t("islandTour:build"), detail: t("islandTour:buildDetail") }
    }
    // A late arrival and someone who has already visited both have no check-in to make.
    if (!tour.canVisit) return welcome
    return {
      action: "visit",
      label: t("islandTour:visit"),
      detail: t("islandTour:visitDetail", { visits: tour.visits, required: tour.required }),
    }
  }
  if (g.rewards.length || g.unplacedRewards?.length || (ctx.invited && established)) return welcome
  if (!g.oak)
    return established
      ? welcome
      : {
          action: "plant",
          label: t("islandTour:plant"),
          detail: t("islandTour:plantDetail"),
        }
  if (tour.eligible >= 2)
    return {
      action: "start",
      label: t("islandTour:start"),
      detail: t("islandTour:startDetail", { required: tour.eligible }),
    }
  if (established) return welcome
  if (ctx.canPin)
    return {
      action: "board",
      label: t("islandTour:board"),
      detail: t("islandTour:boardDetail"),
      alternative: ctx.canInvite ? "invite" : undefined,
    }
  if (ctx.hasGuest)
    return {
      action: "activities",
      label: t("islandTour:activities"),
      detail: t("islandTour:hostDetail"),
    }
  if (ctx.canInvite)
    return {
      action: "invite",
      label: t("islandTour:invite"),
      detail: t("islandTour:inviteDetail"),
    }
  return undefined
}

export function useFirstTourGuide(
  islandId: string | undefined,
  userId: string | undefined,
  garden: HomebaseGarden | undefined,
  context: Omit<Context, "invited">,
  visible: boolean,
  onAction: (action: TourAction) => Promise<void>,
) {
  const key = "first-island-tour:" + islandId + ":" + userId
  // HomeIslandScreen is keyed by both identity and island. Keep preferences
  // in memory too, so dismissal still works if browser storage is unavailable.
  const [invited, setInvited] = useState(() => {
    const value = userId && loadString(invitationKey(userId))
    return !!islandId && (value === islandId || value === "first")
  })
  const [hidden, setHidden] = useState(
    () => loadString(key) === "hidden" || loadString(key + ":done") === "yes",
  )
  const card = garden && tourCard(garden, { ...context, invited })
  const scope = key + ":" + card?.action
  const [override, setOverride] = useState<{ scope: string; open: boolean }>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const lock = useRef(false)
  const seen = useMemo(() => loadString(scope) === "seen", [scope])
  const open = !!card && !hidden && (override?.scope === scope ? override.open : !seen)

  const loaded = !!garden
  useEffect(() => {
    if (!visible || !loaded || !islandId || !userId) return
    if (invited) {
      saveString(invitationKey(userId), "seen")
      if (card?.action !== "activities") setInvited(false)
    }
    if (open) saveString(scope, "seen")
  }, [visible, loaded, islandId, userId, invited, open, scope, card?.action])

  const explore = () => {
    if (open) setOverride({ scope, open: false })
  }
  const dismiss = () => {
    saveString(key, "hidden")
    setHidden(true)
  }
  const resume = () => {
    saveString(key, "open")
    setHidden(false)
    setOverride({ scope, open: true })
  }

  async function press(action: TourAction) {
    if (lock.current || !card || (action !== card.action && action !== card.alternative)) return
    lock.current = true
    setBusy(true)
    setFailure(undefined)
    try {
      await onAction(action)
      if (action === "members" || action === "activities" || action === "invite") explore()
    } catch {
      setFailure(scope)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return {
    card,
    open,
    dismiss,
    explore,
    resume,
    press,
    busy,
    error: !!failure && (failure === scope || card?.action === "visit"),
  }
}
