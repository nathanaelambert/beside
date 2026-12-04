import { AppState } from "react-native"
import { ApiError, type ApiHomebase, type ApiState } from "@beside/api-client"
import { act, renderHook, waitFor } from "@testing-library/react-native"

import { besideApi } from "@/services/api/beside"
import { loadString, saveString } from "@/utils/storage"

import { prewarmHomeIsland } from "./scene"
import { useHomeArchipelago } from "./useHomeArchipelago"

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void) =>
    jest.requireActual("react").useEffect(callback, [callback]),
}))
jest.mock("@/services/api/beside", () => ({
  besideApi: {
    homebases: jest.fn(),
    state: jest.fn(),
    homebaseGarden: jest.fn(),
    watchHomebase: jest.fn(),
  },
}))
jest.mock("@/utils/storage", () => ({ loadString: jest.fn(), saveString: jest.fn() }))

// The shared island raster is built once per test file, outside any render.
beforeAll(prewarmHomeIsland)

const gardenLayout = { layoutId: "meadow-v1" as const, expansions: [] }
const emptyGarden = { ...gardenLayout, oak: null, rewards: [] }

const bases: ApiHomebase[] = [
  { id: "family", name: "Family", memberIds: ["you", "sam"], inviteCode: "unused" },
  { id: "project", name: "Project Beside", memberIds: ["you", "lee"], inviteCode: "unused" },
  { id: "crew", name: "Climbing crew", memberIds: ["you", "sam", "lee"], inviteCode: "unused" },
]
const state = {
  memberships: bases.flatMap((base) =>
    base.memberIds.map((userId) => ({ id: `${base.id}-${userId}`, connectionId: base.id, userId })),
  ),
  users: [
    { id: "you", name: "Mosaab" },
    { id: "sam", name: "Sam" },
    { id: "lee", name: "Lee" },
  ],
  activities: [
    { id: "a-family", name: "Read", connectionId: "family", createdAt: "2026-11-01" },
    { id: "a-project", name: "Build", connectionId: "project", createdAt: "2026-11-02" },
  ],
  rewards: [
    { id: "r-family", homebaseId: "family", itemId: "sunflower", obtainedAt: "2026-11-01" },
  ],
  milestones: [],
} as unknown as ApiState

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(loadString).mockReturnValue(null)
  jest.mocked(besideApi.homebases).mockResolvedValue(bases)
  jest.mocked(besideApi.watchHomebase).mockRejectedValue(new ApiError(404, "Not available"))
  jest.mocked(besideApi.state).mockResolvedValue(state)
  jest.mocked(besideApi.homebaseGarden).mockImplementation(async (id) => ({
    ...gardenLayout,
    oak: null,
    rewards:
      id === "family"
        ? [
            {
              rewardId: "r-family",
              itemId: "sunflower",
              x: 104,
              y: 104,
              placedByUserId: "you",
              placedAt: "2026-11-01",
            },
          ]
        : [],
  }))
})

it("loads every garden and scopes members and earned rewards to each base", async () => {
  const { result } = renderHook(() => useHomeArchipelago("you", undefined, 0))
  await waitFor(() => expect(result.current.busy).toBe(false), { timeout: 5000 })
  // Membership order, not focus order: islands keep their places on the map.
  expect(result.current.islands.map((i) => i.homebase.id)).toEqual(["family", "project", "crew"])
  expect(jest.mocked(besideApi.homebaseGarden).mock.calls.map(([id]) => id)).toEqual([
    "family",
    "project",
    "crew",
  ])
  const family = result.current.islands.find((i) => i.homebase.id === "family")!
  const project = result.current.islands.find((i) => i.homebase.id === "project")!
  expect(family.members.map((member) => member.id)).toEqual(["you", "sam"])
  expect(family.scene.drawables.some((d) => d.key.startsWith("house-"))).toBe(false)
  expect(project.scene.drawables.some((d) => d.key.startsWith("house-"))).toBe(false)
  expect(family.layer.drawables.some((d) => d.key === "reward-r-family")).toBe(true)
  expect(project.layer.drawables.some((d) => d.key === "reward-r-family")).toBe(false)
  expect(family.layer.drawables.some((d) => d.key === "jetty")).toBe(true)
})

it("restores per-user focus, honors a route, and keeps positions fixed after travel", async () => {
  jest.mocked(loadString).mockReturnValue("crew")
  const { result, rerender } = renderHook(
    ({ connectionId }: { connectionId?: string }) => useHomeArchipelago("you", connectionId, 0),
    { initialProps: {} },
  )
  await waitFor(() => expect(result.current.busy).toBe(false))
  expect(loadString).toHaveBeenCalledWith("homebase.focus.you")
  expect(result.current.focused?.homebase.id).toBe("crew")
  const offsets = result.current.islands.map((i) => i.layer.offset)
  act(() => result.current.focusIsland("family"))
  expect(saveString).toHaveBeenLastCalledWith("homebase.focus.you", "family")
  expect(result.current.islands.map((i) => i.layer.offset)).toEqual(offsets)
  rerender({ connectionId: "project" })
  expect(result.current.focused?.homebase.id).toBe("project")
  expect(besideApi.homebases).toHaveBeenCalledTimes(1)
})

