import type { EffectCallback } from "react"
import { AppState, PixelRatio, StyleSheet, View, type AppStateStatus } from "react-native"
import { ApiError, type ApiHomebase, type ApiState, type HomebaseGarden } from "@beside/api-client"
import { checkMeadowPlacement } from "@beside/api-client/garden"
import { act, fireEvent, render, waitFor } from "@testing-library/react-native"
import "react-native-gesture-handler/jestSetup"
import { State } from "react-native-gesture-handler"
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils"
import { useReducedMotion } from "react-native-reanimated"
import { SafeAreaProvider } from "react-native-safe-area-context"

import { stepZoom, zoomStops } from "@/components/iso-world/archipelago"
import { flowerFamilyArt } from "@/components/iso-world/flowerFamilyArt"
import { plantableTiles, tileCentre } from "@/components/iso-world/homeWorld"
import type { FixtureKind } from "@/components/iso-world/islandFixturesArt"
import { IsoWorldCanvas } from "@/components/iso-world/IsoWorldCanvas"
import { isoToScreen, meadowToIso, type ScreenPoint } from "@/components/iso-world/projection"
import { fixtureKey, hitTest, prewarmHomeIsland } from "@/components/iso-world/scene"
import * as homeArchipelago from "@/components/iso-world/useHomeArchipelago"
import { worldArtAssets } from "@/components/iso-world/worldArtAssets"
import { useAuth, type AuthContextType } from "@/context/AuthContext"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { ThemeProvider } from "@/theme/context"

import { HomeBaseScreen } from "./HomeBaseScreen"

jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  // Keep this screen focused, including rerunning changed focus callbacks.
  useFocusEffect: (effect: EffectCallback) => require("react").useEffect(effect, [effect]),
}))
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: {
    View: jest.requireActual("react-native").View,
    createAnimatedComponent: (component: unknown) => component,
  },
  useEvent: jest.fn(),
  runOnJS: (callback: unknown) => callback,
  useReducedMotion: jest.fn(() => true),
  useSharedValue: (value: unknown) => require("react").useState(() => ({ value }))[0],
  useDerivedValue: (read: () => unknown) => ({
    get value() {
      return read()
    },
  }),
  useAnimatedStyle: (build: () => unknown) => build(),
  withTiming: (value: number) => value,
  cancelAnimation: jest.fn(),
  Easing: { linear: (t: number) => t },
}))
jest.mock("@shopify/react-native-skia", () => ({
  Canvas: jest.requireActual("react-native").View,
  Group: () => null,
  Image: () => null,
  ImageShader: () => null,
  Path: () => null,
  Rect: () => null,
  useImage: () => null,
}))
jest.mock("@/components/iso-world/skia", () => ({
  artImage: () => null,
  bitmapImage: () => null,
  sampling: {},
}))
jest.mock("@/components/iso-world/IsoWorldCanvas", () => ({
  IsoWorldCanvas: jest.fn(),
  prewarmIsland: jest.fn(),
}))
jest.mock("@/components/BesideMark", () => ({ PixelArtSprite: () => null }))
jest.mock("@/components/RewardSprite", () => ({ RewardSprite: () => null }))
jest.mock("@/components/Screen", () => ({ Screen: jest.requireActual("react-native").View }))
jest.mock("@/context/AuthContext", () => ({ useAuth: jest.fn() }))
jest.mock("@/utils/storage", () => ({ loadString: () => null, saveString: jest.fn() }))
jest.mock("@/services/api/beside", () => ({
  besideApi: {
    homebases: jest.fn(),
    state: jest.fn(),
    homebaseGarden: jest.fn(),
    watchHomebase: jest.fn(),
    plantStarterOak: jest.fn(),
    completeIntroWalk: jest.fn(),
    createIntroMilestone: jest.fn(),
    placeReward: jest.fn(),
    unlockHomebaseExpansion: jest.fn(),
    schedules: jest.fn(),
  },
}))

const base: ApiHomebase = {
  id: "garden",
  name: "Our garden",
  memberIds: ["alice", "bob"],
  inviteCode: "unused",
}
const state: ApiState = {
  version: 3,
  users: [
    { id: "alice", name: "Alice Green", color: "moss" },
    { id: "bob", name: "Bob Brown", color: "blue" },
  ],
  connections: [{ id: base.id, name: base.name }],
  memberships: base.memberIds.map((userId) => ({
    id: `member-${userId}`,
    connectionId: base.id,
    userId,
  })),
  subjectTemplates: [],
  activityTemplates: [],
  subjects: [],
  activities: [],
  activitySubjects: [],
  participations: [],
  logs: [],
  logShares: [],
  contributions: [],
  events: [],
  deliveries: [],
  rewardItems: [],
  milestones: [],
  rewards: [],
}
const gardenLayout = { layoutId: "meadow-v1" as const, expansions: [] }
const plantedGarden = {
  ...gardenLayout,
  oak: { x: 104, y: 104, itemId: "oak-tree" as const },
  rewards: [],
}
const roster = "Our garden, an island garden. 2 members: Alice Green, Bob Brown."

// The shared island raster is built once per file, outside any render or waitFor.
beforeAll(prewarmHomeIsland)

beforeEach(() => {
  jest.clearAllMocks()
  jest
    .mocked(IsoWorldCanvas)
    .mockImplementation(({ accessibilityLabel }) => (
      <View testID="world-canvas" accessibilityLabel={accessibilityLabel} />
    ))
  jest.mocked(useAuth).mockReturnValue({
    user: {
      id: "alice",
      name: "Alice Green",
      isGuest: false,
      email: "alice@example.test",
      color: "moss",
    },
    logout: jest.fn(),
  } as unknown as AuthContextType)
  jest.mocked(useReducedMotion).mockReturnValue(true)
  jest.mocked(besideApi.homebases).mockResolvedValue([base])
  jest.mocked(besideApi.watchHomebase).mockRejectedValue(new ApiError(404, "Not available"))
  jest.mocked(besideApi.state).mockResolvedValue(state)
  jest
    .mocked(besideApi.homebaseGarden)
    .mockReset()
    .mockResolvedValue({ ...gardenLayout, oak: null, rewards: [] })
  jest.mocked(besideApi.plantStarterOak).mockReset().mockResolvedValue(plantedGarden)
  jest.mocked(besideApi.placeReward).mockReset()
  jest.mocked(besideApi.schedules).mockReset().mockResolvedValue([])
})

function openScreen(width = 390, linked?: { rewardId: string; place?: boolean }) {
  const navigation = { navigate: jest.fn(), setParams: jest.fn() }
  const props = {
    navigation,
    route: { key: "homebase", name: "HomeBase", params: { connectionId: base.id, ...linked } },
  } as unknown as AppStackScreenProps<"HomeBase">
  const view = (connectionId = base.id, link = linked) => (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <ThemeProvider>
        <HomeBaseScreen {...props} route={{ ...props.route, params: { connectionId, ...link } }} />
      </ThemeProvider>
    </SafeAreaProvider>
  )
  const screen = render(view())
  fireEvent(screen.getByTestId("homebase-world"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width, height: 844 } },
  })
  return Object.assign(screen, {
    navigation,
    switchRoute: (connectionId: string, link?: { rewardId: string; place?: boolean }) => {
      screen.rerender(view(connectionId, link))
      fireEvent(screen.getByTestId("homebase-world"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width, height: 844 } },
      })
    },
    layoutWorld: () =>
      fireEvent(screen.getByTestId("homebase-world"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width, height: 844 } },
      }),
  })
}

const canvasProps = () => jest.mocked(IsoWorldCanvas).mock.calls.at(-1)![0]
const focusedDrawables = () => {
  const props = canvasProps()
  if (props.islands) return props.islands.find((i) => i.key === props.focusIslandKey)!.drawables
  return props.drawables!
}
const avatarDrawable = (id: string) => focusedDrawables().find((d) => d.key === `avatar-${id}`)!
const focusedName = () => canvasProps().accessibilityLabel!.split(",")[0]

/** Sail from the lighthouse sheet: the destination loads first, then the passage starts. */
async function sailFromLighthouse(screen: ReturnType<typeof openScreen>, name: string) {
  tapFixture("lighthouse")
  fireEvent.press(screen.getByRole("button", { name: `Sail to ${name}` }))
  await waitFor(() => expect(screen.getByTestId("sea-passage")).toBeTruthy())
}

/** Tap through the passage to the docked destination. */
function skipPassage(screen: ReturnType<typeof openScreen>) {
  fireEvent.press(screen.getByTestId("sea-passage-skip"))
  expect(screen.queryByTestId("sea-passage")).toBeNull()
  screen.layoutWorld()
}

async function waitForWorld() {
  // The first organic island may build its raster before the first canvas mounts.
  await waitFor(() => expect(IsoWorldCanvas).toHaveBeenCalled(), { timeout: 10000 })
}

function tapTile(col: number, row: number) {
  const { frame, islands, focusIslandKey, onTap } = canvasProps()
  const island = islands?.find(({ key }) => key === focusIslandKey)
  const point = isoToScreen(island?.frame ?? frame!, col + 0.5, row + 0.5)
  act(() => onTap!({ ...point, islandKey: island?.key ?? "single" }))
  return point
}

function tapFixture(id: FixtureKind) {
  const { islands, focusIslandKey, onTap } = canvasProps()
  act(() =>
    onTap!({
      x: 0,
      y: 0,
      islandKey: islands ? focusIslandKey : "single",
      hit: { type: "fixture", id },
    }),
  )
}

function runFixtureAction(fixtureId: "mailbox" | "crate", testID: string) {
  tapFixture(fixtureId)
  const popup = canvasProps().fixturePopup
  expect(popup?.fixtureId).toBe(fixtureId)
  const action = popup?.actions.find((item) => item.testID === testID)
  expect(action).toBeDefined()
  act(() => action!.onPress())
}

function runAvatarExtraAction(testID: string) {
  const action = canvasProps().editAvatarAction?.extraActions?.find(
    (item) => item.testID === testID,
  )
  expect(action).toBeDefined()
  act(() => action!.onPress())
}

function useRealCanvasInTest() {
  const { IsoWorldCanvas: Canvas } = jest.requireActual<
    typeof import("@/components/iso-world/IsoWorldCanvas")
  >("@/components/iso-world/IsoWorldCanvas")
  jest.mocked(IsoWorldCanvas).mockImplementation((props) => <Canvas {...props} />)
}

function mockPicnicRoster(size: number, seatIndex: number) {
  const users = Array.from({ length: size }, (_, index) => ({
    id: index === seatIndex ? "alice" : `guest-${index}`,
    name: `Member ${index + 1}`,
    color: "moss" as const,
  }))
  jest
    .mocked(besideApi.homebases)
    .mockResolvedValue([{ ...base, memberIds: users.map((u) => u.id) }])
  jest.mocked(besideApi.state).mockResolvedValue({
    ...state,
    users,
    memberships: users.map(({ id }) => ({ id: `seat-${id}`, userId: id, connectionId: base.id })),
  })
}

