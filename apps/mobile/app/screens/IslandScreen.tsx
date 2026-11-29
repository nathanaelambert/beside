import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ActivityIndicator, Pressable, StatusBar, StyleSheet, View } from "react-native"
import * as Linking from "expo-linking"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { useSharedValue } from "react-native-reanimated"
import { SafeAreaView } from "react-native-safe-area-context"

import { CellInspector, TilePicker, type CellEdit } from "@/components/island/EditorCards"
import { FlagCard, LighthouseCard, PortCard } from "@/components/island/IslandCards"
import { IslandSheet } from "@/components/island/IslandSheet"
import { Joystick } from "@/components/island/Joystick"
import { LitWorld, MARKER_LIFT, type Actor } from "@/components/island/LitWorld"
import {
  conflicts,
  needsPlacement,
  placeIslands,
  type Placement,
  type PlacementIsland,
} from "@/components/island/placement"
import { nextSighting, strangerIsland, type Stranger } from "@/components/island/strangers"
import {
  cellKey,
  columnTop,
  doorstep,
  footprint,
  generateTerrain,
  isLand,
  launchCell,
  shoreAhead,
  newItemId,
  sanitizeTerrain,
  stackTop,
  standHeight,
  TERRAIN_VERSION,
  type Cell,
  type Item,
  type Terrain,
} from "@/components/island/terrain"
import { useIslands } from "@/components/island/useIslands"
import {
  buildWorld,
  islandAt,
  islandNear,
  islandRect,
  pickSprite,
  worldPoint,
  type WorldIsland,
} from "@/components/island/world"
import { artImage } from "@/components/iso-world/skia"
import {
  AVATAR_HEIGHT,
  firstNamesLabel,
  memberAvatarStyles,
  type Avatar,
} from "@/components/pixel-world/avatars"
import { Text } from "@/components/Text"
import { DAY, DUSK, NIGHT } from "@/components/tiles/lighting"
import { TILE_INFO } from "@/components/tiles/tileInfo"
import { useAuth } from "@/context/AuthContext"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { clearPendingInvite, joinIsland, pendingInvite } from "@/services/island/invite"
import {
  addSignal,
  loadPlacement,
  savePlacement,
  updateLocalIsland,
  useLocalIslands,
  type FlagKind,
} from "@/services/island/localIsland"
import { world, worldEyebrow, worldShape } from "@/theme/world"

type Inside =
  | { kind: "lighthouse"; islandId: string }
  | { kind: "port"; islandId: string }
  | { kind: "flag"; islandId: string }
  | { kind: "cell"; islandId: string; cell: Cell }
  | { kind: "pick"; islandId: string; cell: Cell; target: "new" | "ground" | "item" }
  | undefined

type Entry = ReturnType<typeof useIslands>["islands"][number]
type Mode = "walk" | "sail"

const ZOOMS = [1, 2, 3, 4, 5]
/** Test control for judging lights: the time of day. */
const TIMES = [
  { label: "Day", lighting: DAY },
  { label: "Dusk", lighting: DUSK },
  { label: "Night", lighting: NIGHT },
]
const DEFAULT_ZOOM: Record<Mode, number> = { walk: 3, sail: 2 }
/** How long the door takes to open before the keeper steps in. */
const DOOR_MS = 280
/** Let go of the stick this close to your port (in tiles) to dock. */
const DOCK_RADIUS = 2
/** Strangers' islands seen at once, how far ahead they appear, and when they're forgotten. */
const MAX_STRANGERS = 2
const SIGHTING_DISTANCE = 30
const FORGET_DISTANCE = 90

/** A stable number from an island id, so each island always grows the same way. */
function seedOf(id: string) {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
  return hash >>> 0
}

const toCell = (island: Pick<WorldIsland, "offset">, cell: Cell) => ({
  c: cell.c + island.offset.c,
  r: cell.r + island.offset.r,
})
const same = (a: Cell, b: Cell) => a.c === b.c && a.r === b.r

/** Land cells near a starting cell, nearest first, for placing characters. */
function spotsAround(terrain: Terrain, from: Cell, count: number): Cell[] {
  const spots: Cell[] = []
  for (let ring = 0; ring < 6 && spots.length < count; ring++)
    for (let dr = -ring; dr <= ring; dr++)
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring || spots.length >= count) continue
        const cell = { c: from.c + dc, r: from.r + dr }
        if (!isLand(terrain, cell.c, cell.r)) continue
        if (same(cell, terrain.lighthouse) || same(cell, terrain.port)) continue
        spots.push(cell)
      }
  return spots
}

