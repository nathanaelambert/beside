import {
  createContext,
  FC,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { AppState, Platform } from "react-native"
import {
  ApiError,
  type AuthUser,
  type Session,
  type UpgradeGuestAccountInput,
} from "@beside/api-client"

import { translate } from "@/i18n/translate"
import { besideApi } from "@/services/api/beside"
import { SessionError } from "@/services/auth/authErrorMessage"
import {
  discardSession,
  queueRevocation,
  retrySessionRevocations,
  withSessionStorage,
} from "@/services/session/sessionRevocations"
import { sessionToken } from "@/services/session/sessionToken"
import { remove } from "@/utils/storage"

export type AuthContextType = {
  isAuthenticated: boolean
  isRestoring: boolean
  restoreError: string
  user: AuthUser | null
  beginSignIn: () => number
  completeSignIn: (session: Session, attempt: number) => Promise<boolean>
  upgradeGuestAccount: (input: UpgradeGuestAccountInput) => Promise<AuthUser>
  retryRestore: () => void
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextType | null>(null)

export const AuthProvider: FC<PropsWithChildren> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isRestoring, setIsRestoring] = useState(true)
  const [restoreError, setRestoreError] = useState("")
  const [restoreAttempt, setRestoreAttempt] = useState(0)
  const signInGeneration = useRef(0)
  const activeToken = useRef<string | null>(null)
  const beginSignIn = useCallback(() => ++signInGeneration.current, [])

  useEffect(() => {
    const retry = () => {
      void retrySessionRevocations(besideApi)
    }
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") retry()
    })
    if (Platform.OS === "web") window.addEventListener("online", retry)
    return () => {
      subscription.remove()
      if (Platform.OS === "web") window.removeEventListener("online", retry)
    }
  }, [])

  useEffect(() => {
    let active = true
    // Remove the old Ignite fake token and persisted demo navigation.
    remove("AuthProvider.authToken")
    remove("AuthProvider.authEmail")
    remove("NAVIGATION_STATE")
    async function restore() {
      setIsRestoring(true)
      setRestoreError("")
      const attempt = signInGeneration.current
      const isCurrent = () => active && signInGeneration.current === attempt
      try {
        const token = await withSessionStorage(async () => {
          const stored = await sessionToken.get()
          // An interruption between queueing logout and clearing the active key must not sign back in.
          if (stored && (await sessionToken.getRevocations()).includes(stored)) {
            await sessionToken.clear()
            return null
          }
          return stored
        })
        if (!isCurrent()) return
        activeToken.current = token
        besideApi.setToken(token)
        void retrySessionRevocations(besideApi)
        if (token) {
          try {
            const profile = await besideApi.me(token)
            if (isCurrent()) setUser(profile)
          } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 401) throw error
            await withSessionStorage(async () => {
              if (!isCurrent()) return
              await sessionToken.clear()
              activeToken.current = null
              besideApi.setToken(null)
            })
          }
        }
      } catch {
        if (isCurrent()) setRestoreError(translate("auth:restoreError"))
      } finally {
        if (active) setIsRestoring(false)
      }
    }
    void restore()
    return () => {
      active = false
    }
  }, [restoreAttempt])

  const completeSignIn = useCallback(async (session: Session, attempt: number) => {
    try {
      const accepted = await withSessionStorage(async () => {
        if (attempt !== signInGeneration.current) return false
        await sessionToken.set(session.token)
        if (attempt !== signInGeneration.current) {
          if (activeToken.current) await sessionToken.set(activeToken.current)
          else await sessionToken.clear()
          return false
        }
        activeToken.current = session.token
        besideApi.setToken(session.token)
        setUser(session.user)
        return true
      })
      if (accepted) void retrySessionRevocations(besideApi)
      else await discardSession(besideApi, session.token)
      return accepted
    } catch {
      await discardSession(besideApi, session.token)
      throw new SessionError("auth:saveSessionError")
    }
  }, [])

  const logout = useCallback(async () => {
    beginSignIn()
    await withSessionStorage(async () => {
      if (activeToken.current) await queueRevocation(activeToken.current)
      await sessionToken.clear()
      activeToken.current = null
      besideApi.setToken(null)
      setUser(null)
      remove("NAVIGATION_STATE")
    })
    void retrySessionRevocations(besideApi)
  }, [beginSignIn])

  const userId = user?.id
  const upgradeGuestAccount = useCallback(
    async (input: UpgradeGuestAccountInput) => {
      const token = activeToken.current
      if (!token || !userId) throw new SessionError("auth:signInAgain")
      const attempt = signInGeneration.current
      const isCurrent = () => activeToken.current === token && signInGeneration.current === attempt
      let upgraded: AuthUser
      try {
        upgraded = await besideApi.upgradeGuestAccount(input)
      } catch (error) {
        const recoverable = !(error instanceof ApiError) || [408, 409, 504].includes(error.status)
        if (!recoverable || !isCurrent()) throw error
        const profile = await besideApi.me(token).catch(() => null)
        if (!profile || profile.id !== userId || profile.isGuest) throw error
        upgraded = profile
      }
      if (!isCurrent() || upgraded.id !== userId || upgraded.isGuest)
        throw new SessionError("auth:signInAgain")
      setUser(upgraded)
      return upgraded
    },
    [userId],
  )

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: !!user,
        isRestoring,
        restoreError,
        user,
        beginSignIn,
        completeSignIn,
        upgradeGuestAccount,
        retryRestore: () => setRestoreAttempt((attempt) => attempt + 1),
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used within an AuthProvider")
  return context
}