it("renders a full-bleed island without static header, dock or zoom chrome and wires all landmarks", async () => {
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  const screen = openScreen()
  await waitForWorld()

  // Zero permanent menus, header slabs, or redundant camera chips.
  expect(screen.queryByTestId("homebase-zoom-in")).toBeNull()
  expect(screen.queryByTestId("homebase-zoom-out")).toBeNull()
  expect(screen.queryByTestId("homebase-recenter")).toBeNull()
  expect(screen.queryByTestId("homebase-name")).toBeNull()
  expect(screen.queryByTestId("homebase-activities")).toBeNull()
  expect(screen.queryByTestId("homebase-create-activity")).toBeNull()
  expect(screen.queryByTestId("homebase-invite")).toBeNull()
  expect(screen.queryByTestId("start-planting-oak")).toBeNull()

  // All 4 landmarks are on the island.
  for (const kind of ["lighthouse", "bulletin", "mailbox", "crate"] as const) {
    expect(focusedDrawables().some((d) => d.key === fixtureKey(kind))).toBe(true)
  }

  // Tapping the Lighthouse opens the Home Base details sheet right over the island.
  tapFixture("lighthouse")
  expect(screen.getByTestId("homebase-info-sheet")).toBeTruthy()
  expect(screen.getByTestId("homebase-name")).toHaveTextContent("Our garden")
  expect(screen.getByTestId("homebase-member-count")).toHaveTextContent("2 members · 1 activity")
  fireEvent.press(screen.getByTestId("homebase-info-close"))
  expect(screen.queryByTestId("homebase-info-sheet")).toBeNull()

  // Tapping the Bulletin Board opens the immersed activities sheet right over the island.
  tapFixture("bulletin")
  expect(screen.getByTestId("bulletin-board-sheet")).toBeTruthy()
  expect(screen.getByText("Book club")).toBeTruthy()
  fireEvent.press(screen.getByTestId("bulletin-activity-read"))
  expect(screen.navigation.navigate).toHaveBeenCalledWith("ActivityDetail", { activityId: "read" })

  tapFixture("bulletin")
  fireEvent.press(screen.getByTestId("homebase-create-activity"))
  expect(screen.navigation.navigate).toHaveBeenCalledWith("ActivityCreate", {
    connectionId: base.id,
  })
})

it("previews a move, jumps with reduced motion, and relocates avatar hit and edit controls", async () => {
  useRealCanvasInTest()
  const screen = openScreen(900)
  await waitForWorld()
  screen.layoutWorld()
  const start = avatarDrawable("alice")
  const friend = avatarDrawable("bob")
  const triggerLeft = () =>
    StyleSheet.flatten(screen.getByTestId("avatar-edit-trigger").props.style).left
  const popupLeft = () =>
    StyleSheet.flatten(screen.getByTestId("avatar-edit-popup").props.style).left
  const startTrigger = triggerLeft()
  fireEvent(screen.getByRole("button", { name: "Your avatar" }), "accessibilityTap")
  const startPopup = popupLeft()

  const point = tapTile(5, 5)
  expect(canvasProps().previewTile).toEqual({ col: 5, row: 5 })
  const movePopupLeft = StyleSheet.flatten(screen.getByTestId("lawn-walk-popup").props.style).left
  expect(avatarDrawable("alice")).toBe(start)
  fireEvent.press(screen.getByRole("button", { name: translate("islandTour:cancelMove") }))
  expect(canvasProps().previewTile).toBeUndefined()
  tapTile(5, 5)
  fireEvent.press(screen.getByRole("button", { name: translate("islandTour:moveHere") }))
  expect(screen.queryByRole("button", { name: translate("islandTour:moveHere") })).toBeNull()
  expect(canvasProps().previewTile).toBeUndefined()
  expect(avatarDrawable("alice")).toMatchObject({ baseX: point.x, baseY: point.y, depth: 11 })
  expect(avatarDrawable("bob")).toBe(friend)

  const drawables = canvasProps().drawables!
  const oldHit = hitTest(drawables, start.baseX, start.baseY - 5, 0)
  expect(oldHit).not.toEqual({ type: "avatar", id: "alice" })
  const hit = hitTest(drawables, point.x, point.y - 5, 0)
  expect(hit).toEqual({ type: "avatar", id: "alice" })
  act(() => canvasProps().onTap!({ x: point.x, y: point.y - 5, hit }))
  expect(canvasProps().selectedKey).toBe("avatar-alice")
  expect(screen.getByRole("button", { name: "Your avatar", expanded: true })).toBeTruthy()
  const shift = (point.x - start.baseX) * canvasProps().zoom
  expect(triggerLeft()).toBe(startTrigger + shift)
  expect(popupLeft()).toBe(startPopup + shift)
  expect(popupLeft()).toBe(movePopupLeft)
  fireEvent.press(screen.getByRole("button", { name: "Edit avatar" }))
  expect(screen.navigation.navigate).toHaveBeenCalledWith("AvatarEditor", {
    connectionId: base.id,
    homebaseName: base.name,
    appearance: undefined,
  })

  tapTile(8, 8)
  fireEvent.press(screen.getByRole("button", { name: translate("islandTour:moveHere") }))
  expect(avatarDrawable("alice")).toBe(start)
})

it.each([
  { size: 7, seatIndex: 0, companionIndex: 1 },
  { size: 12, seatIndex: 4, companionIndex: 8 },
])(
  "returns to the vacated seat through the real canvas with $size picnic members",
  async ({ size, seatIndex, companionIndex }) => {
    useRealCanvasInTest()
    mockPicnicRoster(size, seatIndex)
    const screen = openScreen()
    await waitForWorld()
    screen.layoutWorld()
    const { frame, width, height, focus, zoom } = canvasProps()
    expect(zoom).toBe(2)
    const subject = avatarDrawable("alice")
    const companion = avatarDrawable(`guest-${companionIndex}`)
    const recenter = isoToScreen(frame!, focus.u, focus.v)
    const ratio = PixelRatio.get()
    const rounded = (value: number) => Math.round(value * ratio) / ratio
    const clamp = (value: number, viewport: number, extent: number) =>
      viewport >= extent * zoom
        ? (viewport - extent * zoom) / 2
        : Math.min(0, Math.max(viewport - extent * zoom, value))
    async function canvasTap(point: ScreenPoint) {
      const x = rounded(clamp(width / 2 - recenter.x * zoom, width, frame!.width)) + point.x * zoom
      const y =
        rounded(clamp(height / 2 - recenter.y * zoom, height, frame!.height)) + point.y * zoom
      await act(async () => {
        await Promise.resolve()
        fireGestureHandler(getByGestureTestId("iso-world-tap"), [{ state: State.END, x, y }])
      })
    }

    const destination = isoToScreen(frame!, 5.5, 5.5)
    await canvasTap(destination)
    fireEvent.press(screen.getByRole("button", { name: translate("islandTour:moveHere") }))
    expect(avatarDrawable("alice")).toMatchObject({ baseX: destination.x, baseY: destination.y })
    const { col, row } = canvasProps().vacantPicnicSeat!
    if (size === 12) expect(canvasProps().vacantPicnicSeat).toEqual({ col: 7, row: 9 })

    const drawables = canvasProps().drawables!
    const visibleFriend = { x: companion.baseX, y: companion.baseY - 5 }
    const visibleHit = hitTest(drawables, visibleFriend.x, visibleFriend.y)
    expect(visibleHit?.type).toBe("avatar")
    await canvasTap(visibleFriend)
    expect(canvasProps().selectedKey).toBe(`avatar-${visibleHit?.id}`)
    expect(screen.queryByRole("button", { name: translate("islandTour:moveHere") })).toBeNull()

    const offsets = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]
    const coveredByPadding = offsets
      .flatMap((u) => offsets.map((v) => isoToScreen(frame!, col + u, row + v)))
      .find(
        ({ x, y }) =>
          hitTest(drawables, x, y, 44 / zoom)?.type === "avatar" && !hitTest(drawables, x, y),
      )
    expect(coveredByPadding).toBeDefined()
    await canvasTap(coveredByPadding!)
    expect(canvasProps().selectedKey).toBeUndefined()
    expect(canvasProps().previewTile).toEqual({ col, row })
    fireEvent.press(screen.getByRole("button", { name: translate("islandTour:moveHere") }))
    expect(avatarDrawable("alice")).toBe(subject)
    expect(canvasProps().vacantPicnicSeat).toBeUndefined()
  },
)

it("lets guests walk locally without an account prompt or a garden write", async () => {
  const auth = jest.mocked(useAuth).getMockImplementation()!()
  jest
    .mocked(useAuth)
    .mockReturnValue({ ...auth, user: { ...auth.user!, email: null, isGuest: true } })
  const screen = openScreen()
  await waitForWorld()
  const point = tapTile(8, 5)
  expect(canvasProps().previewTile).toEqual({ col: 8, row: 5 })
  act(() => canvasProps().walkAction!.onPress())
  expect(avatarDrawable("alice")).toMatchObject({ baseX: point.x, baseY: point.y })
  expect(screen.queryByTestId("account-upgrade-sheet")).toBeNull()
  expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(1)
  expect(besideApi.completeIntroWalk).not.toHaveBeenCalled()
  expect(besideApi.placeReward).not.toHaveBeenCalled()
  expect(besideApi.plantStarterOak).not.toHaveBeenCalled()
})

it("ignores meadow cells occupied by a friend, scenery, fixtures, the starter oak or a reward", async () => {
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue({
    ...plantedGarden,
    rewards: [rewardPlacement(tileCentre(7, 5))],
  })
  openScreen()
  await waitForWorld()
  for (const [col, row] of [
    [9, 8], // Bob
    [3, 5], // Original meadow oak
    [6, 6], // Starter oak
    [7, 5], // Placed reward
    [9, 6], // Bulletin board
    [7, 11], // Mailbox
    [13, 13], // Lighthouse
  ] as const) {
    tapTile(8, 5)
    expect(canvasProps().walkAction).toBeDefined()
    tapTile(col, row)
    expect(canvasProps().walkAction).toBeUndefined()
    expect(canvasProps().previewTile).toBeUndefined()
  }
})

it("updates the avatar position and depth during a walk and ignores new movement taps", async () => {
  jest.mocked(useReducedMotion).mockReturnValue(false)
  openScreen()
  await waitForWorld()
  jest.useFakeTimers()
  try {
    const start = avatarDrawable("alice")
    const point = tapTile(8, 5)
    act(() => canvasProps().walkAction!.onPress())
    expect(avatarDrawable("alice")).toBe(start)
    expect(canvasProps().previewTile).toBeUndefined()
    act(() => jest.advanceTimersByTime(160))
    const midWalk = avatarDrawable("alice")
    expect(midWalk.depth).toBeLessThan(start.depth)
    expect(midWalk.depth).toBeGreaterThan(14)
    expect(midWalk.baseY).not.toBe(point.y)
    const depths = canvasProps().drawables!.map((d) => d.depth)
    expect(depths).toEqual([...depths].sort((a, b) => a - b))
    tapTile(8, 8)
    expect(canvasProps().walkAction).toBeUndefined()
    act(() => jest.advanceTimersByTime(2000))
    expect(avatarDrawable("alice")).toMatchObject({ baseX: point.x, baseY: point.y, depth: 14 })
    tapTile(8, 8)
    expect(canvasProps().previewTile).toEqual({ col: 8, row: 8 })
  } finally {
    jest.useRealTimers()
  }
})

it("animates through the crowded blanket and settles back on the exact home seat", async () => {
  mockPicnicRoster(16, 5)
  jest.mocked(useReducedMotion).mockReturnValue(false)
  const screen = openScreen()
  await waitForWorld()
  jest.useFakeTimers()
  try {
    const seat = avatarDrawable("alice")
    const destination = tapTile(8, 5)
    act(() => canvasProps().walkAction!.onPress())
    act(() => jest.advanceTimersByTime(160))
    expect(avatarDrawable("alice").baseY).not.toBe(seat.baseY)
    expect(canvasProps().editAvatarAction).toBeUndefined()
    act(() => jest.advanceTimersByTime(2000))
    expect(avatarDrawable("alice")).toMatchObject({ baseX: destination.x, baseY: destination.y })

    tapTile(8, 9)
    act(() => canvasProps().walkAction!.onPress())
    act(() => jest.advanceTimersByTime(2000))
    expect(avatarDrawable("alice")).toBe(seat)
  } finally {
    screen.unmount()
    jest.useRealTimers()
  }
})

