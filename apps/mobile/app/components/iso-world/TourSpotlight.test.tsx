import { StyleSheet } from "react-native"
import { fireEvent, render } from "@testing-library/react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"

import { ThemeProvider } from "@/theme/context"

import { TourSpotlight, tourMaskPath, tourWorldAnchor, type TourGuide } from "./TourSpotlight"

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useSharedValue: (v: unknown) => ({ value: v }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
  withDelay: (_: number, v: unknown) => v,
  withRepeat: (v: unknown) => v,
  withSequence: (v: unknown) => v,
  withTiming: (v: unknown) => v,
  cancelAnimation: jest.fn(),
}))
jest.mock("@/components/BesideMark", () => ({ PixelArtSprite: () => null }))

test("offsets the Skip guide control below the top safe-area inset and wires actions", () => {
  const onPress = jest.fn()
  const onSkip = jest.fn()
  const guide: TourGuide = { kind: "plant", label: "Plant here", onPress, onSkip }
  const camera = { value: { x: 10, y: 20, zoom: 1 } } as never
  const screen = render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 59, right: 0, bottom: 34, left: 0 },
      }}
    >
      <ThemeProvider>
        <TourSpotlight
          anchor={{ x: 100, y: 120 }}
          guide={guide}
          camera={camera}
          ratio={3}
          width={390}
          reduceMotion
        />
      </ThemeProvider>
    </SafeAreaProvider>,
  )
  const skip = screen.getByTestId("tour-world-skip")
  expect(StyleSheet.flatten(skip.props.style).top).toBe(67)
  fireEvent.press(screen.getByTestId("tour-world-target"))
  expect(onPress).toHaveBeenCalledTimes(1)
  fireEvent.press(skip)
  expect(onSkip).toHaveBeenCalledTimes(1)
})

test("builds an opposite-winding mask cutout and resolves anchor coordinates", () => {
  const path = tourMaskPath({ x: 50, y: 60 }, 2, 200)
  expect(path).toContain("M-150 -140")
  expect(path).toContain("M68.5 60")
  const island = {
    offset: { x: 10, y: 20 },
    map: { width: 1, height: 1, tiles: [] },
    drawables: [{ key: "starter-oak", baseX: 40, top: 10, baseY: 50 }],
  } as never
  expect(tourWorldAnchor(island, "visit")).toEqual({ x: 50, y: 50 })
})