export function IslandScreen(props: AppStackScreenProps<"Island">) {
  const { user } = useAuth()
  return <IslandLoader key={user?.id ?? "anonymous"} {...props} userId={user?.id} />
}

function IslandLoader({
  navigation,
  route,
  userId,
}: AppStackScreenProps<"Island"> & { userId?: string }) {
  const { logout } = useAuth()
  const loaded = useIslands(userId, route.params?.islandId)
  const { islands, focused, busy, error, refresh } = loaded
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState("")

  // An invite link opened before logging in joins now, which also levels up that port.
  useEffect(() => {
    const code = pendingInvite()
    if (!code) return
    joinIsland(code)
      .then((islandId) => {
        navigation.setParams({ islandId })
        refresh()
      })
      .catch(clearPendingInvite)
    // Once per sign-in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function signOut() {
    setLoggingOut(true)
    try {
      await logout()
    } catch {
      setLogoutError("We couldn’t log you out. Please try again.")
    } finally {
      setLoggingOut(false)
    }
  }

  const header = (title: string, subtitle?: string, eyebrow = "YOUR ISLAND") => (
    <View style={styles.header}>
      <View style={styles.headingRow}>
        <Text text={eyebrow} style={worldEyebrow} />
        <Pressable
          testID="island-logout"
          accessibilityRole="button"
          onPress={signOut}
          disabled={loggingOut}
          style={styles.logout}
        >
          <Text text={loggingOut ? "Logging out…" : "Log out"} style={styles.smallText} />
        </Pressable>
      </View>
      <Text testID="island-name" text={title} weight="semiBold" style={styles.title} />
      {!!subtitle && <Text text={subtitle} style={styles.subtitle} />}
      {!!logoutError && <Text text={logoutError} accessibilityRole="alert" style={styles.error} />}
    </View>
  )

  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaView testID="island-screen" style={styles.screen} edges={["top", "left", "right"]}>
        <StatusBar barStyle="dark-content" />
        {focused && userId ? (
          <SeaWorld
            islands={islands}
            startId={focused.island.id}
            userId={userId}
            header={header}
            onLanded={loaded.focus}
            onRenamed={refresh}
          />
        ) : (
          <>
            {header("Island")}
            <View style={[styles.world, styles.center]}>
              {busy ? (
                <>
                  <ActivityIndicator color={world.onForest} />
                  <Text text="Opening your island…" style={styles.onSea} />
                </>
              ) : (
                <>
                  <Text
                    text={error || "You haven’t joined an island yet."}
                    accessibilityRole={error ? "alert" : undefined}
                    style={styles.onSea}
                  />
                  {!!error && (
                    <Pressable accessibilityRole="button" onPress={refresh} style={styles.chip}>
                      <Text text="Try again" style={styles.smallText} />
                    </Pressable>
                  )}
                </>
              )}
            </View>
          </>
        )}
      </SafeAreaView>
    </GestureHandlerRootView>
  )
}