it("clears a walk target on a hit and reserves the walked tile for oak and reward placement", async () => {
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  const screen = openScreen()
  await waitForWorld()
  tapTile(8, 5)
  act(() => canvasProps().onTap!({ x: 0, y: 0, hit: { type: "avatar", id: "bob" } }))
  expect(canvasProps().walkAction).toBeUndefined()
  expect(canvasProps().selectedKey).toBe("avatar-bob")
  expect(screen.getByTestId("homebase-selected-member")).toHaveTextContent("Bob Brown")
  tapTile(8, 5)
  act(() => canvasProps().walkAction!.onPress())
  const occupied = { col: 8, row: 5 }
  expect(plantableTiles()).toContainEqual(occupied)
  tapTile(8, 8)
  runFixtureAction("crate", "start-planting-oak")
  expect(canvasProps().walkAction).toBeUndefined()
  expect(canvasProps().guideTiles).not.toContainEqual(occupied)
  tapTile(occupied.col, occupied.row)
  expect(canvasProps().previewTile).toBeUndefined()
  expect(screen.getByText("That spot is occupied.")).toBeTruthy()
  fireEvent.press(screen.getByRole("button", { name: "Cancel" }))
  tapTile(8, 8)
  runFixtureAction("crate", "homebase-place-reward")
  expect(canvasProps().walkAction).toBeUndefined()
  expect(canvasProps().guideTiles).not.toContainEqual(occupied)
  expect(canvasProps().previewTile).not.toEqual(occupied)
})

it("opens the island QR sheet from the mailbox for a member", async () => {
  const screen = openScreen()
  await waitForWorld()
  tapTile(8, 5)
  expect(canvasProps().walkAction).toBeDefined()
  runFixtureAction("mailbox", "homebase-invite")
  expect(screen.getByLabelText("Island invite QR code")).toBeTruthy()
  expect(canvasProps().walkAction).toBeUndefined()
  expect(screen.getByText(`https://beside-mobile.vercel.app/join/${base.inviteCode}`)).toHaveProp(
    "selectable",
    true,
  )
  fireEvent.press(screen.getByText("Close"))
  expect(screen.queryByLabelText("Island invite QR code")).toBeNull()
  expect(canvasProps().previewTile).toBeUndefined()
})

it("clears the move preview when saving a guest account from the avatar menu", async () => {
  const auth = jest.mocked(useAuth).getMockImplementation()!()
  const upgradeGuestAccount = jest.fn(async () => {
    jest.mocked(useAuth).mockReturnValue(auth)
    return auth.user!
  })
  jest.mocked(useAuth).mockReturnValue({
    ...auth,
    user: { ...auth.user!, email: null, isGuest: true },
    upgradeGuestAccount,
  })
  const screen = openScreen()
  await waitForWorld()
  tapTile(8, 5)
  expect(canvasProps().walkAction).toBeDefined()
  runAvatarExtraAction("homebase-save-account")
  expect(canvasProps().walkAction).toBeUndefined()
  fireEvent.press(screen.getByTestId("upgrade-cancel"))
  expect(canvasProps().previewTile).toBeUndefined()

  tapTile(8, 5)
  expect(canvasProps().walkAction).toBeDefined()
  runAvatarExtraAction("homebase-save-account")
  fireEvent.changeText(screen.getByTestId("upgrade-email"), "alice@example.test")
  fireEvent.changeText(screen.getByTestId("upgrade-password"), "a-long-test-password")
  fireEvent.press(screen.getByTestId("upgrade-submit"))
  await waitFor(() => expect(screen.queryByTestId("account-upgrade-sheet")).toBeNull())
  await waitFor(() => expect(canvasProps().editAvatarAction).toBeDefined())
  expect(upgradeGuestAccount).toHaveBeenCalledTimes(1)
  expect(
    canvasProps().editAvatarAction?.extraActions?.some((a) => a.testID === "homebase-save-account"),
  ).toBe(false)
  expect(canvasProps().walkAction).toBeUndefined()
  expect(canvasProps().previewTile).toBeUndefined()
  tapTile(8, 5)
  expect(canvasProps().walkAction).toBeDefined()
})

it("prompts a guest to save their account when they invite from the mailbox", async () => {
  const auth = jest.mocked(useAuth).getMockImplementation()!()
  jest.mocked(useAuth).mockReturnValue({
    ...auth,
    user: { ...auth.user!, email: null, isGuest: true },
  })
  jest.mocked(besideApi.homebases).mockResolvedValue([{ ...base, inviteCode: null }])
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("mailbox", "homebase-invite")
  expect(screen.getByTestId("account-upgrade-sheet")).toBeTruthy()
  expect(screen.queryByLabelText("Island invite QR code")).toBeNull()
})

it("opens the editor and logout only from the caller's avatar, including as a guest", async () => {
  const auth = jest.mocked(useAuth).getMockImplementation()!()
  jest
    .mocked(useAuth)
    .mockReturnValue({ ...auth, user: { ...auth.user!, email: null, isGuest: true } })
  const screen = openScreen()
  await waitForWorld()
  expect(screen.navigation.navigate).not.toHaveBeenCalled()
  act(() => canvasProps().onTap!({ x: 0, y: 0, hit: { type: "avatar", id: "bob" } }))
  expect(canvasProps().selectedKey).toBe("avatar-bob")
  expect(canvasProps().editAvatarAction?.memberId).toBe("alice")
  act(() => canvasProps().onTap!({ x: 0, y: 0, hit: { type: "avatar", id: "alice" } }))
  expect(canvasProps().editAvatarAction?.memberId).toBe("alice")
  act(() => canvasProps().editAvatarAction?.onToggle())
  expect(canvasProps().selectedKey).toBeUndefined()
  act(() => canvasProps().editAvatarAction?.onToggle())
  expect(canvasProps().selectedKey).toBe("avatar-alice")
  act(() => canvasProps().editAvatarAction?.onPress())
  expect(screen.navigation.navigate).toHaveBeenCalledWith("AvatarEditor", {
    connectionId: base.id,
    homebaseName: base.name,
    appearance: undefined,
  })
  expect(screen.queryByTestId("account-upgrade-sheet")).toBeNull()
  runAvatarExtraAction("homebase-logout")
  expect(auth.logout).toHaveBeenCalledTimes(1)
})

it("keeps account actions reachable on landmarks and continues the requested action after saving", async () => {
  const auth = jest.mocked(useAuth).getMockImplementation()!()
  const upgradeGuestAccount = jest.fn(async () => {
    jest.mocked(useAuth).mockReturnValue(auth)
    return auth.user!
  })
  jest.mocked(useAuth).mockReturnValue({
    ...auth,
    user: { ...auth.user!, email: null, isGuest: true },
    upgradeGuestAccount,
  })
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  expect(screen.getByTestId("account-upgrade-sheet")).toBeTruthy()
  expect(screen.queryByTestId("plant-oak-panel")).toBeNull()
  expect(besideApi.plantStarterOak).not.toHaveBeenCalled()
  fireEvent.press(screen.getByTestId("upgrade-cancel"))

  tapFixture("bulletin")
  fireEvent.press(screen.getByTestId("homebase-create-activity"))
  expect(screen.navigation.navigate).not.toHaveBeenCalled()
  expect(screen.getByTestId("upgrade-name")).toHaveDisplayValue("Alice Green")
  fireEvent.changeText(screen.getByTestId("upgrade-name"), " Alice Grove ")
  fireEvent.changeText(screen.getByTestId("upgrade-email"), "alice@example.test")
  fireEvent.changeText(screen.getByTestId("upgrade-password"), "short")
  fireEvent.press(screen.getByTestId("upgrade-submit"))
  expect(screen.getByTestId("upgrade-error")).toHaveTextContent(
    "Use at least 12 characters for your password.",
  )
  expect(upgradeGuestAccount).not.toHaveBeenCalled()
  fireEvent.changeText(screen.getByTestId("upgrade-password"), "a-long-test-password")
  fireEvent.press(screen.getByTestId("upgrade-submit"))
  await waitFor(() => expect(screen.queryByTestId("account-upgrade-sheet")).toBeNull())
  expect(upgradeGuestAccount).toHaveBeenCalledWith({
    name: "Alice Grove",
    email: "alice@example.test",
    password: "a-long-test-password",
  })
  expect(screen.navigation.navigate).toHaveBeenCalledWith("ActivityCreate", {
    connectionId: base.id,
  })
  expect(besideApi.homebases).toHaveBeenCalledTimes(2)
})

it.each([390, 900])("preserves the roster and normal framing at width %i", async (width) => {
  const screen = openScreen(width)
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  expect(canvasProps().accessibilityLabel).toContain(roster)
  expect(canvasProps().accessibilityLabel).toContain("Suggest spot")
  expect(canvasProps().zoom).toBe(width >= 700 ? 3 : 2)
  fireEvent.press(screen.getByRole("button", { name: "Cancel" }))
  expect(canvasProps().accessibilityLabel).toContain(roster)
  expect(canvasProps().focus).toEqual({ u: 7.2, v: 7.9 })
})

it("keeps the losing member's 409 notice after refreshing the shared oak", async () => {
  jest
    .mocked(besideApi.homebaseGarden)
    .mockResolvedValueOnce({ ...gardenLayout, oak: null, rewards: [] })
    .mockResolvedValueOnce(plantedGarden)
  jest.mocked(besideApi.plantStarterOak).mockRejectedValue(new ApiError(409, "Already planted"))
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  fireEvent.press(screen.getByTestId("suggest-oak-spot"))
  fireEvent.press(screen.getByTestId("confirm-starter-oak"))
  await screen.findByText("Someone already planted the shared oak.")
  expect(screen.queryByTestId("plant-oak-panel")).toBeNull()
  expect(focusedDrawables().some((d) => d.key === fixtureKey("crate"))).toBe(false)
  expect(besideApi.homebases).toHaveBeenCalledTimes(1)
  expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(2)
})

it("focuses the camera on the confirmed oak and supports pinch zoom and lighthouse recenter", async () => {
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  fireEvent.press(screen.getByTestId("suggest-oak-spot"))
  const tile = canvasProps().previewTile!
  await act(async () => fireEvent.press(screen.getByTestId("confirm-starter-oak")))
  expect(canvasProps().focus).toEqual({ u: tile.col + 0.5, v: tile.row + 0.5 })
  expect(canvasProps().selectedKey).toBe("starter-oak")
  act(() => canvasProps().onPinch!(1))
  // Crisp stops: whole device pixels per art pixel, one step closer.
  expect(canvasProps().zoom).toBe(stepZoom(2, 1, zoomStops(PixelRatio.get(), true)))
  tapFixture("lighthouse")
  fireEvent.press(screen.getByTestId("homebase-recenter"))
  expect(canvasProps().focus).toEqual({ u: 7.2, v: 7.9 })
  expect(canvasProps().zoom).toBe(2)
})

it("offers retry and hides the oak crate if the refresh after a 409 fails", async () => {
  jest
    .mocked(besideApi.homebaseGarden)
    .mockResolvedValueOnce({ ...gardenLayout, oak: null, rewards: [] })
    .mockRejectedValueOnce(new Error("Offline"))
  jest.mocked(besideApi.plantStarterOak).mockRejectedValue(new ApiError(409, "Already planted"))
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  fireEvent.press(screen.getByTestId("suggest-oak-spot"))
  fireEvent.press(screen.getByTestId("confirm-starter-oak"))
  await screen.findByText("We couldn’t load garden decorations. Please try again.")
  expect(screen.getByText("Someone already planted the shared oak.")).toBeTruthy()
  expect(focusedDrawables().some((d) => d.key === fixtureKey("crate"))).toBe(false)
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue(plantedGarden)
  fireEvent.press(screen.getByText("Try again"))
  await waitFor(() => expect(focusedDrawables().some((d) => d.key === "starter-oak")).toBe(true))
})

