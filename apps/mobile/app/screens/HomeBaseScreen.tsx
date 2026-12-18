import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  Platform,
  PixelRatio,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
} from "react-native"
import { ApiError, rewardLevel, type ApiState, type HomebaseGarden } from "@beside/api-client"
import {
  islandTrailheads as ZONE_TRAILHEADS,
  type ExpansionZoneId,
  type MeadowPoint,
} from "@beside/api-client/garden"
import { traitsOf } from "@beside/rewards/traits"
import { useFocusEffect } from "@react-navigation/native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { AccountUpgradeSheet } from "@/components/AccountUpgradeSheet"
import { InviteQrSheet } from "@/components/InviteQrSheet"
import {
  defaultZoom,
  focusedIslandLayers,
  snapZoom,
  stepZoom,
  zoomStops,
} from "@/components/iso-world/archipelago"
import type { WorldPopupAction } from "@/components/iso-world/AvatarEditPopup"
import { BulletinBoardSheet } from "@/components/iso-world/BulletinBoardSheet"
import { FirstIslandTour } from "@/components/iso-world/FirstIslandTour"
import { HomeBaseInfoSheet } from "@/components/iso-world/HomeBaseInfoSheet"
import {
  homeFocus,
  nextSuggestion,
  plantableTiles,
  plantingTap,
  rewardKey,
} from "@/components/iso-world/homeWorld"
import {
  arrivalAnnouncement,
  IslandRosterBadge,
  IslandVersionBadge,
} from "@/components/iso-world/IslandArrival"
import { IslandDetailCard } from "@/components/iso-world/IslandDetailCard"
import type { FixtureKind } from "@/components/iso-world/islandFixturesArt"
import {
  IsoWorldCanvas,
  prewarmIsland,
  type FixturePopup,
  type FixtureTrigger,
} from "@/components/iso-world/IsoWorldCanvas"
import { lawnAccess, lawnWalk, meadowCell } from "@/components/iso-world/lawnWalk"
import { HARBOR_FOCUS } from "@/components/iso-world/passage"
import { plantArtStage, plantStageLabel } from "@/components/iso-world/plantGrowth"
import { meadowToIso, type ScreenPoint } from "@/components/iso-world/projection"
import {
  avatarDrawable,
  catalogue,
  fixtureBlockedCells,
  fixtureKey,
  homeAvatarY,
  isCottageFacade,
  ISLAND_FIXTURES,
  itemDrawables,
  opaqueAt,
  sortDrawables,
  ZONE_FOCUS,
  type HitTarget,
  type HomeGardenItem,
} from "@/components/iso-world/scene"
import { SeaPassage } from "@/components/iso-world/SeaPassage"
import { useArchipelagoTravel, type Passage } from "@/components/iso-world/useArchipelagoTravel"
import { useFirstTourGuide, type TourAction } from "@/components/iso-world/useFirstTourGuide"
import { useHomeArchipelago } from "@/components/iso-world/useHomeArchipelago"
import { useLawnWalk } from "@/components/iso-world/useLawnWalk"
import { useRewardCountdown } from "@/components/iso-world/useRewardCountdown"
import { hasGrowthArt, type TreeArtStage } from "@/components/iso-world/worldDetailArt"
import type { ZoneReveal } from "@/components/iso-world/ZoneLayer"
import { ZoneUnlockSheet } from "@/components/iso-world/ZoneUnlockSheet"
import { avatarThumbnailScale } from "@/components/pixel-world/detailedAvatars"
import { PlaceRewardPanel } from "@/components/pixel-world/PlaceRewardPanel"
import { PlantOakPanel } from "@/components/pixel-world/PlantOakPanel"
import { oakAt } from "@/components/pixel-world/starterOak"
import { RewardSprite } from "@/components/RewardSprite"
import { Text } from "@/components/Text"
import { useAuth } from "@/context/AuthContext"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { world, worldShape } from "@/theme/world"
import { appVersion } from "@/utils/appVersion"
import { firstName, namesLabel, rewardMemory } from "@/utils/rewardChoice"

type PlacementTarget =
  { kind: "oak" } | { kind: "reward"; rewardId: string; itemId: string; moving: boolean }
type ActiveSheet = "bulletin" | "lighthouse"
type PopupFixture = "mailbox" | "crate"

const friends = { x: homeFocus.u * 16, y: homeFocus.v * 16 }
const placedRewards = (garden?: HomebaseGarden) => garden?.rewards ?? []
const picnicFeet = ({ x, y }: MeadowPoint): MeadowPoint => ({ x, y: homeAvatarY(y) })

function placementMessage(rejection: string | null) {
  return rejection === "occupied"
    ? "That spot is occupied."
    : rejection === "locked-zone"
      ? "Clear the trail before planting there."
      : rejection
        ? "Choose a clear patch of lawn."
        : ""
}

function RewardBuildStatus({ deadline, visible }: { deadline?: number; visible: boolean }) {
  const seconds = useRewardCountdown(deadline, visible)
  return seconds > 0 ? <Text text={`Building · ${seconds}s`} style={styles.description} /> : null
}

/** A first planting's stage, stepped by the shared build countdown (idle once it is ready). */
function usePlantStage(item: HomeGardenItem | undefined, visible: boolean): TreeArtStage {
  const growing = item?.growthYoungAt !== undefined
  const seconds = useRewardCountdown(growing ? item.buildDeadline : undefined, visible)
  return item && growing && seconds > 0
    ? plantArtStage({ ...item, youngAt: item.growthYoungAt }, performance.now())
    : "mature"
}

export function HomeBaseScreen(props: AppStackScreenProps<"HomeBase">) {
  const { user } = useAuth()
  return <HomeArchipelagoScreen key={user?.id ?? "anonymous"} {...props} userId={user?.id} />
}

function HomeArchipelagoScreen({
  navigation,
  route,
  userId,
}: AppStackScreenProps<"HomeBase"> & { userId?: string }) {
  const [attempt, setAttempt] = useState(0)
  const [docking, setDocking] = useState(false)
  const [passageError, setPassageError] = useState("")
  const archipelago = useHomeArchipelago(userId, route.params?.connectionId, attempt)
  const { focusIsland, prepareIsland, focused } = archipelago
  const myAvatar = focused?.avatars.find((avatar) => avatar.key === userId)
  const onSwap = useCallback((id: string) => focusIsland(id), [focusIsland])
  const onArrive = useCallback(
    (id: string) => {
      navigation.setParams({ connectionId: id })
      setDocking(true)
    },
    [navigation],
  )
  useEffect(() => {
    if (!docking) return
    const id = setTimeout(() => setDocking(false), 900)
    return () => clearTimeout(id)
  }, [docking])
  const travel = useArchipelagoTravel({
    focusedId: focused?.homebase.id,
    avatar: myAvatar,
    prepare: prepareIsland,
    onSwap,
    onArrive,
    onError: (id) => {
      const name = archipelago.data?.bases.find((base) => base.id === id)?.name
      setPassageError(`We couldn’t reach ${name ?? "that island"}. Try again.`)
    },
  })
  const { passage } = travel
  // Paint the destination (its colours and zone overlays) while the boat rows out.
  const destination = passage?.phase === "departing" ? passage.toId : undefined
  useEffect(() => {
    if (!destination) return
    const layer = archipelago.islands.find((island) => island.homebase.id === destination)?.layer
    if (!layer) return
    const id = setTimeout(() => prewarmIsland(layer), 120)
    return () => clearTimeout(id)
  }, [destination, archipelago.islands])
  const ratio = PixelRatio.get()
  const [width, setWidth] = useState(0)
  return (
    <View style={styles.fill} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <HomeIslandScreen
        key={focused?.homebase.id ?? route.params?.connectionId ?? "loading"}
        navigation={navigation}
        route={route}
        userId={userId}
        archipelago={archipelago}
        passage={passage}
        glide={!!passage || docking}
        passageError={passageError}
        clearPassageError={() => setPassageError("")}
        sailTo={(id) => {
          setPassageError("")
          return travel.travel(id)
        }}
        retry={() => setAttempt((value) => value + 1)}
      />
      {passage && passage.phase !== "loading" && (
        <SeaPassage
          passage={passage}
          zoom={defaultZoom(width, ratio)}
          reducedMotion={travel.reducedMotion}
          onSwap={travel.swap}
          onArrive={travel.arrive}
          onSkip={travel.skip}
        />
      )}
    </View>
  )
}

