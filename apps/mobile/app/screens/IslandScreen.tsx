import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ActivityIndicator, Pressable, StatusBar, StyleSheet, View } from "react-native"
import * as Linking from "expo-linking"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { useSharedValue } from "react-native-reanimated"
import { SafeAreaView } from "react-native-safe-area-context"

import { ActivityCard, FlagCard, LighthouseCard, PortCard } from "@/components/island/IslandCards"
import {
  assignActivityCells,
  cellKey,
  growthCells,
  islandShape,
  nearestGrowthCell,
  parseKey,
  type Cell,
} from "@/components/island/islandLayout"
import { cellFlags, HARBOUR, type Mode } from "@/components/island/islandMotion"
import {
  buildIslandGround,
  buildIslandScene,
  type IslandActivity,
} from "@/components/island/islandScene"
import { IslandSheet } from "@/components/island/IslandSheet"
import { Joystick } from "@/components/island/Joystick"
import {
  conflicts,
  needsPlacement,
  placeIslands,
  type Placement,
  type PlacementIsland,
} from "@/components/island/placement"
import { SeaCanvas } from "@/components/island/SeaCanvas"
import {
  islandAt,
  islandNear,
  islandRect,
  launchCell,
  seaDrawables,
  seaGrid,
  seaPoint,
  type SeaIsland,
} from "@/components/island/seaWorld"
import { nextSighting, strangerIsland, type Stranger } from "@/components/island/strangers"
import { useIslands } from "@/components/island/useIslands"
import { firstNamesLabel } from "@/components/pixel-world/avatars"
import { Text } from "@/components/Text"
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
  | { kind: "activity"; islandId: string; id: string }
  | { kind: "flag"; islandId: string }
  | undefined

type Entry = ReturnType<typeof useIslands>["islands"][number]

const ZOOMS = [1, 2, 3, 4, 5]
const DEFAULT_ZOOM: Record<Mode, number> = { walk: 3, sail: 2 }
/** How long the door takes to swing before the keeper steps in (or after they step out). */
const DOOR_MS = 280
/** Strangers' islands seen at once, how far ahead they appear, and when they're forgotten. */
const MAX_STRANGERS = 3
const SIGHTING_DISTANCE = 14
const FORGET_DISTANCE = 48