it("clears a stale meadow and offers retry for a garden 404", async () => {
  jest
    .mocked(besideApi.homebaseGarden)
    .mockRejectedValueOnce(new ApiError(404, "Home base not found"))
  const screen = openScreen()
  await screen.findByText("This home base is no longer available. Please try again.")
  expect(screen.queryByTestId("world-canvas")).toBeNull()
  fireEvent.press(screen.getByText("Try again"))
  await waitForWorld()
  await waitFor(() => expect(screen.queryByText("Try again")).toBeNull())
})

it("waits for the garden so the first canvas already contains its saved oak", async () => {
  let resolveGarden!: (garden: typeof plantedGarden) => void
  const garden = new Promise<typeof plantedGarden>((resolve) => {
    resolveGarden = resolve
  })
  jest.mocked(besideApi.homebaseGarden).mockReturnValue(garden)
  const screen = openScreen(960)
  await waitFor(() => expect(besideApi.homebaseGarden).toHaveBeenCalledWith(base.id))
  expect(screen.getByText("Opening your island…")).toBeTruthy()
  expect(IsoWorldCanvas).not.toHaveBeenCalled()

  await act(async () => resolveGarden(plantedGarden))
  await waitForWorld()
  expect(jest.mocked(IsoWorldCanvas).mock.calls[0][0].drawables).toEqual(
    expect.arrayContaining([expect.objectContaining({ key: "starter-oak" })]),
  )
})

it("removes the dock crate once the starter oak is planted and reports it in the lighthouse sheet", async () => {
  const screen = openScreen(960)
  await waitForWorld()
  expect(focusedDrawables().some((d) => d.key === fixtureKey("crate"))).toBe(true)

  runFixtureAction("crate", "start-planting-oak")
  fireEvent.press(screen.getByTestId("suggest-oak-spot"))
  fireEvent.press(screen.getByTestId("confirm-starter-oak"))
  await waitFor(() => expect(besideApi.plantStarterOak).toHaveBeenCalled())

  expect(besideApi.plantStarterOak).toHaveBeenCalledWith(base.id, expect.any(Object))
  expect(focusedDrawables().some((d) => d.key === fixtureKey("crate"))).toBe(false)
  tapFixture("lighthouse")
  expect(screen.getByTestId("homebase-starter-oak")).toBeTruthy()
})

it("offers a retry if the initial garden request fails", async () => {
  jest
    .mocked(besideApi.homebaseGarden)
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(plantedGarden)
  const screen = openScreen()
  fireEvent.press(await screen.findByText("Try again"))
  await waitFor(() => expect(focusedDrawables().some((d) => d.key === "starter-oak")).toBe(true))
})

const earnedState: ApiState = {
  ...state,
  activities: [
    {
      id: "read",
      templateId: "read-book",
      creatorUserId: "alice",
      connectionId: base.id,
      name: "Book club",
      description: "",
      category: "reading",
      progressMode: "sum",
      unit: "pages",
      createdAt: "2026-11-01T00:00:00Z",
    },
  ],
  milestones: [
    {
      id: "finished",
      activityId: "read",
      parentId: "",
      kind: "achievement",
      name: "Finish Dune",
      quantity: 1,
      policy: "open",
      startAt: null,
      endAt: null,
      rewardId: "earned",
      upgradeRewardId: null,
      upgradeRequiredUserIds: [],
      upgradeCreditedAt: null,
      createdAt: "2026-11-01T00:00:00Z",
    },
  ],
  rewards: [
    {
      id: "earned",
      homebaseId: base.id,
      itemId: "sunflower",
      obtainedAt: "2026-11-18T12:00:00Z",
      requiredUserIds: ["alice", "bob"],
      upgradeCount: 4,
      buildReadyAt: null,
    },
  ],
}
const rewardPlacement = (position: { x: number; y: number }) => ({
  rewardId: "earned",
  itemId: "sunflower",
  ...position,
  placedByUserId: "alice",
  placedAt: "2026-11-19T12:00:00Z",
})

function mockAppState() {
  const listeners = new Set<(state: AppStateStatus) => void>()
  const subscribe = jest.mocked(AppState.addEventListener)
  const originalSubscribe = subscribe.getMockImplementation()!
  subscribe.mockImplementation((_event, listener) => {
    listeners.add(listener)
    return {
      remove: () => {
        listeners.delete(listener)
      },
    }
  })
  const changeAppState = (nextState: AppStateStatus) =>
    act(async () => {
      listeners.forEach((listener) => listener(nextState))
    })
  return { changeAppState, restore: () => subscribe.mockImplementation(originalSubscribe) }
}

it("dismisses a still-reachable preview when a garden update relocates the avatar", async () => {
  const useActualArchipelago = homeArchipelago.useHomeArchipelago
  let beginGardenUpdate: ReturnType<typeof useActualArchipelago>["beginGardenUpdate"]
  const spy = jest
    .spyOn(homeArchipelago, "useHomeArchipelago")
    .mockImplementation(function useObservedArchipelago(...args) {
      const archipelago = useActualArchipelago(...args)
      beginGardenUpdate = archipelago.beginGardenUpdate
      return archipelago
    })
  const screen = openScreen()
  try {
    await waitForWorld()
    const seat = avatarDrawable("alice")
    tapTile(8, 5)
    act(() => canvasProps().walkAction!.onPress())
    tapTile(7, 5)
    expect(canvasProps().previewTile).toEqual({ col: 7, row: 5 })

    act(() => {
      beginGardenUpdate(base.id)({
        ...gardenLayout,
        oak: null,
        rewards: [rewardPlacement(tileCentre(8, 5))],
      })
    })
    expect(avatarDrawable("alice")).toMatchObject({ baseX: seat.baseX, baseY: seat.baseY })
    expect(canvasProps().previewTile).toBeUndefined()
    expect(canvasProps().walkAction).toBeUndefined()
    tapTile(7, 5)
    expect(canvasProps().previewTile).toEqual({ col: 7, row: 5 })
  } finally {
    screen.unmount()
    spy.mockRestore()
  }
})

it("cancels a walk at backgrounding and waits for the foreground garden refresh before allowing a new walk", async () => {
  const { changeAppState, restore } = mockAppState()
  jest.mocked(useReducedMotion).mockReturnValue(false)
  const screen = openScreen()
  try {
    await waitForWorld()
    jest.useFakeTimers()
    const seat = avatarDrawable("alice")
    const destination = tapTile(8, 5)
    act(() => canvasProps().walkAction!.onPress())
    act(() => jest.advanceTimersByTime(80))
    const stoppedAt = avatarDrawable("alice")
    expect(stoppedAt.baseY).not.toBe(seat.baseY)
    expect(stoppedAt.baseY).not.toBe(destination.y)

    await changeAppState("background")
    let resolveGarden!: (garden: HomebaseGarden) => void
    jest.mocked(besideApi.homebaseGarden).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveGarden = resolve
      }),
    )
    await changeAppState("active")
    expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(2)
    act(() => jest.advanceTimersByTime(10_000))
    expect(avatarDrawable("alice").baseY).toBe(stoppedAt.baseY)
    tapTile(8, 5)
    expect(canvasProps().walkAction).toBeUndefined()

    await act(async () =>
      resolveGarden({ ...gardenLayout, oak: null, rewards: [rewardPlacement(tileCentre(8, 6))] }),
    )
    expect(avatarDrawable("alice").baseY).toBe(stoppedAt.baseY)
    expect(canvasProps().walkAction).toBeUndefined()
    tapTile(8, 6)
    expect(canvasProps().walkAction).toBeUndefined()
    tapTile(8, 5)
    expect(canvasProps().previewTile).toEqual({ col: 8, row: 5 })
  } finally {
    screen.unmount()
    restore()
    jest.useRealTimers()
  }
})

it("clears a walked position when a new member takes a seat on that tile", async () => {
  const { changeAppState, restore } = mockAppState()
  const screen = openScreen()
  try {
    await waitForWorld()
    const seat = avatarDrawable("alice")
    const destination = tapTile(7, 8)
    act(() => canvasProps().walkAction!.onPress())
    expect(avatarDrawable("alice")).toMatchObject({ baseX: destination.x, baseY: destination.y })

    mockPicnicRoster(7, 1)
    await changeAppState("background")
    await changeAppState("active")
    expect(avatarDrawable("guest-0")).toBeDefined()
    expect(avatarDrawable("alice")).toMatchObject({ baseX: seat.baseX, baseY: seat.baseY })
    expect(canvasProps().vacantPicnicSeat).toBeUndefined()
  } finally {
    screen.unmount()
    restore()
  }
})

it.each(["preview", "settled", "walking"] as const)(
  "revalidates a %s walk when a refreshed garden adds an obstacle",
  async (phase) => {
    const { changeAppState, restore } = mockAppState()
    const walking = phase === "walking"
    jest.mocked(useReducedMotion).mockReturnValue(!walking)
    const screen = openScreen()
    try {
      await waitForWorld()
      if (walking) jest.useFakeTimers()
      const seat = avatarDrawable("alice")
      const destination = tapTile(8, 5)
      expect(canvasProps().walkAction).toBeDefined()
      if (phase !== "preview") act(() => canvasProps().walkAction!.onPress())
      if (walking) act(() => jest.advanceTimersByTime(80))
      if (phase === "settled")
        expect(avatarDrawable("alice")).toMatchObject({
          baseX: destination.x,
          baseY: destination.y,
        })

      const beforeRefresh = avatarDrawable("alice")
      const reward = rewardPlacement(tileCentre(8, walking ? 6 : 5))
      jest
        .mocked(besideApi.homebaseGarden)
        .mockResolvedValue({ ...gardenLayout, oak: null, rewards: [reward] })
      await changeAppState("background")
      await changeAppState("active")
      expect(canvasProps().drawables!.some(({ key }) => key === "reward-earned")).toBe(true)
      expect(canvasProps().walkAction).toBeUndefined()
      expect(canvasProps().previewTile).toBeUndefined()
      expect(avatarDrawable("alice")).toMatchObject({
        baseX: walking ? beforeRefresh.baseX : seat.baseX,
        baseY: walking ? beforeRefresh.baseY : seat.baseY,
      })
      if (walking) {
        expect(canvasProps().editAvatarAction).toBeDefined()
        act(() => jest.advanceTimersByTime(2000))
        expect(avatarDrawable("alice").baseY).toBe(beforeRefresh.baseY)
      }

      jest
        .mocked(besideApi.homebaseGarden)
        .mockResolvedValue({ ...gardenLayout, oak: null, rewards: [] })
      await changeAppState("background")
      await changeAppState("active")
      expect(canvasProps().drawables!.some(({ key }) => key === "reward-earned")).toBe(false)
      expect(canvasProps().walkAction).toBeUndefined()
      expect(canvasProps().previewTile).toBeUndefined()
    } finally {
      screen.unmount()
      restore()
      if (walking) jest.useRealTimers()
    }
  },
)

