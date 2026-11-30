/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["require","node"]}
 */
import { useState } from "react"
import { BackHandler, Platform } from "react-native"
import { act, render } from "@testing-library/react-native"
import type { SharedValue } from "react-native-reanimated"

import { ThemeProvider } from "@/theme/context"

import { LawnWalkPopup } from "./AvatarEditPopup"

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useDerivedValue: (read: () => unknown) => ({ value: read() }),
  useAnimatedStyle: (style: () => unknown) => style(),
}))
jest.mock("@/components/BesideMark", () => ({ PixelArtSprite: () => null }))

function OpenPreview() {
  const [open, setOpen] = useState(true)
  return (
    <ThemeProvider>
      {open && (
        <LawnWalkPopup
          viewport={{ width: 320, height: 280 }}
          anchor={{ x: 150, top: 145, bottom: 145 }}
          camera={
            { value: { x: 0, y: 0, zoom: 1 } } as SharedValue<{
              x: number
              y: number
              zoom: number
            }>
          }
          ratio={1}
          onPress={() => setOpen(false)}
          onDismiss={() => setOpen(false)}
        />
      )}
    </ThemeProvider>
  )
}

it("dismisses on Escape sent from outside the popup and then removes its listener", () => {
  const platform = jest.replaceProperty(Platform, "OS", "web")
  const outside = document.createElement("button")
  document.body.appendChild(outside)
  outside.focus()
  try {
    const screen = render(<OpenPreview />)
    expect(screen.getByRole("button", { name: "Move here" })).toBeTruthy()
    expect(document.activeElement).toBe(outside)
    const escape = () =>
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    const event = escape()
    act(() => {
      outside.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    expect(screen.queryByRole("button", { name: "Move here" })).toBeNull()
    expect(outside.dispatchEvent(escape())).toBe(true)
  } finally {
    outside.remove()
    platform.restore()
  }
})

it("consumes Android hardware Back and removes its listener after dismissal", () => {
  const platform = jest.replaceProperty(Platform, "OS", "android")
  const remove = jest.fn()
  const subscribe = jest.spyOn(BackHandler, "addEventListener").mockReturnValue({ remove })
  try {
    const screen = render(<OpenPreview />)
    expect(screen.getByRole("button", { name: "Move here" })).toBeTruthy()
    expect(subscribe).toHaveBeenCalledWith("hardwareBackPress", expect.any(Function))
    const handleBack = subscribe.mock.lastCall![1]
    act(() => {
      expect(handleBack()).toBe(true)
    })
    expect(screen.queryByRole("button", { name: "Move here" })).toBeNull()
    expect(remove).toHaveBeenCalledTimes(1)
  } finally {
    subscribe.mockRestore()
    platform.restore()
  }
})
