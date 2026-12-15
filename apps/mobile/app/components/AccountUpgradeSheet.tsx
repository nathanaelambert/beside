import { useRef, useState } from "react"
import { Keyboard, Modal, StyleSheet, View } from "react-native"
import { authLimits } from "@beside/api-client"
import { SafeAreaView } from "react-native-safe-area-context"

import { useAuth } from "@/context/AuthContext"
import { translate } from "@/i18n/translate"
import { authErrorMessage } from "@/services/auth/authErrorMessage"
import { registerValidation } from "@/services/auth/validation"
import { world, worldShape } from "@/theme/world"

import { activityWorldStyles, WorldButton } from "./ActivityWorld"
import { AuthError, AuthField, AuthSubmit } from "./AuthLayout"
import { Screen } from "./Screen"
import { Text } from "./Text"

export function AccountUpgradeSheet({
  onCancel,
  onSaved,
}: {
  onCancel: () => void
  onSaved: () => void
}) {
  const { user, upgradeGuestAccount } = useAuth()
  const [name, setName] = useState(user?.name ?? "")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const inFlight = useRef(false)

  async function save() {
    if (inFlight.current) return
    const validation = registerValidation(name, email, password)
    setError(validation)
    if (validation) return
    inFlight.current = true
    setBusy(true)
    Keyboard.dismiss()
    try {
      await upgradeGuestAccount({ name: name.trim(), email: email.trim(), password })
      onSaved()
    } catch (cause) {
      setError(authErrorMessage(cause))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  function cancel() {
    if (!inFlight.current) onCancel()
  }

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={cancel}>
      <SafeAreaView edges={["top", "bottom"]} style={styles.root} testID="account-upgrade-sheet">
        <Screen preset="scroll" backgroundColor={world.paper} contentContainerStyle={styles.page}>
          <View style={styles.card}>
            <Text
              text={translate("auth:saveTitle")}
              accessibilityRole="header"
              weight="semiBold"
              style={activityWorldStyles.title}
            />
            <Text text={translate("auth:saveHint")} style={activityWorldStyles.body} />
            <View style={styles.fields}>
              <AuthField
                label={translate("auth:displayName")}
                testID="upgrade-name"
                value={name}
                onChangeText={setName}
                autoComplete="name"
                editable={!busy}
                maxLength={authLimits.nameMax}
              />
              <AuthField
                label={translate("auth:email")}
                testID="upgrade-email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                editable={!busy}
                maxLength={authLimits.emailMax}
              />
              <AuthField
                label={translate("auth:password")}
                testID="upgrade-password"
                placeholder={translate("auth:passwordHint", { min: authLimits.passwordMin })}
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                secureTextEntry
                editable={!busy}
                maxLength={authLimits.passwordMax}
                returnKeyType="go"
                onSubmitEditing={save}
              />
            </View>
            <AuthError testID="upgrade-error" message={error} />
            <AuthSubmit
              testID="upgrade-submit"
              text={translate("auth:save")}
              busyText={translate("auth:saving")}
              busy={busy}
              onPress={save}
            />
            <WorldButton
              text={translate("auth:later")}
              testID="upgrade-cancel"
              disabled={busy}
              onPress={cancel}
            />
          </View>
        </Screen>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    gap: 10,
    maxWidth: 460,
    padding: 20,
    width: "100%",
  },
  fields: { marginTop: 8 },
  page: { flexGrow: 1, justifyContent: "center", padding: 20 },
  root: { backgroundColor: world.paper, flex: 1 },
})
