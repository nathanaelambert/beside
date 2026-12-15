import { useCallback, useState } from "react"
import { AppState, Platform } from "react-native"
import { ApiError, type HomebaseLive } from "@beside/api-client"
import { useFocusEffect } from "@react-navigation/native"

import { besideApi } from "@/services/api/beside"

const reconnectBaseMs = 1000
export const islandGreetingDurationMs = 3_800
const maxRetryIntervalMs = 30_000

export type BuildSyncStatus = "offline" | "syncing" | "ready"
type LiveBaseline = { islandId: string; viewerId: string } & (
  { phase: "offline" | "syncing" } | { phase: "snapshot"; revision: string }
)

type Member = NonNullable<HomebaseLive["members"]>[number]
type PendingArrival = Pick<Member, "id" | "name"> & { islandId: string }
export type IslandArrival = PendingArrival & { startedAt: number }

/** Compare the decimal strings used for PostgreSQL bigint revisions. */
export function compareLiveCursor(a: string, b: string) {
  return a.length - b.length || (a === b ? 0 : a < b ? -1 : 1)
}

export function useHomebaseLive({
  islandId,
  viewerId,
  gardenRevision,
  onMembers,
  onGarden,
}: {
  islandId: string | undefined
  viewerId: string | undefined
  gardenRevision?: string
  onMembers: (id: string, members: Member[]) => void
  onGarden: (id: string, revision: string, signal: AbortSignal) => Promise<void>
}) {
  const [baseline, setBaseline] = useState<LiveBaseline>()
  const [arrival, setArrival] = useState<IslandArrival>()
  useFocusEffect(
    useCallback(() => {
      if (!islandId || !viewerId) return
      const id = islandId
      const owner = { islandId, viewerId }
      const web = Platform.OS === "web" && typeof window !== "undefined"
      let active = AppState.currentState === "active" || AppState.currentState == null
      const queue: PendingArrival[] = []
      let check: ReturnType<typeof setTimeout> | undefined
      let finishGreeting: ReturnType<typeof setTimeout> | undefined
      let controller: AbortController | undefined
      let failures = 0

      function greetNext() {
        const next = queue.shift()
        setArrival(next && { ...next, startedAt: performance.now() })
        finishGreeting = next ? setTimeout(greetNext, islandGreetingDurationMs) : undefined
      }
      async function connect(scope: AbortController) {
        let initial = true
        const openedAt = Date.now()
        try {
          await besideApi.watchHomebase(id, scope.signal, async (result) => {
            if (scope.signal.aborted) return
            if (result.members) {
              onMembers(id, result.members)
              if (!initial) {
                const joined = new Set(result.joinedUserIds)
                for (const member of result.members)
                  if (member.id !== viewerId && joined.has(member.id))
                    queue.push({ id: member.id, name: member.name, islandId: id })
                if (finishGreeting === undefined && queue.length) greetNext()
              }
            }
            initial = false
            // The SSE baseline is only a watermark. The rendered garden must also reach it.
            setBaseline({ ...owner, phase: "snapshot", revision: result.gardenRevision })
            await onGarden(id, result.gardenRevision, scope.signal)
          })
        } catch (error) {
          if (scope.signal.aborted) return
          if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
            setBaseline({ ...owner, phase: "offline" })
            return
          }
          // When the host cannot maintain a direct Postgres LISTEN session (e.g.
          // pooled DB or serverless), fall back to a one-shot live snapshot so
          // building stays unblocked instead of spinning on "Offline".
          if (error instanceof ApiError && error.status === 503) {
            try {
              const snapshot = await besideApi.homebaseLive(id, {}, scope.signal)
              if (scope.signal.aborted) return
              if (snapshot.members) onMembers(id, snapshot.members)
              setBaseline({ ...owner, phase: "snapshot", revision: snapshot.gardenRevision })
              await onGarden(id, snapshot.gardenRevision, scope.signal)
              return
            } catch {
              if (scope.signal.aborted) return
            }
          }
        }
        if (scope.signal.aborted) return
        setBaseline({ ...owner, phase: "offline" })
        // EOF, transport deadline or an unapplied snapshot: reconnect, do not poll.
        if (Date.now() - openedAt > maxRetryIntervalMs) failures = 0
        const delay = Math.min(maxRetryIntervalMs, reconnectBaseMs * 2 ** Math.min(failures++, 5))
        check = setTimeout(() => void connect(scope), delay + (Math.random() * delay) / 4)
      }

      function pause() {
        controller?.abort()
        controller = undefined
        clearTimeout(check)
        clearTimeout(finishGreeting)
        finishGreeting = undefined
        queue.length = 0
        setArrival(undefined)
      }
      function resume() {
        if (!active || controller) return
        if (web && !window.navigator.onLine) {
          setBaseline({ ...owner, phase: "offline" })
          return
        }
        setBaseline({ ...owner, phase: "syncing" })
        failures = 0
        controller = new AbortController()
        void connect(controller)
      }
      function offline() {
        pause()
        setBaseline({ ...owner, phase: "offline" })
      }
      const subscription = AppState.addEventListener("change", (state) => {
        active = state === "active"
        if (active) resume()
        else {
          pause()
          setBaseline(undefined)
        }
      })
      if (web) {
        window.addEventListener("offline", offline)
        window.addEventListener("online", resume)
      }
      resume()
      return () => {
        subscription.remove()
        if (web) {
          window.removeEventListener("offline", offline)
          window.removeEventListener("online", resume)
        }
        pause()
        setBaseline(undefined)
      }
    }, [islandId, onGarden, onMembers, viewerId]),
  )
  let buildStatus: BuildSyncStatus = "syncing"
  if (baseline && baseline.islandId === islandId && baseline.viewerId === viewerId) {
    if (baseline.phase === "offline") buildStatus = "offline"
    else if (
      baseline.phase === "snapshot" &&
      gardenRevision &&
      compareLiveCursor(gardenRevision, baseline.revision) >= 0
    )
      buildStatus = "ready"
  }
  return { arrival: islandId && arrival?.islandId === islandId ? arrival : undefined, buildStatus }
}
