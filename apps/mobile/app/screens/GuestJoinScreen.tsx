import { useCallback, useState } from "react"
import { ActivityIndicator } from "react-native"
import { authLimits } from "@beside/api-client"
import { useFocusEffect } from "@react-navigation/native"

import { AccountUpgradeSheet } from "@/components/AccountUpgradeSheet"
import {
  AuthError,
  AuthField,
  AuthLayout,
  AuthSubmit,
  AuthSwitchLink,
} from "@/components/AuthLayout"
import { useAuth } from "@/context/AuthContext"
import { useLanguage } from "@/i18n/language"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { authErrorMessage } from "@/services/auth/authErrorMessage"
import { useAuthForm } from "@/services/auth/useAuthForm"
import { guestJoinValidation } from "@/services/auth/validation"
import { world } from "@/theme/world"

type Props = AppStackScreenProps<"GuestJoin">
type JoinedInvite = { userId: string; code: string }

export function GuestJoinScreen(props: Props) {
  const { user } = useAuth()
  const [joined, setJoined] = useState<JoinedInvite>()
  if (!user) return <GuestJoinForm {...props} onJoined={setJoined} />

  // The guest endpoint already validated this code and joined the new user's only island.
  const code = props.route.params?.inviteCode
  const justJoined = user.isGuest && joined?.userId === user.id && joined.code === code?.trim()
  return (
    <OpenInvitation
      navigation={props.navigation}
      isGuest={user.isGuest}
      inviteCode={justJoined ? undefined : code}
    />
  )
}

function GuestJoinForm({
  navigation,
  route,
  onJoined,
}: Props & { onJoined: (join: JoinedInvite) => void }) {
  const linkedCode = route.params?.inviteCode
  const [name, setName] = useState("")
  const [enteredCode, setEnteredCode] = useState("")
  const inviteCode = (linkedCode ?? enteredCode).trim()
  const { submit, busy, error } = useAuthForm()

  function join() {
    return submit(guestJoinValidation(name, inviteCode), async () => {
      const session = await besideApi.joinAsGuest(
        { name: name.trim(), inviteCode },
        { activateSession: false },
      )
      onJoined({ userId: session.user.id, code: inviteCode })
      return session
    })
  }

  function openAuthScreen(screen: "Login" | "Register") {
    const code = inviteCode || undefined
    if (code && !linkedCode) navigation.setParams({ inviteCode: code })
    navigation.push(screen, { inviteCode: code })
  }

  return (
    <AuthLayout title={translate("auth:visit")} description={translate("auth:visitHint")}>
      <AuthField
        label={translate("auth:name")}
        testID="guest-join-name"
        placeholder={translate("auth:nameHint")}
        value={name}
        onChangeText={setName}
        autoComplete="name"
        autoCapitalize="words"
        editable={!busy}
        maxLength={authLimits.nameMax}
        onSubmitEditing={linkedCode ? join : undefined}
      />
      {!linkedCode && (
        <AuthField
          label={translate("auth:inviteCode")}
          testID="guest-join-code"
          placeholder={translate("auth:inviteHint")}
          value={enteredCode}
          onChangeText={setEnteredCode}
          autoCapitalize="none"
          editable={!busy}
          maxLength={authLimits.inviteMax}
          returnKeyType="go"
          onSubmitEditing={join}
        />
      )}
      <AuthError message={error} testID="guest-join-error" />
      <AuthSubmit
        text={translate("auth:asGuest")}
        busyText={translate("auth:joining")}
        testID="guest-join-submit"
        busy={busy}
        onPress={join}
      />
      <AuthSwitchLink
        testID="guest-go-to-login"
        prompt={translate("auth:alreadyMember")}
        action={translate("auth:login")}
        disabled={busy}
        onPress={() => openAuthScreen("Login")}
      />
      <AuthSwitchLink
        testID="guest-go-to-register"
        prompt={translate("auth:newHere")}
        action={translate("auth:register")}
        disabled={busy}
        onPress={() => openAuthScreen("Register")}
      />
    </AuthLayout>
  )
}

function OpenInvitation({
  navigation,
  inviteCode,
  isGuest,
}: Pick<Props, "navigation"> & { inviteCode?: string; isGuest: boolean }) {
  useLanguage()
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState<unknown>()
  const error = failure ? authErrorMessage(failure) : ""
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
      setFailure(undefined)
      setInviteRequiringAccount(undefined)
      const open = async () => {
        if (isGuest) {
          const invitation = await besideApi.inviteStatus(inviteCode)
          if (!active) return
          if (invitation.status === "current") goHome(invitation.homebaseId)
          else setInviteRequiringAccount(inviteCode)
        } else {
          const result = await besideApi.joinHomebase(inviteCode)
          if (active) goHome(result.entityId)
        }
      }
      void open().catch((cause: unknown) => {
        if (!active) return
        setFailure(cause)
      })
      return () => {
        active = false
      }
    }, [attempt, goHome, inviteCode, isGuest]),
  )

  return (
    <AuthLayout title={translate("auth:invitation")} description={translate("auth:openHint")}>
      {error ? (
        <>
          <AuthError message={error} testID="invite-open-error" />
          <AuthSubmit
            text={translate("auth:retry")}
            busyText={translate("auth:opening")}
            testID="invite-retry"
            busy={false}
            onPress={() => setAttempt((value) => value + 1)}
          />
          <AuthSwitchLink
            testID="invite-go-home"
            prompt={translate("auth:returnTo")}
            action={translate("auth:home")}
            onPress={() => goHome()}
          />
        </>
      ) : inviteCode && inviteRequiringAccount === inviteCode && isGuest ? (
        <AccountUpgradeSheet
          onCancel={() => goHome()}
          onSaved={() => setInviteRequiringAccount(undefined)}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel={translate("auth:openingInvite")}
          color={world.forest}
        />
      )}
    </AuthLayout>
  )
}
