import { Pressable, StyleSheet, View } from "react-native"

import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world } from "@/theme/world"

import type { BuildSyncStatus } from "./useHomebaseLive"
import type { useFirstTourGuide } from "./useFirstTourGuide"

export function FirstIslandTour({
  guide,
  guest,
  buildStatus,
  bottom,
}: {
  guide: ReturnType<typeof useFirstTourGuide>
  guest: boolean
  buildStatus: BuildSyncStatus
  bottom: number
}) {
  const { card, small, minimize, busy, error, press } = guide
  if (!card) return null
  const buildBlocked = card.action === "build" && buildStatus !== "ready"
  const disabled = busy || buildBlocked
  const label = buildBlocked
    ? translate(buildStatus === "offline" ? "islandTour:buildOffline" : "islandTour:syncing")
    : busy
      ? translate("islandTour:saving")
      : card.label
  if (small)
    return (
      <Pressable
        accessibilityRole="button"
        testID="tour-resume"
        onPress={() => minimize(false)}
        style={[s.chip, { bottom }]}
      >
        <Text tx="islandTour:resume" style={s.eyebrow} />
      </Pressable>
    )
  return (
    <View style={[s.card, { bottom }]} testID="first-island-tour">
      <View style={s.row}>
        <Text
          tx={
            card.action === "walk" || card.action === "board"
              ? "islandTour:personal"
              : guest
                ? "islandTour:guest"
                : card.action === "plant" || card.action === "invite" || card.action === "mailbox"
                  ? "islandTour:solo"
                  : "islandTour:team"
          }
          style={s.eyebrow}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={translate(
            card.action === "invite" ? "islandTour:keepExploring" : "islandTour:skip",
          )}
          onPress={() => minimize(true)}
          style={s.close}
        >
          <Text
            tx={card.action === "invite" ? "islandTour:keepExploring" : "islandTour:hide"}
            style={s.eyebrow}
          />
        </Pressable>
      </View>
      <Text accessibilityLiveRegion="polite" text={card.title} weight="semiBold" style={s.title} />
      <Text text={card.detail} style={s.body} />
      {guide.intro?.earned && card.action !== "board" && (
        <Text
          accessibilityLiveRegion="polite"
          text={translate("islandTour:walkEarned", { points: guide.intro.points })}
          style={s.eyebrow}
        />
      )}
      {error && <Text accessibilityRole="alert" tx="islandTour:error" style={s.error} />}
      {!!card.action && (
        <Pressable
          testID={"tour-" + card.action}
          accessibilityRole="button"
          accessibilityState={{
            disabled,
            busy: busy || (buildBlocked && buildStatus === "syncing"),
          }}
          disabled={disabled}
          onPress={() => void press()}
          style={[s.button, buildBlocked && s.blockedButton]}
        >
          <Text accessibilityLiveRegion="polite" text={label} weight="semiBold" style={s.label} />
        </Pressable>
      )}
      {guide.offerBoard && (
        <Pressable
          testID="tour-learn-board"
          accessibilityRole="button"
          style={s.secondary}
          onPress={guide.offerBoard}
        >
          <Text tx="islandTour:milestoneOffer" weight="semiBold" style={s.eyebrow} />
        </Pressable>
      )}
      {guide.offerWalk && guide.intro && (
        <Pressable
          testID="tour-learn-walk"
          accessibilityRole="button"
          style={s.secondary}
          onPress={guide.offerWalk}
        >
          <Text
            text={translate("islandTour:walkOffer", { points: guide.intro.points })}
            weight="semiBold"
            style={s.eyebrow}
          />
        </Pressable>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  blockedButton: { opacity: 0.65 },
  body: { color: world.text, fontSize: 15, lineHeight: 20, marginTop: 4 },
  button: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderRadius: 9,
    justifyContent: "center",
    marginTop: 10,
    minHeight: 46,
  },
  card: {
    alignSelf: "center",
    backgroundColor: world.paper,
    borderColor: world.paperEdge,
    borderRadius: 15,
    borderWidth: 2,
    maxWidth: 390,
    paddingBottom: 14,
    paddingHorizontal: 16,
    position: "absolute",
    width: "92%",
    zIndex: 2,
  },
  chip: {
    alignSelf: "center",
    backgroundColor: world.paper,
    borderRadius: 15,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 18,
    position: "absolute",
    zIndex: 2,
  },
  close: { justifyContent: "center", minHeight: 44, paddingHorizontal: 8 },
  error: { color: world.error },
  eyebrow: { color: world.forest, fontSize: 12, fontWeight: "700" },
  label: { alignSelf: "stretch", color: world.onForest, textAlign: "center" },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  secondary: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  title: { color: world.ink, fontSize: 22, lineHeight: 27 },
})