const cellsOf = (island: Pick<SeaIsland, "shape">) => [...island.shape.keys()].map(parseKey)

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
            onOpenActivity={(activityId) => navigation.navigate("ActivityDetail", { activityId })}
            onNewActivity={(islandId, cell) =>
              navigation.navigate("ActivityCreate", { connectionId: islandId, cell })
            }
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
  onOpenActivity,
  onNewActivity,
}: {
  islands: Entry[]
  startId: string
  userId: string
  header: (title: string, subtitle?: string, eyebrow?: string) => ReactNode
  onLanded: (islandId: string) => void
  onRenamed: () => void
  onOpenActivity: (activityId: string) => void
  onNewActivity: (islandId: string, cell: Cell) => void
}) {
  const ids = useMemo(() => islands.map((entry) => entry.island.id), [islands])
  const local = useLocalIslands(ids)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [mode, setMode] = useState<Mode>("walk")
  const [zoom, setZoom] = useState(DEFAULT_ZOOM.walk)
  const [inside, setInside] = useState<Inside>()
  const [doorOpenAt, setDoorOpenAt] = useState<string>()
  const [playerHidden, setPlayerHidden] = useState(false)
  const [hereId, setHereId] = useState(startId)
  const [newCell, setNewCell] = useState<{ islandId: string; cell: Cell }>()
  const [deepSea, setDeepSea] = useState(false)
  const [strangers, setStrangers] = useState<(Stranger & { offset: Cell })[]>([])
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms))

  // Activities from before islands had cells get one beside the lighthouse, once.
  useEffect(() => {
    for (const { island, activities } of islands) {
      const saved = local[island.id]?.activityCells ?? {}
      const added = assignActivityCells(
        activities.map((a) => a.id),
        saved,
      )
      if (Object.keys(added).length)
        updateLocalIsland(island.id, (current) => ({
          ...current,
          activityCells: { ...added, ...current.activityCells },
        }))
    }
  }, [islands, local])

  // Each island's shape and painted ground.
  const built = useMemo(
    () =>
      islands.map((entry) => {
        const cells = local[entry.island.id]?.activityCells ?? {}
        const placed: IslandActivity[] = entry.activities.flatMap((activity) => {
          const cell = cells[activity.id]
          return cell ? [{ ...activity, cell }] : []
        })
        const shape = islandShape(Object.fromEntries(placed.map((a) => [a.id, a.cell])))
        // Every member who joined through an invite raised the port one level.
        const portLevel = Math.max(1, entry.members.length)
        return { entry, placed, shape, portLevel, ground: buildIslandGround(shape, portLevel) }
      }),
    [islands, local],
  )
  const me = islands.find((e) => e.island.id === startId)?.avatars.find((a) => a.key === userId)
  const player = me ?? islands[0]!.avatars[0]!

  // Where each island sits: the saved layout, rerun only when islands came, went or grew.
  const placementInput: PlacementIsland[] = useMemo(
    () =>
      built.map(({ entry, shape, ground }) => ({
        id: entry.island.id,
        cells: cellsOf({ shape }),
        lighthouse: ground.lighthouse,
      })),
    [built],
  )
  const placement: Placement = useMemo(() => {
    const saved = loadPlacement(userId)
    return needsPlacement(placementInput, saved) ? placeIslands(placementInput, saved) : saved!
  }, [placementInput, userId])
  useEffect(() => {
    savePlacement(userId, placement)
  }, [placement, userId])

  const mine: SeaIsland[] = useMemo(
    () =>
      built.map(({ entry, placed, shape, portLevel, ground }) => ({
        id: entry.island.id,
        kind: "mine" as const,
        shape,
        offset: placement[entry.island.id]!,
        scene: buildIslandScene({
          ground,
          shape,
          portLevel,
          light: local[entry.island.id]?.light ?? true,
          doorOpen: doorOpenAt === entry.island.id,
          members: entry.avatars.filter((a) => a.key !== userId),
          activities: placed,
        }),
      })),
    [built, placement, local, doorOpenAt, userId],
  )
  const seen: SeaIsland[] = useMemo(
    () =>
      strangers.map((stranger) => {
        // A stranger's island shows its shape and buildings, never names or people.
        const activities = [...stranger.shape.entries()]
          .filter(([, kind]) => kind === "activity")
          .map(([key], index) => ({ id: `${stranger.id}-${index}`, name: "", cell: parseKey(key) }))
        return {
          id: stranger.id,
          kind: "stranger" as const,
          shape: stranger.shape,
          offset: stranger.offset,
          scene: buildIslandScene({
            ground: buildIslandGround(stranger.shape, stranger.portLevel),
            shape: stranger.shape,
            portLevel: stranger.portLevel,
            light: false,
            doorOpen: false,
            members: [],
            activities,
          }),
        }
      }),
    [strangers],
  )
  const sea = useMemo(() => [...mine, ...seen], [mine, seen])
  const drawables = useMemo(() => seaDrawables(sea), [sea])
  const grid = useMemo(() => seaGrid(sea), [sea])

  // Start in front of the lighthouse of the island you opened.
  const start = mine.find((island) => island.id === startId) ?? mine[0]!
  const position = useSharedValue({
    u: start.scene.lighthouse.c + start.offset.c + 0.5,
    v: start.scene.lighthouse.r + start.offset.r + 1.5,
  })
  const stick = useSharedValue({ x: 0, y: 0 })
  // When the layout moves your island, take the player along with it.
  const offsets = useRef(placement)
  useEffect(() => {
    const before = offsets.current[hereId]
    const after = placement[hereId]
    offsets.current = placement
    if (mode === "walk" && before && after && (before.c !== after.c || before.r !== after.r))
      position.value = {
        u: position.value.u + after.c - before.c,
        v: position.value.v + after.r - before.r,
      }
  }, [placement, hereId, mode, position])

  const here = mine.find((island) => island.id === hereId)
  const hereEntry = islands.find((entry) => entry.island.id === hereId)

  // Track where you are: which island you're on, the nearest sea cell to grow into, and
  // whether any of your islands is still in sight.
  const lastCell = useRef({ u: 0, v: 0 })
  const heading = useRef({ u: 1, v: 0 })
  const onCellChange = useCallback(
    (u: number, v: number) => {
      const du = u - lastCell.current.u
      const dv = v - lastCell.current.v
      if ((du || dv) && Math.abs(du) <= 1 && Math.abs(dv) <= 1) heading.current = { u: du, v: dv }
      lastCell.current = { u, v }
      const { u: pu, v: pv } = position.value
      if (mode === "walk") {
        const found = islandAt(mine, pu, pv)
        if (found && found.island.id !== hereId) setHereId(found.island.id)
        const island = found?.island ?? here
        if (island) {
          const cell = nearestGrowthCell(
            growthCells(island.shape),
            pu - island.offset.c,
            pv - island.offset.r,
          )
          setNewCell(cell && { islandId: island.id, cell })
        }
        setDeepSea(false)
        return
      }
      setNewCell(undefined)
      if (!size.width) return
      const centre = seaPoint(pu, pv)
      const halfW = size.width / zoom / 2
      const halfH = size.height / zoom / 2
      const visible = mine.some((island) => {
        const r = islandRect(island)
        return (
          r.x < centre.x + halfW &&
          r.x + r.width > centre.x - halfW &&
          r.y < centre.y + halfH &&
          r.y + r.height > centre.y - halfH
        )
      })
      setDeepSea(!visible)
    },
    [mode, mine, here, hereId, position, size, zoom],
  )
  useEffect(() => {
    onCellChange(Math.floor(position.value.u), Math.floor(position.value.v))
  }, [onCellChange, position])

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
      const { u, v } = position.value
      const length = Math.hypot(heading.current.u, heading.current.v) || 1
      const ahead = {
        c: Math.round(u + (heading.current.u / length) * SIGHTING_DISTANCE),
        r: Math.round(v + (heading.current.v / length) * SIGHTING_DISTANCE),
      }
      const stranger = strangerIsland(Math.floor(Math.random() * 2 ** 31))
      const lighthouse = [...stranger.shape.entries()].find(([, k]) => k === "lighthouse")![0]
      const lc = parseKey(lighthouse)
      const offset = { c: ahead.c - lc.c, r: ahead.r - lc.r }
      setStrangers((current) => {
        const kept = current.filter(
          (s) => Math.hypot(s.offset.c - u, s.offset.r - v) < FORGET_DISTANCE,
        )
        const all = [...mineRef.current, ...kept]
        const layout: Placement = Object.fromEntries(all.map((i) => [i.id, i.offset]))
        layout[stranger.id] = offset
        const islandsHere: PlacementIsland[] = [...all, stranger].map((i) => ({
          id: i.id,
          cells: cellsOf(i),
          lighthouse: { c: 0, r: 0 },
        }))
        // Never on top of the boat, and never crowding another island.
        const underBoat = stranger.shape.has(
          `${Math.floor(u) - offset.c},${Math.floor(v) - offset.r}`,
        )
        if (underBoat || conflicts(islandsHere, layout).has(stranger.id)) return kept
        return [...kept, { ...stranger, offset }].slice(-MAX_STRANGERS)
      })
    }
    sight()
    return () => clearTimeout(timer)
  }, [deepSea, mode, position])

  function release() {
    if (inside || playerHidden) return
    const { u, v } = position.value
    if (mode === "sail") {
      // Let go in any of your harbours to step ashore at its entrance.
      if (!(cellFlags(grid, u, v) & HARBOUR)) return
      const found = islandAt(mine, u, v)
      if (!found) return
      const island = found.island
      position.value = {
        u: island.scene.entrance.c + island.offset.c + 0.5,
        v: island.scene.entrance.r + island.offset.r + 0.5,
      }
      setMode("walk")
      setZoom(DEFAULT_ZOOM.walk)
      setHereId(island.id)
      onLanded(island.id)
      setInside({ kind: "port", islandId: island.id })
      return
    }
    const found = islandAt(mine, u, v)
    if (!found) return
    const { island, kind, cell } = found
    if (kind === "lighthouse") {
      setDoorOpenAt(island.id)
      later(() => {
        setPlayerHidden(true)
        setInside({ kind: "lighthouse", islandId: island.id })
      }, DOOR_MS)
    } else if (kind === "entrance") setInside({ kind: "port", islandId: island.id })
    else if (kind === "activity") {
      const entry = built.find((b) => b.entry.island.id === island.id)
      const activity = entry?.placed.find((a) => a.cell.c === cell.c && a.cell.r === cell.r)
      if (activity) setInside({ kind: "activity", islandId: island.id, id: activity.id })
    }
  }

  function leave() {
    if (inside?.kind === "lighthouse") {
      // Step out in front of the door, then it swings shut behind you.
      const island = mine.find((i) => i.id === inside.islandId)
      if (island)
        position.value = {
          u: island.scene.lighthouse.c + island.offset.c + 0.8,
          v: island.scene.lighthouse.r + island.offset.r + 0.8,
        }
      setPlayerHidden(false)
      later(() => setDoorOpenAt(undefined), DOOR_MS + 100)
    }
    setInside(undefined)
  }

  function explore(islandId: string) {
    const island = mine.find((i) => i.id === islandId)
    const launch = island && launchCell(island)
    if (!launch) return
    setInside(undefined)
    setNewCell(undefined)
    position.value = { u: launch.c + 0.5, v: launch.r + 0.5 }
    setMode("sail")
    setZoom(DEFAULT_ZOOM.sail)
  }

  function tapWorld(u: number, v: number) {
    if (mode !== "sail" || inside) return
    const island = islandNear(sea, u, v)
    if (island) setInside({ kind: "flag", islandId: island.id })
  }

  function sendFlag(islandId: string, flag: FlagKind, code?: string) {
    // Signals to your own islands land in their lighthouse log. A stranger's lighthouse is
    // out of reach until the API can deliver signals.
    if (mine.some((island) => island.id === islandId))
      addSignal(islandId, {
        from: { id: userId, name: player.name },
        flag,
        ...(code ? { inviteCode: code } : {}),
      })
  }

  const insideEntry = inside && islands.find((entry) => entry.island.id === inside.islandId)
  const insideBuilt = inside && built.find((b) => b.entry.island.id === inside.islandId)
  const activity =
    inside?.kind === "activity" ? insideBuilt?.placed.find((a) => a.id === inside.id) : undefined
  const zoomIndex = ZOOMS.indexOf(zoom)
  // A sea cell with the island behind it (north or west) is in front of the island's slab.
  const growing = newCell && mine.find((island) => island.id === newCell.islandId)
  const newCellInFront =
    !!growing &&
    (growing.shape.has(cellKey(newCell!.cell.c - 1, newCell!.cell.r)) ||
      growing.shape.has(cellKey(newCell!.cell.c, newCell!.cell.r - 1)))

  const title =
    mode === "sail" ? (deepSea ? "Deep sea" : "At sea") : (hereEntry?.island.name ?? "Island")
  const subtitle =
    mode === "sail"
      ? deepSea
        ? "Exploring new horizons"
        : "Let go in a harbour to step ashore. Tap an island to signal it."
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
          <SeaCanvas
            {...size}
            zoom={zoom}
            islands={sea}
            drawables={drawables}
            grid={grid}
            player={player}
            position={position}
            stick={stick}
            mode={mode}
            playerVisible={!playerHidden}
            raised={!!inside}
            deepSea={deepSea && mode === "sail"}
            onCellChange={onCellChange}
            newCell={
              !inside && newCell && mode === "walk"
                ? {
                    c: newCell.cell.c + (placement[newCell.islandId]?.c ?? 0),
                    r: newCell.cell.r + (placement[newCell.islandId]?.r ?? 0),
                  }
                : undefined
            }
            newCellInFront={newCellInFront}
            onNew={newCell ? () => onNewActivity(newCell.islandId, newCell.cell) : undefined}
            onTapWorld={mode === "sail" ? tapWorld : undefined}
            accessibilityLabel={
              mode === "sail"
                ? "Sailing. Use the joystick to row. Let go in a harbour to step ashore, or tap an island to raise a signal flag."
                : `${hereEntry?.island.name ?? "Your island"}. Use the joystick to walk; let go on the lighthouse, the port entrance or an activity to go in.`
            }
          />
        )}
        {deepSea && mode === "sail" && !inside && (
          <View style={styles.banner} pointerEvents="none" testID="deep-sea-banner">
            <Text text="DEEP SEA" style={styles.bannerEyebrow} />
            <Text text="Exploring new horizons" style={styles.bannerText} />
          </View>
        )}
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
            <Joystick stick={stick} onRelease={release} disabled={playerHidden} />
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
        {inside?.kind === "port" && insideEntry && insideBuilt && (
          <IslandSheet
            testID="port-card"
            eyebrow="PORT"
            title={`Level ${insideBuilt.portLevel} port`}
            onClose={leave}
          >
            <PortCard
              level={insideBuilt.portLevel}
              members={insideEntry.avatars}
              inviteLink={Linking.createURL(`join/${insideEntry.island.inviteCode}`)}
              onExplore={() => explore(inside.islandId)}
            />
          </IslandSheet>
        )}
        {activity && (
          <IslandSheet
            testID="activity-card"
            eyebrow="ACTIVITY"
            title={activity.name}
            onClose={leave}
          >
            <ActivityCard open={activity.open} onOpen={() => onOpenActivity(activity.id)} />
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
  title: { color: world.ink, fontSize: 27, lineHeight: 34 },
  world: { backgroundColor: world.sea, flex: 1, overflow: "hidden" },
})
