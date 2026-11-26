import { useCallback, useMemo, useRef, useState } from "react"
import type { ApiHomebase, ApiState } from "@beside/api-client"
import { useFocusEffect } from "@react-navigation/native"

import { besideApi } from "@/services/api/beside"
import { selectIsland } from "@/services/api/island"
import { loadString, saveString } from "@/utils/storage"

import { homeActivities } from "../iso-world/homeWorld"
import { avatarsForMembers } from "../pixel-world/avatars"

/** The islands you belong to, with members and activities, and which one you're on. */
export function useIslands(userId: string | undefined, requestedId: string | undefined) {
  const [data, setData] = useState<{ islands: ApiHomebase[]; state: ApiState } | null>(null)
  const [focusedId, setFocusedId] = useState<string>()
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)
  const requested = useRef(requestedId)
  requested.current = requestedId
  const storageKey = `island.focus.${userId ?? "anonymous"}`

  const focus = useCallback(
    (id: string) => {
      setFocusedId(id)
      saveString(storageKey, id)
    },
    [storageKey],
  )

  useFocusEffect(
    useCallback(() => {
      void attempt
      let active = true
      setBusy(true)
      setError("")
      Promise.all([besideApi.homebases(), besideApi.state()])
        .then(([islands, state]) => {
          if (!active) return
          setData({ islands, state })
          const chosen = selectIsland(
            islands,
            state.users,
            requested.current ?? loadString(storageKey) ?? undefined,
          )
          if (chosen) setFocusedId(chosen.id)
        })
        .catch(() => {
          if (active) setError("We couldn’t open your island. Please try again.")
        })
        .finally(() => {
          if (active) setBusy(false)
        })
      return () => {
        active = false
      }
    }, [attempt, storageKey]),
  )

  const islands = useMemo(() => {
    if (!data) return []
    const serverNow = Date.parse(data.state.serverTime ?? "")
    const now = Number.isFinite(serverNow) ? serverNow : Date.now()
    return data.islands.map((island) => {
      const members = island.memberIds.map(
        (id) => data.state.users.find((u) => u.id === id) ?? { id, name: "Member" },
      )
      return {
        island,
        members,
        avatars: avatarsForMembers(members),
        activities: homeActivities(data.state, island.id, now),
      }
    })
  }, [data])

  return {
    islands,
    focused: islands.find((entry) => entry.island.id === focusedId) ?? islands[0],
    focus,
    busy,
    error,
    refresh: () => setAttempt((value) => value + 1),
  }
}