function HomeIslandScreen({
  navigation,
  route,
  userId,
  archipelago,
  passage,
  glide,
  passageError,
  clearPassageError,
  sailTo: startPassage,
  retry,
}: AppStackScreenProps<"HomeBase"> & {
  userId?: string
  archipelago: ReturnType<typeof useHomeArchipelago>
  passage?: Passage
  glide: boolean
  passageError: string
  clearPassageError: () => void
  sailTo: (id: string) => boolean
  retry: () => void
}) {
  const insets = useSafeAreaInsets()
  const { user, logout } = useAuth()
  const [showInvite, setShowInvite] = useState(false)
  const [accountAction, setAccountAction] = useState<{ run?: () => void } | null>(null)
  const [boardDraft, setBoardDraft] = useState<string>()
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>()
  const [creatingHomebase, setCreatingHomebase] = useState(false)
  const [zoneSheet, setZoneSheet] = useState<ExpansionZoneId>()
  const [unlocking, setUnlocking] = useState(false)
  const [zoneError, setZoneError] = useState("")
  const [reveal, setReveal] = useState<ZoneReveal>()
  const [openFixture, setOpenFixture] = useState<PopupFixture>()
  const [walkTap, setWalkTap] = useState<ScreenPoint>()
  const dismissWalk = useCallback(() => setWalkTap(undefined), [])

  function openAccountUpgrade(run?: () => void) {
    dismissWalk()
    setOpenFixture(undefined)
    setActiveSheet(undefined)
    setCreatingHomebase(false)
    setZoneSheet(undefined)
    setAccountAction({ run })
  }

  useEffect(dismissWalk, [dismissWalk, user?.isGuest])

  function requireAccount(action: () => void) {
    if (user?.isGuest) openAccountUpgrade(action)
    else action()
  }

  const {
    data: shared,
    focused,
    islands,
    arrival,
    buildStatus,
    focusIsland,
    beginGardenUpdate,
    addHomebase,
    busy,
    refreshing,
    error,
    setError,
  } = archipelago
  const homebase = focused?.homebase
  const data = shared && { state: shared.state, garden: focused?.garden }
  const [loggingOut, setLoggingOut] = useState(false)
  const [selectedKey, setSelectedKey] = useState<string>()
  const [cameraReset, setCameraReset] = useState(0)
  const [zoom, setZoom] = useState<number>()
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [planting, setPlanting] = useState<{
    homebaseId: string
    target: PlacementTarget
    position?: MeadowPoint
    guided?: boolean
  }>()
  const [gardenError, setGardenError] = useState("")
  const [savingOak, setSavingOak] = useState(false)
  const [focus, setFocus] = useState<MeadowPoint>()
  const [screenFocused, setScreenFocused] = useState(false)
  const [appActive, setAppActive] = useState(
    () => AppState.currentState !== "inactive" && AppState.currentState !== "background",
  )
  const plantingLock = useRef(false)
  const viewSession = useRef<object | undefined>(undefined)
  // Follow reward links after this island’s garden has loaded.
  const params = useRef(route.params)
  params.current = route.params

  useFocusEffect(
    useCallback(() => {
      viewSession.current = {}
      setScreenFocused(true)
      setSavingOak(plantingLock.current)
      setPlanting(undefined)
      setWalkTap(undefined)
      setOpenFixture(undefined)
      setActiveSheet(undefined)
      setCreatingHomebase(false)
      setGardenError("")
      return () => {
        viewSession.current = undefined
        setScreenFocused(false)
      }
    }, []),
  )

  const members = focused?.members ?? []
  const boardAvailable = !!(
    homebase &&
    user &&
    !user.isGuest &&
    members.length === 1 &&
    members[0]?.id === user.id &&
    data?.garden?.oak &&
    data.garden.firstTour?.eligible === 1 &&
    !data.garden.firstTour.started &&
    data.garden.introMilestone === null
  )
  const editingBoard = !!(
    boardDraft &&
    boardAvailable &&
    boardDraft === homebase?.id &&
    activeSheet === "bulletin"
  )
  useEffect(() => {
    if (boardDraft && !editingBoard) setBoardDraft(undefined)
  }, [boardDraft, editingBoard])
  const avatars = focused?.avatars
  const arrivalAvatar = avatars?.find((avatar) => avatar.key === arrival?.id)
  useEffect(() => {
    if (arrival && Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(arrivalAnnouncement(arrival))
  }, [arrival])
  const expansions = useMemo(() => focused?.garden?.expansions ?? [], [focused?.garden])
  const unlockedZones = useMemo(
    () => expansions.filter(({ status }) => status === "unlocked").map(({ zoneId }) => zoneId),
    [expansions],
  )
  // Locked trailheads keep their barrier cell, so nobody walks into the rope.
  const barrierCells = useMemo(
    () =>
      expansions
        .filter(({ status }) => status !== "unlocked")
        .map(({ zoneId }) => {
          const trailhead = ZONE_TRAILHEADS[zoneId]
          return { col: Math.floor(trailhead.u), row: Math.floor(trailhead.v) }
        }),
    [expansions],
  )
  const worldItems = useMemo(() => focused?.items ?? [], [focused?.items])
  const scene = focused?.scene
  const myMember = members.find((member) => member.id === userId)
  const myAvatar = myMember && avatars?.find((avatar) => avatar.key === myMember.id)
  const lawn = useMemo(() => {
    if (!scene || !myAvatar || !avatars) return undefined
    return lawnAccess(
      scene.map,
      [...worldItems.map(meadowCell), ...fixtureBlockedCells, ...barrierCells],
      {
        seat: picnicFeet(myAvatar),
        members: avatars
          .filter((avatar) => avatar.key !== myAvatar.key)
          .map((avatar) => meadowCell(picnicFeet(avatar))),
      },
      unlockedZones,
    )
  }, [avatars, myAvatar, scene, worldItems, barrierCells, unlockedZones])
  const walkActive = screenFocused && appActive && !refreshing
  const { feet, walking, walk, stop } = useLawnWalk(lawn, walkActive)
  useLayoutEffect(dismissWalk, [dismissWalk, lawn])
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        stop()
        dismissWalk()
      }
      setAppActive(state === "active")
    })
    return () => subscription.remove()
  }, [dismissWalk, stop])

  // One organic island per canvas, with stops that zoom out far enough to see all of it.
  const stops = useMemo(() => zoomStops(PixelRatio.get(), true), [])
  const autoZoom = defaultZoom(size.width, PixelRatio.get())
  const currentZoom = passage ? autoZoom : snapZoom(zoom ?? autoZoom, stops)
  const changeZoom = (direction: 1 | -1) => setZoom(stepZoom(currentZoom, direction, stops))

  const baseLayers = useMemo(
    () =>
      islands.map(({ layer }) => {
        if (layer.key !== homebase?.id || !feet || !myAvatar) return layer
        const { u, v } = meadowToIso(feet.x, feet.y)
        const moved = avatarDrawable(layer.frame, layer.map, myAvatar, u, v)
        return {
          ...layer,
          drawables: sortDrawables(layer.drawables.map((d) => (d.key === moved.key ? moved : d))),
        }
      }),
    [islands, homebase?.id, feet, myAvatar],
  )

  const voyage = passage

  function sailTo(id: string) {
    if (walking || plantingLock.current || voyage || busy || id === homebase?.id) return
    setSelectedKey(undefined)
    setWalkTap(undefined)
    setOpenFixture(undefined)
    setActiveSheet(undefined)
    setCreatingHomebase(false)
    setZoneSheet(undefined)
    setPlanting(undefined)
    setGardenError("")
    setFocus(undefined)
    startPassage(id)
  }

  async function createHomebase(name: string) {
    const session = viewSession.current
    const created = await besideApi.createHomebase(name)
    await addHomebase(created)
    if (viewSession.current !== session) return
    setCreatingHomebase(false)
    setSelectedKey(undefined)
    setWalkTap(undefined)
    setOpenFixture(undefined)
    setActiveSheet(undefined)
    setZoneSheet(undefined)
    setPlanting(undefined)
    setGardenError("")
    setFocus(undefined)
    if (!startPassage(created.id)) {
      focusIsland(created.id)
      navigation.setParams({ connectionId: created.id })
    }
  }

  const selected = avatars?.find((avatar) => avatar.key === selectedKey)
  const selectedOwnAvatar = !!selected && selected.key === myMember?.id
  const selectedFriend = selectedOwnAvatar ? undefined : selected

  function editAvatar() {
    if (!homebase || !myMember) return
    setSelectedKey(undefined)
    setWalkTap(undefined)
    setOpenFixture(undefined)
    navigation.navigate("AvatarEditor", {
      connectionId: homebase.id,
      homebaseName: homebase.name,
      appearance: myMember.avatarAppearance,
    })
  }

  const oak = data?.garden?.oak
  const placements = useMemo(() => placedRewards(data?.garden), [data?.garden])
  const waiting = focused?.waitingRewards ?? []
  const canPlant = !!data?.garden && !oak && !busy && !voyage
  const hasCrate = canPlant || waiting.length > 0

  useEffect(() => {
    if (openFixture === "crate" && !hasCrate) setOpenFixture(undefined)
  }, [openFixture, hasCrate])

  const target = planting?.homebaseId === homebase?.id ? planting?.target : undefined
  const editing =
    !!target && !!data?.garden && !busy && !voyage && (target.kind === "reward" || canPlant)
  const movingId = editing && target?.kind === "reward" ? target.rewardId : undefined
  const placingId = editing && target?.kind === "reward" ? target.rewardId : undefined
  const placingLevel =
    placements.find((p) => p.rewardId === placingId)?.upgradeCount ??
    data?.state.rewards.find((r) => r.id === placingId)?.upgradeCount ??
    0
  const position = editing ? planting?.position : undefined
  // A teammate can finish planting while this preview is open. Close the
  // obsolete controls without reframing the camera or leaving a stale tap lock.
  const remoteOak = target?.kind === "oak" && !!oak && !savingOak
  const cameraPosition = remoteOak ? planting?.position : position
  useEffect(() => {
    if (!remoteOak) return
    setFocus(planting?.position)
    setPlanting(undefined)
    setGardenError(translate("islandLive:oakAlreadyPlanted"))
  }, [planting?.position, remoteOak])
  const occupied = useMemo(
    () => [
      ...(oak ? [oak] : []),
      ...placements.filter((p) => p.rewardId !== movingId),
      ...(feet ? [feet] : []),
    ],
    [oak, placements, movingId, feet],
  )
  const previewItemId = target?.kind === "reward" ? target.itemId : oakAt({ x: 0, y: 0 }).itemId
  const guideTiles = useMemo(
    () => (editing ? plantableTiles(occupied, unlockedZones, previewItemId) : []),
    [editing, occupied, unlockedZones, previewItemId],
  )
  const guide = guideTiles.map(({ col, row }) => ({ x: col * 16 + 8, y: row * 16 + 8 }))
  const movingItem = movingId
    ? worldItems.find((item) => item.key === rewardKey(movingId))
    : undefined
  const previewStage: TreeArtStage | undefined =
    target?.kind !== "reward"
      ? undefined
      : movingItem
        ? plantArtStage({ ...movingItem, youngAt: movingItem.growthYoungAt }, performance.now())
        : placingLevel > 0
          ? "mature"
          : "sprout"
  const placingItem = target?.kind === "reward" ? catalogue.get(target.itemId) : undefined

  const layers = useMemo(() => {
    const moving = movingId && rewardKey(movingId)
    const editedLayers = baseLayers.map((layer) =>
      layer.key === homebase?.id && moving
        ? {
            ...layer,
            drawables: layer.drawables.filter((d) => d.key !== moving && d.owner !== moving),
          }
        : layer,
    )
    const built = focused?.scene
    const point = position && meadowToIso(position.x, position.y)
    const facades =
      editedLayers.find((layer) => layer.key === homebase?.id)?.drawables.filter(isCottageFacade) ??
      []
    const preview =
      built && point
        ? itemDrawables(
            built.frame,
            built.map,
            "placement-preview",
            previewItemId,
            point.u,
            point.v,
            {
              opacity: 0.72,
              hit: undefined,
              upgradeCount: placingLevel,
              growthStage: previewStage,
            },
            facades,
          )
        : []
    // Only the focused island is drawn; during a passage its rower is out on the boat.
    return focusedIslandLayers(editedLayers, homebase?.id, userId, !!voyage, preview).filter(
      (layer) => layer.key === homebase?.id,
    )
  }, [
    baseLayers,
    homebase?.id,
    movingId,
    placingLevel,
    focused,
    position,
    previewItemId,
    previewStage,
    userId,
    voyage,
  ])

  const canInteractWorld =
    screenFocused &&
    !walking &&
    !busy &&
    !voyage &&
    !savingOak &&
    !planting &&
    !showInvite &&
    !accountAction &&
    !activeSheet &&
    !zoneSheet &&
    !reveal
  const canWalk = canInteractWorld && walkActive
  function findWalk(tap: ScreenPoint) {
    if (!canWalk || !lawn?.seat || !scene) return undefined
    if (scene.drawables.some((d) => !d.hit && opaqueAt(d, tap.x, tap.y))) return undefined
    return lawnWalk(lawn, scene.frame, feet ?? lawn.seat, tap)
  }
  const walkTarget = walkTap && findWalk(walkTap)
  useEffect(() => {
    if (walkTap && !walkTarget) dismissWalk()
  }, [dismissWalk, walkTap, walkTarget])

  function moveHere() {
    if (!walkTarget || plantingLock.current) return
    dismissWalk()
    tourGuide.explore()
    walk(walkTarget)
  }

  function rewardStory(state: ApiState, rewardId: string) {
    const { milestone, activity } = rewardMemory(state, rewardId)
    return milestone
      ? `Earned for “${milestone.name}”${activity ? ` · ${activity.name}` : ""}`
      : "Earned together"
  }

  const [checkedIn, setCheckedIn] = useState(false)
  useEffect(() => {
    if (!checkedIn) return
    const timeout = setTimeout(() => setCheckedIn(false), 3500)
    return () => clearTimeout(timeout)
  }, [checkedIn])

  async function playFirstTour(action: TourAction) {
    if (action === "build" && buildStatus !== "ready") return
    if (!homebase || !data?.garden) return
    if (action === "board") {
      if (boardAvailable) {
        setBoardDraft(homebase.id)
        activateFixture("bulletin")
      }
      return
    }
    if (action === "members" || action === "activities") {
      activateFixture(action === "members" ? "lighthouse" : "bulletin")
      return
    }
    if (action === "invite") {
      setShowInvite(true)
      return
    }
    if (action === "plant") {
      startPlanting(true)
      return
    }
    const id = homebase.id
    const g = data.garden
    if (action === "build") {
      if (g.firstTour?.rewardId) startPlacingReward(id, g.firstTour.rewardId, "cozy-cottage", g)
      return
    }
    const update = beginGardenUpdate(id)
    // Starting is idempotent. Use the committed roster, even if somebody else
    // started first, and never log a visit for a late or returning member.
    try {
      const current = action === "start" ? await besideApi.startFirstTour(id) : g
      const tour = current.firstTour
      if (!tour?.canVisit || !tour.milestoneId || !tour.rewardId) {
        update(current)
        return
      }
      await besideApi.agreeToReward(tour.rewardId)
      await besideApi.recordLog({
        milestoneId: tour.milestoneId,
        isSuccess: true,
        title: "Visited our island oak",
        durationMinutes: 0,
        origin: "manual",
        externalKey: "first-tour:" + tour.milestoneId,
      })
      update(await besideApi.homebaseGarden(id))
      setCheckedIn(true)
    } catch (error) {
      // A response may have been lost after the milestone or visit committed.
      const latest = await besideApi.homebaseGarden(id).catch(() => undefined)
      if (latest) update(latest)
      if (!latest?.firstTour?.started || latest.firstTour.canVisit) throw error
      setCheckedIn(true)
    }
  }

  function startPlanting(guided = false) {
    if (!homebase || !canPlant || editing || walking || plantingLock.current || voyage) return
    setSelectedKey(undefined)
    setWalkTap(undefined)
    setOpenFixture(undefined)
    setActiveSheet(undefined)
    setFocus(undefined)
    setGardenError("")
    const position = guided
      ? nextSuggestion(
          plantableTiles(occupied, unlockedZones, oakAt({ x: 0, y: 0 }).itemId).map(
            ({ col, row }) => ({
              x: col * 16 + 8,
              y: row * 16 + 8,
            }),
          ),
          friends,
        )
      : undefined
    setPlanting({ homebaseId: homebase.id, target: { kind: "oak" }, guided, position })
  }

  function startPlacingReward(
    homebaseId: string,
    rewardId: string,
    itemId: string,
    garden: HomebaseGarden,
    moving = false,
  ) {
    if (walking || plantingLock.current || voyage || busy || homebaseId !== homebase?.id) return
    const others = [
      ...(garden.oak ? [garden.oak] : []),
      ...placedRewards(garden).filter((p) => p.rewardId !== rewardId),
      ...(feet ? [feet] : []),
    ]
    setSelectedKey(undefined)
    setWalkTap(undefined)
    setOpenFixture(undefined)
    setActiveSheet(undefined)
    setGardenError("")
    setFocus(undefined)
    setCameraReset((value) => value + 1)
    setPlanting({
      homebaseId,
      target: { kind: "reward", rewardId, itemId, moving },
      position: nextSuggestion(
        plantableTiles(others, unlockedZones, itemId).map(({ col, row }) => ({
          x: col * 16 + 8,
          y: row * 16 + 8,
        })),
        friends,
      ),
    })
  }

  function openLinkedReward(homebaseId: string, state: ApiState, garden: HomebaseGarden) {
    const { rewardId, place } = params.current ?? {}
    if (!rewardId || (params.current?.connectionId && params.current.connectionId !== homebaseId))
      return
    const reward = state.rewards.find((r) => r.id === rewardId && r.homebaseId === homebaseId)
    if (!reward?.obtainedAt || consumedLink.current === rewardId) return
    consumedLink.current = rewardId
    navigation.setParams({ rewardId: undefined, place: undefined })
    const placed = placedRewards(garden).find((p) => p.rewardId === rewardId)
    if (place && !placed) {
      requireAccount(() => startPlacingReward(homebaseId, reward.id, reward.itemId, garden))
    } else if (placed) {
      setWalkTap(undefined)
      setOpenFixture(undefined)
      setActiveSheet(undefined)
      setSelectedKey(rewardKey(rewardId))
      setFocus(placed)
      setCameraReset((value) => value + 1)
    }
  }
  const consumedLink = useRef<string | undefined>(undefined)
  const linkedReward = useRef(openLinkedReward)
  linkedReward.current = openLinkedReward

  useEffect(() => {
    if (!route.params?.rewardId) consumedLink.current = undefined
  }, [route.params?.rewardId])

  useEffect(() => {
    if (!busy && !voyage && !walking && homebase && shared && focused?.garden)
      linkedReward.current(homebase.id, shared.state, focused.garden)
  }, [busy, voyage, walking, homebase, shared, focused?.garden])

  function openZone(zoneId: ExpansionZoneId) {
    if (walking || plantingLock.current || voyage || editing || !homebase) return
    const expansion = expansions.find((item) => item.zoneId === zoneId)
    setWalkTap(undefined)
    setSelectedKey(undefined)
    setOpenFixture(undefined)
    setActiveSheet(undefined)
    setZoneError("")
    if (!expansion || expansion.status === "unlocked") {
      // A discovered zone: just take a look.
      const { u, v } = ZONE_FOCUS[zoneId]
      setFocus({ x: u * 16, y: v * 16 })
      setCameraReset((value) => value + 1)
      return
    }
    setZoneSheet(zoneId)
  }

  async function clearTrail() {
    const zoneId = zoneSheet
    if (!zoneId || !homebase || unlocking || !viewSession.current) return
    const session = viewSession.current
    const homebaseId = homebase.id
    const update = beginGardenUpdate(homebaseId)
    setUnlocking(true)
    setZoneError("")
    try {
      const garden = await besideApi.unlockHomebaseExpansion(homebaseId, zoneId)
      if (!update(garden) || viewSession.current !== session) return
      setZoneSheet(undefined)
      setReveal({ zoneId, key: `${zoneId}-${Date.now()}` })
      const { u, v } = ZONE_FOCUS[zoneId]
      setFocus({ x: u * 16, y: v * 16 })
      setCameraReset((value) => value + 1)
    } catch (e) {
      if (viewSession.current !== session) return
      setZoneError(
        e instanceof ApiError && (e.status === 400 || e.status === 409)
          ? e.message
          : "We couldn’t clear the trail. Try again.",
      )
      update(undefined)
      try {
        const garden = await besideApi.homebaseGarden(homebaseId)
        if (viewSession.current === session) beginGardenUpdate(homebaseId)(garden)
      } catch {
        // Keep the current zones if the refresh fails too.
      }
    } finally {
      setUnlocking(false)
    }
  }

  function activateFixture(kind: FixtureKind) {
    if (walking || plantingLock.current || voyage || editing || !homebase) return
    setWalkTap(undefined)
    setSelectedKey(undefined)
    if (kind === "bulletin" || kind === "mailbox" || (kind === "lighthouse" && user?.isGuest))
      tourGuide.explore()
    if (kind === "bulletin") {
      setOpenFixture(undefined)
      setActiveSheet("bulletin")
      return
    }
    if (kind === "lighthouse") {
      setOpenFixture(undefined)
      setCreatingHomebase(false)
      setActiveSheet("lighthouse")
      return
    }
    setActiveSheet(undefined)
    setOpenFixture((current) => (current === kind ? undefined : kind))
  }

  function tapWorld({
    islandKey,
    hit,
    x,
    y,
  }: {
    islandKey?: string
    hit?: HitTarget
    x: number
    y: number
  }) {
    if (walking || plantingLock.current || voyage || reveal) return
    if (!editing || !homebase || !target) {
      if (hit?.type === "fixture") {
        activateFixture(hit.id)
        return
      }
      if (hit?.type === "zone") {
        openZone(hit.id)
        return
      }
      setOpenFixture(undefined)
      const tap = { x, y }
      const onMeadow = !hit && (!islandKey || islandKey === homebase?.id || islandKey === "single")
      setWalkTap(onMeadow && findWalk(tap) ? tap : undefined)
      setSelectedKey(
        hit?.type === "avatar" && selectedOwnAvatar && hit.id === selectedKey ? undefined : hit?.id,
      )
      return
    }
    if (hit?.type === "zone") {
      setGardenError(placementMessage("locked-zone"))
      return
    }
    const { point, rejection } = plantingTap(
      scene!.frame,
      x,
      y,
      occupied,
      unlockedZones,
      previewItemId,
    )
    setPlanting({
      ...planting,
      homebaseId: homebase.id,
      target,
      position: rejection ? undefined : point,
    })
    setGardenError(placementMessage(rejection))
  }

  function suggestSpot() {
    if (!homebase || !editing || !target || plantingLock.current) return
    const next = nextSuggestion(guide, friends, position)
    if (!next) return
    setCameraReset((value) => value + 1)
    setPlanting({ ...planting, homebaseId: homebase.id, target, position: next })
    setGardenError("")
  }

  async function placeReward() {
    if (
      !editing ||
      !position ||
      !homebase ||
      target?.kind !== "reward" ||
      plantingLock.current ||
      !viewSession.current
    )
      return
    const session = viewSession.current
    const update = beginGardenUpdate(homebase.id)
    plantingLock.current = true
    setSavingOak(true)
    setGardenError("")
    try {
      const garden = await besideApi.placeReward(
        homebase.id,
        target.rewardId,
        target.moving ? position : { ...position, onlyIfUnplaced: true },
      )
      if (!update(garden) || viewSession.current !== session) return
      const key = rewardKey(target.rewardId)
      setPlanting(undefined)
      setSelectedKey(key)
      setFocus(garden.rewards.find((r) => r.rewardId === target.rewardId))
      setCameraReset((value) => value + 1)
    } catch (e) {
      if (viewSession.current !== session) return
      setGardenError(
        e instanceof ApiError && (e.status === 400 || e.status === 409)
          ? e.message
          : "We couldn’t place it. Try again.",
      )
      if (e instanceof ApiError && e.status === 400) {
        setPlanting((current) => current && { ...current, position: undefined })
        try {
          const garden = await besideApi.homebaseGarden(homebase.id)
          if (!update(garden) || viewSession.current !== session) return
        } catch {
          if (viewSession.current !== session) return
          setGardenError("We couldn’t refresh free spots. Cancel and try again.")
        }
      }
    } finally {
      setSavingOak(false)
      plantingLock.current = false
    }
  }

  useEffect(() => {
    if (selectedKey?.startsWith("reward-") && !worldItems.some((i) => i.key === selectedKey))
      setSelectedKey(undefined)
  }, [selectedKey, worldItems])

  const selectedPlacement = placements.find((p) => rewardKey(p.rewardId) === selectedKey)
  const selectedItem = selected ? undefined : worldItems.find((item) => item.key === selectedKey)
  const selectedArt = selectedItem && catalogue.get(selectedItem.itemId)
  const memory =
    selectedPlacement && data ? rewardMemory(data.state, selectedPlacement.rewardId) : undefined
  const selectedReward =
    selectedPlacement && data?.state.rewards.find((r) => r.id === selectedPlacement.rewardId)
  const selectedUpgradeCount = selectedPlacement?.upgradeCount ?? selectedReward?.upgradeCount ?? 0
  const showConstruction = screenFocused && appActive
  const selectedStage = usePlantStage(selectedItem, showConstruction)
  const growthLabel = selectedItem && selectedArt && hasGrowthArt(selectedItem.itemId) && (
    <Text
      testID="homebase-plant-stage"
      text={plantStageLabel(selectedStage, traitsOf(selectedArt.id).sway === "flower")}
      style={styles.description}
    />
  )
  const earnedBy =
    selectedReward && data
      ? selectedReward.requiredUserIds
          .map((id) => data.state.users.find((u) => u.id === id)?.name)
          .filter((name): name is string => !!name)
          .map(firstName)
      : []
  const nextUp = waiting[0]
  const nextUpItem = nextUp && catalogue.get(nextUp.itemId)
  const homeActivityCount =
    data && homebase
      ? data.state.activities.filter((activity) => activity.connectionId === homebase.id).length
      : 0

  async function plantOak() {
    if (
      !editing ||
      !position ||
      !homebase ||
      target?.kind !== "oak" ||
      plantingLock.current ||
      !viewSession.current
    )
      return
    const session = viewSession.current
    const update = beginGardenUpdate(homebase.id)
    plantingLock.current = true
    setSavingOak(true)
    setGardenError("")
    try {
      const garden = await besideApi.plantStarterOak(homebase.id, position)
      if (!update(garden) || viewSession.current !== session) return
      setPlanting(undefined)
      if (!planting?.guided) setSelectedKey("starter-oak")
      setFocus(position)
      setCameraReset((value) => value + 1)
    } catch (e) {
      if (viewSession.current !== session) return
      if (e instanceof ApiError && e.status === 409) {
        setPlanting(undefined)
        setGardenError("Someone already planted the shared oak.")
        update(undefined)
        try {
          const garden = await besideApi.homebaseGarden(homebase.id)
          if (!update(garden) || viewSession.current !== session) return
        } catch (refreshError) {
          if (viewSession.current !== session) return
          if (refreshError instanceof ApiError && refreshError.status === 404) {
            update(undefined)
            setError("This home base is no longer available. Please try again.")
          } else {
            setError("We couldn’t load garden decorations. Please try again.")
          }
        }
      } else {
        setGardenError("We couldn’t plant the oak. Try again.")
      }
    } finally {
      setSavingOak(false)
      plantingLock.current = false
    }
  }

  async function signOut() {
    setLoggingOut(true)
    try {
      await logout()
    } catch {
      setError("We couldn’t log you out. Please try again.")
    } finally {
      setLoggingOut(false)
    }
  }

  const avatarExtraActions: WorldPopupAction[] = [
    ...(user?.isGuest
      ? [
          {
            key: "save-account",
            label: "Save account",
            testID: "homebase-save-account",
            icon: "account" as const,
            onPress: () => {
              setSelectedKey(undefined)
              openAccountUpgrade()
            },
          },
        ]
      : []),
    {
      key: "logout",
      label: loggingOut ? "Logging out…" : "Log out",
      testID: "homebase-logout",
      icon: "logout",
      tone: "destructive",
      disabled: loggingOut,
      onPress: () => {
        setSelectedKey(undefined)
        void signOut()
      },
    },
  ]

  const fixtureTriggers: FixtureTrigger[] | undefined =
    homebase && canInteractWorld
      ? [
          {
            id: "lighthouse",
            label: `${homebase.name} lighthouse`,
            hint: "Opens home base details and islands",
            onPress: () => activateFixture("lighthouse"),
          },
          {
            id: "bulletin",
            label: "Bulletin board",
            hint: "Opens shared activities",
            onPress: () => activateFixture("bulletin"),
          },
          {
            id: "mailbox",
            label: "Mailbox",
            hint: "Shows friend invite options",
            onPress: () => activateFixture("mailbox"),
          },
          ...(hasCrate
            ? [
                {
                  id: "crate" as const,
                  label: nextUpItem ? `Delivery crate (${nextUpItem.name})` : "Oak sapling crate",
                  hint: "Shows planting and placement options",
                  onPress: () => activateFixture("crate"),
                },
              ]
            : []),
        ]
      : undefined

  let fixturePopup: FixturePopup | undefined
  if (homebase && canInteractWorld && openFixture === "mailbox") {
    const canInvite = user?.isGuest || !!homebase.inviteCode
    fixturePopup = {
      fixtureId: "mailbox",
      testID: "mailbox-popup",
      dismissLabel: "Close mailbox options",
      onDismiss: () => setOpenFixture(undefined),
      actions: [
        {
          key: "invite",
          label: "Invite friends",
          testID: "homebase-invite",
          icon: "mail",
          disabled: !canInvite,
          onPress: () => {
            setOpenFixture(undefined)
            requireAccount(() => {
              dismissWalk()
              setShowInvite(true)
            })
          },
        },
      ],
    }
  } else if (homebase && canInteractWorld && openFixture === "crate" && hasCrate) {
    const crateActions: WorldPopupAction[] = []
    if (nextUp && nextUpItem && data?.garden) {
      const { growth, sway } = traitsOf(nextUpItem.id)
      const isFlower = sway === "flower"
      const isPlant = growth
      crateActions.push({
        key: "place-reward",
        label: `${isPlant ? "Plant" : "Place"} ${nextUpItem.name}`,
        badge: waiting.length > 1 ? String(waiting.length) : undefined,
        testID: "homebase-place-reward",
        icon: isFlower ? "flower" : isPlant ? "sprout" : "gift",
        onPress: () =>
          requireAccount(
            () =>
              homebase &&
              data?.garden &&
              startPlacingReward(homebase.id, nextUp.id, nextUp.itemId, data.garden),
          ),
      })
    }
    if (canPlant) {
      crateActions.push({
        key: "plant-oak",
        label: "Plant a tree",
        testID: "start-planting-oak",
        icon: "sprout",
        onPress: () => requireAccount(startPlanting),
      })
    }
    if (crateActions.length) {
      fixturePopup = {
        fixtureId: "crate",
        testID: "crate-popup",
        dismissLabel: "Close crate options",
        onDismiss: () => setOpenFixture(undefined),
        actions: crateActions,
      }
    }
  }

  const showTour =
    canInteractWorld &&
    appActive &&
    !openFixture &&
    !selectedKey &&
    !walkTap &&
    !error &&
    !gardenError &&
    !passageError
  // A cold invitation already keys this screen by the destination before its garden loads.
  const tourGuide = useFirstTourGuide(
    homebase?.id ?? route.params?.connectionId,
    userId,
    data?.garden,
    {
      guest: !!user?.isGuest,
      canInvite: !!homebase?.inviteCode,
      canPin: boardAvailable,
      hasActivities: homeActivityCount > 0,
      hasGuest: members.length > 1,
    },
    showTour,
    playFirstTour,
  )

  const oakTour = data?.garden?.firstTour
  const oakAction = tourGuide.card?.action === "start" || tourGuide.card?.action === "visit"
  const canvasSelectedKey = editing
    ? undefined
    : activeSheet
      ? fixtureKey(activeSheet)
      : openFixture
        ? fixtureKey(openFixture)
        : selected
          ? `avatar-${selected.key}`
          : selectedKey

  return (
    <View testID="homebase-screen" style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <View
        testID="homebase-world"
        style={styles.world}
        onLayout={(event) => setSize(event.nativeEvent.layout)}
      >
        {homebase && size.width > 0 && size.height > 0 && (
          <>
            <IsoWorldCanvas
              {...size}
              map={layers[0]!.map}
              frame={layers[0]!.frame}
              drawables={layers[0]!.drawables}
              zones={layers[0]!.zones}
              palette={layers[0]!.palette}
              showConstruction={showConstruction}
              memberArrival={arrival}
              zoom={currentZoom}
              glide={glide}
              reveal={reveal}
              onRevealEnd={() => setReveal(undefined)}
              focus={
                passage
                  ? HARBOR_FOCUS
                  : cameraPosition
                    ? meadowToIso(cameraPosition.x, cameraPosition.y)
                    : focus && !editing
                      ? meadowToIso(focus.x, focus.y)
                      : homeFocus
              }
              sheetTarget={
                zoneSheet
                  ? { ...ZONE_FOCUS[zoneSheet], topRatio: 0.24 }
                  : activeSheet === "bulletin"
                    ? { ...ISLAND_FIXTURES.bulletin, topRatio: 0.37 }
                    : activeSheet === "lighthouse"
                      ? { ...ISLAND_FIXTURES.lighthouse, topRatio: 0.36 }
                      : undefined
              }
              resetCamera={cameraReset}
              selectedKey={canvasSelectedKey}
              editAvatarAction={
                myMember && canInteractWorld
                  ? {
                      memberId: myMember.id,
                      extraActions: avatarExtraActions,
                      onToggle: () => {
                        setWalkTap(undefined)
                        setOpenFixture(undefined)
                        setSelectedKey((key) => (key === myMember.id ? undefined : myMember.id))
                      },
                      onPress: editAvatar,
                    }
                  : undefined
              }
              fixtureTriggers={fixtureTriggers}
              fixturePopup={fixturePopup}
              walkAction={walkTarget ? { onPress: moveHere, onDismiss: dismissWalk } : undefined}
              vacantPicnicSeat={canWalk && feet && lawn?.seat ? meadowCell(lawn.seat) : undefined}
              guideTiles={editing ? guideTiles : undefined}
              previewTile={
                position
                  ? { col: (position.x - 8) / 16, row: (position.y - 8) / 16 }
                  : walkTarget?.cell
              }
              onTap={tapWorld}
              onPinch={changeZoom}
              detailedSea
              accessibilityLabel={`${homebase.name}, an island garden. ${members.length} members: ${members.map((member) => member.name).join(", ")}. ${islands.length > 1 ? "Tap the lighthouse to sail to another island. " : ""}${expansions.some(({ status }) => status !== "unlocked") ? "Tap a misty trail to see what it takes to clear it. " : ""}${editing ? `Tap a marked lawn tile to preview the ${placingItem?.name ?? "oak"}, or use Suggest spot.` : "Drag to explore, pinch to zoom. Tap the bulletin board for activities, lighthouse for home base details, mailbox to invite, dock crate to plant or place keepsakes, free lawn to move, your avatar for profile and account, or a friend or reward to learn about it."}`}
            />
            {!editing && !voyage && !showInvite && !activeSheet && !zoneSheet && !accountAction && (
              <>
                <IslandVersionBadge version={appVersion} top={Math.max(16, insets.top + 8)} />
                <IslandRosterBadge
                  count={members.length}
                  arrival={arrival}
                  top={Math.max(16, insets.top + 8)}
                  disabled={!canInteractWorld}
                  onPress={() => activateFixture("lighthouse")}
                />
              </>
            )}
            {((editing && !planting?.guided) || voyage) && (
              <View
                pointerEvents="none"
                style={[styles.statusPill, { top: Math.max(16, insets.top + 8) }]}
                testID={
                  editing
                    ? target?.kind === "reward"
                      ? "reward-placement-guide"
                      : "oak-placement-guide"
                    : undefined
                }
              >
                <View style={[styles.dot, editing && styles.guideDot]} />
                <Text
                  text={
                    editing
                      ? target?.kind === "reward"
                        ? "Marked spots are free lawn"
                        : "Marked spots are plantable"
                      : passage?.phase === "loading"
                        ? "Readying the boat…"
                        : "Sailing…"
                  }
                  style={styles.labelText}
                />
              </View>
            )}
          </>
        )}
        {!data && busy && (
          <View style={styles.loading}>
            <ActivityIndicator color={world.forest} />
            <Text text="Opening your island…" style={styles.body} />
          </View>
        )}
        {!busy && !homebase && !error && (
          <View style={styles.loading}>
            <Text text="You haven’t joined a home base yet." style={styles.body} />
          </View>
        )}
      </View>

      {showTour && tourGuide.open && homebase && data?.garden && (
        <FirstIslandTour
          key={homebase.id + ":" + userId}
          guide={tourGuide}
          buildStatus={buildStatus}
          bottom={Math.max(14, insets.bottom + 8)}
        />
      )}
      {showTour && checkedIn && !tourGuide.open && (
        <View
          pointerEvents="none"
          style={[styles.statusPill, { bottom: Math.max(14, insets.bottom + 8) }]}
        >
          <Text
            accessibilityLiveRegion="polite"
            tx="islandTour:checkedIn"
            style={styles.labelText}
          />
        </View>
      )}
      {!editing && (!!error || !!gardenError || !!passageError) && (
        <View style={[styles.floatingNotice, { top: Math.max(16, insets.top + 8) }]}>
          {!!gardenError && (
            <Text text={gardenError} accessibilityRole="alert" style={styles.error} />
          )}
          {!!passageError && (
            <View style={styles.noticeRow}>
              <Text
                text={passageError}
                accessibilityRole="alert"
                style={[styles.error, styles.flex]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss"
                onPress={clearPassageError}
                style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              >
                <Text text="OK" weight="medium" style={styles.smallText} />
              </Pressable>
            </View>
          )}
          {!!error && (
            <View style={styles.noticeRow}>
              <Text text={error} accessibilityRole="alert" style={[styles.error, styles.flex]} />
              <Pressable
                accessibilityRole="button"
                onPress={retry}
                style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              >
                <Text text="Try again" weight="medium" style={styles.smallText} />
              </Pressable>
            </View>
          )}
        </View>
      )}

      {!editing && !activeSheet && selectedPlacement && memory && selectedArt && (
        <IslandDetailCard
          testID="homebase-reward-memory"
          title={selectedArt.name}
          titleTestID="homebase-selected-reward"
          onClose={() => setSelectedKey(undefined)}
          thumbnail={
            <RewardSprite
              item={selectedArt}
              scale={1.4}
              detailed
              upgradeCount={selectedUpgradeCount}
              growthStage={selectedStage}
            />
          }
          action={
            data?.garden && homebase ? (
              <Pressable
                testID="homebase-move-reward"
                accessibilityRole="button"
                disabled={walking}
                style={({ pressed }) => [styles.moveButton, pressed && styles.pressed]}
                onPress={() =>
                  requireAccount(() =>
                    startPlacingReward(
                      homebase.id,
                      selectedPlacement.rewardId,
                      selectedPlacement.itemId,
                      data.garden!,
                      true,
                    ),
                  )
                }
              >
                <Text text="Move" weight="medium" style={styles.smallText} />
              </Pressable>
            ) : undefined
          }
        >
          <Text
            text={data ? rewardStory(data.state, selectedPlacement.rewardId) : ""}
            style={styles.description}
          />
          <Text
            text={`Level ${rewardLevel(selectedUpgradeCount)} · ${selectedUpgradeCount} ${selectedUpgradeCount === 1 ? "upgrade" : "upgrades"}`}
            style={styles.description}
            testID="homebase-reward-level"
          />
          {growthLabel}
          <RewardBuildStatus deadline={selectedItem?.buildDeadline} visible={showConstruction} />
          <Text
            text={[
              selectedReward?.obtainedAt &&
                new Date(selectedReward.obtainedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                }),
              earnedBy.length ? `with ${namesLabel(earnedBy)}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            style={styles.description}
          />
        </IslandDetailCard>
      )}

      {!editing && !activeSheet && !selectedPlacement && selectedItem && selectedArt && (
        <IslandDetailCard
          title={selectedArt.name}
          onClose={() => setSelectedKey(undefined)}
          thumbnail={
            <RewardSprite item={selectedArt} scale={1.4} detailed growthStage={selectedStage} />
          }
        >
          {selectedItem.key === "starter-oak" && oakAction && tourGuide.card ? (
            <Pressable
              testID="oak-open-visit"
              accessibilityRole="button"
              onPress={() => {
                setSelectedKey(undefined)
                tourGuide.resume()
              }}
              style={styles.visitLink}
            >
              <Text tx="islandTour:oakVisit" weight="semiBold" style={styles.smallText} />
            </Pressable>
          ) : (
            <Text
              text={
                selectedItem.key !== "starter-oak"
                  ? "Part of the meadow."
                  : oakTour?.started && !oakTour.awarded && oakTour.required
                    ? translate("islandTour:oakProgress", {
                        visits: oakTour.visits,
                        required: oakTour.required,
                      })
                    : "Your island’s starter oak."
              }
              style={styles.description}
            />
          )}
          {growthLabel}
        </IslandDetailCard>
      )}

      {!editing && !activeSheet && selectedFriend && (
        <IslandDetailCard
          title={selectedFriend.name}
          titleTestID="homebase-selected-member"
          onClose={() => setSelectedKey(undefined)}
          thumbnail={
            <RewardSprite
              item={{
                id: selectedFriend.key,
                name: selectedFriend.name,
                category: "Friends",
                artifact: selectedFriend.frames.idle,
              }}
              scale={avatarThumbnailScale(selectedFriend, 2.35)}
            />
          }
        >
          <Text
            text={homebase ? `Hanging out on ${homebase.name}.` : "Part of your home base."}
            style={styles.description}
          />
        </IslandDetailCard>
      )}

      {activeSheet === "bulletin" && homebase && data && (
        <BulletinBoardSheet
          waiting={waiting}
          connectionId={homebase.id}
          homebaseName={homebase.name}
          state={data.state}
          onSaveGuest={
            user?.isGuest ? () => openAccountUpgrade(() => activateFixture("bulletin")) : undefined
          }
          onPin={boardAvailable ? () => setBoardDraft(homebase.id) : undefined}
          milestone={!user?.isGuest ? data.garden?.introMilestone : undefined}
          draft={
            editingBoard
              ? {
                  cancel: () => {
                    setBoardDraft(undefined)
                    setActiveSheet(undefined)
                  },
                  save: async (name) => {
                    if (!boardAvailable || !viewSession.current)
                      throw new Error("Board unavailable")
                    const update = beginGardenUpdate(homebase.id)
                    const garden = await besideApi.createIntroMilestone(homebase.id, name)
                    update(garden)
                  },
                }
              : undefined
          }
          onClose={() => setActiveSheet(undefined)}
          onSelectActivity={(activityId) =>
            requireAccount(() => {
              setActiveSheet(undefined)
              navigation.navigate("ActivityDetail", { activityId })
            })
          }
          onCreateActivity={() =>
            requireAccount(() => {
              setActiveSheet(undefined)
              navigation.navigate("ActivityCreate", { connectionId: homebase.id })
            })
          }
        />
      )}

      {activeSheet === "lighthouse" && homebase && (
        <HomeBaseInfoSheet
          homebase={homebase}
          members={members}
          avatars={avatars ?? []}
          bases={islands.map((island) => island.homebase)}
          activityCount={homeActivityCount}
          placedCount={placements.length}
          onGuide={
            tourGuide.card && !tourGuide.open && !user?.isGuest
              ? () => {
                  setActiveSheet(undefined)
                  tourGuide.resume()
                }
              : undefined
          }
          onUpgrade={user?.isGuest ? () => openAccountUpgrade() : undefined}
          hasOak={!!oak}
          travelDisabled={!!voyage || walking || savingOak || busy}
          expansions={expansions}
          creating={creatingHomebase}
          onSelectZone={openZone}
          onTravel={sailTo}
          onStartCreate={() =>
            requireAccount(() => {
              setActiveSheet("lighthouse")
              setCreatingHomebase(true)
            })
          }
          onCancelCreate={() => setCreatingHomebase(false)}
          onCreateHomebase={createHomebase}
          onRecenter={() => {
            setFocus(undefined)
            setZoom(undefined)
            setCameraReset((value) => value + 1)
          }}
          onClose={() => {
            setCreatingHomebase(false)
            setActiveSheet(undefined)
          }}
        />
      )}

      {zoneSheet && homebase && (
        <ZoneUnlockSheet
          expansion={expansions.find((item) => item.zoneId === zoneSheet)!}
          palette={focused?.layer.palette}
          plantableSpots={zoneSpotCount(zoneSheet)}
          busy={unlocking}
          error={zoneError}
          onUnlock={() => requireAccount(() => void clearTrail())}
          onClose={() => {
            setZoneSheet(undefined)
            setZoneError("")
          }}
        />
      )}

      {showInvite && !user?.isGuest && homebase?.inviteCode && (
        <InviteQrSheet
          homebaseName={homebase.name}
          inviteCode={homebase.inviteCode}
          memberCount={members.length}
          arrival={arrival}
          arrivalAvatar={arrivalAvatar}
          onClose={() => setShowInvite(false)}
        />
      )}

      {accountAction && (
        <AccountUpgradeSheet
          onCancel={() => setAccountAction(null)}
          onSaved={() => {
            dismissWalk()
            setAccountAction(null)
            retry()
            accountAction.run?.()
          }}
        />
      )}

      {editing && target?.kind === "reward" && placingItem && data && (
        <PlaceRewardPanel
          item={placingItem}
          story={rewardStory(data.state, target.rewardId)}
          moving={target.moving}
          hasPreview={!!position}
          saving={savingOak}
          error={gardenError}
          onCancel={() => {
            setPlanting(undefined)
            setGardenError("")
          }}
          onPlace={() => void placeReward()}
          onSuggest={suggestSpot}
        />
      )}

      {editing && target?.kind === "oak" && (
        <PlantOakPanel
          guided={planting?.guided}
          hasPreview={!!position}
          saving={savingOak}
          error={gardenError}
          onCancel={() => {
            setPlanting(undefined)
            setGardenError("")
          }}
          onPlant={() => void plantOak()}
          onSuggest={suggestSpot}
        />
      )}
    </View>
  )
}

/** Plantable tile centres a zone adds once its trail is clear (on an empty island). */
const zoneSpots = new Map<ExpansionZoneId, number>()
function zoneSpotCount(zone: ExpansionZoneId) {
  let count = zoneSpots.get(zone)
  if (count === undefined) {
    count = plantableTiles([], [zone]).length - plantableTiles([], []).length
    zoneSpots.set(zone, count)
  }
  return count
}

const styles = StyleSheet.create({
  body: { color: world.text, fontSize: 14, lineHeight: 22 },
  description: { color: world.muted, fontSize: 12, lineHeight: 17 },
  dot: { backgroundColor: world.leaf, height: 5, width: 5 },
  error: { color: world.error, fontSize: 13, lineHeight: 19 },
  fill: { flex: 1 },
  flex: { flex: 1 },
  floatingNotice: {
    alignSelf: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.radius,
    borderWidth: 2,
    boxShadow: "0 4px 14px rgba(31, 52, 39, 0.2)",
    gap: 8,
    maxWidth: 440,
    paddingHorizontal: 14,
    paddingVertical: 10,
    position: "absolute",
    width: "90%",
    zIndex: 6,
  },
  guideDot: {
    backgroundColor: world.onForest,
    borderColor: world.forest,
    borderWidth: 1,
    height: 8,
    width: 8,
  },
  labelText: { color: world.text, fontSize: 11, lineHeight: 16 },
  loading: {
    alignItems: "center",
    backgroundColor: world.paper,
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24,
  },
  moveButton: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: 36,
    paddingHorizontal: 12,
  },
  noticeRow: { alignItems: "center", flexDirection: "row", gap: 10 },
  pressed: { opacity: 0.75 },
  retryButton: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: 36,
    paddingHorizontal: 12,
  },
  screen: { backgroundColor: world.sea, flex: 1 },
  smallText: { color: world.text, fontSize: 13, lineHeight: 18 },
  statusPill: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: 7,
    left: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    position: "absolute",
    zIndex: 5,
  },
  visitLink: { justifyContent: "center", minHeight: 44 },
  world: { backgroundColor: world.sea, flex: 1, overflow: "hidden" },
})
