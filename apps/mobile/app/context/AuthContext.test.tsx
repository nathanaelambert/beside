import * as SecureStore from "expo-secure-store"
import { ApiError, type Session } from "@beside/api-client"
import { act, renderHook, waitFor } from "@testing-library/react-native"

import { besideApi } from "@/services/api/beside"
import { useAuthForm } from "@/services/auth/useAuthForm"

import { AuthProvider, useAuth } from "./AuthContext"

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "device-only",
}))
jest.mock("@/services/api/beside", () => ({
  besideApi: {
    setToken: jest.fn(),
    me: jest.fn(),
    revokeSession: jest.fn(),
    upgradeGuestAccount: jest.fn(),
  },
}))
jest.mock("@/utils/storage", () => ({ remove: jest.fn() }))

const activeKey = "beside.session-token"
const queueKey = "beside.pending-revocations"
const stored = new Map<string, string>()
const profile: Session["user"] = {
  id: "user1",
  name: "Example Member",
  email: "member@example.com",
  color: "blue",
  isGuest: false,
}
const guest = { ...profile, id: "guest1", email: null, isGuest: true }
const upgraded = { ...profile, id: guest.id }
const session: Session = { user: profile, token: "test-session", expiresAt: "2030-01-01T00:00:00Z" }
const guestSession = { ...session, user: guest, token: "guest-session" }
const payload = { email: "member@example.com", password: "my-long-test-password" }

beforeEach(() => {
  jest.clearAllMocks()
  stored.clear()
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => stored.get(key) ?? null)
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
    stored.set(key, value)
  })
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
    stored.delete(key)
  })
  jest.mocked(besideApi.revokeSession).mockResolvedValue(undefined)
})

it("restores a stored session only after validating it with the API", async () => {
  stored.set(activeKey, "stored-session")
  jest.mocked(besideApi.me).mockResolvedValue(profile)
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider })
  expect(result.current.isAuthenticated).toBe(false)
  await waitFor(() => expect(result.current.isAuthenticated).toBe(true))
  expect(besideApi.setToken).toHaveBeenCalledWith("stored-session")
  expect(result.current.user).toEqual(profile)
})

it("clears an expired token but preserves one after a network failure", async () => {
  stored.set(activeKey, "expired")
  jest.mocked(besideApi.me).mockRejectedValue(new ApiError(401, "Expired"))
  const expired = renderHook(() => useAuth(), { wrapper: AuthProvider })
  await waitFor(() => expect(expired.result.current.isRestoring).toBe(false))
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(activeKey)
  expect(expired.result.current.isAuthenticated).toBe(false)
  expired.unmount()
  jest.clearAllMocks()
  stored.set(activeKey, "valid-offline")
  jest.mocked(besideApi.me).mockRejectedValue(new Error("Offline"))
  const offline = renderHook(() => useAuth(), { wrapper: AuthProvider })
  await waitFor(() => expect(offline.result.current.restoreError).not.toBe(""))
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled()
  expect(offline.result.current.isAuthenticated).toBe(false)
  jest.mocked(besideApi.me).mockResolvedValue(profile)
  act(() => offline.result.current.retryRestore())
  await waitFor(() => expect(offline.result.current.isAuthenticated).toBe(true))
})

it.each([204, 401])(
  "retries offline guest logout on restart and clears the queue after %i",
  async (status) => {
    const { result, unmount } = renderHook(() => useAuth(), { wrapper: AuthProvider })
    await waitFor(() => expect(result.current.isRestoring).toBe(false))
    await act(async () => {
      await result.current.completeSignIn(guestSession, result.current.beginSignIn())
    })
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(activeKey, guestSession.token, {
      keychainAccessible: "device-only",
    })
    jest.mocked(besideApi.revokeSession).mockRejectedValue(new Error("Offline"))
    await act(async () => result.current.logout())
    await waitFor(() => expect(besideApi.revokeSession).toHaveBeenCalledWith(guestSession.token))
    expect(stored.has(activeKey)).toBe(false)
    expect(stored.get(queueKey)).toBe(JSON.stringify([guestSession.token]))
    expect(result.current.user).toBeNull()
    unmount()

    if (status === 401)
      jest.mocked(besideApi.revokeSession).mockRejectedValue(new ApiError(401, "Revoked"))
    else jest.mocked(besideApi.revokeSession).mockResolvedValue(undefined)
    stored.set(activeKey, session.token)
    jest.mocked(besideApi.me).mockResolvedValue(profile)
    const restarted = renderHook(() => useAuth(), { wrapper: AuthProvider })
    await waitFor(() => expect(stored.has(queueKey)).toBe(false))
    expect(restarted.result.current.user).toEqual(profile)
    expect(stored.get(activeKey)).toBe(session.token)
    expect(besideApi.setToken).toHaveBeenLastCalledWith(session.token)
  },
)

it("does not restore a token queued by an interrupted logout", async () => {
  stored.set(activeKey, guestSession.token)
  stored.set(queueKey, JSON.stringify([guestSession.token]))
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider })
  await waitFor(() => expect(result.current.isRestoring).toBe(false))
  await waitFor(() => expect(stored.has(queueKey)).toBe(false))
  expect(stored.has(activeKey)).toBe(false)
  expect(result.current.user).toBeNull()
  expect(besideApi.me).not.toHaveBeenCalled()
})

