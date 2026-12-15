import type { HomebaseGarden } from "@beside/api-client"
import { act, fireEvent, render, renderHook } from "@testing-library/react-native"

import { ThemeProvider } from "@/theme/context"

import { FirstIslandTour } from "./FirstIslandTour"
import { tourCard, useFirstTourGuide } from "./useFirstTourGuide"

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

test("guides a member from an empty island and a guest without points", () => {
  expect(tourCard(g, false)?.action).toBe("plant")
  expect(tourCard({ ...g, oak }, false)?.action).toBe("invite")
  expect(tourCard({ ...g, oak }, true)?.action).toBe("inspect")
  expect(tourCard({ ...g, oak }, true, true)?.action).toBe("account")
})

test("only offers building after the committed cottage award and marks finish cleanly", () => {
  const tour = {
    ...g.firstTour!,
    eligible: 2,
    started: true,
    milestoneId: "m",
    rewardId: "r",
    required: 2,
    visits: 1,
  }
  expect(tourCard({ ...g, oak, firstTour: { ...tour, canVisit: true } }, false)?.action).toBe(
    "visit",
  )
  expect(tourCard({ ...g, oak, firstTour: tour }, false)?.action).toBeUndefined()
  expect(
    tourCard({ ...g, oak, firstTour: { ...tour, awarded: true, visits: 2 } }, false)?.action,
  ).toBe("build")
  const finished = tourCard(
    {
      ...g,
      oak,
      rewards: [
        { rewardId: "r", itemId: "cozy-cottage", x: 104, y: 104 },
      ] as HomebaseGarden["rewards"],
      firstTour: { ...tour, awarded: true, visits: 2 },
    },
    false,
  )
  expect(finished?.finish).toBe(true)
  expect(finished?.title).not.toMatch(/point/i)
  expect(finished?.detail).not.toMatch(/point/i)
})

test("retires completely on Done and never leaks a walk card onto established islands", () => {
  const tour = {
    ...g.firstTour!,
    eligible: 2,
    started: true,
    milestoneId: "m",
    rewardId: "r",
    required: 2,
    visits: 2,
    awarded: true,
  }
  const finishedGarden: HomebaseGarden = {
    ...g,
    oak,
    introWalkCompleted: true,
    rewards: [
      { rewardId: "r", itemId: "cozy-cottage", x: 104, y: 104 },
    ] as HomebaseGarden["rewards"],
    firstTour: tour,
  }
  const { result } = renderHook(() =>
    useFirstTourGuide("island:user", finishedGarden, false, async () => undefined),
  )
  expect(result.current.card?.finish).toBe(true)
  act(() => result.current.retire())
  expect(result.current.card).toBeUndefined()

  // Established island with an ordinary keepsake should never show a fallback walk card.
  const established: HomebaseGarden = {
    ...g,
    oak,
    introWalkCompleted: true,
    rewards: [
      { rewardId: "other-reward", itemId: "sunflower", x: 104, y: 104 },
    ] as HomebaseGarden["rewards"],
  }
  const { result: est } = renderHook(() =>
    useFirstTourGuide("other:user", established, false, async () => undefined),
  )
  expect(est.current.card).toBeUndefined()
})

test("opens invite directly and offers at most one secondary action at a time", async () => {
  const onAction = jest.fn().mockResolvedValue(undefined)
  const soloBeforeWalk: HomebaseGarden = { ...g, oak, introWalkCompleted: false }
  const { result, rerender } = renderHook(
    ({ garden }: { garden: HomebaseGarden }) =>
      useFirstTourGuide("solo:u1", garden, false, onAction, true, true, true),
    { initialProps: { garden: soloBeforeWalk } },
  )
  // Offers walk first, not both walk and board simultaneously.
  expect(result.current.offerWalk).toBeDefined()
  expect(result.current.offerBoard).toBeUndefined()

  // Pressing Invite opens invite directly (no extra mailbox detour).
  await act(async () => result.current.press())
  expect(onAction).toHaveBeenCalledWith("invite")

  // Once the walk is completed, offers pinning the first milestone.
  rerender({ garden: { ...g, oak, introWalkCompleted: true } })
  expect(result.current.offerWalk).toBeUndefined()
  expect(result.current.offerBoard).toBeDefined()
})

test("renders compact caption without duplicate buttons when spotlight is active", () => {
  const { result } = renderHook(() => useFirstTourGuide("spot:u1", g, false, async () => undefined))
  const screen = render(
    <ThemeProvider>
      <FirstIslandTour guide={result.current} buildStatus="ready" hasSpotlight bottom={16} />
    </ThemeProvider>,
  )
  expect(screen.getByTestId("first-island-tour")).toBeTruthy()
  expect(screen.queryByTestId("tour-plant")).toBeNull()
})

test("renders Done button on finish card and permanently retires on press", () => {
  const tour = {
    ...g.firstTour!,
    eligible: 2,
    started: true,
    milestoneId: "m",
    rewardId: "r",
    required: 2,
    visits: 2,
    awarded: true,
  }
  const finishedGarden: HomebaseGarden = {
    ...g,
    oak,
    rewards: [
      { rewardId: "r", itemId: "cozy-cottage", x: 104, y: 104 },
    ] as HomebaseGarden["rewards"],
    firstTour: tour,
  }
  const Harness = () => {
    const guide = useFirstTourGuide("finish:u1", finishedGarden, false, async () => undefined)
    return <FirstIslandTour guide={guide} buildStatus="ready" bottom={16} />
  }
  const screen = render(
    <ThemeProvider>
      <Harness />
    </ThemeProvider>,
  )
  expect(screen.getByTestId("tour-finish-done")).toBeTruthy()
  fireEvent.press(screen.getByTestId("tour-finish-done"))
  expect(screen.queryByTestId("first-island-tour")).toBeNull()
  expect(screen.queryByTestId("tour-resume")).toBeNull()
})
