import { useCallback, useState } from "react"
import { ActivityIndicator } from "react-native"
import { ApiError } from "@beside/api-client"
import { useFocusEffect } from "@react-navigation/native"

import { AccountUpgradeSheet } from "@/components/AccountUpgradeSheet"
import {
  AuthError,
  AuthField,
  AuthLayout,
  AuthSubmit,
  AuthSwitchLink,
} from "@/components/AuthLayout"
import { invitationKey } from "@/components/iso-world/useFirstTourGuide"
import { useAuth } from "@/context/AuthContext"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { useAuthForm } from "@/services/auth/useAuthForm"
import { guestJoinValidation } from "@/services/auth/validation"
import { world } from "@/theme/world"
import { saveString } from "@/utils/storage"

type Props = AppStackScreenProps<"GuestJoin">

export function GuestJoinScreen(props: Props) {
  const { user } = useAuth()
  return user ? <OpenInvitation {...props} isGuest={user.isGuest} /> : <GuestJoinForm {...props} />
}

function GuestJoinForm({ navigation, route }: Props) {
  const linkedCode = route.params?.inviteCode
  const [name, setName] = useState("")
  const [enteredCode, setEnteredCode] = useState("")
  const inviteCode = linkedCode ?? enteredCode
  const { submit, busy, error } = useAuthForm()

  function join() {
    return submit(guestJoinValidation(name, inviteCode), () =>
      besideApi.joinAsGuest(
        { name: name.trim(), inviteCode: inviteCode.trim() },
        { activateSession: false },
      ),
    )
  }

  function openAuthScreen(screen: "Login" | "Register") {
    const code = inviteCode.trim() || undefined
    if (code && !linkedCode) navigation.setParams({ inviteCode: code })
    navigation.push(screen, { inviteCode: code })
  }

  return (
    <AuthLayout
      title="Visit an island"
      description="Drop in on a friend's island. No account needed yet."
    >
      <AuthField
        label="Name"
        testID="guest-join-name"
        placeholder="What should we call you?"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        autoCapitalize="words"
        editable={!busy}
        maxLength={200}
        onSubmitEditing={linkedCode ? join : undefined}
      />
      {!linkedCode && (
        <AuthField
          label="Invite code"
          testID="guest-join-code"
          placeholder="Paste the code a friend sent you"
          value={enteredCode}
          onChangeText={setEnteredCode}
          autoCapitalize="none"
          editable={!busy}
          maxLength={100}
          returnKeyType="go"
          onSubmitEditing={join}
        />
      )}
      <AuthError message={error} testID="guest-join-error" />
      <AuthSubmit
        text="Continue as guest"
        busyText="Joining…"
        testID="guest-join-submit"
        busy={busy}
        onPress={join}
      />
      <AuthSwitchLink
        testID="guest-go-to-login"
        prompt="Already a member?"
        action="Log in"
        disabled={busy}
        onPress={() => openAuthScreen("Login")}
      />
      <AuthSwitchLink
        testID="guest-go-to-register"
        prompt="New here?"
        action="Create an account"
        disabled={busy}
        onPress={() => openAuthScreen("Register")}
      />
    </AuthLayout>
  )
}

function OpenInvitation({ navigation, route, isGuest }: Props & { isGuest: boolean }) {
  const { user } = useAuth()
  const inviteCode = route.params?.inviteCode
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState("")
  const [inviteRequiringAccount, setInviteRequiringAccount] = useState<string>()

  const goHome = useCallback(
    (connectionId?: string) => {
      // On a cold link, popTo replaces the only route and its browser history entry.
      navigation.popTo("HomeBase", connectionId ? { connectionId } : undefined)
    },
    [navigation],
  )

  useFocusEffect(
    useCallback(() => {
      void attempt
      if (!inviteCode) {
        goHome()
        return
      }
      let active = true
      setError("")
      setInviteRequiringAccount(undefined)
      const open = async () => {
        if (isGuest) {
          const invitation = await besideApi.inviteStatus(inviteCode)
          if (!active) return
          if (invitation.status === "current") goHome(invitation.homebaseId)
          else setInviteRequiringAccount(inviteCode)
        } else {
          const result = await besideApi.joinHomebase(inviteCode)
          if (!result.duplicate && user) saveString(invitationKey(user.id), result.entityId)
          if (active) goHome(result.entityId)
        }
      }
      void open().catch((cause: unknown) => {
        if (!active) return
        setError(
          cause instanceof ApiError
            ? cause.message
            : "We couldn’t open this invitation. Check your connection and try again.",
        )
      })
      return () => {
        active = false
      }
    }, [attempt, goHome, inviteCode, isGuest, user]),
  )

  return (
    <AuthLayout title="Island invitation" description="Opening your invited home base.">
      {error ? (
        <>
          <AuthError message={error} testID="invite-open-error" />
          <AuthSubmit
            text="Try again"
            busyText="Opening…"
            testID="invite-retry"
            busy={false}
            onPress={() => setAttempt((value) => value + 1)}
          />
          <AuthSwitchLink
            testID="invite-go-home"
            prompt="Return to"
            action="Home Base"
            onPress={() => goHome()}
          />
        </>
      ) : inviteCode && inviteRequiringAccount === inviteCode && isGuest ? (
        <AccountUpgradeSheet
          onCancel={() => goHome()}
          onSaved={() => setInviteRequiringAccount(undefined)}
        />
      ) : (
        <ActivityIndicator accessibilityLabel="Opening invitation" color={world.forest} />
      )}
    </AuthLayout>
  )
}