it("does not sign in when secure storage fails", async () => {
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider })
  await waitFor(() => expect(result.current.isRestoring).toBe(false))
  jest.mocked(SecureStore.setItemAsync).mockRejectedValue(new Error("Storage unavailable"))
  await act(async () => {
    await expect(
      result.current.completeSignIn(session, result.current.beginSignIn()),
    ).rejects.toThrow("securely save")
  })
  expect(besideApi.revokeSession).toHaveBeenCalledWith(session.token)
  expect(result.current.isAuthenticated).toBe(false)
})

async function restoreGuest() {
  stored.set(activeKey, guestSession.token)
  jest.mocked(besideApi.me).mockResolvedValue(guest)
  const hook = renderHook(() => useAuth(), { wrapper: AuthProvider })
  await waitFor(() => expect(hook.result.current.user).toEqual(guest))
  return hook
}

it("upgrades the current profile in place and keeps the saved token", async () => {
  const { result } = await restoreGuest()
  jest.mocked(besideApi.upgradeGuestAccount).mockResolvedValue(upgraded)
  await act(async () => {
    await result.current.upgradeGuestAccount(payload)
  })
  expect(result.current.user).toEqual(upgraded)
  expect(besideApi.upgradeGuestAccount).toHaveBeenCalledWith(payload)
  expect(besideApi.setToken).toHaveBeenCalledTimes(1)
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled()
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled()
})

it.each([
  new TypeError("Network request failed"),
  Object.assign(new Error("Timed out"), { name: "AbortError" }),
  new ApiError(408, "Request timeout"),
  new ApiError(409, "Already saved"),
  new ApiError(504, "Gateway timeout"),
])("confirms the same account with the existing token after %s", async (error) => {
  const { result } = await restoreGuest()
  jest.mocked(besideApi.upgradeGuestAccount).mockRejectedValue(error)
  jest.mocked(besideApi.me).mockResolvedValue(upgraded)
  await act(async () => {
    await expect(result.current.upgradeGuestAccount(payload)).resolves.toEqual(upgraded)
  })
  expect(besideApi.me).toHaveBeenLastCalledWith(guestSession.token)
  expect(result.current.user).toEqual(upgraded)
  expect(stored.get(activeKey)).toBe(guestSession.token)
})

it.each([guest, profile])(
  "keeps the guest and original error when me cannot confirm the upgrade",
  async (recovery) => {
    const { result } = await restoreGuest()
    const error = new ApiError(409, "Email already exists")
    jest.mocked(besideApi.upgradeGuestAccount).mockRejectedValue(error)
    jest.mocked(besideApi.me).mockResolvedValue(recovery)
    await act(async () => {
      await expect(result.current.upgradeGuestAccount(payload)).rejects.toBe(error)
    })
    expect(result.current.user).toEqual(guest)
  },
)

it("preserves validation failures without probing for an upgraded account", async () => {
  const { result } = await restoreGuest()
  const error = new ApiError(400, "Invalid account details")
  jest.mocked(besideApi.upgradeGuestAccount).mockRejectedValue(error)
  await act(async () => {
    await expect(result.current.upgradeGuestAccount(payload)).rejects.toBe(error)
  })
  expect(besideApi.me).toHaveBeenCalledTimes(1)
  expect(result.current.user).toEqual(guest)
})

it("supersedes a slow guest form when another form completes a newer login", async () => {
  const { result } = renderHook(
    () => ({
      auth: useAuth(),
      guestForm: useAuthForm(),
      loginForm: useAuthForm(),
    }),
    { wrapper: AuthProvider },
  )
  await waitFor(() => expect(result.current.auth.isRestoring).toBe(false))

  let finishGuest!: (session: Session) => void
  const response = new Promise<Session>((resolve) => {
    finishGuest = resolve
  })
  let guestRequest!: Promise<boolean>
  act(() => {
    guestRequest = result.current.guestForm.submit("", () => response)
  })
  await act(async () => {
    await expect(result.current.loginForm.submit("", async () => session)).resolves.toBe(true)
  })
  await act(async () => {
    finishGuest(guestSession)
    await expect(guestRequest).resolves.toBe(false)
  })

  expect(result.current.auth.user).toEqual(profile)
  expect(stored.get(activeKey)).toBe(session.token)
  expect(besideApi.setToken).not.toHaveBeenCalledWith(guestSession.token)
  await waitFor(() => expect(besideApi.revokeSession).toHaveBeenCalledWith(guestSession.token))
})

it("does not activate a superseded session when a secure write is already in progress", async () => {
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider })
  await waitFor(() => expect(result.current.isRestoring).toBe(false))
  let finishWrite!: () => void
  const write = new Promise<void>((resolve) => {
    finishWrite = resolve
  })
  jest.mocked(SecureStore.setItemAsync).mockImplementationOnce(async (key, token) => {
    await write
    stored.set(key, token)
  })

  const older = result.current.completeSignIn(guestSession, result.current.beginSignIn())
  await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1))
  const newer = result.current.completeSignIn(session, result.current.beginSignIn())
  await act(async () => {
    finishWrite()
    await expect(Promise.all([older, newer])).resolves.toEqual([false, true])
  })
  expect(result.current.user).toEqual(profile)
  expect(stored.get(activeKey)).toBe(session.token)
  expect(besideApi.setToken).not.toHaveBeenCalledWith(guestSession.token)
  await waitFor(() => expect(besideApi.revokeSession).toHaveBeenCalledWith(guestSession.token))
})
