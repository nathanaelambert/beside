import { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native"

import { Text } from "@/components/Text"
import { useAuth } from "@/context/AuthContext"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { joinIsland, savePendingInvite } from "@/services/island/invite"
import { world } from "@/theme/world"

/** Opened from an invite link (`beside://join/<code>`). */
export function JoinScreen({ navigation, route }: AppStackScreenProps<"Join">) {
  const { isAuthenticated } = useAuth()
  const code = route.params.code
  const [error, setError] = useState("")

  useEffect(() => {
    if (!isAuthenticated) {
      // Sign up with the code filled in; logging in instead still joins (see IslandScreen).
      savePendingInvite(code)
      navigation.replace("Register", { inviteCode: code })
      return
    }
    let active = true
    joinIsland(code)
      .then((islandId) => active && navigation.replace("Island", { islandId }))
      .catch(() => active && setError("This invite link didn’t work. Ask for a new one."))
    return () => {
      active = false
    }
  }, [code, isAuthenticated, navigation])

  return (
    <View style={styles.screen} testID="join-screen">
      {error ? (
        <>
          <Text text={error} accessibilityRole="alert" style={styles.text} />
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.replace("Island", undefined)}
            style={styles.button}
          >
            <Text text="Go to your island" style={styles.buttonText} />
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={world.forest} />
          <Text text="Joining the island…" style={styles.text} />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  button: { justifyContent: "center", minHeight: 44, paddingHorizontal: 16 },
  buttonText: { color: world.forest, fontSize: 14, lineHeight: 22 },
  screen: {
    alignItems: "center",
    backgroundColor: world.paper,
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24,
  },
  text: { color: world.text, fontSize: 14, lineHeight: 22, textAlign: "center" },
})
