import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AppState } from "react-native"
import { ApiError, type ApiHomebase, type ApiState, type HomebaseGarden } from "@beside/api-client"
import { initialMeadowItems } from "@beside/api-client/garden"
import { traitsOf } from "@beside/rewards/traits"
import { useFocusEffect } from "@react-navigation/native"

import { attendanceMilestones } from "@/services/api/attendance"
import { besideApi } from "@/services/api/beside"
import { selectHomebase } from "@/services/api/homebase"
import { rewardsToPlace } from "@/utils/rewardChoice"
import { loadString, saveString } from "@/utils/storage"

import type { IslandLayer } from "./archipelago"
import { islandVariantSeed } from "./archipelagoProps"
import { rewardKey } from "./homeWorld"
import { assignIslandPalettes, recolorTerrain } from "./islandPalettes"
import { plantGrowthMidpoint } from "./plantGrowth"
import { buildHomeScene, sortDrawables, type HomeSceneInput } from "./scene"
import { avatarsForMembers, memberAvatarAppearances } from "../pixel-world/avatars"
import { detailedAvatar } from "../pixel-world/detailedAvatars"
import { oakAt } from "../pixel-world/starterOak"

type GardenSnapshot = { garden: HomebaseGarden; receivedAt: number }

async function loadGardenSnapshot(id: string): Promise<GardenSnapshot> {
  const garden = await besideApi.homebaseGarden(id)
  return { garden, receivedAt: performance.now() }
}

function advanceGardenRevision(revisions: Map<string, number>, id: string) {
  const revision = (revisions.get(id) ?? 0) + 1
  revisions.set(id, revision)
  return revision
}

function acceptGardenRefresh(revisions: Map<string, number>, id: string, expected?: number) {
  if (revisions.get(id) !== expected) return false
  advanceGardenRevision(revisions, id)
  return true
}

type ArchipelagoData = {
  bases: ApiHomebase[]
  state: ApiState
  gardens: Record<string, GardenSnapshot | undefined>
  /** Membership order: islands keep fixed places on the map, wherever you open. */
  order: string[]
}