it("refreshes reward levels and construction on foreground without resetting selection or placement", async () => {
  const { changeAppState, restore } = mockAppState()
  const positions = plantableTiles()
  const spot = tileCentre(positions[0]!.col, positions[0]!.row)
  const saved = rewardPlacement(spot)
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  jest
    .mocked(besideApi.homebaseGarden)
    .mockResolvedValue({ ...gardenLayout, oak: null, rewards: [saved] })
  const screen = openScreen(390, { rewardId: "earned" })
  try {
    await screen.findByText("Level 5 · 4 upgrades")
    act(() => canvasProps().onPinch!(1))
    const camera = () => {
      const { resetCamera, focus, zoom, selectedKey, previewTile } = canvasProps()
      return { resetCamera, focus, zoom, selectedKey, previewTile }
    }
    const selection = camera()
    await changeAppState("background")
    const serverTime = "2026-12-01T10:00:00.000Z"
    const buildReadyAt = "2026-12-01T10:00:30.000Z"
    jest.mocked(besideApi.state).mockResolvedValue({
      ...earnedState,
      rewards: [{ ...earnedState.rewards[0]!, upgradeCount: 5, buildReadyAt }],
    })
    jest.mocked(besideApi.homebaseGarden).mockResolvedValue({
      ...gardenLayout,
      oak: null,
      serverTime,
      rewards: [{ ...saved, upgradeCount: 5, buildReadyAt }],
    })
    await changeAppState("active")
    await screen.findByText("Level 6 · 5 upgrades")
    expect(screen.getByText(/^Building · \d+s$/)).toBeTruthy()
    expect(camera()).toEqual(selection)

    fireEvent.press(screen.getByTestId("homebase-move-reward"))
    const placement = camera()
    expect(placement.previewTile).toBeDefined()
    await changeAppState("background")
    await changeAppState("active")
    await waitFor(() => expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(3))
    expect(besideApi.homebaseGarden).toHaveBeenLastCalledWith(base.id)
    expect(besideApi.state).toHaveBeenCalledTimes(3)
    expect(besideApi.homebases).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId("place-reward-panel")).toBeTruthy()
    expect(camera()).toEqual(placement)
  } finally {
    screen.unmount()
    restore()
  }
})

it("keeps earned rewards waiting at the dock crate, previews on valid island lawn, confirms, remembers and moves them", async () => {
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue(plantedGarden)
  jest.mocked(besideApi.placeReward).mockImplementation(async (_base, _reward, position) => ({
    ...plantedGarden,
    rewards: [rewardPlacement(position)],
  }))
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "homebase-place-reward")
  expect(besideApi.placeReward).not.toHaveBeenCalled()
  const first = canvasProps().previewTile!
  const firstPoint = tileCentre(first.col, first.row)
  expect(checkMeadowPlacement(firstPoint, [plantedGarden.oak])).toBeNull()
  expect(canvasProps().drawables!.find((d) => d.key === "placement-preview")).toMatchObject({
    opacity: 0.72,
    hit: undefined,
  })
  expect(canvasProps().drawables!.some((d) => d.key === "reward-earned")).toBe(false)

  // A tap on water clears the preview and cannot submit a placement.
  const pond = canvasProps().map!.tiles.find((t) => t.kind === "water")!
  const wet = isoToScreen(canvasProps().frame!, pond.col + 0.5, pond.row + 0.5)
  act(() => canvasProps().onTap!({ ...wet }))
  expect(canvasProps().previewTile).toBeUndefined()
  fireEvent.press(screen.getByTestId("confirm-reward-placement"))
  expect(besideApi.placeReward).not.toHaveBeenCalled()
  fireEvent.press(screen.getByTestId("suggest-reward-spot"))
  await act(async () => fireEvent.press(screen.getByTestId("confirm-reward-placement")))
  expect(besideApi.placeReward).toHaveBeenCalledWith(base.id, "earned", {
    ...firstPoint,
    onlyIfUnplaced: true,
  })
  expect(screen.getByTestId("homebase-reward-memory")).toBeTruthy()
  expect(screen.getByText("Earned for “Finish Dune” · Book club")).toBeTruthy()
  expect(screen.getByText("Level 5 · 4 upgrades")).toBeTruthy()
  expect(screen.getByText(/with Alice and Bob/)).toBeTruthy()
  expect(focusedDrawables().some((d) => d.key === fixtureKey("crate"))).toBe(false)
  expect(canvasProps().drawables!.some((d) => d.key === "reward-earned")).toBe(true)

  // Tapping a saved prop restores its story; moving removes its old footprint.
  act(() => canvasProps().onTap!({ x: 0, y: 0 }))
  expect(screen.queryByTestId("homebase-reward-memory")).toBeNull()
  act(() =>
    canvasProps().onTap!({
      x: 0,
      y: 0,
      hit: { type: "item", id: "reward-earned", itemId: "sunflower" },
    }),
  )
  fireEvent.press(screen.getByTestId("homebase-move-reward"))
  expect(canvasProps().guideTiles).toContainEqual(first)
  expect(canvasProps().drawables!.some((d) => d.key === "reward-earned")).toBe(false)
  fireEvent.press(screen.getByTestId("suggest-reward-spot"))
  const moved = canvasProps().previewTile!
  expect(moved).not.toEqual(first)
  expect(checkMeadowPlacement(tileCentre(moved.col, moved.row), [plantedGarden.oak])).toBeNull()
  await act(async () => fireEvent.press(screen.getByTestId("confirm-reward-placement")))
  expect(besideApi.placeReward).toHaveBeenLastCalledWith(
    base.id,
    "earned",
    tileCentre(moved.col, moved.row),
  )
})

it("builds once from the tour and focuses the cottage accepted for the other player", async () => {
  const tour = {
    started: true,
    eligible: 2,
    visits: 2,
    required: 2,
    canVisit: false,
    points: 10,
    milestoneId: "visit-oak",
    rewardId: "team-cottage",
  }
  const garden = { ...plantedGarden, revision: "1", firstTour: tour }
  let publish!: Parameters<typeof besideApi.watchHomebase>[2]
  jest.mocked(besideApi.watchHomebase).mockImplementation((_id, _signal, receive) => {
    publish = receive
    return new Promise<void>(() => {})
  })
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue(garden)
  let winner: { x: number; y: number } | undefined
  jest.mocked(besideApi.placeReward).mockImplementation(async (_base, rewardId, requested) => {
    winner = plantableTiles([garden.oak])
      .map(({ col, row }) => tileCentre(col, row))
      .find((p) => p.x !== requested.x || p.y !== requested.y)!
    return {
      ...garden,
      rewards: [
        { ...rewardPlacement(winner), rewardId, itemId: "cozy-cottage", placedByUserId: "bob" },
      ],
    }
  })
  const { changeAppState, restore } = mockAppState()
  const ui = openScreen()
  await waitForWorld()
  const build = ui.getByTestId("tour-build")
  expect(build).toBeDisabled()
  try {
    await changeAppState("active")
    await waitFor(() => expect(publish).toEqual(expect.any(Function)))
  } finally {
    restore()
  }
  await act(() => publish({ gardenRevision: "1", membersVersion: "1", joinCursor: "0", joinedUserIds: [] }))
  expect(build).toBeEnabled()
  await act(async () => fireEvent.press(build))
  expect(besideApi.placeReward).toHaveBeenCalledWith(
    base.id,
    tour.rewardId,
    expect.objectContaining({ onlyIfUnplaced: true }),
  )
  expect(ui.queryByTestId("tour-build")).toBeNull()
  expect(canvasProps().focus).toEqual(meadowToIso(winner!.x, winner!.y))
})

it("uses saved reward occupancy when offering oak tiles", async () => {
  const first = plantableTiles()[0]!
  const saved = rewardPlacement(tileCentre(first.col, first.row))
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  jest
    .mocked(besideApi.homebaseGarden)
    .mockResolvedValue({ ...gardenLayout, oak: null, rewards: [saved] })
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  expect(canvasProps().guideTiles).not.toContainEqual(first)
  const p = isoToScreen(canvasProps().frame!, first.col + 0.5, first.row + 0.5)
  act(() => canvasProps().onTap!(p))
  expect(screen.getByText("That spot is occupied.")).toBeTruthy()
  expect(canvasProps().previewTile).toBeUndefined()
})

it("follows the reward placement link and opens activities from the bulletin board", async () => {
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  const screen = openScreen(390, { rewardId: "earned", place: true })
  await screen.findByTestId("place-reward-panel")
  expect(screen.navigation.setParams).toHaveBeenCalledWith({
    rewardId: undefined,
    place: undefined,
  })
  expect(canvasProps().previewTile).toBeDefined()
  fireEvent.press(screen.getByRole("button", { name: "Cancel" }))
  expect(canvasProps().drawables!.some((d) => d.key.startsWith("house-"))).toBe(false)
  tapFixture("bulletin")
  expect(screen.getByTestId("bulletin-board-sheet")).toBeTruthy()
  expect(screen.getByText("Book club")).toBeTruthy()
})

it("refreshes shared occupancy after a placement race without closing the reward editor", async () => {
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  jest.mocked(besideApi.placeReward).mockRejectedValue(new ApiError(400, "That spot is occupied."))
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "homebase-place-reward")
  const tile = canvasProps().previewTile!
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue({
    ...gardenLayout,
    oak: { ...tileCentre(tile.col, tile.row), itemId: "oak-tree" },
    rewards: [],
  })
  await act(async () => fireEvent.press(screen.getByTestId("confirm-reward-placement")))
  expect(screen.getByTestId("place-reward-panel")).toBeTruthy()
  expect(screen.getByText("That spot is occupied.")).toBeTruthy()
  expect(canvasProps().previewTile).toBeUndefined()
  expect(canvasProps().guideTiles).not.toContainEqual(tile)
  fireEvent.press(screen.getByTestId("suggest-reward-spot"))
  expect(canvasProps().previewTile).toBeDefined()
  expect(canvasProps().previewTile).not.toEqual(tile)
})

const secondBase: ApiHomebase = { ...base, id: "other", name: "Other island" }
const archipelagoState: ApiState = {
  ...earnedState,
  activities: [
    ...earnedState.activities,
    {
      ...earnedState.activities[0]!,
      id: "other-read",
      connectionId: secondBase.id,
      name: "Other book club",
    },
  ],
  milestones: [
    ...earnedState.milestones,
    {
      ...earnedState.milestones[0]!,
      id: "other-finished",
      activityId: "other-read",
      rewardId: "other-earned",
    },
  ],
  rewards: [
    ...earnedState.rewards,
    {
      ...earnedState.rewards[0]!,
      id: "other-earned",
      homebaseId: secondBase.id,
      itemId: "pink-tulip",
    },
  ],
}
function mockArchipelago() {
  jest.mocked(besideApi.homebases).mockResolvedValue([base, secondBase])
  jest.mocked(besideApi.state).mockResolvedValue(archipelagoState)
  jest
    .mocked(besideApi.homebaseGarden)
    .mockImplementation(async (id) =>
      id === base.id ? plantedGarden : { ...gardenLayout, oak: null, rewards: [] },
    )
}

it("clears the local move preview while sailing and on arrival", async () => {
  mockArchipelago()
  const screen = openScreen()
  await waitForWorld()
  const start = avatarDrawable("alice")
  const walked = tapTile(8, 5)
  act(() => canvasProps().walkAction!.onPress())
  expect(avatarDrawable("alice")).toMatchObject({ baseX: walked.x, baseY: walked.y })

  jest.mocked(useReducedMotion).mockReturnValue(false)
  const point = tapTile(8, 8)
  expect(canvasProps().previewTile).toEqual({ col: 8, row: 8 })
  await sailFromLighthouse(screen, secondBase.name)
  expect(canvasProps().previewTile).toBeUndefined()
  expect(canvasProps().walkAction).toBeUndefined()
  // The rower is out on the boat while the camera frames the harbor.
  expect(focusedDrawables().some((d) => d.key === "avatar-alice")).toBe(false)
  act(() => canvasProps().onTap!({ ...point, islandKey: "single" }))
  expect(canvasProps().walkAction).toBeUndefined()
  skipPassage(screen)
  expect(focusedName()).toBe(secondBase.name)
  expect(canvasProps().previewTile).toBeUndefined()
  expect(canvasProps().walkAction).toBeUndefined()
  await sailFromLighthouse(screen, base.name)
  skipPassage(screen)
  expect(focusedName()).toBe(base.name)
  expect(avatarDrawable("alice")).toMatchObject({ baseX: start.baseX, baseY: start.baseY })
})

