import { act, renderHook, waitFor } from "@testing-library/react-native"

import { useArchipelagoTravel } from "./useArchipelagoTravel"
import { avatarsForMembers } from "../pixel-world/avatars"

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void) =>
    jest.requireActual("react").useEffect(callback, [callback]),
}))
jest.mock("react-native-reanimated", () => ({ useReducedMotion: jest.fn(() => false) }))

const avatar = avatarsForMembers([{ id: "you", name: "Mosaab" }])[0]!

function setup(prepare = jest.fn(async (id: string) => ({ name: `Island ${id}` }))) {
  const onSwap = jest.fn()
  const onArrive = jest.fn()
  const onError = jest.fn()
  const hook = renderHook(() =>
    useArchipelagoTravel({ focusedId: "project", avatar, prepare, onSwap, onArrive, onError }),
  )
  return { ...hook, prepare, onSwap, onArrive, onError }
}

it("loads the destination first, then departs, swaps behind the mist and docks once", async () => {
  const { result, prepare, onSwap, onArrive } = setup()
  act(() => {
    expect(result.current.travel("family")).toBe(true)
  })
  expect(result.current.passage?.phase).toBe("loading")
  expect(prepare).toHaveBeenCalledWith("family")
  await waitFor(() => expect(result.current.passage?.phase).toBe("departing"))
  expect(result.current.passage).toMatchObject({
    toId: "family",
    destinationName: "Island family",
    avatar: { key: "you" },
  })
  // Only one passage at a time.
  act(() => {
    expect(result.current.travel("crew")).toBe(false)
  })
  expect(onSwap).not.toHaveBeenCalled()
  act(() => result.current.swap())
  expect(onSwap).toHaveBeenCalledWith("family")
  expect(result.current.passage?.phase).toBe("arriving")
  act(() => result.current.swap())
  expect(onSwap).toHaveBeenCalledTimes(1)
  expect(onArrive).not.toHaveBeenCalled()
  act(() => result.current.arrive())
  expect(onArrive).toHaveBeenCalledWith("family")
  expect(result.current.passage).toBeUndefined()
  act(() => result.current.arrive())
  expect(onArrive).toHaveBeenCalledTimes(1)
})

it("leaves the current island untouched when the destination cannot load", async () => {
  const { result, onSwap, onArrive, onError } = setup(
    jest.fn(async (_id: string): Promise<{ name: string }> => {
      throw new Error("Offline")
    }),
  )
  act(() => {
    result.current.travel("family")
  })
  await waitFor(() => expect(result.current.passage).toBeUndefined())
  expect(onError).toHaveBeenCalledWith("family")
  expect(onSwap).not.toHaveBeenCalled()
  expect(onArrive).not.toHaveBeenCalled()
})

it("skips straight to the docked destination, swapping first if still departing", async () => {
  const { result, onSwap, onArrive } = setup()
  act(() => {
    result.current.travel("crew")
  })
  // Skipping while the garden loads does nothing.
  act(() => result.current.skip())
  expect(onArrive).not.toHaveBeenCalled()
  await waitFor(() => expect(result.current.passage?.phase).toBe("departing"))
  act(() => result.current.skip())
  expect(onSwap).toHaveBeenCalledWith("crew")
  expect(onArrive).toHaveBeenCalledWith("crew")
  expect(result.current.passage).toBeUndefined()
})

it("ignores travel to the island you are already on", () => {
  const { result, prepare } = setup()
  act(() => {
    expect(result.current.travel("project")).toBe(false)
  })
  expect(prepare).not.toHaveBeenCalled()
})
