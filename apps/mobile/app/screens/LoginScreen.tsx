import { useRef, useState } from "react"
// eslint-disable-next-line no-restricted-imports
import { TextInput } from "react-native"

import {
  AuthError,
  AuthField,
  AuthLayout,
  AuthSubmit,
  AuthSwitchLink,
} from "@/components/AuthLayout"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { useAuthForm } from "@/services/auth/useAuthForm"
import { loginValidation } from "@/services/auth/validation"

export function LoginScreen({ navigation, route }: AppStackScreenProps<"Login">) {
  const passwordInput = useRef<TextInput>(null)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const { busy, error, submit } = useAuthForm()

  async function login() {
    const signedIn = await submit(loginValidation(email, password), () =>
      besideApi.login({ email: email.trim(), password }, { activateSession: false }),
    )
    if (signedIn) setPassword("")
  }

  return (
    <AuthLayout title={translate("auth:welcome")} description={translate("auth:loginHint")}>
      <AuthField
        testID="login-email"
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
        testID="login-password"
        label={translate("auth:password")}
        placeholder={translate("auth:currentPassword")}
        value={password}
        onChangeText={setPassword}
        editable={!busy}
        autoCapitalize="none"
        autoComplete="password"
        secureTextEntry
        returnKeyType="go"
        onSubmitEditing={login}
      />
      <AuthError testID="login-error" message={error} />
      <AuthSubmit
        testID="login-button"
        text={translate("auth:login")}
        busyText={translate("auth:loggingIn")}
        busy={busy}
        onPress={login}
      />
      <AuthSwitchLink
        testID="go-to-register"
        prompt={translate("auth:newToBeside")}
        action={translate("auth:register")}
        disabled={busy}
        onPress={() => navigation.navigate("Register", route?.params)}
      />
      <AuthSwitchLink
        testID="go-to-guest-join"
        prompt={translate("auth:invited")}
        action={translate("auth:join")}
        disabled={busy}
        onPress={() => navigation.navigate("GuestJoin", route?.params)}
      />
    </AuthLayout>
  )
}