it("loads the destination before leaving, and stays put with a notice if it cannot", async () => {
  mockArchipelago()
  const screen = openScreen()
  await waitForWorld()
  jest.mocked(besideApi.homebaseGarden).mockRejectedValueOnce(new Error("Offline"))
  tapFixture("lighthouse")
  fireEvent.press(screen.getByRole("button", { name: `Sail to ${secondBase.name}` }))
  await screen.findByText(`We couldn’t reach ${secondBase.name}. Try again.`)
  expect(screen.queryByTestId("sea-passage")).toBeNull()
  expect(focusedName()).toBe(base.name)
})

it("accepts the canvas's single-island key when selecting and planting", async () => {
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  const tile = plantableTiles()[0]!
  const point = isoToScreen(canvasProps().frame!, tile.col + 0.5, tile.row + 0.5)
  act(() => canvasProps().onTap!({ ...point, islandKey: "single" }))
  expect(canvasProps().previewTile).toEqual(tile)
  await act(async () => fireEvent.press(screen.getByTestId("confirm-starter-oak")))
  expect(besideApi.plantStarterOak).toHaveBeenCalledWith(base.id, tileCentre(tile.col, tile.row))
})

it("drops an unfinished placement before sailing and places only the destination's reward", async () => {
  mockArchipelago()
  jest.mocked(besideApi.placeReward).mockImplementation(async (_id, rewardId, position) => ({
    ...gardenLayout,
    oak: null,
    rewards: [{ ...rewardPlacement(position), rewardId, itemId: "pink-tulip" }],
  }))
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "homebase-place-reward")
  expect(screen.getByTestId("place-reward-panel")).toBeTruthy()
  const departurePreview = canvasProps().previewTile!
  fireEvent.press(screen.getByText("Cancel"))
  await sailFromLighthouse(screen, secondBase.name)
  expect(screen.queryByTestId("place-reward-panel")).toBeNull()
  expect(canvasProps().previewTile).toBeUndefined()
  expect(canvasProps().fixturePopup).toBeUndefined()
  expect(focusedDrawables().some((d) => d.key === "placement-preview")).toBe(false)
  skipPassage(screen)
  expect(focusedName()).toBe(secondBase.name)
  tapFixture("lighthouse")
  expect(screen.getByTestId("homebase-name").props.children).toBe(secondBase.name)
  fireEvent.press(screen.getByTestId("homebase-info-close"))
  expect(screen.queryByTestId("place-reward-panel")).toBeNull()

  runFixtureAction("crate", "homebase-place-reward")
  const tile = canvasProps().previewTile!
  expect(checkMeadowPlacement(tileCentre(tile.col, tile.row))).toBeNull()
  expect(canvasProps().guideTiles).toContainEqual(departurePreview)
  await act(async () => fireEvent.press(screen.getByTestId("confirm-reward-placement")))
  expect(besideApi.placeReward).toHaveBeenCalledWith(
    secondBase.id,
    "other-earned",
    { ...tileCentre(tile.col, tile.row), onlyIfUnplaced: true },
  )
})

it("sails from the lighthouse sheet and uses each island's saved oak and rewards when moving", async () => {
  mockArchipelago()
  const placedTile = plantableTiles([plantedGarden.oak])[0]!
  const saved = {
    ...rewardPlacement(tileCentre(placedTile.col, placedTile.row)),
    rewardId: "other-earned",
    itemId: "pink-tulip",
  }
  jest
    .mocked(besideApi.homebaseGarden)
    .mockImplementation(async (id) =>
      id === base.id
        ? { ...gardenLayout, oak: null, rewards: [] }
        : { ...plantedGarden, rewards: [saved] },
    )
  const screen = openScreen()
  await waitForWorld()
  await sailFromLighthouse(screen, secondBase.name)
  skipPassage(screen)
  expect(focusedDrawables().some((d) => d.key === fixtureKey("crate"))).toBe(false)
  act(() =>
    canvasProps().onTap!({
      islandKey: "single",
      x: 0,
      y: 0,
      hit: { type: "item", id: "reward-other-earned", itemId: "pink-tulip" },
    }),
  )
  fireEvent.press(screen.getByTestId("homebase-move-reward"))
  expect(canvasProps().guideTiles).toContainEqual(placedTile)
  for (const tile of canvasProps().guideTiles!)
    expect(checkMeadowPlacement(tileCentre(tile.col, tile.row), [plantedGarden.oak])).toBeNull()
  expect(focusedDrawables().some((d) => d.key === "reward-other-earned")).toBe(false)
})

it.each([false, true])(
  "isolates a pending reward save when a route switches islands (failure: %s)",
  async (fail) => {
    mockArchipelago()
    let resolve!: (garden: typeof plantedGarden) => void
    let reject!: (error: Error) => void
    jest.mocked(besideApi.placeReward).mockReturnValue(
      new Promise((done, failed) => {
        resolve = done
        reject = failed
      }),
    )
    const screen = openScreen()
    await waitForWorld()
    runFixtureAction("crate", "homebase-place-reward")
    const tile = canvasProps().previewTile!
    fireEvent.press(screen.getByTestId("confirm-reward-placement"))
    expect(besideApi.placeReward).toHaveBeenCalledWith(
      base.id,
      "earned",
      { ...tileCentre(tile.col, tile.row), onlyIfUnplaced: true },
    )
    screen.switchRoute(secondBase.id)
    expect(screen.queryByTestId("place-reward-panel")).toBeNull()
    await act(async () => {
      if (fail) reject(new ApiError(400, "A is occupied"))
      else
        resolve({
          ...plantedGarden,
          rewards: [rewardPlacement(tileCentre(tile.col, tile.row))],
        } as typeof plantedGarden)
    })
    expect(screen.queryByText("A is occupied")).toBeNull()
    expect(screen.queryByText("Try again")).toBeNull()
    expect(screen.queryByTestId("homebase-reward-memory")).toBeNull()
    tapFixture("crate")
    expect(canvasProps().fixturePopup?.actions[0]?.label).toContain("Blush tulip")
    expect(canvasProps().focus).toEqual({ u: 7.2, v: 7.9 })
    expect(canvasProps().previewTile).toBeUndefined()
    expect(focusedDrawables().some((d) => d.key === "reward-earned")).toBe(false)
    expect(besideApi.placeReward).toHaveBeenCalledTimes(1)
  },
)

it("does not publish an old oak conflict or refresh error on a newly selected island", async () => {
  mockArchipelago()
  jest
    .mocked(besideApi.homebaseGarden)
    .mockResolvedValue({ ...gardenLayout, oak: null, rewards: [] })
  jest.mocked(besideApi.plantStarterOak).mockRejectedValue(new ApiError(409, "Already planted"))
  const screen = openScreen()
  await waitForWorld()
  runFixtureAction("crate", "start-planting-oak")
  fireEvent.press(screen.getByTestId("suggest-oak-spot"))
  let reject!: (error: Error) => void
  jest.mocked(besideApi.homebaseGarden).mockReturnValue(
    new Promise((_done, failed) => {
      reject = failed
    }),
  )
  await act(async () => fireEvent.press(screen.getByTestId("confirm-starter-oak")))
  expect(screen.getByText("Someone already planted the shared oak.")).toBeTruthy()
  screen.switchRoute(secondBase.id)
  await act(async () => reject(new ApiError(404, "Unavailable")))
  expect(screen.queryByText("Someone already planted the shared oak.")).toBeNull()
  expect(screen.queryByText("Try again")).toBeNull()
  tapFixture("crate")
  expect(canvasProps().fixturePopup?.actions.some((a) => a.testID === "start-planting-oak")).toBe(
    true,
  )
})

it("waits for the linked reward's island before consuming a new route's placement link", async () => {
  mockArchipelago()
  const screen = openScreen()
  await waitForWorld()
  screen.switchRoute(secondBase.id, { rewardId: "other-earned", place: true })
  await screen.findByTestId("place-reward-panel")
  expect(screen.getByText(/Earned for “Finish Dune” · Other book club/)).toBeTruthy()
  expect(
    screen.navigation.setParams.mock.calls.filter(([params]) => "rewardId" in params),
  ).toHaveLength(1)
  jest.mocked(besideApi.placeReward).mockImplementation(async (_baseId, rewardId, position) => ({
    ...gardenLayout,
    oak: null,
    rewards: [{ ...rewardPlacement(position), rewardId, itemId: "pink-tulip" }],
  }))
  await act(async () => fireEvent.press(screen.getByTestId("confirm-reward-placement")))
  expect(besideApi.placeReward).toHaveBeenCalledWith(
    secondBase.id,
    "other-earned",
    expect.any(Object),
  )
})

it("retains a foreground upgrade when an older move response arrives and reconciles the move", async () => {
  const { changeAppState, restore } = mockAppState()
  const tile = plantableTiles()[0]!
  const start = tileCentre(tile.col, tile.row)
  const saved = { ...rewardPlacement(start), upgradeCount: 4, buildReadyAt: null }
  jest.mocked(besideApi.state).mockResolvedValue(earnedState)
  jest
    .mocked(besideApi.homebaseGarden)
    .mockResolvedValue({ ...gardenLayout, oak: null, rewards: [saved] })
  let resolveMove!: (garden: HomebaseGarden) => void
  let resolveRead!: (garden: HomebaseGarden) => void
  jest.mocked(besideApi.placeReward).mockReturnValue(
    new Promise((resolve) => {
      resolveMove = resolve
    }),
  )
  const screen = openScreen(390, { rewardId: "earned" })
  try {
    await screen.findByText("Level 5 · 4 upgrades")
    fireEvent.press(screen.getByTestId("homebase-move-reward"))
    fireEvent.press(screen.getByTestId("suggest-reward-spot"))
    const preview = canvasProps().previewTile!
    const destination = tileCentre(preview.col, preview.row)
    expect(destination).not.toEqual(start)
    fireEvent.press(screen.getByTestId("confirm-reward-placement"))
    expect(besideApi.placeReward).toHaveBeenCalledWith(base.id, "earned", destination)

    const serverTime = "2026-12-01T10:00:00.000Z"
    const buildReadyAt = "2026-12-01T10:00:30.000Z"
    const upgraded = { ...saved, upgradeCount: 5, buildReadyAt }
    jest.mocked(besideApi.state).mockResolvedValue({
      ...earnedState,
      rewards: [{ ...earnedState.rewards[0]!, upgradeCount: 5, buildReadyAt }],
    })
    jest
      .mocked(besideApi.homebaseGarden)
      .mockResolvedValueOnce({ ...gardenLayout, oak: null, serverTime, rewards: [upgraded] })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRead = resolve
        }),
      )
    await changeAppState("background")
    await changeAppState("active")
    expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(2)

    await act(async () =>
      resolveMove({
        ...gardenLayout,
        oak: null,
        serverTime: "2026-12-01T09:59:59.000Z",
        rewards: [{ ...saved, ...destination }],
      }),
    )
    expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(3)
    expect(screen.getByText("Level 6 · 5 upgrades")).toBeTruthy()
    expect(screen.getByText(/^Building · \d+s$/)).toBeTruthy()

    await act(async () =>
      resolveRead({
        ...gardenLayout,
        oak: null,
        serverTime,
        rewards: [{ ...upgraded, ...destination }],
      }),
    )
    const item = canvasProps().drawables!.find((drawable) => drawable.key === "reward-earned")!
    const expected = isoToScreen(canvasProps().frame!, preview.col + 0.5, preview.row + 0.5)
    expect([item.baseX, item.baseY]).toEqual([Math.round(expected.x), Math.round(expected.y)])
    expect(item.buildDeadline).toBeGreaterThan(performance.now())
    expect(screen.getByText("Level 6 · 5 upgrades")).toBeTruthy()
  } finally {
    screen.unmount()
    restore()
  }
})

