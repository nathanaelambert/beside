import { AppState, type AppStateStatus } from "react-native"
import { ApiError, type HomebaseLive } from "@beside/api-client"
import { act, renderHook } from "@testing-library/react-native"

import { besideApi } from "@/services/api/beside"

import { islandGreetingDurationMs, useHomebaseLive } from "./useHomebaseLive"

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void) =>
    jest.requireActual("react").useEffect(callback, [callback]),
}))
jest.mock("@/services/api/beside", () => ({
  besideApi: { watchHomebase: jest.fn(), homebaseLive: jest.fn() },
}))

const first = { id: "viewer", name: "Wren" }
const guest = { id: "guest", name: "Robin" }
const baseline: HomebaseLive = {
  membersVersion: "v1",
  joinCursor: "8",
  gardenRevision: "2",
  members: [first],
  joinedUserIds: [],
}
const joined: HomebaseLive = {
  membersVersion: "v2",
  joinCursor: "31",
  gardenRevision: "2",
  members: [first, guest],
  joinedUserIds: [guest.id],
}
const flush = () => act(async () => undefined)
const advance = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms))
const handlers = () => ({ onMembers: jest.fn(), onGarden: jest.fn().mockResolvedValue(undefined) })

const originalAppState = AppState.currentState
beforeEach(() => {
  jest.useFakeTimers()
  AppState.currentState = "active"
  jest.mocked(besideApi.watchHomebase).mockReset()
  jest.mocked(besideApi.homebaseLive).mockReset()
})

afterEach(() => {
  AppState.currentState = originalAppState
  jest.restoreAllMocks()
  jest.useRealTimers()
})

it("does not poll when idle, greets pushed arrivals and reconnects silently", async () => {
  const callbacks = handlers()
  let publish!: Parameters<typeof besideApi.watchHomebase>[2], disconnect!: () => void
  jest.mocked(besideApi.watchHomebase).mockImplementation((_id, _signal, receive) => {
    publish = receive
    return new Promise((resolve) => {
      disconnect = resolve
    })
  })
  const { result, unmount } = renderHook(() =>
    useHomebaseLive({ islandId: "shore", viewerId: first.id, ...callbacks }),
  )
  await act(() => publish(baseline))
  await advance(120_000)
  expect(besideApi.watchHomebase).toHaveBeenCalledTimes(1)
  expect(callbacks.onMembers).toHaveBeenCalledTimes(1)
  await act(() => publish(joined))
  expect(result.current.arrival?.name).toBe(guest.name)
  await advance(islandGreetingDurationMs)
  await act(async () => disconnect())
  await advance(1500)
  expect(besideApi.watchHomebase).toHaveBeenCalledTimes(2)
  await act(() => publish(joined))
  expect(result.current.arrival).toBeUndefined()
  const scope = jest.mocked(besideApi.watchHomebase).mock.calls[1]![1]
  unmount()
  expect(scope.aborted).toBe(true)
})
it("aborts on background, ignores late events and stops on revoked access", async () => {
  const callbacks = handlers()
  let change!: (state: AppStateStatus) => void, late!: Parameters<typeof besideApi.watchHomebase>[2]
  jest.spyOn(AppState, "addEventListener").mockImplementation((_name, fn) => {
    change = fn
    return { remove: jest.fn() }
  })
  jest
    .mocked(besideApi.watchHomebase)
    .mockImplementationOnce((_id, _signal, fn) => {
      late = fn
      return new Promise(() => undefined)
    })
    .mockRejectedValue(new ApiError(401, "Revoked"))
  renderHook(() => useHomebaseLive({ islandId: "shore", viewerId: first.id, ...callbacks }))
  act(() => change("background"))
  await act(() => late(joined))
  expect(callbacks.onMembers).not.toHaveBeenCalled()
  act(() => change("active"))
  await flush()
  await advance(120_000)
  expect(besideApi.watchHomebase).toHaveBeenCalledTimes(2)
})

it("locks building until the rendered garden reaches the reconnected stream revision", async () => {
  const callbacks = handlers()
  let emit!: Parameters<typeof besideApi.watchHomebase>[2]
  let drop!: () => void
  jest.mocked(besideApi.watchHomebase).mockImplementation((_id, _signal, receive) => {
    emit = receive
    return new Promise<void>((done) => {
      drop = done
    })
  })
  const hook = renderHook(
    ({ revision }: { revision: string }) =>
      useHomebaseLive({
        islandId: "shore",
        viewerId: first.id,
        gardenRevision: revision,
        ...callbacks,
      }),
    { initialProps: { revision: "2" } },
  )
  expect(hook.result.current.buildStatus).toBe("syncing")
  await act(() => emit(baseline))
  expect(hook.result.current.buildStatus).toBe("ready")
  await act(async () => drop())
  expect(hook.result.current.buildStatus).toBe("offline")
  await advance(1500)
  await act(() => emit({ ...baseline, gardenRevision: "3" }))
  // Signal received but no render with the authoritative placement yet.
  expect(hook.result.current.buildStatus).toBe("syncing")
  hook.rerender({ revision: "3" })
  expect(hook.result.current.buildStatus).toBe("ready")
  hook.unmount()
})

it("falls back to a one-shot live snapshot when SSE returns 503 so building stays unblocked", async () => {
  const callbacks = handlers()
  jest
    .mocked(besideApi.watchHomebase)
    .mockRejectedValue(new ApiError(503, "Island notifications unavailable."))
  jest.mocked(besideApi.homebaseLive).mockResolvedValue(baseline)
  const hook = renderHook(() =>
    useHomebaseLive({
      islandId: "shore",
      viewerId: first.id,
      gardenRevision: "2",
      ...callbacks,
    }),
  )
  await flush()
  expect(besideApi.homebaseLive).toHaveBeenCalledTimes(1)
  expect(callbacks.onMembers).toHaveBeenCalledWith("shore", [first])
  expect(callbacks.onGarden).toHaveBeenCalledWith("shore", "2", expect.any(AbortSignal))
  expect(hook.result.current.buildStatus).toBe("ready")
  // Does not keep retrying a 503 stream in the background.
  await advance(120_000)
  expect(besideApi.watchHomebase).toHaveBeenCalledTimes(1)
  hook.unmount()
})
