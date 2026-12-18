import type { HomebaseGarden } from "@beside/api-client"
import { act, fireEvent, render, renderHook } from "@testing-library/react-native"

import { ThemeProvider } from "@/theme/context"
import { saveString } from "@/utils/storage"

import { FirstIslandTour } from "./FirstIslandTour"
import { invitationKey, tourCard, useFirstTourGuide } from "./useFirstTourGuide"

jest.mock("@/utils/storage", () => {
  const store = new Map<string, string>()
  return {
    loadString: (k: string) => store.get(k) ?? null,
    saveString: (k: string, v: string) => {
      store.set(k, v)
      return true
    },
    __reset: () => store.clear(),
  }
})

const storage = require("@/utils/storage") as { __reset: () => void }

const g = {
  oak: null,
  rewards: [],
  unplacedRewards: [],
  introWalkCompleted: true,
  introMilestone: null,
  firstTour: {
    eligible: 1,
    started: false,
    milestoneId: null,
    rewardId: null,
    visits: 0,
    required: 0,
    canVisit: false,
    awarded: false,
  },
} as unknown as HomebaseGarden

const oak = { x: 88, y: 104, itemId: "oak-tree" } as NonNullable<HomebaseGarden["oak"]>

beforeEach(() => {
  storage.__reset()
})

const solo = {
  guest: false,
  canInvite: true,
  canPin: true,
  invited: false,
  hasGuest: false,
  hasActivities: false,
}
const group = { ...solo, canPin: false }
const pair = { ...g.firstTour!, eligible: 2 }
const started = { ...pair, started: true, required: 2, visits: 1, milestoneId: "m", rewardId: "r" }
const earned = { ...g, oak, firstTour: { ...started, visits: 2, awarded: true } }
const placed = {
  ...earned,
  rewards: [{ rewardId: "r", itemId: "cozy-cottage", x: 88, y: 120 }],
} as HomebaseGarden
const perform = async () => undefined

test("solo players can pin or invite without learning to walk or sharing a code first", () => {
  expect(tourCard(g, solo)?.action).toBe("plant")
  expect(tourCard({ ...g, oak, introWalkCompleted: false }, solo)).toMatchObject({
    action: "board",
    alternative: "invite",
  })
  expect(tourCard({ ...g, oak }, { ...solo, canInvite: false })?.alternative).toBeUndefined()
  expect(tourCard({ ...g, oak }, { ...solo, hasActivities: true })).toBeUndefined()
  expect(tourCard({ ...g, oak }, { ...group, hasGuest: true })?.action).toBe("activities")
})

test("guests get people, never private activities, placement, or a forced upgrade", () => {
  for (const garden of [g, { ...g, oak }, earned, placed]) {
    expect(tourCard({ ...garden, firstTour: undefined }, { ...group, guest: true })?.action).toBe(
      "members",
    )
  }
})

test("team prompts follow live eligibility and placement, including arrivals after the roster froze", () => {
  expect(tourCard({ ...g, oak, firstTour: pair }, group)?.action).toBe("start")
  expect(tourCard({ ...g, oak, firstTour: { ...started, canVisit: true } }, group)?.action).toBe(
    "visit",
  )
  expect(tourCard({ ...g, oak, firstTour: started }, group)).toBeUndefined()
  expect(tourCard({ ...g, oak, firstTour: started }, { ...group, invited: true })?.action).toBe(
    "activities",
  )
  expect(tourCard(earned, group)?.action).toBe("build")
  expect(tourCard(placed, group)).toBeUndefined()
  expect(tourCard({ ...placed, firstTour: pair }, group)).toBeUndefined()
  expect(
    tourCard(
      { ...g, unplacedRewards: [{ id: "other", itemId: "oak-tree", obtainedAt: "date" }] },
      group,
    ),
  ).toBeUndefined()
})

test.each(["first", "island"])(
  "a fresh invite (%s) to an established island gets one board shortcut",
  async (marker) => {
    saveString(invitationKey("me"), marker)
    const useGuide = () => useFirstTourGuide("island", "me", placed, group, true, perform)
    const first = renderHook(useGuide)
    expect(first.result.current.card?.action).toBe("activities")
    expect(first.result.current.open).toBe(true)
    await act(async () => first.result.current.press("activities"))
    expect(first.result.current.open).toBe(false)
    first.unmount()
    expect(renderHook(useGuide).result.current.open).toBe(false)
  },
)

test("only visible prompts count, and hiding respects identity, island, reload and live progress", () => {
  const open = (id = "home", user = "me", visible = true, garden = g) =>
    renderHook(() => useFirstTourGuide(id, user, garden, solo, visible, perform))
  open("home", "me", false).unmount()
  const first = open()
  expect(first.result.current.open).toBe(true)
  first.unmount()
  const later = open()
  expect(later.result.current.open).toBe(false)
  act(() => later.result.current.resume())
  expect(later.result.current.open).toBe(true)
  act(() => later.result.current.dismiss())
  expect(later.result.current.open).toBe(false)
  expect(open("home", "me", true, { ...g, oak }).result.current.open).toBe(false)
  expect(open("other").result.current.open).toBe(true)
  expect(open("home", "them").result.current.open).toBe(true)
})

test("respects legacy Skip and Done preferences", () => {
  saveString("first-island-tour:old:me", "hidden")
  saveString("first-island-tour:done:me:done", "yes")
  for (const id of ["old", "done"]) {
    expect(
      renderHook(() => useFirstTourGuide(id, "me", g, solo, true, perform)).result.current.open,
    ).toBe(false)
  }
})

test("blocks a stale build and double taps, and leaves retry available after failure", async () => {
  const action = jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  const { result } = renderHook(() => useFirstTourGuide("home", "me", earned, group, true, action))
  const view = (status: "offline" | "syncing" | "ready") => (
    <ThemeProvider>
      <FirstIslandTour guide={result.current} buildStatus={status} bottom={14} />
    </ThemeProvider>
  )
  const screen = render(view("offline"))
  fireEvent.press(screen.getByTestId("tour-build"))
  screen.rerender(view("syncing"))
  fireEvent.press(screen.getByTestId("tour-build"))
  expect(action).not.toHaveBeenCalled()
  await act(async () => {
    await Promise.all([result.current.press("build"), result.current.press("build")])
  })
  expect(action).toHaveBeenCalledTimes(1)
  expect(result.current.error).toBe(true)
  await act(async () => result.current.press("build"))
  expect(result.current.error).toBe(false)
})
