import { useRef, useState } from "react"
// eslint-disable-next-line no-restricted-imports
import { TextInput } from "react-native"
import { authLimits } from "@beside/api-client"

import {
  AuthError,
  AuthField,
  AuthLayout,
  AuthRevealLink,
  AuthSubmit,
  AuthSwitchLink,
} from "@/components/AuthLayout"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { useAuthForm } from "@/services/auth/useAuthForm"
import { registerValidation } from "@/services/auth/validation"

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
    return submit(registerValidation(name, email, password), () =>
      besideApi.register(
        {
          name: name.trim(),
          email: email.trim(),
          password,
          ...(invite ? { inviteCode: invite } : {}),
        },
        { activateSession: false },
      ),
    )
  }

  return (
    <AuthLayout title={translate("auth:createTitle")} description={translate("auth:createHint")}>
      <AuthField
        testID="register-name"
        label={translate("auth:name")}
        placeholder={translate("auth:nameHint")}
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
        label={translate("auth:email")}
        placeholder={translate("auth:emailHint")}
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
        label={translate("auth:password")}
        placeholder={translate("auth:choosePassword")}
        helper={translate("auth:passwordHint", { min: authLimits.passwordMin })}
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
          label={translate("auth:inviteCode")}
          placeholder={translate("auth:inviteHint")}
          helper={translate("auth:inviteHelp")}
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
          text={translate("auth:revealInvite")}
          onPress={() => setInviteOpen(true)}
        />
      )}
      <AuthError testID="register-error" message={error} />
      <AuthSubmit
        testID="register-button"
        text={translate("auth:create")}
        busyText={translate("auth:creating")}
        busy={busy}
        onPress={register}
      />
      <AuthSwitchLink
        testID="go-to-login"
        prompt={translate("auth:haveAccount")}
        action={translate("auth:login")}
        disabled={busy}
        onPress={() => navigation.goBack()}
      />
    </AuthLayout>
  )
}