it.each([
  [0, "sprout"],
  [4, "mature"],
] as const)(
  "previews a plant upgraded %i times before its first placement as %s",
  async (upgradeCount, stage) => {
    jest.mocked(besideApi.state).mockResolvedValue({
      ...earnedState,
      rewards: earnedState.rewards.map((reward) => ({ ...reward, upgradeCount })),
    })
    openScreen()
    await waitForWorld()
    runFixtureAction("crate", "homebase-place-reward")
    const drawables = canvasProps().drawables!
    const preview = drawables.find((d) => d.key === "placement-preview")!
    expect(preview.artRows).toBe(flowerFamilyArt("sunflower", stage)!.rows)
    expect(drawables.some((d) => d.key === "placement-preview-accent")).toBe(upgradeCount > 0)
  },
)

it("previews a pre-upgraded cottage at its level, behind-sorted against standing cottages", async () => {
  const spots = plantableTiles()
  const standing = spots.find(({ col, row }) =>
    plantableTiles([tileCentre(col, row)]).some((s) => s.col === col + 2 && s.row === row),
  )!
  const cottage = (id: string, itemId: string, upgradeCount: number, obtainedAt: string) => ({
    ...earnedState.rewards[0]!,
    id,
    itemId,
    upgradeCount,
    obtainedAt,
  })
  jest.mocked(besideApi.state).mockResolvedValue({
    ...earnedState,
    rewards: [
      cottage("plum", "plum-cottage", 0, "2026-11-17T12:00:00Z"),
      cottage("clay", "cozy-cottage", 1, "2026-11-18T12:00:00Z"),
    ],
  })
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue({
    ...gardenLayout,
    oak: null,
    rewards: [
      {
        ...rewardPlacement(tileCentre(standing.col, standing.row)),
        rewardId: "plum",
        itemId: "plum-cottage",
      },
    ],
  })
  openScreen()
  await waitForWorld()
  runFixtureAction("crate", "homebase-place-reward")
  const beside = isoToScreen(canvasProps().frame!, standing.col + 2.5, standing.row + 0.5)
  act(() => canvasProps().onTap!(beside))
  expect(canvasProps().previewTile).toEqual({ col: standing.col + 2, row: standing.row })
  const drawables = canvasProps().drawables!
  const preview = drawables.find((d) => d.key === "placement-preview")!
  const { asset, depthLayers } = worldArtAssets.cottages["cozy-cottage"][2]
  expect(preview.artAsset).toBe(depthLayers!.front)
  expect(asset).not.toBe(worldArtAssets.cottages["cozy-cottage"][1].asset)
  const rear = drawables.findIndex((d) => d.key === "placement-preview-rear")
  const plum = drawables.findIndex((d) => d.key === "reward-plum")
  expect(rear).toBeGreaterThanOrEqual(0)
  expect(rear).toBeLessThan(plum)
  expect(plum).toBeLessThan(drawables.indexOf(preview))
})

// --- Option A expansion zones ----------------------------------------------------------------

type ZoneStatus = "locked" | "eligible" | "unlocked"
function zoneGarden(
  statuses: Partial<Record<"driftwood-cove" | "mossback-rise" | "gull-point", ZoneStatus>> = {},
  oak: typeof plantedGarden.oak | null = plantedGarden.oak,
): HomebaseGarden {
  const zone = (
    zoneId: "driftwood-cove" | "mossback-rise" | "gull-point",
    fallback: ZoneStatus,
  ) => ({
    zoneId,
    status: statuses[zoneId] ?? fallback,
    unlockedAt: statuses[zoneId] === "unlocked" ? "2026-12-01T00:00:00.000Z" : null,
    unlockedByUserId: statuses[zoneId] === "unlocked" ? "alice" : null,
  })
  return {
    layoutId: "meadow-v1",
    oak,
    rewards: [],
    expansions: [
      {
        ...zone("driftwood-cove", "eligible"),
        requirements: [{ kind: "starterOak", required: 1, current: oak ? 1 : 0 }],
      },
      {
        ...zone("mossback-rise", "locked"),
        requirements: [
          { kind: "zoneUnlocked", zoneId: "driftwood-cove", required: 1, current: 0 },
          { kind: "earnedRewards", required: 2, current: 1 },
          { kind: "placedRewards", required: 1, current: 0 },
        ],
      },
      {
        ...zone("gull-point", "locked"),
        requirements: [
          { kind: "zoneUnlocked", zoneId: "mossback-rise", required: 1, current: 0 },
          { kind: "earnedRewards", required: 5, current: 1 },
          { kind: "placedRewards", required: 3, current: 0 },
        ],
      },
    ],
  }
}

const tapZone = (id: "driftwood-cove" | "mossback-rise" | "gull-point") =>
  act(() => canvasProps().onTap!({ x: 0, y: 0, islandKey: "single", hit: { type: "zone", id } }))

it("opens a ready trail, clears it for a member, and plays the reveal", async () => {
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue(zoneGarden())
  jest
    .mocked(besideApi.unlockHomebaseExpansion)
    .mockReset()
    .mockResolvedValue(zoneGarden({ "driftwood-cove": "unlocked" }))
  const screen = openScreen()
  await waitForWorld()
  expect(canvasProps().zones?.map(({ zoneId, status }) => `${zoneId}:${status}`)).toEqual([
    "driftwood-cove:eligible",
    "mossback-rise:locked",
    "gull-point:locked",
  ])
  // Each locked trailhead has a tappable barrier in the scene.
  expect(focusedDrawables().find((d) => d.key === "zone-driftwood-cove")?.hit).toEqual({
    type: "zone",
    id: "driftwood-cove",
  })
  tapZone("driftwood-cove")
  expect(screen.getByTestId("zone-unlock-sheet")).toBeTruthy()
  expect(screen.getByTestId("zone-unlock-name").props.children).toBe("Driftwood Cove")
  expect(canvasProps().sheetTarget).toMatchObject({ u: -4.2, v: 8.6 })
  expect(screen.getByTestId("zone-requirement-starterOak")).toBeTruthy()
  await act(async () => fireEvent.press(screen.getByTestId("zone-unlock-confirm")))
  expect(besideApi.unlockHomebaseExpansion).toHaveBeenCalledWith(base.id, "driftwood-cove")
  expect(screen.queryByTestId("zone-unlock-sheet")).toBeNull()
  expect(canvasProps().reveal?.zoneId).toBe("driftwood-cove")
  expect(canvasProps().zones?.find((z) => z.zoneId === "driftwood-cove")?.status).toBe("unlocked")
  expect(focusedDrawables().some((d) => d.key === "landmark-driftwood-cove")).toBe(true)
  expect(focusedDrawables().some((d) => d.key === "zone-driftwood-cove")).toBe(false)
  act(() => canvasProps().onRevealEnd!())
  expect(canvasProps().reveal).toBeUndefined()
})

it("shows what a locked trail still needs, and asks guests to save their account first", async () => {
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue(zoneGarden())
  jest.mocked(besideApi.unlockHomebaseExpansion).mockReset()
  const auth = jest.mocked(useAuth).getMockImplementation()!()
  jest
    .mocked(useAuth)
    .mockReturnValue({ ...auth, user: { ...auth.user!, email: null, isGuest: true } })
  const screen = openScreen()
  await waitForWorld()
  tapZone("mossback-rise")
  expect(screen.getByTestId("zone-unlock-locked")).toBeTruthy()
  expect(screen.queryByTestId("zone-unlock-confirm")).toBeNull()
  expect(screen.getByText("3 steps to go · Clear Driftwood Cove first")).toBeTruthy()
  fireEvent.press(screen.getByTestId("zone-unlock-close"))
  tapZone("driftwood-cove")
  fireEvent.press(screen.getByTestId("zone-unlock-confirm"))
  expect(screen.getByTestId("account-upgrade-sheet")).toBeTruthy()
  expect(besideApi.unlockHomebaseExpansion).not.toHaveBeenCalled()
})

it("lists every zone on the lighthouse island map and opens a trail from it", async () => {
  jest
    .mocked(besideApi.homebaseGarden)
    .mockResolvedValue(zoneGarden({ "driftwood-cove": "unlocked" }))
  const screen = openScreen()
  await waitForWorld()
  tapFixture("lighthouse")
  expect(screen.getByTestId("island-map-card")).toBeTruthy()
  expect(screen.getByTestId("island-zone-status-driftwood-cove").props.children).toBe("Discovered")
  expect(screen.getByTestId("island-zone-status-gull-point").props.children).toBe("0 of 3 steps")
  fireEvent.press(screen.getByTestId("island-zone-mossback-rise"))
  expect(screen.queryByTestId("homebase-info-sheet")).toBeNull()
  expect(screen.getByTestId("zone-unlock-name").props.children).toBe("Mossback Rise")
})

it("keeps planting inside unlocked land and opens the cove once its trail is clear", async () => {
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue(zoneGarden({}, null))
  const { changeAppState, restore } = mockAppState()
  try {
    const screen = openScreen()
    await waitForWorld()
    runFixtureAction("crate", "start-planting-oak")
    expect(canvasProps().guideTiles!.every(({ col, row }) => col >= 0 && row >= 0)).toBe(true)
    tapTile(-3, 8)
    expect(canvasProps().previewTile).toBeUndefined()
    expect(screen.getByText("Clear the trail before planting there.")).toBeTruthy()
    fireEvent.press(screen.getByText("Cancel"))

    jest
      .mocked(besideApi.homebaseGarden)
      .mockResolvedValue(zoneGarden({ "driftwood-cove": "unlocked" }, null))
    await changeAppState("background")
    await changeAppState("active")
    runFixtureAction("crate", "start-planting-oak")
    expect(canvasProps().guideTiles!.some(({ col }) => col < 0)).toBe(true)
    tapTile(-3, 8)
    expect(canvasProps().previewTile).toEqual({ col: -3, row: 8 })
  } finally {
    restore()
  }
})

