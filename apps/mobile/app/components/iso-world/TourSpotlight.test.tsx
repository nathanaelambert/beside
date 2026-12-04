import { fireEvent, render } from "@testing-library/react-native"
import type { SharedValue } from "react-native-reanimated"
import { withTiming } from "react-native-reanimated"

import { ThemeProvider } from "@/theme/context"

import { islandPoint, type IslandLayer } from "./archipelago"
import { mapFrame } from "./projection"
import { fixtureKey, type Drawable } from "./scene"
import { tileMapFromRows } from "./tilemap"
import { TourSpotlight, tourWorldAnchor } from "./TourSpotlight"

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useAnimatedStyle: (style: () => unknown) => style(),
  useSharedValue: (value: unknown) => require("react").useState(() => ({ value }))[0],
  withTiming: jest.fn((n: number) => n),
  withRepeat: jest.fn((n: number) => n),
  withSequence: jest.fn((n: number) => n),
  withDelay: jest.fn((_delay: number, n: number) => n),
  cancelAnimation: jest.fn(),
}))
jest.mock("@/components/BesideMark", () => ({ PixelArtSprite: () => null }))

const target = (key: string, baseX: number) => ({ key, baseX, baseY: 40, top: 10 }) as Drawable
const island: IslandLayer = {
  key: "island",
  frame: mapFrame(2, 2),
  map: tileMapFromRows(["..", ".."]),
  drawables: [
    target("starter-oak", 10),
    target(fixtureKey("bulletin"), 50),
    target(fixtureKey("crate"), 80),
    target(fixtureKey("mailbox"), 90),
  ],
  offset: { x: 100, y: 200 },
}

it("aims at the chosen patch instead of the crate and includes this island's offset", () => {
  expect(tourWorldAnchor(island, "plant", { col: 1, row: 0 })).toEqual(
    islandPoint(island, 1.5, 0.5),
  )
  expect(tourWorldAnchor(island, "plant")).toEqual({ x: 180, y: 225 })
})
it("points the invitation at the actual mailbox and never falls back to the oak", () => {
  expect(tourWorldAnchor(island, "mailbox")).toEqual({ x: 190, y: 225 })
  expect(
    tourWorldAnchor({ ...island, drawables: island.drawables.slice(0, 1) }, "mailbox"),
  ).toBeUndefined()
})
it("anchors every oak action to its visible body; only a guest inspection falls back to the board", () => {
  for (const action of ["inspect", "visit", "tend", "create"] as const)
    expect(tourWorldAnchor(island, action)).toEqual({ x: 110, y: 225 })
  const empty = { ...island, drawables: island.drawables.slice(1) }
  expect(tourWorldAnchor(empty, "inspect")).toEqual({ x: 150, y: 225 })
  expect(tourWorldAnchor(empty, "visit")).toBeUndefined()
})

it("uses an accessible target and explicit exit without animation when reduced motion is set", () => {
  const onPress = jest.fn(),
    onSkip = jest.fn()
  const camera = { value: { x: 0, y: 0, zoom: 1 } } as SharedValue<{
    x: number
    y: number
    zoom: number
  }>
  jest.mocked(withTiming).mockClear()
  const ui = render(
    <ThemeProvider>
      <TourSpotlight
        anchor={{ x: 100, y: 100 }}
        ratio={2}
        width={350}
        camera={camera}
        reduceMotion
        guide={{ kind: "plant", label: "Plant here", onPress, onSkip }}
      />
    </ThemeProvider>,
  )
  expect(withTiming).not.toHaveBeenCalled()
  fireEvent.press(ui.getByRole("button", { name: "Plant here" }))
  expect(onPress).toHaveBeenCalledTimes(1)
  fireEvent.press(ui.getByTestId("tour-world-skip"))
  expect(onSkip).toHaveBeenCalledTimes(1)
})

it("anchors the solo board lesson to the actual bulletin, never the oak or mailbox", () => {
  expect(tourWorldAnchor(island, "board")).toEqual({ x: 150, y: 225 })
  expect(
    tourWorldAnchor(
      { ...island, drawables: island.drawables.filter((d) => d.key !== fixtureKey("bulletin")) },
      "board",
    ),
  ).toBeUndefined()
})