it("keeps the original single-island scene and refreshes only the planted garden data", async () => {
  jest.mocked(besideApi.homebases).mockResolvedValue([bases[0]!])
  const { result } = renderHook(() => useHomeArchipelago("you", "family", 0))
  await waitFor(() => expect(result.current.busy).toBe(false))
  const original = result.current.focused!
  expect(original.layer.offset).toEqual({ x: 0, y: 0 })
  expect(original.layer.sign).toBeUndefined()
  expect(original.layer.drawables).toBe(original.scene.drawables)
  act(() =>
    result.current.beginGardenUpdate("family")({
      ...gardenLayout,
      oak: { x: 72, y: 88, itemId: "oak-tree" },
      rewards: [],
    }),
  )
  expect(result.current.focused?.scene.drawables.some((d) => d.key === "starter-oak")).toBe(true)
})

it("preserves other gardens when one request fails", async () => {
  jest.mocked(besideApi.homebaseGarden).mockImplementation(async (id) => {
    if (id === "family") throw new ApiError(500, "Unavailable")
    return emptyGarden
  })
  const { result } = renderHook(() => useHomeArchipelago("you", undefined, 0))
  await waitFor(() => expect(result.current.busy).toBe(false))
  expect(result.current.error).toContain("garden decorations")
  expect(result.current.islands.find((i) => i.homebase.id === "project")?.garden).toBeDefined()
  expect(result.current.islands).toHaveLength(3)
})

it("renders no unplaced rewards or catalog decorations, and preserves every saved anchor", async () => {
  jest.mocked(besideApi.homebaseGarden).mockImplementation(async (id) => ({
    ...gardenLayout,
    oak: null,
    rewards:
      id === "project"
        ? Array.from({ length: 10 }, (_, i) => ({
            rewardId: `saved-${i}`,
            itemId: "sunflower",
            x: 80 + i * 8,
            y: 104,
            placedByUserId: "you",
            placedAt: "2026-11-01",
          }))
        : [],
  }))
  const { result } = renderHook(() => useHomeArchipelago("you", undefined, 0))
  await waitFor(() => expect(result.current.busy).toBe(false))
  const family = result.current.islands.find((i) => i.homebase.id === "family")!
  const project = result.current.islands.find((i) => i.homebase.id === "project")!
  expect(family.items.every((item) => ["oak-tree", "pine-tree"].includes(item.itemId))).toBe(true)
  expect(family.scene.drawables.some((d) => d.key === "reward-r-family")).toBe(false)
  expect(project.scene.drawables.filter((d) => d.key.startsWith("reward-"))).toHaveLength(10)
  expect(
    project.items.filter((item) => item.key.startsWith("reward-")).map((item) => item.x),
  ).toEqual(Array.from({ length: 10 }, (_, i) => 80 + i * 8))
})

it("keeps a late mutation on its own island and rejects older mutation responses", async () => {
  const { result } = renderHook(() => useHomeArchipelago("you", undefined, 0))
  await waitFor(() => expect(result.current.busy).toBe(false))
  const oldWrite = result.current.beginGardenUpdate("family")
  const latestWrite = result.current.beginGardenUpdate("family")
  const saved = {
    ...gardenLayout,
    oak: { x: 104, y: 104, itemId: "oak-tree" as const },
    rewards: [],
  }
  act(() => result.current.focusIsland("project"))
  act(() => {
    expect(latestWrite(saved)).toBe(true)
  })
  act(() => {
    expect(oldWrite(emptyGarden)).toBe(false)
  })
  expect(result.current.focused?.homebase.id).toBe("project")
  expect(result.current.focused?.garden?.oak).toBeNull()
  expect(result.current.islands.find((i) => i.homebase.id === "family")?.garden).toEqual(saved)
})

it("does not overwrite a save with a garden refresh already in flight", async () => {
  const { result, rerender } = renderHook(
    ({ attempt }: { attempt: number }) => useHomeArchipelago("you", undefined, attempt),
    {
      initialProps: { attempt: 0 },
    },
  )
  await waitFor(() => expect(result.current.busy).toBe(false))
  const save = result.current.beginGardenUpdate("family")
  let resolve!: (garden: typeof emptyGarden) => void
  const refresh = new Promise<typeof emptyGarden>((done) => {
    resolve = done
  })
  jest
    .mocked(besideApi.homebaseGarden)
    .mockImplementation(async (id) => (id === "family" ? refresh : emptyGarden))
  rerender({ attempt: 1 })
  await waitFor(() => expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(6))
  const saved = {
    ...gardenLayout,
    oak: { x: 104, y: 104, itemId: "oak-tree" as const },
    rewards: [],
  }
  act(() => {
    save(saved)
  })
  await act(async () => resolve(emptyGarden))
  await waitFor(() => expect(result.current.busy).toBe(false))
  expect(result.current.islands.find((i) => i.homebase.id === "family")?.garden).toEqual(saved)
})