export function useHomeArchipelago(
  userId: string | undefined,
  connectionId: string | undefined,
  attempt: number,
) {
  const [data, setData] = useState<ArchipelagoData | null>(null)
  const [focusedId, setFocusedId] = useState<string>()
  const [busy, setBusy] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const gardenRevisions = useRef(new Map<string, number>())
  const gardenRequests = useRef(new Map<string, number>())
  // Earliest sprout-to-young time per build, so refreshes and moves never shrink a plant.
  const growthMidpoints = useRef(new Map<string, number>())
  const requested = useRef(connectionId)
  requested.current = connectionId
  const currentFocus = useRef<string | undefined>(undefined)
  const storageKey = `homebase.focus.${userId ?? "anonymous"}`

  const focusIsland = useCallback(
    (id: string) => {
      currentFocus.current = id
      setFocusedId(id)
      saveString(storageKey, id)
    },
    [storageKey],
  )

  useEffect(() => {
    if (connectionId && data?.bases.some((base) => base.id === connectionId))
      focusIsland(connectionId)
    // Only explicit route changes move the focus. Garden refreshes preserve an ongoing trip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionId])

  useFocusEffect(
    useCallback(() => {
      void attempt
      let active = true
      let loading = true
      let refreshAfterLoad = false
      let latestRefresh = 0
      let appState = AppState.currentState
      async function refreshFocused() {
        const id = currentFocus.current
        if (!id) return
        const request = ++latestRefresh
        const revision = gardenRevisions.current.get(id)
        setRefreshing(true)
        try {
          const [state, garden] = await Promise.all([besideApi.state(), loadGardenSnapshot(id)])
          if (!active || request !== latestRefresh) return
          const freshGarden = acceptGardenRefresh(gardenRevisions.current, id, revision)
          setData((current) =>
            current?.bases.some((base) => base.id === id)
              ? {
                  ...current,
                  state,
                  gardens: freshGarden ? { ...current.gardens, [id]: garden } : current.gardens,
                }
              : current,
          )
        } catch {
          // Keep the current island usable if the silent refresh fails.
        } finally {
          if (active && request === latestRefresh) setRefreshing(false)
        }
      }
      const subscription = AppState.addEventListener("change", (next) => {
        const resumed = (appState === "background" || appState === "inactive") && next === "active"
        appState = next
        if (!resumed) return
        if (loading) refreshAfterLoad = true
        else void refreshFocused()
      })
      setBusy(true)
      setRefreshing(false)
      setError("")
      Promise.all([besideApi.homebases(), besideApi.state()])
        .then(async ([bases, state]) => {
          if (!active) return
          const revisions = new Map(gardenRevisions.current)
          const missing = new Set<string>()
          const gardens = await Promise.all(
            bases.map(async (base) => {
              try {
                return [base.id, await loadGardenSnapshot(base.id)] as const
              } catch (e) {
                if (e instanceof ApiError && e.status === 404) missing.add(base.id)
                if (active)
                  setError(
                    e instanceof ApiError && e.status === 404
                      ? "This home base is no longer available. Please try again."
                      : "We couldn’t load garden decorations. Please try again.",
                  )
                return [base.id, undefined] as const
              }
            }),
          )
          if (!active) return
          // A single island keeps #34's atomic first frame, including its saved garden.
          const available = bases.filter((candidate) => !missing.has(candidate.id))
          // Read focus after the requests: a deep link may have changed while loading.
          const preferred =
            requested.current ?? currentFocus.current ?? loadString(storageKey) ?? undefined
          const base = selectHomebase(available, state.users, preferred)
          if (base) focusIsland(base.id)
          const fresh = new Map(
            gardens.filter(([id]) =>
              acceptGardenRefresh(gardenRevisions.current, id, revisions.get(id)),
            ),
          )
          setData((current) => ({
            bases: available,
            state,
            gardens: Object.fromEntries(
              available.map(({ id }) => [id, fresh.has(id) ? fresh.get(id) : current?.gardens[id]]),
            ),
            order: available.map((b) => b.id),
          }))
        })
        .catch(() => {
          if (active) {
            setData(null)
            setError("We couldn’t open your home base. Please try again.")
          }
        })
        .finally(() => {
          if (!active) return
          loading = false
          setBusy(false)
          if (refreshAfterLoad && appState === "active") void refreshFocused()
        })
      return () => {
        active = false
        subscription.remove()
      }
    }, [attempt, storageKey, focusIsland]),
  )

  // Every writer owns one home base and one revision. Late refreshes and older writes
  // cannot replace a newer garden, even after the member sails away and back.
  const beginGardenUpdate = useCallback((id: string) => {
    const request = (gardenRequests.current.get(id) ?? 0) + 1
    gardenRequests.current.set(id, request)
    let revision = advanceGardenRevision(gardenRevisions.current, id)
    function publish(snapshot?: GardenSnapshot) {
      setData((current) =>
        gardenRequests.current.get(id) === request && current?.bases.some((base) => base.id === id)
          ? { ...current, gardens: { ...current.gardens, [id]: snapshot } }
          : current,
      )
    }
    return (garden: HomebaseGarden | undefined) => {
      if (gardenRequests.current.get(id) !== request) return false
      const refreshedDuringWrite = gardenRevisions.current.get(id) !== revision
      revision = advanceGardenRevision(gardenRevisions.current, id)
      if (!refreshedDuringWrite) {
        publish(garden && { garden, receivedAt: performance.now() })
      } else if (garden) {
        // The write succeeded, but its response may predate a teammate's changes.
        // Keep the refreshed garden until a read started after the write returns.
        const afterWrite = revision
        void loadGardenSnapshot(id)
          .then((snapshot) => {
            if (gardenRequests.current.get(id) !== request) return
            if (acceptGardenRefresh(gardenRevisions.current, id, afterWrite)) publish(snapshot)
          })
          .catch(() => {
            // Keep the refreshed garden available if reconciliation fails.
          })
      }
      return true
    }
  }, [])
  /**
   * Loads a home base's garden ahead of sailing there, publishing it like any refresh.
   * Rejects (leaving the current island untouched) when the garden can't be fetched.
   */
  const prepareIsland = useCallback(
    async (id: string) => {
      const homebase = data?.bases.find((base) => base.id === id)
      if (!homebase) throw new Error("Unknown home base")
      const revision = gardenRevisions.current.get(id)
      const snapshot = await loadGardenSnapshot(id)
      if (acceptGardenRefresh(gardenRevisions.current, id, revision))
        setData((current) =>
          current?.bases.some((base) => base.id === id)
            ? { ...current, gardens: { ...current.gardens, [id]: snapshot } }
            : current,
        )
      return { name: homebase.name }
    },
    [data?.bases],
  )
  const islands = useMemo(() => {
    if (!data) return []
    const multiple = data.bases.length > 1
    // Your oldest island keeps the original colours; the others get their own.
    const palettes = multiple ? assignIslandPalettes(data.bases.map((base) => base.id)) : {}
    return data.order.flatMap((id) => {
      const homebase = data.bases.find((base) => base.id === id)
      if (!homebase) return []
      const members = data.state.memberships
        .filter((member) => member.connectionId === id)
        .map(
          ({ userId }) =>
            data.state.users.find((user) => user.id === userId) ?? { id: userId, name: "Member" },
        )
      const appearances = memberAvatarAppearances(data.state.memberships, id)
      const avatars = avatarsForMembers(members, appearances).map(detailedAvatar)
      const snapshot = data.gardens[id]
      const garden = snapshot?.garden
      const serverTime = Date.parse(garden?.serverTime ?? "")
      const clientTime = (time: number) => snapshot!.receivedAt + time - serverTime
      const items: HomeSceneInput["items"] = [
        // The original scenery contributes its trees; its keepsakes are not on the island.
        ...initialMeadowItems.filter((item) => traitsOf(item.itemId).sway === "tree"),
        ...(garden?.oak ? [oakAt(garden.oak)] : []),
        ...(garden?.rewards ?? []).map((p) => {
          const timed = !!snapshot && Number.isFinite(serverTime)
          const buildDeadline =
            p.buildReadyAt && timed ? clientTime(Date.parse(p.buildReadyAt)) : undefined
          const midpoint = timed ? plantGrowthMidpoint(p, serverTime) : undefined
          let growthYoungAt: number | undefined
          if (midpoint !== undefined) {
            const key = `${p.rewardId}@${p.buildReadyAt}`
            const seen = growthMidpoints.current.get(key)
            growthYoungAt = Math.min(seen ?? Infinity, clientTime(midpoint))
            growthMidpoints.current.set(key, growthYoungAt)
          }
          return {
            key: rewardKey(p.rewardId),
            itemId: p.itemId,
            x: p.x,
            y: p.y,
            upgradeCount: p.upgradeCount,
            buildDeadline,
            growthYoungAt,
          }
        }),
      ]
      const baseActivities = data.state.activities.filter(
        (activity) => activity.connectionId === id,
      )
      const stateNow = Date.parse(data.state.serverTime ?? "")
      const now = Number.isFinite(stateNow) ? stateNow : Date.now()
      const hasOpenActivity = baseActivities.some(
        (activity) => attendanceMilestones(data.state.milestones, activity.id, now).open.length > 0,
      )
      const placedIds = new Set((garden?.rewards ?? []).map((p) => p.rewardId))
      const waitingRewards = rewardsToPlace(data.state, id, placedIds)
      const canPlantOak = !!garden && !garden.oak
      const crate = waitingRewards.length
        ? { kind: "reward" as const, count: waitingRewards.length + (canPlantOak ? 1 : 0) }
        : canPlantOak
          ? { kind: "oak" as const, count: 1 }
          : undefined
      const scene = buildHomeScene({
        avatars,
        items,
        variantSeed: multiple ? islandVariantSeed(id) : 0,
        fixtures: {
          hasActivities: baseActivities.length > 0,
          hasOpenActivity,
          crate,
        },
        expansions: garden?.expansions?.map(({ zoneId, status }) => ({ zoneId, status })),
      })
      const palette = palettes[id] ?? 0
      // One focused island per canvas: every island sits at the origin of its own sea.
      const layer: IslandLayer = {
        key: id,
        map: scene.map,
        frame: scene.frame,
        offset: { x: 0, y: 0 },
        palette,
        zones: scene.zones,
        drawables: multiple
          ? sortDrawables(recolorTerrain(scene.drawables, palette))
          : scene.drawables,
      }
      return [{ homebase, members, avatars, garden, items, scene, layer }]
    })
  }, [data])
  const focused = islands.find((island) => island.homebase.id === focusedId) ?? islands[0]

  return {
    data,
    islands,
    focused,
    focusIsland,
    beginGardenUpdate,
    prepareIsland,
    busy,
    refreshing,
    error,
    setError,
  }
}