describe("personal movement practice", () => {
  const pendingIntro = { points: 10, earned: false }
  const readyGarden = {
    ...plantedGarden,
    firstTour: {
      eligible: 1,
      started: false,
      milestoneId: null,
      rewardId: null,
      visits: 0,
      required: 0,
      canVisit: false,
      points: 0,
    },
    introReward: pendingIntro,
  } satisfies HomebaseGarden

  async function prepare(guest: boolean) {
    const garden = { ...readyGarden, firstTour: guest ? undefined : readyGarden.firstTour }
    if (guest) {
      const auth = jest.mocked(useAuth).getMockImplementation()!()
      jest
        .mocked(useAuth)
        .mockReturnValue({ ...auth, user: { ...auth.user!, email: null, isGuest: true } })
    }
    if (!guest)
      jest.mocked(besideApi.homebases).mockResolvedValue([{ ...base, memberIds: ["alice"] }])
    jest.mocked(besideApi.homebaseGarden).mockResolvedValue(garden)
    const ui = openScreen()
    if (guest) {
      const inspect = await ui.findByTestId("tour-inspect", {}, { timeout: 10000 })
      expect(ui.queryByTestId("tour-learn-walk")).toBeNull()
      await act(async () => fireEvent.press(inspect))
      fireEvent.press(ui.getByLabelText("Close details"))
    }

    const offer = await ui.findByTestId("tour-learn-walk", {}, { timeout: 10000 })
    expect(ui.getByTestId(guest ? "tour-account" : "tour-invite")).toBeTruthy()
    expect(canvasProps().tourGuide?.kind).not.toBe("walk")
    fireEvent.press(offer)
    expect(canvasProps().tourGuide?.kind).toBe("walk")
    const tile = canvasProps().previewTile!
    expect(tile).toBeDefined()
    return { ui, destination: tileCentre(tile.col, tile.row), garden }
  }

  it.each([false, true])(
    "only credits arrival at the confirmed marked tile, then shows the server reward (guest=%s)",
    async (guest) => {
      jest.mocked(useReducedMotion).mockReturnValue(false)
      const { ui, destination, garden } = await prepare(guest)
      let finish!: (value: HomebaseGarden) => void
      jest.mocked(besideApi.completeIntroWalk).mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = resolve
          }),
      )
      await act(async () => canvasProps().tourGuide!.onPress())
      expect(canvasProps().walkAction).toBeDefined()
      expect(besideApi.completeIntroWalk).not.toHaveBeenCalled()
      const initial = avatarDrawable("alice")
      jest.useFakeTimers()
      try {
        act(() => canvasProps().walkAction!.onPress())
        act(() => jest.advanceTimersByTime(64))
        expect([avatarDrawable("alice").baseX, avatarDrawable("alice").baseY]).not.toEqual([
          initial.baseX,
          initial.baseY,
        ])
        expect(besideApi.completeIntroWalk).not.toHaveBeenCalled()
        act(() => jest.advanceTimersByTime(3000))
        expect(besideApi.completeIntroWalk).toHaveBeenCalledTimes(1)
        expect(besideApi.completeIntroWalk).toHaveBeenCalledWith(base.id, destination)
        expect(ui.queryByTestId("account-upgrade-sheet")).toBeNull()
        const bonus = translate("islandTour:walkEarned", { points: pendingIntro.points })
        expect(ui.queryByText(bonus)).toBeNull()
        await act(async () => finish({ ...garden, introReward: { ...pendingIntro, earned: true } }))
        expect(ui.getByText(bonus)).toBeTruthy()
        expect(ui.queryByTestId("tour-walk")).toBeNull()
        expect(ui.queryByTestId("tour-learn-walk")).toBeNull()
        expect(ui.getByTestId(guest ? "tour-account" : "tour-invite")).toBeTruthy()
        expect(besideApi.placeReward).not.toHaveBeenCalled()
        act(() => jest.advanceTimersByTime(3000))
        expect(besideApi.completeIntroWalk).toHaveBeenCalledTimes(1)
      } finally {
        ui.unmount()
        jest.useRealTimers()
      }
    },
  )

  it("uses the same confirmation with reduced motion and does not replace a rejected bonus with a local award", async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true)
    const { ui, destination } = await prepare(true)
    jest.mocked(besideApi.completeIntroWalk).mockRejectedValueOnce(new Error("Unavailable"))
    await act(async () => canvasProps().tourGuide!.onPress())
    expect(besideApi.completeIntroWalk).not.toHaveBeenCalled()
    await act(async () => canvasProps().walkAction!.onPress())
    expect(besideApi.completeIntroWalk).toHaveBeenCalledWith(base.id, destination)
    expect(ui.getByText(translate("islandTour:walkError"))).toBeTruthy()
    expect(ui.queryByText(translate("islandTour:walkEarned", { points: 10 }))).toBeNull()
    expect(ui.queryByTestId("account-upgrade-sheet")).toBeNull()
    expect(canvasProps().tourGuide?.kind).toBe("walk")
  })

  it("does not credit dismissing the target or interrupting a confirmed walk before arrival", async () => {
    jest.mocked(useReducedMotion).mockReturnValue(false)
    const { changeAppState, restore } = mockAppState()
    const { ui } = await prepare(false)
    try {
      await act(async () => canvasProps().tourGuide!.onPress())
      act(() => canvasProps().walkAction!.onDismiss())
      expect(besideApi.completeIntroWalk).not.toHaveBeenCalled()
      await act(async () => canvasProps().tourGuide!.onPress())
      jest.useFakeTimers()
      act(() => canvasProps().walkAction!.onPress())
      act(() => jest.advanceTimersByTime(20))
      await changeAppState("background")
      act(() => jest.advanceTimersByTime(3000))
      expect(besideApi.completeIntroWalk).not.toHaveBeenCalled()
    } finally {
      restore()
      ui.unmount()
      jest.useRealTimers()
    }
  })
})


describe("solo board lesson", () => {
  const solo: HomebaseGarden = {
    ...plantedGarden,
    introMilestone: null,
    introReward: { points: 10, earned: true },
    firstTour: {
      eligible: 1,
      started: false,
      milestoneId: null,
      rewardId: null,
      visits: 0,
      required: 0,
      canVisit: false,
      points: 0,
    },
  }
  function prepare(garden = solo, members = ["alice"]) {
    jest.mocked(besideApi.homebases).mockResolvedValue([{ ...base, memberIds: members }])
    jest.mocked(besideApi.homebaseGarden).mockResolvedValue(garden)
    return openScreen()
  }
  async function chooseBoard(ui: ReturnType<typeof openScreen>) {
    await waitForWorld()
    expect(ui.getByTestId("tour-invite")).toBeTruthy()
    fireEvent.press(ui.getByTestId("tour-learn-board"))
    expect(canvasProps().tourGuide?.kind).toBe("board")
    expect(ui.queryByTestId("bulletin-board-sheet")).toBeNull()
    expect(besideApi.createIntroMilestone).not.toHaveBeenCalled()
    await act(async () => canvasProps().tourGuide!.onPress())
    expect(ui.getByTestId("bulletin-board-sheet")).toBeTruthy()
    expect(ui.getByTestId("intro-milestone-name").props.value).toBe(
      translate("islandTour:milestoneDefault"),
    )
  }
  it("opts in, pins an edited milestone once, and reads it from the real board after a reload", async () => {
    const ui = prepare()
    await chooseBoard(ui)
    const pinned = {
      ...solo,
      introMilestone: {
        id: "real-id",
        name: "Walk to the park",
        completed: false,
        activityId: "new-activity",
      },
    }
    let confirm!: (snapshot: HomebaseGarden) => void
    jest.mocked(besideApi.createIntroMilestone).mockImplementation(
      () =>
        new Promise((resolve) => {
          confirm = resolve
        }),
    )
    fireEvent.changeText(ui.getByTestId("intro-milestone-name"), "   Walk to the park  ")
    fireEvent.press(ui.getByTestId("intro-milestone-save"))
    fireEvent.press(ui.getByTestId("intro-milestone-save"))
    expect(besideApi.createIntroMilestone).toHaveBeenCalledTimes(1)
    expect(besideApi.createIntroMilestone).toHaveBeenCalledWith(base.id, "Walk to the park")
    expect(ui.queryByTestId("intro-milestone-pending")).toBeNull()
    await act(async () => confirm(pinned))
    expect(ui.getByTestId("intro-milestone-pending")).toBeTruthy()
    expect(ui.getByText("Walk to the park")).toBeTruthy()
    expect(ui.queryByTestId("intro-return-board-guide", {includeHiddenElements:true})).toBeNull()
    fireEvent.press(ui.getByTestId("intro-milestone-pending"))
    expect(ui.navigation.navigate).toHaveBeenCalledWith("ActivityDetail", {
      activityId: "new-activity",
    })
    tapFixture("bulletin")
    expect(besideApi.completeIntroWalk).not.toHaveBeenCalled()
    fireEvent.press(ui.getByTestId("bulletin-close"))
    expect(ui.queryByTestId("tour-learn-board")).toBeNull()
    expect(ui.getByTestId("tour-invite")).toBeTruthy()
    ui.unmount()
    // On reload the activity is in /state too, but it must not appear twice.
    jest
      .mocked(besideApi.state)
      .mockResolvedValue({
        ...state,
        activities: [{ ...earnedState.activities[0]!, id: "new-activity" }],
      })
    const reopened = prepare(pinned)
    await waitFor(() => expect(reopened.getByTestId("tour-invite")).toBeTruthy())
    tapFixture("bulletin")
    expect(reopened.getByTestId("intro-milestone-pending")).toBeTruthy()
    expect(reopened.getByText("Walk to the park")).toBeTruthy()
    expect(reopened.queryByTestId("bulletin-activity-new-activity")).toBeNull()
    expect(reopened.getByTestId("intro-return-board-guide", {includeHiddenElements:true})).toBeTruthy()
    fireEvent.press(reopened.getByTestId("intro-milestone-pending"))
    expect(reopened.navigation.navigate).toHaveBeenCalledWith("ActivityDetail", {
      activityId: "new-activity",
      guideMilestoneId: "real-id",
    })
    expect(besideApi.createIntroMilestone).toHaveBeenCalledTimes(1)
  })
  it("rejects a blank draft, keeps an edited name on network failure, and cancel does not create a milestone", async () => {
    const ui = prepare()
    await chooseBoard(ui)
    const field = ui.getByTestId("intro-milestone-name")
    fireEvent.changeText(field, "   ")
    expect(ui.getByTestId("intro-milestone-save")).toBeDisabled()
    fireEvent.press(ui.getByTestId("intro-milestone-save"))
    expect(besideApi.createIntroMilestone).not.toHaveBeenCalled()
    fireEvent.changeText(field, "Read a chapter")
    jest.mocked(besideApi.createIntroMilestone).mockRejectedValueOnce(new Error("offline"))
    await act(async () => fireEvent.press(ui.getByTestId("intro-milestone-save")))
    expect(field.props.value).toBe("Read a chapter")
    expect(ui.getByText(translate("islandTour:milestoneError"))).toBeTruthy()
    fireEvent.press(ui.getByTestId("intro-milestone-cancel"))
    expect(ui.queryByTestId("bulletin-board-sheet")).toBeNull()
    expect(ui.getByTestId("tour-learn-board")).toBeTruthy()
    expect(besideApi.createIntroMilestone).toHaveBeenCalledTimes(1)
  })
  it("does not show the solo lesson with a guest already present, even though only one account is eligible", async () => {
    const ui = prepare(solo, ["alice", "bob"])
    await waitForWorld()
    expect(ui.getByTestId("tour-invite")).toBeTruthy()
    expect(ui.queryByTestId("tour-learn-board")).toBeNull()
  })
  it.each([
    ["no oak", { ...solo, oak: null }],
    ["walk not yet earned", { ...solo, introReward: { points: 10, earned: false } }],
    [
      "cooperative milestone already started",
      {
        ...solo,
        firstTour: { ...solo.firstTour!, started: true, milestoneId: "m", rewardId: "r" },
      },
    ],
    ["backend without the lesson", { ...solo, introMilestone: undefined }],
  ] as const)("does not offer the solo editor when ineligible: %s", async (_, garden) => {
    const ui = prepare(garden)
    await waitForWorld()
    expect(ui.queryByTestId("tour-learn-board")).toBeNull()
    expect(besideApi.createIntroMilestone).not.toHaveBeenCalled()
  })
  it("never exposes the editor to an invited visitor", async () => {
    const auth = jest.mocked(useAuth).getMockImplementation()!()
    jest
      .mocked(useAuth)
      .mockReturnValue({ ...auth, user: { ...auth.user!, email: null, isGuest: true } })
    const ui = prepare(solo)
    await waitForWorld()
    expect(ui.getByTestId("tour-inspect")).toBeTruthy()
    expect(ui.queryByTestId("tour-learn-board")).toBeNull()
    tapFixture("bulletin")
    expect(ui.queryByTestId("intro-milestone-name")).toBeNull()
  })
  it("renders a completed milestone as completed without offering to create another", async () => {
    const ui = prepare({
      ...solo,
      introMilestone: { id: "done", name: "Visit the library", completed: true },
    })
    await waitForWorld()
    expect(ui.queryByTestId("tour-learn-board")).toBeNull()
    tapFixture("bulletin")
    expect(ui.getByTestId("intro-milestone-completed")).toBeTruthy()
    expect(ui.queryByTestId("intro-return-board-guide", {includeHiddenElements:true})).toBeNull()
    expect(ui.queryByTestId("intro-milestone-pending")).toBeNull()
  })
})