it("honors a route changed while the first gardens are loading", async () => {
  let resolve!: (garden: typeof emptyGarden) => void
  const pending = new Promise<typeof emptyGarden>((done) => {
    resolve = done
  })
  jest.mocked(besideApi.homebaseGarden).mockReturnValue(pending)
  const { result, rerender } = renderHook(
    ({ connectionId }: { connectionId: string }) => useHomeArchipelago("you", connectionId, 0),
    {
      initialProps: { connectionId: "family" },
    },
  )
  await waitFor(() => expect(besideApi.homebaseGarden).toHaveBeenCalledTimes(3))
  rerender({ connectionId: "crew" })
  await act(async () => resolve(emptyGarden))
  await waitFor(() => expect(result.current.busy).toBe(false))
  expect(result.current.focused?.homebase.id).toBe("crew")
})

it("reconciles only the affected island, keeps other scene references, and retries garden failures", async () => {
  jest.useFakeTimers()
  const originalAppState = AppState.currentState
  AppState.currentState = "active"
  try {
    const roster = [
      { id: "you", name: "Alder" },
      { id: "sam", name: "Sam" },
    ]
    const baseline = {
      membersVersion: "before",
      joinCursor: "99",
      gardenRevision: "0",
      members: roster,
      joinedUserIds: [],
    }
    const visitor = { id: "new-visitor", name: "Willow" }
    const earned = [
      { id: "future-house", itemId: "cozy-cottage", obtainedAt: "2026-11-27T15:00:00.000Z" },
    ]
    jest.mocked(besideApi.homebaseGarden).mockResolvedValue({ ...emptyGarden, revision: "0" })
    let emit!: Parameters<typeof besideApi.watchHomebase>[2]
    let down!: (error: Error) => void
    let subscriptions = 0
    jest.mocked(besideApi.watchHomebase).mockImplementation(async (_id, _signal, fn) => {
      emit = fn
      await emit(
        ++subscriptions === 1
          ? baseline
          : { ...baseline, members: [...roster, visitor], gardenRevision: "1" },
      )
      await new Promise<void>((_, reject) => {
        down = reject
      })
    })
    const { result } = renderHook(() => useHomeArchipelago("you", "family", 0))
    await waitFor(() => expect(result.current.focused?.members).toEqual(roster))
    const project = result.current.islands[1]!
    const family = result.current.focused
    jest
      .mocked(besideApi.homebaseGarden)
      .mockRejectedValueOnce(new Error("timed out"))
      .mockResolvedValueOnce({ ...emptyGarden, revision: "1", unplacedRewards: earned })
    await act(async () => {
      await emit({
        ...baseline,
        members: [...roster, visitor],
        joinedUserIds: [visitor.id],
        gardenRevision: "1",
      }).catch(down)
    })
    expect(result.current.focused?.members).toEqual([...roster, visitor])
    expect(result.current.focused).not.toBe(family)
    expect(result.current.arrival?.id).toBe(visitor.id)
    expect(result.current.islands[1]).toBe(project)
    await act(async () => jest.advanceTimersByTimeAsync(1500))
    expect(result.current.focused?.waitingRewards).toEqual(earned)
    expect(result.current.islands[1]).toBe(project)
    await act(async () => jest.advanceTimersByTimeAsync(1500))
    expect(jest.mocked(besideApi.homebaseGarden).mock.calls.map(([id]) => id)).toEqual([
      "family",
      "project",
      "crew",
      "family",
      "family",
    ])
    expect(besideApi.state).toHaveBeenCalledTimes(1)

    // The follow-up for revision 2 is overtaken by a local write at revision 3.
    let finishRead!: (garden: { revision: string } & typeof emptyGarden) => void
    jest.mocked(besideApi.homebaseGarden).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRead = resolve
        }),
    )
    let pending!: Promise<void>
    await act(async () => {
      pending = emit({ ...baseline, members: undefined, gardenRevision: "2" })
    })
    const saved = {
      ...emptyGarden,
      revision: "3",
      oak: { itemId: "oak-tree" as const, x: 104, y: 104 },
    }
    act(() => result.current.beginGardenUpdate("family")(saved))
    await act(async () => {
      finishRead({ ...emptyGarden, revision: "2" })
      await pending
    })
    expect(result.current.focused?.garden).toBe(saved)
    expect(result.current.islands[1]).toBe(project)
  } finally {
    AppState.currentState = originalAppState
    jest.useRealTimers()
  }
})
