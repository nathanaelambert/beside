import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "@react-navigation/native"
import { useReducedMotion } from "react-native-reanimated"

import type { PassagePhase } from "./passage"
import type { Avatar } from "../pixel-world/avatars"

export interface Passage {
  key: string
  fromId: string
  toId: string
  destinationName: string
  avatar?: Avatar
  phase: PassagePhase
}

/**
 * Sailing between home bases. The destination garden loads first (a failure leaves the current
 * island untouched and reports the error); then the passage departs, swaps islands behind full
 * mist, and arrives. Only one passage runs at a time, and every step happens exactly once.
 */
export function useArchipelagoTravel({
  focusedId,
  avatar,
  prepare,
  onSwap,
  onArrive,
  onError,
}: {
  focusedId?: string
  avatar?: Avatar
  /** Loads (and publishes) the destination island before the boat leaves. */
  prepare: (id: string) => Promise<{ name: string }>
  /** Show the destination island; called behind full mist. */
  onSwap: (id: string) => void
  /** The boat has docked. */
  onArrive: (id: string) => void
  onError?: (id: string) => void
}) {
  const [passage, setPassage] = useState<Passage>()
  const current = useRef<Passage | undefined>(undefined)
  const sequence = useRef(0)
  const reducedMotion = useReducedMotion()

  const update = useCallback((next: Passage | undefined) => {
    current.current = next
    setPassage(next)
  }, [])

  useFocusEffect(
    useCallback(
      () => () => {
        // Leaving the screen ends any passage where it stands.
        const active = current.current
        if (active && active.phase === "arriving") onArrive(active.toId)
        update(undefined)
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [update],
    ),
  )

  const travel = (id: string) => {
    if (current.current || !focusedId || id === focusedId) return false
    const key = `${id}-${++sequence.current}`
    const loading: Passage = {
      key,
      fromId: focusedId,
      toId: id,
      destinationName: "",
      avatar,
      phase: "loading",
    }
    update(loading)
    prepare(id)
      .then(({ name }) => {
        if (current.current?.key !== key) return
        update({ ...loading, destinationName: name, phase: "departing" })
      })
      .catch(() => {
        if (current.current?.key !== key) return
        update(undefined)
        onError?.(id)
      })
    return true
  }

  /** Called by the overlay when the mist fully covers the screen. */
  const swap = useCallback(() => {
    const active = current.current
    if (!active || active.phase !== "departing") return
    onSwap(active.toId)
    update({ ...active, phase: "arriving" })
  }, [onSwap, update])

  /** Called by the overlay once the boat has docked. */
  const arrive = useCallback(() => {
    const active = current.current
    if (!active || active.phase !== "arriving") return
    update(undefined)
    onArrive(active.toId)
  }, [onArrive, update])

  /** A tap skips straight to the docked destination. */
  const skip = useCallback(() => {
    const active = current.current
    if (!active || active.phase === "loading") return
    if (active.phase === "departing") onSwap(active.toId)
    update(undefined)
    onArrive(active.toId)
  }, [onArrive, onSwap, update])

  return { passage, travel, swap, arrive, skip, reducedMotion: !!reducedMotion }
}
