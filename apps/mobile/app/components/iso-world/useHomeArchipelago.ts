import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AppState } from "react-native"
import {
  ApiError,
  type ApiHomebase,
  type ApiState,
  type HomebaseGarden,
  type HomebaseLive,
} from "@beside/api-client"
import { useFocusEffect } from "@react-navigation/native"

import { besideApi } from "@/services/api/beside"
import { selectHomebase } from "@/services/api/homebase"
import { loadString, saveString } from "@/utils/storage"

import {
  renderIslandScene,
  sameIslandInputs,
  type CachedIslandScene,
  type GardenSnapshot,
} from "./homeArchipelagoScene"
import { assignIslandPalettes } from "./islandPalettes"
import { compareLiveCursor, useHomebaseLive } from "./useHomebaseLive"

async function loadGardenSnapshot(id: string, signal?: AbortSignal): Promise<GardenSnapshot> {
  const garden = signal
    ? await besideApi.homebaseGarden(id, signal)
    : await besideApi.homebaseGarden(id)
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
  rosters: Record<string, HomebaseLive["members"]>
  /** Membership order: islands keep fixed places on the map, wherever you open. */
  order: string[]
}

export function useHomeArchipelago(
  userId: string | undefined,
  connectionId: string | undefined,
  attempt: number,
) {
  const [data, setData] = useState<ArchipelagoData | null>(null)
  const latestData = useRef(data)
  latestData.current = data
  const [focusedId, setFocusedId] = useState<string>()
  const [busy, setBusy] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const gardenRevisions = useRef(new Map<string, number>())
  const gardenRequests = useRef(new Map<string, number>())
  // Earliest sprout-to-young time per build, so refreshes and moves never shrink a plant.
  const growthMidpoints = useRef(new Map<string, number>())
  const cachedScenes = useRef(new Map<string, CachedIslandScene>())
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
          if (!active || request !== latestRefresh || currentFocus.current !== id) return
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
                      : "We couldnâ€™t load garden decorations. Please try again.",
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
            rosters: {},
            order: available.map((b) => b.id),
          }))
        })
        .catch(() => {
          if (active) {
            setData(null)
            setError("We couldnâ€™t open your home base. Please try again.")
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
  const prepareIsland = useCallback(async (id: string) => {
    const homebase = latestData.current?.bases.find((base) => base.id === id)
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
  }, [])
  /** Registers a newly created home base and refreshes its state and garden. */
  const addHomebase = useCallback(async (base: ApiHomebase) => {
    const [freshState, freshGarden] = await Promise.all([
      besideApi.state().catch(() => undefined),
      loadGardenSnapshot(base.id).catch(() => undefined),
    ])
    if (freshGarden) advanceGardenRevision(gardenRevisions.current, base.id)
    const apply = (current: ArchipelagoData | null): ArchipelagoData | null => {
      if (!current) return current
      const bases = current.bases.some((item) => item.id === base.id)
        ? current.bases.map((item) => (item.id === base.id ? base : item))
        : [...current.bases, base]
      const order = current.order.includes(base.id) ? current.order : [...current.order, base.id]
      const state = freshState ?? {
        ...current.state,
        connections: current.state.connections.some((c) => c.id === base.id)
          ? current.state.connections
          : [...current.state.connections, { id: base.id, name: base.name }],
        memberships: [
          ...current.state.memberships,
          ...base.memberIds
            .filter(
              (memberId) =>
                !current.state.memberships.some(
                  (m) => m.connectionId === base.id && m.userId === memberId,
                ),
            )
            .map((memberId) => ({
              id: `member-${base.id}-${memberId}`,
              connectionId: base.id,
              userId: memberId,
            })),
        ],
      }
      return {
        ...current,
        bases,
        state,
        gardens: freshGarden ? { ...current.gardens, [base.id]: freshGarden } : current.gardens,
        order,
      }
    }
    latestData.current = apply(latestData.current)
    setData(apply)
  }, [])
  const receiveRoster = useCallback((id: string, members: NonNullable<HomebaseLive["members"]>) => {
    if (currentFocus.current !== id) return
    setData((current) => {
      if (!current?.bases.some((base) => base.id === id)) return current
      return { ...current, rosters: { ...current.rosters, [id]: members } }
    })
  }, [])

  const syncGarden = useCallback(async (id: string, signaled: string, signal: AbortSignal) => {
    const current = latestData.current?.gardens[id]?.garden.revision
    if (currentFocus.current !== id || (current && compareLiveCursor(current, signaled) >= 0))
      return
    const revision = gardenRevisions.current.get(id)
    const snapshot = await loadGardenSnapshot(id, signal)
    if (signal.aborted || currentFocus.current !== id) return
    if (!acceptGardenRefresh(gardenRevisions.current, id, revision)) {
      const applied = latestData.current?.gardens[id]?.garden.revision
      if (applied && compareLiveCursor(applied, signaled) >= 0) return
      // A competing read/write won locally but hasn't caught up. Reuse the stream retry.
      throw new Error("Island revision not yet applied")
    }
    setData((data) => {
      if (
        signal.aborted ||
        currentFocus.current !== id ||
        !data?.bases.some((base) => base.id === id)
      )
        return data
      const current = data.gardens[id]?.garden.revision
      const received = snapshot.garden.revision
      if (current && received && compareLiveCursor(current, received) >= 0) return data
      return { ...data, gardens: { ...data.gardens, [id]: snapshot } }
    })
  }, [])

  const { arrival, buildStatus } = useHomebaseLive({
    islandId: data && !busy && !refreshing ? focusedId : undefined,
    viewerId: userId,
    gardenRevision: focusedId ? data?.gardens[focusedId]?.garden.revision : undefined,
    onMembers: receiveRoster,
    onGarden: syncGarden,
  })

  const islands = useMemo(() => {
    if (!data) return []
    const multiple = data.bases.length > 1
    // Your oldest island keeps the original colours; the others get their own.
    const palettes = multiple ? assignIslandPalettes(data.bases.map((base) => base.id)) : {}
    const nextCache = new Map<string, CachedIslandScene>()
    const views = data.order.flatMap((id) => {
      const base = data.bases.find((base) => base.id === id)
      if (!base) return []
      const input = {
        base,
        state: data.state,
        roster: data.rosters[id],
        snapshot: data.gardens[id],
        multiple,
        palette: palettes[id] ?? 0,
      }
      const cached = cachedScenes.current.get(id)
      const entry =
        cached && sameIslandInputs(cached.input, input)
          ? cached
          : { input, view: renderIslandScene(input, growthMidpoints.current) }
      nextCache.set(id, entry)
      return [entry.view]
    })
    cachedScenes.current = nextCache
    return views
  }, [data])
  const focused = islands.find((island) => island.homebase.id === focusedId) ?? islands[0]

  // The live stream updates the garden only. Refresh board rows and the
  // cottage's contributors when a visit or solo goal outpaces the board.
  const tour = focused?.garden?.firstTour
  const goalId = focused?.garden?.introMilestone?.id
  useEffect(() => {
    const state = latestData.current?.state
    if (!state || busy || refreshing) return
    const missingGoal = goalId && !state.milestones.some((m) => m.id === goalId)
    const reward = tour?.rewardId && state.rewards.find((r) => r.id === tour.rewardId)
    const missingVisit =
      tour?.milestoneId &&
      (!reward ||
        (tour.awarded && !reward.obtainedAt) ||
        state.logs.filter((log) => log.milestoneId === tour.milestoneId && log.isSuccess).length <
          tour.visits)
    if (!missingGoal && !missingVisit) return
    let active = true
    void besideApi
      .state()
      .then((fresh) => {
        if (active)
          setData((current) => (current?.state === state ? { ...current, state: fresh } : current))
      })
      .catch(() => {
        // Keep the usable snapshot. Normal foreground refresh will retry.
      })
    return () => {
      active = false
    }
  }, [goalId, tour?.milestoneId, tour?.rewardId, tour?.visits, tour?.awarded, busy, refreshing])

  return {
    data,
    islands,
    focused,
    arrival,
    buildStatus,
    focusIsland,
    beginGardenUpdate,
    prepareIsland,
    addHomebase,
    busy,
    refreshing,
    error,
    setError,
  }
}
