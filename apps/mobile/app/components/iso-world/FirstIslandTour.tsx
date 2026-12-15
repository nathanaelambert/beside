import { Pressable, StyleSheet, View } from "react-native"

import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world, worldEyebrow, worldShape } from "@/theme/world"

import type { useFirstTourGuide } from "./useFirstTourGuide"
import type { BuildSyncStatus } from "./useHomebaseLive"

export function FirstIslandTour({
  guide,
  buildStatus,
  hasSpotlight = false,
  bottom,
}: {
  guide: ReturnType<typeof useFirstTourGuide>
  buildStatus: BuildSyncStatus
  hasSpotlight?: boolean
  bottom: number
}) {
  const { card, small, minimize, retire, busy, error, press } = guide
  if (!card) return null
  const buildBlocked = card.action === "build" && buildStatus !== "ready"
  const disabled = busy || buildBlocked
  const label = buildBlocked
    ? translate(buildStatus === "offline" ? "islandTour:buildOffline" : "islandTour:syncing")
    : busy
      ? translate("islandTour:saving")
      : card.label
  const teamStep =
    card.finish ||
    card.action === "start" ||
    card.action === "visit" ||
    card.action === "build" ||
    card.action === undefined

  if (small)
    return (
      <Pressable
        accessibilityRole="button"
        testID="tour-resume"
        onPress={() => minimize(false)}
        style={({ pressed }) => [s.chip, { bottom }, pressed && s.pressed]}
      >
        <View style={s.dot} />
        <Text tx="islandTour:resume" weight="semiBold" style={s.chipLabel} />
      </Pressable>
    )

  // When the map spotlight already owns the tap target and top-left Skip button,
  // keep the bottom guide as a calm, compact caption without duplicate buttons.
  if (hasSpotlight)
    return (
      <View style={[s.card, s.compactCard, { bottom }]} testID="first-island-tour">
        <View style={s.topHighlight} pointerEvents="none" />
        <Text tx={teamStep ? "islandTour:team" : "islandTour:island"} style={worldEyebrow} />
        <Text
          accessibilityLiveRegion="polite"
          text={card.title}
          weight="semiBold"
          style={s.compactTitle}
        />
        <Text text={card.detail} style={s.body} />
        {error && <Text accessibilityRole="alert" tx="islandTour:error" style={s.error} />}
      </View>
    )

  return (
    <View style={[s.card, { bottom }]} testID="first-island-tour">
      <View style={s.topHighlight} pointerEvents="none" />
      <View style={s.row}>
        <Text tx={teamStep ? "islandTour:team" : "islandTour:island"} style={worldEyebrow} />
        {!card.finish && (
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
              weight="medium"
              style={s.dismissLabel}
            />
          </Pressable>
        )}
      </View>
      <Text accessibilityLiveRegion="polite" text={card.title} weight="semiBold" style={s.title} />
      <Text text={card.detail} style={s.body} />
      {error && <Text accessibilityRole="alert" tx="islandTour:error" style={s.error} />}
      {card.finish ? (
        <Pressable
          testID="tour-finish-done"
          accessibilityRole="button"
          onPress={retire}
          style={({ pressed }) => [s.button, pressed && s.buttonPressed]}
        >
          <Text tx="islandTour:done" weight="semiBold" style={s.label} />
        </Pressable>
      ) : (
        !!card.action && (
          <Pressable
            testID={"tour-" + card.action}
            accessibilityRole="button"
            accessibilityState={{
              disabled,
              busy: busy || (buildBlocked && buildStatus === "syncing"),
            }}
            disabled={disabled}
            onPress={() => void press()}
            style={({ pressed }) => [
              s.button,
              buildBlocked && s.blockedButton,
              pressed && !disabled && s.buttonPressed,
            ]}
          >
            <Text accessibilityLiveRegion="polite" text={label} weight="semiBold" style={s.label} />
          </Pressable>
        )
      )}
      {guide.offerWalk && (
        <Pressable
          testID="tour-learn-walk"
          accessibilityRole="button"
          style={s.secondary}
          onPress={guide.offerWalk}
        >
          <Text tx="islandTour:walkOffer" weight="semiBold" style={s.secondaryLabel} />
        </Pressable>
      )}
      {guide.offerBoard && (
        <Pressable
          testID="tour-learn-board"
          accessibilityRole="button"
          style={s.secondary}
          onPress={guide.offerBoard}
        >
          <Text tx="islandTour:milestoneOffer" weight="semiBold" style={s.secondaryLabel} />
        </Pressable>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  blockedButton: { opacity: 0.65 },
  body: { color: world.text, fontSize: 14, lineHeight: 20, marginTop: 3 },
  button: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    marginTop: 12,
    minHeight: 44,
  },
  buttonPressed: { backgroundColor: world.forestLip },
  card: {
    alignSelf: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    maxWidth: 390,
    overflow: "hidden",
    paddingBottom: 14,
    paddingHorizontal: 16,
    paddingTop: 10,
    position: "absolute",
    width: "92%",
    zIndex: 2,
  },
  chip: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 16,
    position: "absolute",
    zIndex: 2,
  },
  chipLabel: { color: world.ink, fontSize: 13 },
  close: { justifyContent: "center", minHeight: 36, paddingLeft: 8 },
  compactCard: { gap: 2, paddingBottom: 12, paddingTop: 10 },
  compactTitle: { color: world.ink, fontSize: 18, lineHeight: 23, marginTop: 2 },
  dismissLabel: { color: world.forest, fontSize: 13 },
  dot: { backgroundColor: world.leaf, height: 6, width: 6 },
  error: { color: world.error, fontSize: 13, marginTop: 6 },
  label: { alignSelf: "stretch", color: world.onForest, fontSize: 15, textAlign: "center" },
  pressed: { backgroundColor: world.meadow },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  secondary: { alignItems: "center", justifyContent: "center", marginTop: 2, minHeight: 40 },
  secondaryLabel: { color: world.forest, fontSize: 13 },
  title: { color: world.ink, fontSize: 20, lineHeight: 25, marginTop: 2 },
  topHighlight: {
    backgroundColor: world.highlight,
    height: 3,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
})
