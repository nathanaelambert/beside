// Island state the API doesn't keep yet, saved on this device only. The shape mirrors what an
// endpoint would return so it can move to the server without touching the screens.

import { useCallback, useEffect, useState } from "react"

import type { Placement } from "@/components/island/placement"
import type { Cell, Terrain } from "@/components/island/terrain"
import { load, save } from "@/utils/storage"

export type FlagKind = "help" | "nice-island" | "come-to"

export interface FlagSignal {
  id: string
  /** ISO date the signal was seen. */
  at: string
  from: { id: string; name: string }
  flag: FlagKind
  /** For "come to": the invite code of the island they're asking you to. */
  inviteCode?: string
}

export interface LocalIsland {
  /** Lighthouse light. Off makes the island discoverable by strangers sailing past. */
  light: boolean
  signals: FlagSignal[]
  /** Which sea cell each activity grew the island into. */
  activityCells: Record<string, Cell>
  /** The island's tiles, as built and edited on this device. Generated on first visit. */
  terrain?: Terrain
}

const empty: LocalIsland = { light: true, signals: [], activityCells: {} }
const key = (islandId: string) => `island.local.${islandId}`

export function loadLocalIsland(islandId: string): LocalIsland {
  const saved = load<Partial<LocalIsland>>(key(islandId))
  return {
    light: saved?.light ?? empty.light,
    signals: Array.isArray(saved?.signals) ? saved.signals : [],
    activityCells: saved?.activityCells ?? {},
    ...(saved?.terrain?.columns ? { terrain: saved.terrain } : {}),
  }
}

export function updateLocalIsland(
  islandId: string,
  change: (current: LocalIsland) => LocalIsland,
): LocalIsland {
  const next = change(loadLocalIsland(islandId))
  save(key(islandId), next)
  listeners.get(islandId)?.forEach((listener) => listener(next))
  return next
}

export function saveActivityCell(islandId: string, activityId: string, cell: Cell) {
  return updateLocalIsland(islandId, (island) => ({
    ...island,
    activityCells: { ...island.activityCells, [activityId]: cell },
  }))
}

export const flagLabel = (signal: Pick<FlagSignal, "flag" | "inviteCode">) =>
  signal.flag === "help"
    ? "Help"
    : signal.flag === "nice-island"
      ? "Nice island"
      : `Come to ${signal.inviteCode ?? "our island"}`

const listeners = new Map<string, Set<(island: LocalIsland) => void>>()

/** Live view of one island's local state; every screen sees the same updates. */
export function useLocalIsland(islandId: string | undefined) {
  const [island, setIsland] = useState(() => (islandId ? loadLocalIsland(islandId) : empty))
  useEffect(() => {
    if (!islandId) return
    setIsland(loadLocalIsland(islandId))
    const set = listeners.get(islandId) ?? new Set()
    listeners.set(islandId, set)
    set.add(setIsland)
    return () => {
      set.delete(setIsland)
    }
  }, [islandId])
  const update = useCallback(
    (change: (current: LocalIsland) => LocalIsland) =>
      islandId ? updateLocalIsland(islandId, change) : empty,
    [islandId],
  )
  return [island, update] as const
}

/** Every island's local state at once, kept live like useLocalIsland. */
export function useLocalIslands(islandIds: readonly string[]) {
  const ids = islandIds.join("|")
  const [islands, setIslands] = useState<Record<string, LocalIsland>>(() =>
    Object.fromEntries(islandIds.map((id) => [id, loadLocalIsland(id)])),
  )
  useEffect(() => {
    const list = ids ? ids.split("|") : []
    setIslands(Object.fromEntries(list.map((id) => [id, loadLocalIsland(id)])))
    const unsubscribe = list.map((id) => {
      const set = listeners.get(id) ?? new Set()
      listeners.set(id, set)
      const listener = (island: LocalIsland) =>
        setIslands((current) => ({ ...current, [id]: island }))
      set.add(listener)
      return () => set.delete(listener)
    })
    return () => unsubscribe.forEach((stop) => stop())
  }, [ids])
  return islands
}

/** Record a flag signal seen around an island (shown in its lighthouse). */
export function addSignal(islandId: string, signal: Omit<FlagSignal, "id" | "at">) {
  return updateLocalIsland(islandId, (island) => ({
    ...island,
    signals: [
      {
        ...signal,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        at: new Date().toISOString(),
      },
      ...island.signals,
    ].slice(0, 50),
  }))
}

// Where your islands sit in the sea, per person, so the map stays familiar between visits.
const placementKey = (userId: string) => `island.placement.${userId}`
export const loadPlacement = (userId: string) => load<Placement>(placementKey(userId)) ?? undefined
export const savePlacement = (userId: string, placement: Placement) =>
  save(placementKey(userId), placement)
