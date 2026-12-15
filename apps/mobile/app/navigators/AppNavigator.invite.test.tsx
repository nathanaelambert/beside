/**
 * @jest-environment jsdom
 * @jest-environment-options {"url":"https://beside-mobile.vercel.app/","customExportConditions":["require","node"]}
 */
import { ApiError, type AuthUser, type Session } from "@beside/api-client"
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"

import { AuthProvider } from "@/context/AuthContext"
import { besideApi } from "@/services/api/beside"
import { sessionToken } from "@/services/session/sessionToken"
import { ThemeProvider } from "@/theme/context"

import { AppNavigator } from "./AppNavigator"
import { linking } from "./linking"
import { navigationRef } from "./navigationUtilities"

jest.mock("@react-navigation/native", () => {
  const { dirname, join } = require("node:path")
  const directory = dirname(require.resolve("@react-navigation/native"))
  // Jest's Expo preset selects native files. Use React Navigation's browser linking hook.
  jest.doMock(join(directory, "useLinking.native.js"), () =>
    jest.requireActual(join(directory, "useLinking.js")),
  )
  return jest.requireActual("@react-navigation/native")
})
jest.mock("expo-linking", () => ({ createURL: () => globalThis.window.location.origin }))
jest.mock("@/components/iso-world/IsoWorldCanvas", () => ({ IsoWorldCanvas: () => null }))
jest.mock("@/components/Screen", () => ({ Screen: jest.requireActual("react-native").View }))
jest.mock("@/services/session/sessionToken", () =>
  jest.requireActual("@/services/session/sessionToken.web"),
)
jest.mock("@/services/api/beside", () => ({
  besideApi: {
    setToken: jest.fn(),
    me: jest.fn(),
    joinAsGuest: jest.fn(),
    joinHomebase: jest.fn(),
    inviteStatus: jest.fn(),
    upgradeGuestAccount: jest.fn(),
  },
}))
// The routing test only renders the invitation screen and needs no island canvas.
jest.mock("@/screens/HomeBaseScreen", () => ({ HomeBaseScreen: () => null }))
jest.mock("@/screens/ActivitiesScreen", () => ({ ActivitiesScreen: () => null }))
jest.mock("@/screens/ActivityCreateScreen", () => ({ ActivityCreateScreen: () => null }))
jest.mock("@/screens/ActivityDetailScreen", () => ({ ActivityDetailScreen: () => null }))
jest.mock("@/screens/AvatarEditorScreen", () => ({ AvatarEditorScreen: () => null }))
jest.mock("@/screens/PixelWorldScreen", () => ({ PixelWorldScreen: () => null }))
jest.mock("@/screens/RewardItemsScreen", () => ({ RewardItemsScreen: () => null }))
jest.mock("@/screens/WelcomeScreen", () => ({ WelcomeScreen: () => null }))
jest.mock("./DemoNavigator", () => ({ DemoNavigator: () => null }))

const inviteCode = "family-island-invitation-code"
const invitePath = `/join/${inviteCode}`
const guest: AuthUser = { id: "visitor", email: null, name: "Sage", color: "moss", isGuest: true }
const member: AuthUser = { ...guest, email: "sage@example.test", isGuest: false }
const session: Session = { user: guest, token: "guest-token", expiresAt: "2030-01-01T00:00:00Z" }

beforeEach(() => {
  jest.clearAllMocks()
  window.localStorage.clear()
  window.history.replaceState(null, "", invitePath)
})

async function coldOpen(user?: AuthUser) {
  if (user) {
    jest.mocked(besideApi.me).mockResolvedValue(user)
    await sessionToken.set("restored-token")
  }
  const historyLength = window.history.length
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <AuthProvider>
        <ThemeProvider>
          <AppNavigator linking={linking} />
        </ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>,
  )
  return historyLength
}

async function expectHome(historyLength: number, connectionId?: string) {
  await waitFor(() => {
    expect(navigationRef.isReady()).toBe(true)
    expect(navigationRef.getRootState()?.routes.map((route) => route.name)).toEqual(["HomeBase"])
    expect(navigationRef.getCurrentRoute()?.params).toEqual(
      connectionId ? { connectionId } : undefined,
    )
    expect(window.location.pathname).toBe("/home")
  })
  expect(navigationRef.canGoBack()).toBe(false)
  expect(window.history.length).toBe(historyLength)
}

