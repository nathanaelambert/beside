/**
 * @jest-environment jsdom
 * @jest-environment-options {"url":"https://beside-preview.vercel.app/home","customExportConditions":["require","node"]}
 */
import type { ComponentProps } from "react"
import { Platform } from "react-native"
import { fireEvent, render, screen } from "@testing-library/react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"

import { ThemeProvider } from "@/theme/context"

import { InviteQrSheet } from "./InviteQrSheet"
import { avatars } from "./pixel-world/avatars"

jest.mock("./Screen", () => ({ Screen: jest.requireActual("react-native").View }))
jest.mock("./BesideMark", () => ({ PixelArtSprite: () => null }))
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useReducedMotion: () => true,
  useSharedValue: (value: number) => jest.requireActual("react").useState(() => ({ value }))[0],
  useAnimatedStyle: (worklet: () => unknown) => worklet(),
}))

const url = "https://beside-preview.vercel.app/join/forest%2Fisland"

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "web")
})

afterEach(() => {
  jest.restoreAllMocks()
  Reflect.deleteProperty(navigator, "clipboard")
})

type RosterProps = Pick<
  ComponentProps<typeof InviteQrSheet>,
  "memberCount" | "arrival" | "arrivalAvatar"
>

function sheet(roster: RosterProps = {}) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <ThemeProvider>
        <InviteQrSheet
          homebaseName="Forest island"
          inviteCode="forest/island"
          onClose={jest.fn()}
          {...roster}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  )
}

it("copies the URL for the current web origin and confirms the copy", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
  render(sheet())
  fireEvent.press(screen.getByText("Copy link"))
  expect(await screen.findByText("Link copied")).toBeTruthy()
  expect(writeText).toHaveBeenCalledWith(url)
})

it("keeps the URL selectable when the browser clipboard is unavailable", async () => {
  render(sheet())
  fireEvent.press(screen.getByText("Copy link"))
  expect(await screen.findByText("Select the link to copy it.")).toBeTruthy()
  expect(screen.getByText(url)).toHaveProp("selectable", true)
})

it("keeps the live count visible and updates it while an arrival is still greeting", () => {
  const view = render(sheet({ memberCount: 1 }))
  expect(screen.getByRole("status")).toHaveTextContent("1 member")

  const greeting = {
    arrival: {
      id: "arrival",
      name: "New friend",
      islandId: "forest",
      startedAt: performance.now(),
    },
    arrivalAvatar: avatars[0],
  }
  view.rerender(sheet({ memberCount: 2, ...greeting }))
  expect(screen.getByText("2 members")).toHaveProp("accessibilityLiveRegion", "polite")

  view.rerender(sheet({ memberCount: 3, ...greeting }))
  expect(screen.getByText("3 members")).toBeVisible()
  expect(screen.getByLabelText("Island invite QR code")).toBeTruthy()
  expect(screen.getByText("Close")).toBeTruthy()
  expect(screen.getByText("Hello!")).toBeTruthy()
  expect(screen.getByTestId("invite-live-arrival")).toHaveTextContent(
    "New friend joined the island",
  )

  view.rerender(sheet({ memberCount: 3 }))
  expect(screen.getByRole("status")).toHaveTextContent("3 members")
  expect(screen.queryByText("Hello!")).toBeNull()
})
