import type { HomebaseGarden } from "@beside/api-client"
import { act, renderHook } from "@testing-library/react-native"

import { tourCard, useFirstTourGuide } from "./useFirstTourGuide"

const g = {
  oak: null,
  rewards: [],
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
} as unknown as HomebaseGarden
const oak = { x: 88, y: 104, itemId: "oak-tree" } as NonNullable<HomebaseGarden["oak"]>
test("guides a member from an empty island without giving points for a guest", () => {
  expect(tourCard(g, false)?.action).toBe("plant")
  expect(tourCard({ ...g, oak }, false)?.action).toBe("invite")
  expect(tourCard({ ...g, oak }, true)?.action).toBe("inspect")
  expect(tourCard({ ...g, oak }, true, true)?.action).toBe("account")
})
test("only offers building after the committed island award", () => {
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
    tourCard({ ...g, oak, firstTour: { ...tour, points: 10, visits: 2 } }, false)?.action,
  ).toBe("build")
})

test("a live completion clears the map target, even for a visitor without private milestone data", () => {
  const island = { ...g, oak }
  const run = jest.fn(async () => {})
  const visitor = renderHook(
    ({ garden }: { garden: HomebaseGarden }) => useFirstTourGuide("visitor-a", garden, true, run),
    { initialProps: { garden: island as HomebaseGarden } },
  )
  expect(visitor.result.current.highlight?.kind).toBe("inspect")
  visitor.rerender({
    garden: {
      ...island,
      unplacedRewards: [
        { id: "earned", itemId: "cozy-cottage", obtainedAt: "2026-01-01T00:00:00Z" },
      ],
    },
  })
  expect(visitor.result.current.highlight).toBeUndefined()
  expect(run).not.toHaveBeenCalled()
})

test("skip and resume are per player/island and never perform the highlighted action", () => {
  const run = jest.fn(async () => {})
  const hook = renderHook(({ key }: { key: string }) => useFirstTourGuide(key, g, false, run), {
    initialProps: { key: "solo-test" },
  })
  act(() => hook.result.current.highlight?.onSkip())
  expect(hook.result.current.highlight).toBeUndefined()
  hook.rerender({ key: "another-island" })
  expect(hook.result.current.highlight?.kind).toBe("plant")
  hook.rerender({ key: "solo-test" })
  expect(hook.result.current.highlight).toBeUndefined()
  act(() => hook.result.current.minimize(false))
  expect(hook.result.current.highlight?.kind).toBe("plant")
  expect(run).not.toHaveBeenCalled()
})

test("inviting first teaches the mailbox; only its tap opens the sheet, once learned the shortcut is direct", async () => {
  const run = jest.fn(async () => {})
  const useMailboxTestGuide = () => useFirstTourGuide("mailbox-learn", { ...g, oak }, false, run)
  const ui = renderHook(useMailboxTestGuide)
  expect(ui.result.current.highlight).toBeUndefined()
  await act(async () => {
    await ui.result.current.press()
  })
  expect(ui.result.current.highlight?.kind).toBe("mailbox")
  expect(run).not.toHaveBeenCalled()
  await act(async () => {
    await ui.result.current.press()
  })
  expect(run).toHaveBeenCalledWith("invite")
  expect(ui.result.current.highlight).toBeUndefined()
  ui.unmount()
  const later = renderHook(useMailboxTestGuide)
  await act(async () => {
    await later.result.current.press()
  })
  expect(run).toHaveBeenCalledTimes(2)
})

test("skip, missing permission and a remote progression never open the invitation", async () => {
  const run = jest.fn(async () => {})
  const ui = renderHook(
    ({ eligible, allowed }: { eligible: number; allowed: boolean }) =>
      useFirstTourGuide(
        "mailbox-live",
        { ...g, oak, firstTour: { ...g.firstTour!, eligible } },
        false,
        run,
        allowed,
      ),
    { initialProps: { eligible: 1, allowed: false } },
  )
  expect(ui.result.current.card).toBeUndefined()
  ui.rerender({ eligible: 1, allowed: true })
  await act(async () => {
    await ui.result.current.press()
  })
  act(() => ui.result.current.highlight?.onSkip())
  act(() => ui.result.current.minimize(false))
  expect(ui.result.current.highlight).toBeUndefined()
  await act(async () => {
    await ui.result.current.press()
  })
  ui.rerender({ eligible: 2, allowed: true })
  expect(ui.result.current.highlight?.kind).toBe("create")
  ui.rerender({ eligible: 1, allowed: true })
  expect(ui.result.current.highlight).toBeUndefined()
  expect(run).not.toHaveBeenCalled()
})

describe("personal movement practice", () => {
  it("keeps planting first, never offers blocked grass, and skipping the lesson takes no action", () => {
    const run = jest.fn(async () => {})
    const island = { ...g, introReward: { earned: false, points: 10 } }
    const ui = renderHook(
      ({ planted, reachable }: { planted: boolean; reachable: boolean }) =>
        useFirstTourGuide(
          "solo-movement-practice",
          { ...island, oak: planted ? oak : null },
          false,
          run,
          true,
          reachable,
        ),
      { initialProps: { planted: false, reachable: true } },
    )
    expect(ui.result.current.highlight?.kind).toBe("plant")
    expect(ui.result.current.offerWalk).toBeUndefined()
    ui.rerender({ planted: true, reachable: false })
    expect(ui.result.current.offerWalk).toBeUndefined()
    ui.rerender({ planted: true, reachable: true })
    expect(ui.result.current.card?.action).toBe("invite")
    act(() => ui.result.current.offerWalk!())
    expect(ui.result.current.highlight?.kind).toBe("walk")
    act(() => ui.result.current.highlight!.onSkip())
    act(() => ui.result.current.minimize(false))
    expect(ui.result.current.highlight).toBeUndefined()
    expect(ui.result.current.card?.action).toBe("invite")
    expect(run).not.toHaveBeenCalled()
  })
})

it("drops the solo board target immediately on a changed roster and does not revive old intent", () => {
  const run = jest.fn(async () => {})
  const ui = renderHook(
    ({ alone }: { alone: boolean }) =>
      useFirstTourGuide(
        "solo-board-live",
        { ...g, oak, introReward: { points: 10, earned: true }, introMilestone: null },
        false,
        run,
        true,
        false,
        alone,
      ),
    { initialProps: { alone: true } },
  )
  act(() => ui.result.current.offerBoard!())
  expect(ui.result.current.highlight?.kind).toBe("board")
  ui.rerender({ alone: false })
  expect(ui.result.current.highlight).toBeUndefined()
  expect(ui.result.current.offerBoard).toBeUndefined()
  ui.rerender({ alone: true })
  expect(ui.result.current.highlight).toBeUndefined()
  expect(run).not.toHaveBeenCalled()
})
