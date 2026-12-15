import type { EffectCallback } from "react"
import { ApiError, type AuthUser, type Session } from "@beside/api-client"
import { act, fireEvent, render, waitFor } from "@testing-library/react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"

import Config from "@/config"
import { useAuth, type AuthContextType } from "@/context/AuthContext"
import { authEn } from "@/i18n/auth"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { ThemeProvider } from "@/theme/context"

import { GuestJoinScreen } from "./GuestJoinScreen"

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (effect: EffectCallback) => require("react").useEffect(effect, [effect]),
}))
jest.mock("@/components/iso-world/IsoWorldCanvas", () => ({ IsoWorldCanvas: () => null }))
jest.mock("@/components/Screen", () => ({ Screen: jest.requireActual("react-native").View }))
jest.mock("@/context/AuthContext", () => ({ useAuth: jest.fn() }))
jest.mock("@/services/api/beside", () => ({
  besideApi: { joinAsGuest: jest.fn(), joinHomebase: jest.fn(), inviteStatus: jest.fn() },
}))

const inviteCode = "family-island-invitation-code"
const guest: AuthUser = { id: "guest", email: null, isGuest: true, name: "Sage", color: "moss" }
const member: AuthUser = { ...guest, email: "sage@example.test", isGuest: false }
const session: Session = { user: guest, token: "guest-token", expiresAt: "2030-01-01T00:00:00Z" }
const completeSignIn = jest.fn()

function signInAs(user: AuthUser | null) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ user, completeSignIn, beginSignIn: () => 1 } as unknown as AuthContextType)
}

function open(code?: string) {
  const navigation = { push: jest.fn(), popTo: jest.fn(), setParams: jest.fn() }
  const view = (currentCode = code) => (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <ThemeProvider>
        <GuestJoinScreen
          navigation={navigation as unknown as AppStackScreenProps<"GuestJoin">["navigation"]}
          route={{
            key: "join",
            name: "GuestJoin",
            params: currentCode ? { inviteCode: currentCode } : undefined,
          }}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  )
  const screen = render(view())
  return { ...screen, navigation, refresh: (nextCode?: string) => screen.rerender(view(nextCode)) }
}

beforeEach(() => {
  jest.clearAllMocks()
  signInAs(null)
  completeSignIn.mockResolvedValue(true)
  jest.mocked(besideApi.joinAsGuest).mockResolvedValue(session)
})

it("uses the invitation from the route and only asks for a display name", async () => {
  const screen = open(inviteCode)
  expect(screen.queryByTestId("guest-join-code")).toBeNull()
  expect(screen.queryByTestId("avatar-randomize")).toBeNull()
  fireEvent.changeText(screen.getByTestId("guest-join-name"), " Sage ")
  fireEvent.press(screen.getByTestId("guest-join-submit"))
  await waitFor(() => expect(completeSignIn).toHaveBeenCalledWith(session, 1))
  expect(besideApi.joinAsGuest).toHaveBeenCalledWith(
    { inviteCode, name: "Sage" },
    { activateSession: false },
  )
  fireEvent.press(screen.getByTestId("guest-go-to-login"))
  expect(screen.navigation.push).toHaveBeenCalledWith("Login", { inviteCode })
  fireEvent.press(screen.getByTestId("guest-go-to-register"))
  expect(screen.navigation.push).toHaveBeenCalledWith("Register", { inviteCode })
})

it("asks for an invitation code in the guest form opened from login", async () => {
  const screen = open()
  fireEvent.changeText(screen.getByTestId("guest-join-name"), "Sage")
  fireEvent.press(screen.getByTestId("guest-join-submit"))
  expect(await screen.findByTestId("guest-join-error")).toHaveTextContent(
    "Enter a valid invite code.",
  )
  expect(besideApi.joinAsGuest).not.toHaveBeenCalled()
  fireEvent.changeText(screen.getByTestId("guest-join-code"), ` ${inviteCode} `)
  fireEvent.press(screen.getByTestId("guest-join-submit"))
  await waitFor(() => expect(completeSignIn).toHaveBeenCalledWith(session, 1))
  expect(besideApi.joinAsGuest).toHaveBeenCalledWith(
    { inviteCode, name: "Sage" },
    { activateSession: false },
  )
})

it.each([
  ["guest", { ...guest, id: "another-guest" }, inviteCode],
  ["invitation", guest, "another-island-invitation-code"],
] as const)("does not reuse a completed join for another %s", async (_, user, code) => {
  const screen = open(inviteCode)
  fireEvent.changeText(screen.getByTestId("guest-join-name"), guest.name)
  fireEvent.press(screen.getByTestId("guest-join-submit"))
  await waitFor(() => expect(completeSignIn).toHaveBeenCalledWith(session, 1))

  signInAs(user)
  jest.mocked(besideApi.inviteStatus).mockResolvedValue({ status: "other" })
  screen.refresh(code)
  expect(await screen.findByTestId("account-upgrade-sheet")).toBeTruthy()
  expect(besideApi.inviteStatus).toHaveBeenCalledWith(code)
  expect(screen.navigation.popTo).not.toHaveBeenCalled()
})

