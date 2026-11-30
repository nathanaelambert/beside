import { useRef, useState } from "react"
import { Keyboard, Modal, StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { useAuth } from "@/context/AuthContext"
import { MIN_PASSWORD_LENGTH, registerValidation } from "@/services/auth/validation"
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
      setError(
        cause instanceof Error && cause.name !== "AbortError"
          ? cause.message
          : "We couldn’t save your account. Check your connection and try again.",
      )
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
              text="Save your account"
              accessibilityRole="header"
              weight="semiBold"
              style={activityWorldStyles.title}
            />
            <Text
              text="Keep your avatar and island, and join in with your friends."
              style={activityWorldStyles.body}
            />
            <View style={styles.fields}>
              <AuthField
                label="Display name"
                testID="upgrade-name"
                value={name}
                onChangeText={setName}
                autoComplete="name"
                editable={!busy}
                maxLength={200}
              />
              <AuthField
                label="Email"
                testID="upgrade-email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                editable={!busy}
                maxLength={254}
              />
              <AuthField
                label="Password"
                testID="upgrade-password"
                placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                secureTextEntry
                editable={!busy}
                maxLength={128}
                returnKeyType="go"
                onSubmitEditing={save}
              />
            </View>
            <AuthError testID="upgrade-error" message={error} />
            <AuthSubmit
              testID="upgrade-submit"
              text="Save account"
              busyText="Saving account…"
              busy={busy}
              onPress={save}
            />
            <WorldButton
              text="Maybe later"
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
