import { useEffect } from "react"
import { BackHandler, Platform, Pressable, StyleSheet, View } from "react-native"

import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

import type { useFirstTourGuide } from "./useFirstTourGuide"
import type { BuildSyncStatus } from "./useHomebaseLive"

export function FirstIslandTour({
  guide,
  buildStatus,
  bottom,
}: {
  guide: ReturnType<typeof useFirstTourGuide>
  buildStatus: BuildSyncStatus
  bottom: number
}) {
  const { card, dismiss, busy, error, press } = guide
  useEffect(() => {
    if (Platform.OS === "android") {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        dismiss()
        return true
      })
      return () => sub.remove()
    }
    if (Platform.OS !== "web" || typeof document === "undefined") return
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault()
        dismiss()
      }
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [dismiss])

  if (!card) return null
  const blocked = card.action === "build" && buildStatus !== "ready"
  const disabled = busy || blocked
  const label = blocked
    ? translate(buildStatus === "offline" ? "islandTour:buildOffline" : "islandTour:syncing")
    : busy
      ? translate("islandTour:saving")
      : card.label

  return (
    <View style={[s.panel, { bottom }]} testID="first-island-tour">
      <View style={s.row}>
        <Text accessibilityLiveRegion="polite" text={card.detail} style={s.body} />
        <Pressable
          testID="tour-dismiss"
          accessibilityRole="button"
          accessibilityLabel={translate("islandTour:hide")}
          onPress={dismiss}
          style={({ pressed }) => [s.close, pressed && s.pressed]}
        >
          <Text text="×" style={s.cross} />
        </Pressable>
      </View>
      {error && <Text accessibilityRole="alert" tx="islandTour:error" style={s.error} />}
      <View style={s.actions}>
        <Pressable
          testID={"tour-" + card.action}
          accessibilityRole="button"
          accessibilityState={{ disabled, busy: busy || (blocked && buildStatus === "syncing") }}
          disabled={disabled}
          onPress={() => void press(card.action)}
          style={({ pressed }) => [s.button, disabled && s.disabled, pressed && s.buttonPressed]}
        >
          <Text accessibilityLiveRegion="polite" text={label} weight="semiBold" style={s.label} />
        </Pressable>
        {card.alternative && (
          <Pressable
            testID="tour-invite"
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void press("invite")}
            style={({ pressed }) => [s.secondary, pressed && s.pressed]}
          >
            <Text tx="islandTour:invite" weight="semiBold" style={s.secondaryLabel} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginHorizontal: 10, marginTop: 6 },
  body: {
    color: world.ink,
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    paddingLeft: 14,
    paddingVertical: 6,
  },
  button: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderRadius: worldShape.smallRadius,
    flexGrow: 1,
    justifyContent: "center",
    maxWidth: "100%",
    minHeight: 44,
    padding: 8,
  },
  buttonPressed: { backgroundColor: world.forestLip },
  close: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  cross: { color: world.muted, fontSize: 24, lineHeight: 28 },
  disabled: { opacity: 0.7 },
  error: { color: world.error, fontSize: 14, marginHorizontal: 14 },
  label: { color: world.onForest, fontSize: 15, textAlign: "center" },
  panel: {
    alignSelf: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    maxWidth: 380,
    paddingBottom: 10,
    paddingTop: 4,
    position: "absolute",
    width: "92%",
    zIndex: 2,
  },
  pressed: { opacity: 0.65 },
  row: { alignItems: "center", flexDirection: "row" },
  secondary: {
    alignItems: "center",
    flexGrow: 1,
    justifyContent: "center",
    minHeight: 44,
    padding: 6,
  },
  secondaryLabel: { color: world.forest, fontSize: 14 },
})
