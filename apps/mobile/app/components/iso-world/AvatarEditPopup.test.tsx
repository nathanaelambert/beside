import { useState } from "react"
import { AccessibilityInfo, Platform, View } from "react-native"
import { fireEvent, render, waitFor } from "@testing-library/react-native"
import type { SharedValue } from "react-native-reanimated"

import { ThemeProvider } from "@/theme/context"

import { AvatarEditControl, avatarEditPopupPlacement } from "./AvatarEditPopup"

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useDerivedValue: (read: () => unknown) => ({ value: read() }),
  useAnimatedStyle: (style: () => unknown) => style(),
  useReducedMotion: () => true,
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: number) => value,
}))
jest.mock("@/components/BesideMark", () => ({ PixelArtSprite: () => null }))

it("opens above the avatar and keeps the pointer centered", () => {
  const placement = avatarEditPopupPlacement(150, 145, 205, 320, 280)
  expect(placement).toMatchObject({ visible: true, left: 68, y: 88, above: true, arrowLeft: 75 })
})

it("opens below near the top edge and stays inside the horizontal bounds", () => {
  const nearLeft = avatarEditPopupPlacement(22, 10, 60, 320, 280)
  const nearRight = avatarEditPopupPlacement(310, 10, 60, 320, 280)
  expect(nearLeft).toMatchObject({ visible: true, left: 8, y: 69, above: false, arrowLeft: 7 })
  expect(nearRight).toMatchObject({ visible: true, left: 148, y: 69, above: false, arrowLeft: 144 })
})

it("does not show an edit target for a sprite that has panned off screen", () => {
  expect(avatarEditPopupPlacement(-2, 20, 60, 320, 280).visible).toBe(false)
  expect(avatarEditPopupPlacement(160, -65, -15, 320, 280).visible).toBe(false)
  expect(avatarEditPopupPlacement(160, 290, 345, 320, 280).visible).toBe(false)
})

function Fixture({ onEdit }: { onEdit: () => void }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <ThemeProvider>
      <AvatarEditControl
        viewport={{ width: 320, height: 280 }}
        anchor={{ x: 150, top: 145, bottom: 205 }}
        camera={
          { value: { x: 0, y: 0, zoom: 1 } } as SharedValue<{
            x: number
            y: number
            zoom: number
          }>
        }
        ratio={1}
        expanded={expanded}
        onToggle={() => setExpanded((open) => !open)}
        onEdit={onEdit}
      />
    </ThemeProvider>
  )
}

it("opens from the focusable avatar and restores keyboard and accessibility focus after dismissal", async () => {
  const focus = jest.mocked(View.prototype.focus)
  focus.mockClear()
  const openEditor = jest.fn()
  const sendFocus = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => undefined)

  try {
    const screen = render(<Fixture onEdit={openEditor} />)
    const avatar = screen.getByRole("button", { name: "Your avatar", expanded: false })
    expect(avatar.props.focusable).toBe(true)
    fireEvent(avatar, "click", { currentTarget: avatar, target: avatar, nativeEvent: {} })
    expect(screen.getByRole("button", { name: "Your avatar", expanded: true })).toBeTruthy()
    await waitFor(() => expect(focus).toHaveBeenCalledTimes(1))
    expect(focus.mock.contexts[0]).toMatchObject({ props: { accessibilityLabel: "Edit avatar" } })
    expect(sendFocus).toHaveBeenCalledWith(focus.mock.contexts[0], "focus")

    fireEvent.press(screen.getByRole("button", { name: "Close avatar options" }))
    expect(screen.queryByRole("button", { name: "Edit avatar" })).toBeNull()
    await waitFor(() => expect(focus).toHaveBeenCalledTimes(2))
    expect(focus.mock.contexts[1]).toMatchObject({ props: { accessibilityLabel: "Your avatar" } })
    expect(sendFocus).toHaveBeenLastCalledWith(focus.mock.contexts[1], "focus")
    expect(openEditor).not.toHaveBeenCalled()

    fireEvent(avatar, "accessibilityTap")
    fireEvent.press(screen.getByRole("button", { name: "Edit avatar" }))
    expect(openEditor).toHaveBeenCalledTimes(1)
  } finally {
    sendFocus.mockRestore()
  }
})

it("dismisses the avatar popup with Escape on web and returns focus", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "web")
  const focus = jest.mocked(View.prototype.focus)
  focus.mockClear()
  const openEditor = jest.fn()

  try {
    const screen = render(<Fixture onEdit={openEditor} />)
    const avatar = screen.getByRole("button", { name: "Your avatar" })
    fireEvent(avatar, "click", { currentTarget: avatar, target: avatar, nativeEvent: {} })
    await waitFor(() => expect(focus).toHaveBeenCalledTimes(1))
    const preventDefault = jest.fn()
    fireEvent(screen.getByRole("button", { name: "Edit avatar" }), "keyDown", {
      key: "Escape",
      preventDefault,
    })
    expect(preventDefault).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole("button", { name: "Edit avatar" })).toBeNull()
    await waitFor(() => expect(focus).toHaveBeenCalledTimes(2))
    expect(focus.mock.contexts[1]).toMatchObject({ props: { accessibilityLabel: "Your avatar" } })
    expect(openEditor).not.toHaveBeenCalled()
  } finally {
    platform.restore()
  }
})