it("opens the new guest's only island without spending a second invitation check", async () => {
  jest.mocked(besideApi.joinAsGuest).mockResolvedValue(session)
  const historyLength = await coldOpen()

  const name = await screen.findByTestId("guest-join-name")
  expect(screen.queryByTestId("guest-join-code")).toBeNull()
  expect(navigationRef.getRootState()?.routes.map((route) => route.name)).toEqual(["GuestJoin"])
  expect(window.location.pathname).toBe(invitePath)
  const inviteHistoryEntry = window.history.state
  fireEvent.changeText(name, "Sage")
  fireEvent.press(screen.getByTestId("guest-join-submit"))

  await expectHome(historyLength)
  expect(window.history.state).toEqual(inviteHistoryEntry)
  expect(besideApi.joinAsGuest).toHaveBeenCalledWith(
    { inviteCode, name: "Sage" },
    { activateSession: false },
  )
  expect(besideApi.inviteStatus).not.toHaveBeenCalled()
  expect(besideApi.joinHomebase).not.toHaveBeenCalled()
})

it("joins the invited island after restoring a member session", async () => {
  jest.mocked(besideApi.joinHomebase).mockResolvedValue({ entityId: "family", duplicate: true })
  await expectHome(await coldOpen(member), "family")
  expect(besideApi.joinHomebase).toHaveBeenCalledWith(inviteCode)
})

it("returns a restored guest to their current island", async () => {
  jest.mocked(besideApi.inviteStatus).mockResolvedValue({ status: "current", homebaseId: "family" })
  await expectHome(await coldOpen(guest), "family")
  expect(besideApi.inviteStatus).toHaveBeenCalledTimes(1)
  expect(besideApi.inviteStatus).toHaveBeenCalledWith(inviteCode)
  expect(besideApi.joinHomebase).not.toHaveBeenCalled()
})

it("opens a different island after a restored guest upgrades their account", async () => {
  jest.mocked(besideApi.inviteStatus).mockResolvedValue({ status: "other" })
  jest.mocked(besideApi.upgradeGuestAccount).mockResolvedValue(member)
  jest.mocked(besideApi.joinHomebase).mockResolvedValue({ entityId: "family", duplicate: false })
  const historyLength = await coldOpen(guest)
  expect(await screen.findByTestId("account-upgrade-sheet")).toBeTruthy()
  expect(besideApi.joinHomebase).not.toHaveBeenCalled()
  fireEvent.changeText(screen.getByTestId("upgrade-email"), member.email)
  fireEvent.changeText(screen.getByTestId("upgrade-password"), "long-test-password")
  fireEvent.press(screen.getByTestId("upgrade-submit"))
  await expectHome(historyLength, "family")
})

it("does not retry a rate-limited invitation or create a second guest", async () => {
  const message = "Too many invitation checks. Try again later."
  jest.mocked(besideApi.inviteStatus).mockRejectedValueOnce(new ApiError(429, message))
  const historyLength = await coldOpen(guest)
  expect(await screen.findByTestId("invite-open-error")).toHaveTextContent(message)
  fireEvent.press(screen.getByTestId("invite-go-home"))
  await expectHome(historyLength)
  expect(besideApi.inviteStatus).toHaveBeenCalledTimes(1)
  expect(besideApi.joinAsGuest).not.toHaveBeenCalled()
  expect(besideApi.joinHomebase).not.toHaveBeenCalled()
})

it("lets a restored guest return home after opening an invalid invitation", async () => {
  jest
    .mocked(besideApi.inviteStatus)
    .mockRejectedValue(new ApiError(404, "Invitation code was not found."))
  const historyLength = await coldOpen(guest)
  expect(await screen.findByTestId("invite-open-error")).toHaveTextContent(
    "Invitation code was not found.",
  )
  expect(screen.queryByTestId("account-upgrade-sheet")).toBeNull()
  fireEvent.press(screen.getByTestId("invite-go-home"))
  await expectHome(historyLength)
})
