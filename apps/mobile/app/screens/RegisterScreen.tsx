import { useRef, useState } from "react"
// eslint-disable-next-line no-restricted-imports
import { TextInput } from "react-native"

import {
  AuthError,
  AuthField,
  AuthLayout,
  AuthRevealLink,
  AuthSubmit,
  AuthSwitchLink,
} from "@/components/AuthLayout"
import { invitationKey } from "@/components/iso-world/useFirstTourGuide"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { useAuthForm } from "@/services/auth/useAuthForm"
import { MIN_PASSWORD_LENGTH, registerValidation } from "@/services/auth/validation"
import { saveString } from "@/utils/storage"

export function RegisterScreen({ navigation, route }: AppStackScreenProps<"Register">) {
  const emailInput = useRef<TextInput>(null)
  const passwordInput = useRef<TextInput>(null)
  const inviteInput = useRef<TextInput>(null)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [inviteCode, setInviteCode] = useState(route?.params?.inviteCode ?? "")
  const [inviteOpen, setInviteOpen] = useState(!!route?.params?.inviteCode)
  const { busy, error, submit } = useAuthForm()

  function register() {
    const invite = inviteCode.trim()
    return submit(registerValidation(name, email, password), async () => {
      const session = await besideApi.register(
        {
          name: name.trim(),
          email: email.trim(),
          password,
          ...(invite ? { inviteCode: invite } : {}),
        },
        { activateSession: false },
      )
      if (invite) saveString(invitationKey(session.user.id), "first")
      return session
    })
  }

  return (
    <AuthLayout
      title="Create your account"
      description={
        inviteCode.trim()
          ? "Create an account to join your friend’s home base."
          : "You'll get your own home base to share with friends."
      }
    >
      <AuthField
        testID="register-name"
        label="Name"
        placeholder="What should we call you?"
        value={name}
        onChangeText={setName}
        editable={!busy}
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="next"
        onSubmitEditing={() => emailInput.current?.focus()}
      />
      <AuthField
        ref={emailInput}
        testID="register-email"
        label="Email"
        placeholder="you@example.com"
        value={email}
        onChangeText={setEmail}
        editable={!busy}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => passwordInput.current?.focus()}
      />
      <AuthField
        ref={passwordInput}
        testID="register-password"
        label="Password"
        placeholder="Choose a password"
        helper={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        value={password}
        onChangeText={setPassword}
        editable={!busy}
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry
        returnKeyType={inviteOpen ? "next" : "go"}
        onSubmitEditing={() => (inviteOpen ? inviteInput.current?.focus() : void register())}
      />
      {inviteOpen ? (
        <AuthField
          ref={inviteInput}
          testID="register-invite"
          label="Invite code"
          placeholder="Paste the code a friend sent you"
          helper="Joins their home base instead of starting a new one."
          value={inviteCode}
          onChangeText={setInviteCode}
          editable={!busy}
          autoCapitalize="none"
          returnKeyType="go"
          onSubmitEditing={register}
        />
      ) : (
        <AuthRevealLink
          testID="register-invite-reveal"
          text="Have an invite code?"
          onPress={() => setInviteOpen(true)}
        />
      )}
      <AuthError testID="register-error" message={error} />
      <AuthSubmit
        testID="register-button"
        text="Create account"
        busyText="Creating account…"
        busy={busy}
        onPress={register}
      />
      <AuthSwitchLink
        testID="go-to-login"
        prompt="Already have an account?"
        action="Log in"
        disabled={busy}
        onPress={() => navigation.goBack()}
      />
    </AuthLayout>
  )
}