it("retains the name and allows one explicit retry after a dropped connection", async () => {
  jest.mocked(besideApi.joinAsGuest).mockRejectedValueOnce(new TypeError("Failed to fetch"))
  const screen = open(inviteCode)
  fireEvent.changeText(screen.getByTestId("guest-join-name"), guest.name)
  fireEvent.press(screen.getByTestId("guest-join-submit"))
  expect(await screen.findByTestId("guest-join-error")).toHaveTextContent(authEn.connectionError)
  expect(screen.getByTestId("guest-join-name")).toHaveDisplayValue(guest.name)
  expect(besideApi.joinAsGuest).toHaveBeenCalledTimes(1)
  fireEvent.press(screen.getByTestId("guest-join-submit"))
  await waitFor(() => expect(completeSignIn).toHaveBeenCalledTimes(1))
  expect(besideApi.joinAsGuest).toHaveBeenCalledTimes(2)
})

it("joins and focuses the island for a signed-in member, including an existing membership", async () => {
  signInAs(member)
  jest.mocked(besideApi.joinHomebase).mockResolvedValue({ entityId: "family", duplicate: true })
  const screen = open(inviteCode)
  await waitFor(() =>
    expect(screen.navigation.popTo).toHaveBeenCalledWith("HomeBase", { connectionId: "family" }),
  )
  expect(besideApi.joinHomebase).toHaveBeenCalledWith(inviteCode)
  expect(besideApi.joinAsGuest).not.toHaveBeenCalled()
})

it("focuses the guest's existing island when following the same invitation", async () => {
  signInAs(guest)
  jest.mocked(besideApi.inviteStatus).mockResolvedValue({ status: "current", homebaseId: "family" })
  const screen = open(inviteCode)
  await waitFor(() =>
    expect(screen.navigation.popTo).toHaveBeenCalledWith("HomeBase", { connectionId: "family" }),
  )
  expect(besideApi.inviteStatus).toHaveBeenCalledWith(inviteCode)
  expect(besideApi.joinHomebase).not.toHaveBeenCalled()
})

it("prompts a guest who opens a different invitation and joins it after saving", async () => {
  const upgradeGuestAccount = jest.fn().mockResolvedValue(member)
  jest.mocked(useAuth).mockReturnValue({
    user: guest,
    upgradeGuestAccount,
  } as unknown as AuthContextType)
  jest.mocked(besideApi.inviteStatus).mockResolvedValue({ status: "other" })
  jest.mocked(besideApi.joinHomebase).mockResolvedValue({ entityId: "family", duplicate: false })
  const screen = open(inviteCode)
  expect(await screen.findByText("Save your account")).toBeTruthy()
  expect(besideApi.joinHomebase).not.toHaveBeenCalled()
  fireEvent.changeText(screen.getByTestId("upgrade-email"), member.email)
  fireEvent.changeText(screen.getByTestId("upgrade-password"), "long-test-password")
  fireEvent.press(screen.getByTestId("upgrade-submit"))
  await waitFor(() => expect(upgradeGuestAccount).toHaveBeenCalledTimes(1))
  signInAs(member)
  screen.refresh()
  await waitFor(() =>
    expect(screen.navigation.popTo).toHaveBeenCalledWith("HomeBase", { connectionId: "family" }),
  )
  expect(besideApi.joinHomebase).toHaveBeenCalledWith(inviteCode)
})

it("shows an unknown invitation error without prompting a guest to save", async () => {
  signInAs(guest)
  jest
    .mocked(besideApi.inviteStatus)
    .mockRejectedValue(new ApiError(404, "Invitation code was not found."))
  const screen = open(inviteCode)
  expect(await screen.findByTestId("invite-open-error")).toHaveTextContent(
    "Invitation code was not found.",
  )
  expect(screen.queryByTestId("account-upgrade-sheet")).toBeNull()
  expect(besideApi.joinHomebase).not.toHaveBeenCalled()
  expect(screen.navigation.popTo).not.toHaveBeenCalled()
})

it("keeps the form locked during a slow join without automatically resubmitting", async () => {
  jest.useFakeTimers()
  try {
    let finish!: (session: Session) => void
    jest.mocked(besideApi.joinAsGuest).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const screen = open(inviteCode)
    fireEvent.changeText(screen.getByTestId("guest-join-name"), "Sage")
    fireEvent.press(screen.getByTestId("guest-join-submit"))
    for (const id of ["guest-go-to-login", "guest-go-to-register"]) {
      expect(screen.getByTestId(id)).toBeDisabled()
      fireEvent.press(screen.getByTestId(id))
    }
    expect(screen.navigation.push).not.toHaveBeenCalled()
    const submit = screen.getByTestId("guest-join-submit")
    expect(submit).toHaveTextContent(authEn.joining)
    act(() => jest.advanceTimersByTime(Config.authFeedbackDelayMs))
    expect(submit).toHaveTextContent(authEn.stillWaiting)
    expect(submit).toBeDisabled()
    fireEvent.press(submit)
    expect(besideApi.joinAsGuest).toHaveBeenCalledTimes(1)
    await act(async () => finish(session))
    await waitFor(() => expect(screen.getByTestId("guest-go-to-login")).not.toBeDisabled())
    expect(submit).toHaveTextContent(authEn.asGuest)
  } finally {
    jest.useRealTimers()
  }
})