/** Your islands, laid out together in one sea, with everything you can do there. */
function SeaWorld({
  islands,
  startId,
  userId,
  header,
  onLanded,
  onRenamed,
}: {
  islands: Entry[]
  startId: string
  userId: string
  header: (title: string, subtitle?: string, eyebrow?: string) => ReactNode
  onLanded: (islandId: string) => void
  onRenamed: () => void
}) {
  const ids = useMemo(() => islands.map((entry) => entry.island.id), [islands])
  const local = useLocalIslands(ids)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [mode, setMode] = useState<Mode>("walk")
  const [zoom, setZoom] = useState(DEFAULT_ZOOM.walk)
  const [time, setTime] = useState(0)
  const [inside, setInside] = useState<Inside>()
  const [hidden, setHidden] = useState(false)
  const [hereId, setHereId] = useState(startId)
  const [newCell, setNewCell] = useState<{ islandId: string; cell: Cell }>()
  const [deepSea, setDeepSea] = useState(false)
  const [strangers, setStrangers] = useState<(Stranger & { offset: Cell })[]>([])
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms))

  // Each island's tiles: as saved on this device, or generated from its id the first time.
  const terrains = useMemo(
    () =>
      Object.fromEntries(
        islands.map(({ island }) => [
          island.id,
          // Islands saved before the current generator are made again.
          local[island.id]?.terrain?.version === TERRAIN_VERSION
            ? sanitizeTerrain(local[island.id]!.terrain!)
            : generateTerrain(seedOf(island.id)),
        ]),
      ) as Record<string, Terrain>,
    [islands, local],
  )
  useEffect(() => {
    for (const id of ids)
      if (local[id]?.terrain !== terrains[id])
        updateLocalIsland(id, (current) => ({ ...current, terrain: terrains[id] }))
  }, [ids, local, terrains])

  // Where each island sits: the saved layout, rerun only when islands came, went or grew.
  const placementInput: PlacementIsland[] = useMemo(
    () =>
      ids.map((id) => ({
        id,
        cells: footprint(terrains[id]!),
        lighthouse: terrains[id]!.lighthouse,
      })),
    [ids, terrains],
  )
  const placement: Placement = useMemo(() => {
    const saved = loadPlacement(userId)
    return needsPlacement(placementInput, saved) ? placeIslands(placementInput, saved) : saved!
  }, [placementInput, userId])
  useEffect(() => {
    savePlacement(userId, placement)
  }, [placement, userId])

  const mine: WorldIsland[] = useMemo(
    () =>
      ids.map((id) => ({
        id,
        kind: "mine" as const,
        terrain: terrains[id]!,
        offset: placement[id]!,
        light: local[id]?.light ?? true,
      })),
    [ids, terrains, placement, local],
  )
  const seen: WorldIsland[] = useMemo(
    () =>
      strangers.map((stranger) => ({
        id: stranger.id,
        kind: "stranger" as const,
        terrain: stranger.terrain,
        offset: stranger.offset,
        light: true,
      })),
    [strangers],
  )
  const sea = useMemo(() => [...mine, ...seen], [mine, seen])
  const scene = useMemo(() => buildWorld(sea), [sea])
  const rects = useMemo(() => mine.map(islandRect), [mine])

  // --- Characters: you and everyone on your island, plus any you add -----------------------
  const start = mine.find((island) => island.id === startId) ?? mine[0]!
  const startEntry = islands.find((entry) => entry.island.id === start.id) ?? islands[0]!
  const [cast, setCast] = useState<{ id: string; avatar: Avatar }[]>(() => {
    const people = [...startEntry.avatars].sort((a, b) =>
      a.key === userId ? -1 : b.key === userId ? 1 : 0,
    )
    return people.map((avatar) => ({ id: avatar.key, avatar }))
  })
  const actors = useSharedValue<Actor[]>(
    (() => {
      const spots = spotsAround(start.terrain, doorstep(start.terrain), cast.length)
      return cast.map(({ id }, index) => {
        const spot = spots[index] ?? doorstep(start.terrain)
        const at = toCell(start, spot)
        return {
          id,
          u: at.c + 0.5,
          v: at.r + 0.5,
          z: standHeight(start.terrain, spot.c, spot.r),
          facing: 1,
          boat: false,
          heading: "se" as const,
          look: 1,
          moving: false,
          visible: true,
        }
      })
    })(),
  )
  const active = useSharedValue(0)
  const [activeId, setActiveId] = useState(cast[0]?.id)
  const images = useMemo(
    () => Object.fromEntries(cast.map(({ id, avatar }) => [id, artImage(avatar.frames.idle)])),
    [cast],
  )
  const stick = useSharedValue({ x: 0, y: 0 })
  const me = () => actors.value[active.value]

  /** Change the character you're steering (or another), on the UI thread with the frame loop. */
  const patchActor = useCallback(
    (id: string, patch: Partial<Actor>) => {
      actors.modify((list) => {
        "worklet"
        return list.map((actor) =>
          actor.id === id ? { ...actor, ...patch } : actor,
        ) as typeof list
      })
    },
    [actors],
  )

  const addActor = useCallback(
    (actor: Actor) => {
      actors.modify((list) => {
        "worklet"
        return [...list, actor] as typeof list
      })
    },
    [actors],
  )

  const activate = useCallback(
    (index: number) => {
      active.value = index
    },
    [active],
  )

  function steer(id: string) {
    const index = actors.value.findIndex((actor) => actor.id === id)
    if (index < 0) return
    activate(index)
    setActiveId(id)
    const actor = actors.value[index]!
    setMode(actor.boat ? "sail" : "walk")
    setZoom(DEFAULT_ZOOM[actor.boat ? "sail" : "walk"])
  }

  const here = mine.find((island) => island.id === hereId)
  const hereEntry = islands.find((entry) => entry.island.id === hereId)

  // Track where you are: which island you're on, the sea cell beside you for a new tile, and
  // whether any of your islands is still in sight.
  const lastCell = useRef({ u: 0, v: 0 })
  const heading = useRef({ u: 1, v: 0 })
  const onCellChange = useCallback(
    (u: number, v: number, look?: number) => {
      const du = u - lastCell.current.u
      const dv = v - lastCell.current.v
      if ((du || dv) && Math.abs(du) <= 1 && Math.abs(dv) <= 1) heading.current = { u: du, v: dv }
      lastCell.current = { u, v }
      const actor = actors.value[active.value]
      if (!actor) return
      if (!actor.boat) {
        const found = islandAt(mine, actor.u, actor.v)
        if (found && found.island.id !== hereId) setHereId(found.island.id)
        const island = found?.island ?? here
        const cell =
          island &&
          shoreAhead(
            island.terrain,
            actor.u - island.offset.c,
            actor.v - island.offset.r,
            look ?? actor.look,
          )
        setNewCell(island && cell ? { islandId: island.id, cell } : undefined)
        setDeepSea(false)
        return
      }
      setNewCell(undefined)
      if (!size.width) return
      const centre = worldPoint(actor.u, actor.v)
      const halfW = size.width / zoom / 2
      const halfH = size.height / zoom / 2
      const visible = rects.some(
        (r) =>
          r.x < centre.x + halfW &&
          r.x + r.width > centre.x - halfW &&
          r.y < centre.y + halfH &&
          r.y + r.height > centre.y - halfH,
      )
      setDeepSea(!visible)
    },
    [actors, active, mine, here, hereId, size, zoom, rects],
  )
  useEffect(() => {
    const actor = actors.value[active.value]
    if (actor) onCellChange(Math.floor(actor.u), Math.floor(actor.v))
  }, [onCellChange, actors, active])

  // Out in the deep sea, someone's island comes into view every 1 to 15 seconds.
  const mineRef = useRef(mine)
  mineRef.current = mine
  useEffect(() => {
    if (!deepSea || mode !== "sail") return
    let timer: ReturnType<typeof setTimeout>
    const sight = () => {
      timer = setTimeout(
        () => {
          spotStranger()
          sight()
        },
        nextSighting(Math.random()) * 1000,
      )
    }
    const spotStranger = () => {
      const actor = actors.value[active.value]
      if (!actor) return
      const { u, v } = actor
      const length = Math.hypot(heading.current.u, heading.current.v) || 1
      const ahead = {
        c: Math.round(u + (heading.current.u / length) * SIGHTING_DISTANCE),
        r: Math.round(v + (heading.current.v / length) * SIGHTING_DISTANCE),
      }
      const stranger = strangerIsland(Math.floor(Math.random() * 2 ** 31))
      const centre = { c: 15, r: 15 }
      const offset = { c: ahead.c - centre.c, r: ahead.r - centre.r }
      setStrangers((current) => {
        const kept = current.filter(
          (s) => Math.hypot(s.offset.c + 15 - u, s.offset.r + 15 - v) < FORGET_DISTANCE,
        )
        const all = [
          ...mineRef.current.map((i) => ({ id: i.id, terrain: i.terrain, offset: i.offset })),
          ...kept,
        ]
        const layout: Placement = Object.fromEntries(all.map((i) => [i.id, i.offset]))
        layout[stranger.id] = offset
        const islandsHere: PlacementIsland[] = [...all, stranger].map((i) => ({
          id: i.id,
          cells: footprint(i.terrain),
          lighthouse: i.terrain.lighthouse,
        }))
        // Never on top of the boat, and never crowding another island.
        const underBoat =
          !!stranger.terrain.columns[cellKey(Math.floor(u) - offset.c, Math.floor(v) - offset.r)]
        if (underBoat || conflicts(islandsHere, layout).has(stranger.id)) return kept
        return [...kept, { ...stranger, offset }].slice(-MAX_STRANGERS)
      })
    }
    sight()
    return () => clearTimeout(timer)
  }, [deepSea, mode, actors, active])

  function release() {
    if (inside || hidden) return
    const actor = me()
    if (!actor) return
    if (actor.boat) {
      // Let go near one of your ports to step ashore there.
      const island = mine.find((i) => {
        const port = toCell(i, i.terrain.port)
        return Math.hypot(actor.u - port.c - 0.5, actor.v - port.r - 0.5) <= DOCK_RADIUS + 0.5
      })
      if (!island) return
      const port = toCell(island, island.terrain.port)
      patchActor(actor.id, {
        u: port.c + 0.5,
        v: port.r + 0.5,
        z: standHeight(island.terrain, island.terrain.port.c, island.terrain.port.r),
        boat: false,
        moving: false,
      })
      setMode("walk")
      setZoom(DEFAULT_ZOOM.walk)
      setHereId(island.id)
      onLanded(island.id)
      setInside({ kind: "port", islandId: island.id })
      return
    }
    const found = islandAt(mine, actor.u, actor.v)
    if (!found) return
    const { island, cell } = found
    if (same(cell, island.terrain.lighthouse)) {
      later(() => {
        patchActor(actor.id, { visible: false })
        setHidden(true)
        setInside({ kind: "lighthouse", islandId: island.id })
      }, DOOR_MS)
    } else if (same(cell, island.terrain.port)) setInside({ kind: "port", islandId: island.id })
  }

  function leave() {
    if (inside?.kind === "lighthouse") {
      // Step out in front of the door.
      const island = mine.find((i) => i.id === inside.islandId)
      const actor = me()
      if (island && actor) {
        const step = toCell(island, doorstep(island.terrain))
        const door = doorstep(island.terrain)
        patchActor(actor.id, {
          u: step.c + 0.5,
          v: step.r + 0.5,
          z: standHeight(island.terrain, door.c, door.r),
          visible: true,
        })
      }
      setHidden(false)
    }
    setInside(undefined)
  }

  function explore(islandId: string) {
    const island = mine.find((i) => i.id === islandId)
    const launch = island && launchCell(island.terrain)
    const actor = me()
    if (!island || !launch || !actor) return
    const at = toCell(island, launch)
    setInside(undefined)
    setNewCell(undefined)
    patchActor(actor.id, { u: at.c + 0.5, v: at.r + 0.5, z: 0, boat: true, visible: true })
    setMode("sail")
    setZoom(DEFAULT_ZOOM.sail)
  }

  function tapWorld(x: number, y: number) {
    if (inside) return
    // The offered sea cell: add a tile there.
    if (newCell && newIsland && mode === "walk") {
      const at = toCell(newIsland, newCell.cell)
      const plus = worldPoint(at.c + 0.5, at.r + 0.5, MARKER_LIFT)
      const u = (x / 16 + y / 8) / 2
      const v = (y / 8 - x / 16) / 2
      const onPlus = Math.abs(x - plus.x) <= 9 && Math.abs(y - plus.y) <= 9
      if (onPlus || (Math.floor(u) === at.c && Math.floor(v) === at.r)) {
        setInside({ kind: "pick", ...newCell, target: "new" })
        return
      }
    }
    if (mode === "sail") {
      const u = (x / 16 + y / 8) / 2
      const v = (y / 8 - x / 16) / 2
      const island = islandNear(sea, u, v)
      if (island) setInside({ kind: "flag", islandId: island.id })
      return
    }
    // Tap a character to steer them.
    const list = actors.value
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i]!
      if (!a.visible || a.boat) continue
      const feet = worldPoint(a.u, a.v, a.z)
      if (Math.abs(x - feet.x) <= 8 && y <= feet.y + 2 && y >= feet.y - AVATAR_HEIGHT) {
        if (i !== active.value) steer(a.id)
        return
      }
    }
    // Tap a tile on your island to edit it.
    const sprite = pickSprite(scene.sprites, x, y)
    if (sprite && mine.some((island) => island.id === sprite.islandId))
      setInside({ kind: "cell", islandId: sprite.islandId, cell: sprite.cell })
  }

  function sendFlag(islandId: string, flag: FlagKind, code?: string) {
    // Signals to your own islands land in their lighthouse log. A stranger's lighthouse is
    // out of reach until the API can deliver signals.
    const name = cast.find((c) => c.id === userId)?.avatar.name ?? "Someone"
    if (mine.some((island) => island.id === islandId))
      addSignal(islandId, {
        from: { id: userId, name },
        flag,
        ...(code ? { inviteCode: code } : {}),
      })
  }

  // --- Editing ------------------------------------------------------------------------------
  function editTerrain(islandId: string, change: (terrain: Terrain) => Terrain) {
    updateLocalIsland(islandId, (current) => ({
      ...current,
      terrain: change(current.terrain ?? terrains[islandId]!),
    }))
  }

  function setItems(terrain: Terrain, key: string, items: Item[]): Terrain {
    const next = { ...terrain.items }
    if (items.length) next[key] = items
    else delete next[key]
    return { ...terrain, items: next }
  }

  function editCell(islandId: string, cell: Cell, edit: CellEdit) {
    const key = cellKey(cell.c, cell.r)
    switch (edit.kind) {
      case "pick-ground":
      case "pick-item":
        setInside({
          kind: "pick",
          islandId,
          cell,
          target: edit.kind === "pick-ground" ? "ground" : "item",
        })
        return
      case "column":
        editTerrain(islandId, (terrain) => {
          const columns = { ...terrain.columns }
          if (edit.column) columns[key] = edit.column
          else delete columns[key]
          return edit.column ? { ...terrain, columns } : setItems({ ...terrain, columns }, key, [])
        })
        return
      case "item":
        editTerrain(islandId, (terrain) =>
          setItems(
            terrain,
            key,
            (terrain.items[key] ?? []).map((item) => (item.id === edit.item.id ? edit.item : item)),
          ),
        )
        return
      case "remove-item":
        editTerrain(islandId, (terrain) =>
          setItems(
            terrain,
            key,
            (terrain.items[key] ?? []).filter((item) => item.id !== edit.id),
          ),
        )
        return
      case "add-light":
        editTerrain(islandId, (terrain) =>
          setItems(terrain, key, [
            ...(terrain.items[key] ?? []),
            {
              id: newItemId("light"),
              kind: "light",
              z: stackTop(terrain, cell.c, cell.r) + 12,
              color: "#ffd08a",
              radius: 5,
            },
          ]),
        )
        return
      case "add-character": {
        const island = mine.find((i) => i.id === islandId)
        if (!island) return
        const id = newItemId("character")
        const avatar = memberAvatarStyles[cast.length % memberAvatarStyles.length]!
        const at = toCell(island, cell)
        setCast((current) => [...current, { id, avatar: { ...avatar, key: id } }])
        // Work out the new character here: the update below runs on the UI thread.
        const actor: Actor = {
          id,
          u: at.c + 0.5,
          v: at.r + 0.5,
          z: standHeight(island.terrain, cell.c, cell.r),
          facing: -1,
          boat: false,
          heading: "se",
          look: 3,
          moving: false,
          visible: true,
        }
        addActor(actor)
        setInside(undefined)
        return
      }
    }
  }

  function pickTile(tile: number) {
    if (inside?.kind !== "pick") return
    const { islandId, cell, target } = inside
    const key = cellKey(cell.c, cell.r)
    const kind = TILE_INFO[tile]!.kind
    editTerrain(islandId, (terrain) => {
      const column = terrain.columns[key]
      if (target === "item")
        return setItems(terrain, key, [
          ...(terrain.items[key] ?? []),
          { id: newItemId("tile"), kind: "tile", tile, z: stackTop(terrain, cell.c, cell.r) },
        ])
      if (kind === "block" || kind === "water") {
        // New ground is part of the island: one block, level with the rest, to walk on.
        const height = column?.height || 1
        return { ...terrain, columns: { ...terrain.columns, [key]: { tile, height } } }
      }
      // A prop needs ground under it: a plain block, with the prop on top.
      const ground = column && column.height > 0 ? column : { tile: 22, height: 1 }
      return setItems({ ...terrain, columns: { ...terrain.columns, [key]: ground } }, key, [
        ...(terrain.items[key] ?? []),
        { id: newItemId("tile"), kind: "tile", tile, z: 0 },
      ])
    })
    if (target === "new") {
      setInside(undefined)
      setNewCell(undefined)
    } else setInside({ kind: "cell", islandId, cell })
  }

  // --- What's on screen ---------------------------------------------------------------------
  const insideEntry = inside && islands.find((entry) => entry.island.id === inside.islandId)
  const insideIsland = inside && mine.find((island) => island.id === inside.islandId)
  const zoomIndex = ZOOMS.indexOf(zoom)
  const newIsland = newCell && mine.find((island) => island.id === newCell.islandId)
  const editing =
    (inside?.kind === "cell" || (inside?.kind === "pick" && inside.target !== "new")) &&
    insideIsland
      ? inside
      : undefined
  const selected =
    editing && insideIsland
      ? {
          ...toCell(insideIsland, editing.cell),
          z: columnTop(insideIsland.terrain.columns[cellKey(editing.cell.c, editing.cell.r)]),
        }
      : undefined
  const editingTerrain = editing && insideIsland?.terrain
  const editingKey = editing && cellKey(editing.cell.c, editing.cell.r)

  const title =
    mode === "sail" ? (deepSea ? "Deep sea" : "At sea") : (hereEntry?.island.name ?? "Island")
  const subtitle =
    mode === "sail"
      ? deepSea
        ? "Exploring new horizons"
        : "Let go near your port to dock. Tap an island to signal it."
      : cast.length > 1
        ? `Steering ${cast.find((c) => c.id === activeId)?.avatar.name ?? "you"}. Tap someone to switch; tap a tile to edit it.`
        : hereEntry && firstNamesLabel(hereEntry.members)
  const eyebrow = mode === "sail" ? "SAILING" : islands.length > 1 ? "YOUR ISLANDS" : "YOUR ISLAND"

  return (
    <>
      {header(title, subtitle, eyebrow)}
      <View
        style={styles.world}
        testID="island-world"
        onLayout={(event) => setSize(event.nativeEvent.layout)}
      >
        {size.width > 0 && (
          <LitWorld
            {...size}
            zoom={zoom}
            world={scene}
            actors={actors}
            active={active}
            images={images}
            stick={stick}
            raised={!!inside}
            deepSea={deepSea && mode === "sail"}
            lighting={TIMES[time]!.lighting}
            onCellChange={onCellChange}
            newCell={
              !inside && newCell && newIsland && mode === "walk"
                ? toCell(newIsland, newCell.cell)
                : undefined
            }
            onNew={
              newCell ? () => setInside({ kind: "pick", ...newCell, target: "new" }) : undefined
            }
            selected={selected}
            onTap={inside ? undefined : tapWorld}
            accessibilityLabel={
              mode === "sail"
                ? "Sailing. Use the joystick to row. Let go near your port to dock, or tap an island to raise a signal flag."
                : `${hereEntry?.island.name ?? "Your island"}. Use the joystick to walk; let go on the lighthouse or the port to go in. Tap a tile to edit it.`
            }
          />
        )}
        {deepSea && mode === "sail" && !inside && (
          <View style={styles.banner} pointerEvents="none" testID="deep-sea-banner">
            <Text text="DEEP SEA" style={styles.bannerEyebrow} />
            <Text text="Exploring new horizons" style={styles.bannerText} />
          </View>
        )}
        <Pressable
          testID="island-time"
          accessibilityRole="button"
          accessibilityLabel={`Time of day: ${TIMES[time]!.label}. Tap to change.`}
          style={[styles.chip, styles.timeControl]}
          onPress={() => setTime((current) => (current + 1) % TIMES.length)}
        >
          <Text text={TIMES[time]!.label} style={styles.smallText} />
        </Pressable>
        <View style={styles.cameraControls}>
          <Pressable
            testID="island-zoom-out"
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            disabled={zoomIndex <= 0}
            style={[styles.chip, zoomIndex <= 0 && styles.disabled]}
            onPress={() => setZoom(ZOOMS[Math.max(0, zoomIndex - 1)]!)}
          >
            <Text text="−" style={styles.chipText} />
          </Pressable>
          <Pressable
            testID="island-zoom-in"
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            disabled={zoomIndex >= ZOOMS.length - 1}
            style={[styles.chip, zoomIndex >= ZOOMS.length - 1 && styles.disabled]}
            onPress={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zoomIndex + 1)]!)}
          >
            <Text text="+" style={styles.chipText} />
          </Pressable>
        </View>
        {!inside && (
          <View style={styles.joystick} pointerEvents="box-none">
            <Joystick stick={stick} onRelease={release} disabled={hidden} />
          </View>
        )}
        {inside?.kind === "lighthouse" && insideEntry && (
          <IslandSheet
            testID="lighthouse-card"
            eyebrow="LIGHTHOUSE"
            title={insideEntry.island.name}
            onClose={leave}
          >
            <LighthouseCard
              name={insideEntry.island.name}
              light={local[inside.islandId]?.light ?? true}
              signals={local[inside.islandId]?.signals ?? []}
              onRename={async (name) => {
                await besideApi.updateHomebase(inside.islandId, name)
                onRenamed()
              }}
              onLight={(on) =>
                updateLocalIsland(inside.islandId, (current) => ({ ...current, light: on }))
              }
            />
          </IslandSheet>
        )}
        {inside?.kind === "port" && insideEntry && (
          <IslandSheet
            testID="port-card"
            eyebrow="PORT"
            title={`Level ${Math.max(1, insideEntry.members.length)} port`}
            onClose={leave}
          >
            <PortCard
              level={Math.max(1, insideEntry.members.length)}
              members={insideEntry.avatars}
              inviteLink={Linking.createURL(`join/${insideEntry.island.inviteCode}`)}
              onExplore={() => explore(inside.islandId)}
            />
          </IslandSheet>
        )}
        {inside?.kind === "flag" && (
          <IslandSheet
            testID="flag-card"
            eyebrow="SIGNAL FLAGS"
            title={insideEntry ? insideEntry.island.name : "An island"}
            onClose={leave}
          >
            <FlagCard
              stranger={!insideEntry}
              invites={islands.map((entry) => ({
                name: entry.island.name,
                code: entry.island.inviteCode,
              }))}
              onSend={(flag, code) => sendFlag(inside.islandId, flag, code)}
            />
          </IslandSheet>
        )}
        {inside?.kind === "cell" && editingTerrain && editingKey && (
          <IslandSheet
            testID="cell-card"
            eyebrow="TILE"
            title={`Cell ${inside.cell.c}, ${inside.cell.r}`}
            onClose={leave}
          >
            <CellInspector
              column={editingTerrain.columns[editingKey]}
              items={editingTerrain.items[editingKey] ?? []}
              special={
                same(inside.cell, editingTerrain.lighthouse)
                  ? "lighthouse"
                  : same(inside.cell, editingTerrain.port)
                    ? "port"
                    : undefined
              }
              onEdit={(edit) => editCell(inside.islandId, inside.cell, edit)}
            />
          </IslandSheet>
        )}
        {inside?.kind === "pick" && (
          <IslandSheet
            testID="tile-picker-card"
            eyebrow={
              inside.target === "new"
                ? "NEW TILE"
                : inside.target === "item"
                  ? "STACK A TILE"
                  : "GROUND"
            }
            title="Choose a tile"
            onClose={() =>
              inside.target === "new"
                ? setInside(undefined)
                : setInside({ kind: "cell", islandId: inside.islandId, cell: inside.cell })
            }
          >
            <TilePicker
              note={
                inside.target === "new"
                  ? "It joins the island on the sea cell beside you."
                  : inside.target === "item"
                    ? "It goes on top of what's already on this cell."
                    : "Blocks and water replace the ground; props go on top of it."
              }
              onPick={pickTile}
            />
          </IslandSheet>
        )}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  banner: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: world.deep,
    borderRadius: worldShape.smallRadius,
    paddingHorizontal: 14,
    paddingVertical: 8,
    position: "absolute",
    top: 72,
  },
  bannerEyebrow: { color: world.spray, fontSize: 10, letterSpacing: 2, lineHeight: 14 },
  bannerText: { color: world.foam, fontSize: 14, lineHeight: 20 },
  cameraControls: { flexDirection: "row", gap: 8, position: "absolute", right: 12, top: 12 },
  center: { alignItems: "center", gap: 12, justifyContent: "center", padding: 24 },
  chip: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
  },
  chipText: { color: world.ink, fontSize: 20, lineHeight: 24 },
  disabled: { opacity: 0.45 },
  error: { color: world.error, fontSize: 13, lineHeight: 20, marginTop: 6 },
  fill: { flex: 1 },
  header: { paddingBottom: 16, paddingHorizontal: 20, paddingTop: 8 },
  headingRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  joystick: { alignItems: "center", bottom: 28, left: 0, position: "absolute", right: 0 },
  logout: { justifyContent: "center", minHeight: 40, paddingLeft: 16 },
  onSea: { color: world.onForest, fontSize: 14, lineHeight: 22, textAlign: "center" },
  screen: { backgroundColor: world.paper, flex: 1 },
  smallText: { color: world.text, fontSize: 13, lineHeight: 20 },
  subtitle: { color: world.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  timeControl: { left: 12, position: "absolute", top: 12 },
  title: { color: world.ink, fontSize: 27, lineHeight: 34 },
  world: { backgroundColor: world.sea, flex: 1, overflow: "hidden" },
})
