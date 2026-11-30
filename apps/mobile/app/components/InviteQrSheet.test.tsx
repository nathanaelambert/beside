/**
 * @jest-environment jsdom
 * @jest-environment-options {"url":"https://beside-preview.vercel.app/home","customExportConditions":["require","node"]}
 */
import { Platform } from "react-native"
import { fireEvent, render, screen } from "@testing-library/react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"

import { ThemeProvider } from "@/theme/context"

import { InviteQrSheet } from "./InviteQrSheet"

jest.mock("./Screen", () => ({ Screen: jest.requireActual("react-native").View }))
jest.mock("./BesideMark", () => ({ PixelArtSprite: () => null }))

const url = "https://beside-preview.vercel.app/join/forest%2Fisland"

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "web")
})

afterEach(() => {
  jest.restoreAllMocks()
  Reflect.deleteProperty(navigator, "clipboard")
})

function open() {
  render(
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
        />
      </ThemeProvider>
    </SafeAreaProvider>,
  )
  fireEvent.press(screen.getByText("Copy link"))
}

it("copies the URL for the current web origin and confirms the copy", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
  open()
  expect(await screen.findByText("Link copied")).toBeTruthy()
  expect(writeText).toHaveBeenCalledWith(url)
})

it("keeps the URL selectable when the browser clipboard is unavailable", async () => {
  open()
  expect(await screen.findByText("Select the link to copy it.")).toBeTruthy()
  expect(screen.getByText(url)).toHaveProp("selectable", true)
})
