import { Platform } from "react-native"
import { fireEvent, render } from "@testing-library/react-native"

import { SheetScrim } from "./SheetScrim"

it("ignores trailing synthetic clicks without a pointerdown on web", () => {
  const platform = jest.replaceProperty(Platform, "OS", "web")
  const onClose = jest.fn()
  try {
    const screen = render(<SheetScrim onClose={onClose} />)
    const scrim = screen.getByTestId("sheet-scrim")

    // Ghost click synthesized after a canvas tap's pointerup.
    fireEvent.press(scrim)
    expect(onClose).not.toHaveBeenCalled()

    // Cancelled pointer does not arm dismissal.
    fireEvent(scrim, "pointerDown")
    fireEvent(scrim, "pointerCancel")
    fireEvent.press(scrim)
    expect(onClose).not.toHaveBeenCalled()

    // A deliberate press on the scrim dismisses once and disarms.
    fireEvent(scrim, "pointerDown")
    fireEvent.press(scrim)
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.press(scrim)
    expect(onClose).toHaveBeenCalledTimes(1)
  } finally {
    platform.restore()
  }
})

it("dismisses directly on native press", () => {
  const onClose = jest.fn()
  const screen = render(<SheetScrim onClose={onClose} />)
  fireEvent.press(screen.getByTestId("sheet-scrim"))
  expect(onClose).toHaveBeenCalledTimes(1)
})
