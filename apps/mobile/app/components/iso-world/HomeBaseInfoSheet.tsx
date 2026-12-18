import { useEffect, useRef, useState } from "react"
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native"
import { ApiError, type ApiHomebase, type IslandExpansion } from "@beside/api-client"
import type { ExpansionZoneId } from "@beside/api-client/garden"
import type { PixelArt } from "@beside/rewards"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { PixelArtSprite } from "@/components/BesideMark"
import type { Avatar } from "@/components/pixel-world/avatars"
import { avatarThumbnailScale } from "@/components/pixel-world/detailedAvatars"
import { RewardSprite } from "@/components/RewardSprite"
import { Text } from "@/components/Text"
import { TextField } from "@/components/TextField"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import { useWideLayout } from "@/utils/useWideLayout"

import { memberCountLabel } from "./IslandArrival"
import { IslandMapCard } from "./IslandMapCard"
import { IslandSwitcher } from "./IslandSwitcher"
import { SheetScrim } from "./SheetScrim"
import { wideSheet } from "./wideSheet"

// Miniature coastal lighthouse emblem for the header crest (10×14 at 2.2×).
const lighthouseCrestArt: PixelArt = {
  format: "pixel-art",
  palette: {
    o: world.outline,
    r: world.clay,
    w: "#f6ecd4",
    g: "#ffe8a2",
    s: "#8b9480",
    d: "#5b3e29",
  },
  pixels: [
    "....oo....",
    "...orro...",
    "..orrrro..",
    "..oooooo..",
    "..ooggoo..",
    ".oooooooo.",
    "..owwwwo..",
    "..orrrro..",
    "..owwwwo..",
    "..orrrro..",
    "..owddwo..",
    ".osssssso.",
    "osssssssso",
    ".oooooooo.",
  ],
}

const oakSprigArt: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, g: world.leaf, l: "#a1b959", w: "#7f5337" },
  pixels: ["..ooo...", ".oglgo..", "oggllgo.", ".oogoo..", "...ow...", "...oo..."],
}

// 9×9 pixel compass rose with terracotta north needle.
const compassArt: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, g: world.forest, p: world.paper, r: world.clay },
  pixels: [
    "....r....",
    "...oro...",
    "..orpro..",
    ".oopppoo.",
    "gopprppog",
    ".oopppoo.",
    "..ogpgo..",
    "...ogo...",
    "....g....",
  ],
}

const closeGlyphArt: PixelArt = {
  format: "pixel-art",
  palette: { m: world.muted },
  pixels: ["m....m", ".m..m.", "..mm..", "..mm..", ".m..m.", "m....m"],
}

const plusGlyphArt: PixelArt = {
  format: "pixel-art",
  palette: { f: world.onForest },
  pixels: ["...f...", "...f...", "...f...", "fffffff", "...f...", "...f...", "...f..."],
}

export function HomeBaseInfoSheet({
  homebase,
  members,
  avatars,
  bases,
  activityCount,
  placedCount,
  hasOak,
  travelDisabled,
  expansions = [],
  creating = false,
  onSelectZone,
  onTravel,
  onStartCreate,
  onCancelCreate,
  onCreateHomebase,
  onGuide,
  onUpgrade,
  onRecenter,
  onClose,
}: {
  /** The island's expansion zones, shown on the "Your island" map. */
  expansions?: readonly IslandExpansion[]
  creating?: boolean
  onSelectZone?: (zone: ExpansionZoneId) => void
  homebase: ApiHomebase
  members: readonly { id: string; name: string }[]
  avatars: readonly Avatar[]
  bases: ApiHomebase[]
  activityCount: number
  placedCount: number
  hasOak: boolean
  travelDisabled: boolean
  onTravel: (id: string) => void
  onStartCreate?: () => void
  onCancelCreate?: () => void
  onCreateHomebase?: (name: string) => Promise<void>
  onGuide?: () => void
  onUpgrade?: () => void
  onRecenter: () => void
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const { wide } = useWideLayout()
  const reduceMotion = useReducedMotion()
  const reveal = useSharedValue(reduceMotion ? 1 : 0)
  const [newName, setNewName] = useState("")
  const [saving, setSaving] = useState(false)
  const [createError, setCreateError] = useState("")
  const submitLock = useRef(false)

  useEffect(() => {
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 190 })
  }, [reduceMotion, reveal])

  useEffect(() => {
    if (!creating) {
      setNewName("")
      setCreateError("")
    }
  }, [creating])

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 16 }],
  }))

  const stats = [
    memberCountLabel(members.length),
    ...(onUpgrade ? [] : [`${activityCount} ${activityCount === 1 ? "activity" : "activities"}`]),
    ...(placedCount > 0 ? [`${placedCount} ${placedCount === 1 ? "keepsake" : "keepsakes"}`] : []),
  ].join(" · ")

  const trimmedName = newName.trim()
  const submitDisabled = saving || !trimmedName || trimmedName.length > 200

  async function submitCreate() {
    if (!onCreateHomebase || submitLock.current || submitDisabled) return
    submitLock.current = true
    setSaving(true)
    setCreateError("")
    try {
      await onCreateHomebase(trimmedName)
    } catch (e) {
      setCreateError(
        e instanceof ApiError ? e.message : "We couldn’t create your home base. Try again.",
      )
    } finally {
      submitLock.current = false
      setSaving(false)
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={
        Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined
      }
      style={styles.overlay}
      pointerEvents="box-none"
      testID="homebase-info-sheet"
    >
      <SheetScrim onClose={saving ? () => undefined : onClose} />
      <Animated.View
        style={[
          styles.sheet,
          { paddingBottom: Math.max(12, insets.bottom + 2) },
          wide && wideSheet,
          revealStyle,
        ]}
      >
        <View style={styles.topHighlight} pointerEvents="none" />
        {!wide && <View style={styles.grabber} />}
        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View style={styles.crest}>
              <View style={styles.crestShadow} />
              <PixelArtSprite art={lighthouseCrestArt} scale={2.2} />
            </View>
            <View style={styles.headerText}>
              <Text text={creating ? "NEW HOME BASE" : "HOME BASE"} style={worldEyebrow} />
              <Text
                testID="homebase-name"
                text={creating ? "Start a new island" : homebase.name}
                weight="semiBold"
                accessibilityRole="header"
                style={styles.title}
              />
            </View>
            <Pressable
              testID="homebase-info-close"
              hitSlop={8}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Close home base details"
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
            >
              <PixelArtSprite art={closeGlyphArt} scale={2} />
            </Pressable>
          </View>

          {creating ? (
            <View style={styles.createCard} testID="homebase-create-form">
              <Text
                text="Create a fresh island for another group of friends or project."
                style={styles.createHint}
              />
              <Text text="Home base name" weight="semiBold" style={styles.createLabel} />
              <TextField
                testID="homebase-create-name"
                accessibilityLabel="Home base name"
                placeholder="e.g. Weekend cabin"
                placeholderTextColor={world.muted}
                value={newName}
                editable={!saving}
                autoFocus
                maxLength={200}
                onChangeText={(value) => {
                  setNewName(value)
                  if (createError) setCreateError("")
                }}
                returnKeyType="done"
                onSubmitEditing={() => void submitCreate()}
                inputWrapperStyle={styles.field}
                style={styles.fieldText}
              />
              {!!createError && (
                <Text
                  testID="homebase-create-error"
                  text={createError}
                  accessibilityRole="alert"
                  style={styles.errorText}
                />
              )}
              <Pressable
                testID="homebase-create-submit"
                accessibilityRole="button"
                accessibilityState={{ disabled: submitDisabled, busy: saving }}
                disabled={submitDisabled}
                onPress={() => void submitCreate()}
                style={({ pressed }) => [
                  styles.primaryButton,
                  submitDisabled && styles.buttonDisabled,
                  pressed && !submitDisabled && styles.primaryButtonPressed,
                ]}
              >
                <Text
                  text={saving ? "Creating…" : "Create home base"}
                  weight="semiBold"
                  style={styles.primaryButtonText}
                />
              </Pressable>
              <Pressable
                testID="homebase-create-cancel"
                accessibilityRole="button"
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={onCancelCreate}
                style={({ pressed }) => [styles.cancelButton, pressed && styles.recenterPressed]}
              >
                <Text text="Cancel" weight="medium" style={styles.cancelText} />
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.summaryCard}>
                <View style={styles.metaRow}>
                  <Text testID="homebase-member-count" text={stats} style={styles.stats} />
                  {hasOak && (
                    <View style={styles.oakBadge}>
                      <PixelArtSprite art={oakSprigArt} scale={2} />
                      <Text
                        testID="homebase-starter-oak"
                        text="Oak planted"
                        weight="medium"
                        style={styles.oakText}
                      />
                    </View>
                  )}
                </View>
                {!!avatars.length && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={[
                      styles.roster,
                      avatars.length <= 4 && styles.rosterCentered,
                    ]}
                  >
                    {avatars.map((avatar) => (
                      <View key={avatar.key} style={styles.memberChip}>
                        <View style={styles.avatarStage}>
                          <View style={styles.avatarGroundShadow} />
                          <RewardSprite
                            item={{
                              id: avatar.key,
                              name: avatar.name,
                              category: "Friends",
                              artifact: avatar.frames.idle,
                            }}
                            scale={avatarThumbnailScale(avatar, 2.3)}
                          />
                        </View>
                        <Text
                          text={avatar.name}
                          weight="medium"
                          style={styles.memberName}
                          numberOfLines={2}
                        />
                      </View>
                    ))}
                  </ScrollView>
                )}
              </View>

              <Text
                tx={onUpgrade ? "islandTour:guestTips" : "islandTour:tips"}
                style={styles.recenterText}
              />
              {onUpgrade && (
                <Pressable
                  accessibilityRole="button"
                  testID="island-save-account"
                  onPress={onUpgrade}
                  style={({ pressed }) => [
                    styles.recenterButton,
                    pressed && styles.recenterPressed,
                  ]}
                >
                  <Text tx="islandTour:account" weight="semiBold" style={styles.recenterText} />
                </Pressable>
              )}
              {onGuide && (
                <Pressable
                  accessibilityRole="button"
                  testID="tour-resume"
                  onPress={onGuide}
                  style={({ pressed }) => [
                    styles.recenterButton,
                    pressed && styles.recenterPressed,
                  ]}
                >
                  <PixelArtSprite art={compassArt} scale={2} />
                  <Text tx="islandTour:resume" weight="semiBold" style={styles.recenterText} />
                </Pressable>
              )}
              {expansions.length > 0 && onSelectZone && (
                <View style={styles.section}>
                  <Text text="YOUR ISLAND" style={worldEyebrow} />
                  <IslandMapCard
                    expansions={expansions}
                    onSelectZone={(zone) => {
                      onClose()
                      onSelectZone(zone)
                    }}
                  />
                </View>
              )}

              {bases.length > 1 && (
                <View style={styles.section}>
                  <Text text="SAIL TO ANOTHER ISLAND" style={worldEyebrow} />
                  <IslandSwitcher
                    bases={bases}
                    focusedId={homebase.id}
                    disabled={travelDisabled}
                    onTravel={(id) => {
                      onClose()
                      onTravel(id)
                    }}
                  />
                </View>
              )}

              {onStartCreate && onCreateHomebase && (
                <Pressable
                  testID="homebase-create-open"
                  accessibilityRole="button"
                  accessibilityLabel="Create a new home base"
                  accessibilityState={{ disabled: travelDisabled }}
                  disabled={travelDisabled}
                  onPress={onStartCreate}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    travelDisabled && styles.buttonDisabled,
                    pressed && !travelDisabled && styles.primaryButtonPressed,
                  ]}
                >
                  <PixelArtSprite art={plusGlyphArt} scale={2} />
                  <Text text="New home base" weight="semiBold" style={styles.primaryButtonText} />
                </Pressable>
              )}

              <Pressable
                testID="homebase-recenter"
                accessibilityRole="button"
                accessibilityLabel="Recenter on your friends"
                onPress={() => {
                  onRecenter()
                  onClose()
                }}
                style={({ pressed }) => [styles.recenterButton, pressed && styles.recenterPressed]}
              >
                <PixelArtSprite art={compassArt} scale={2} />
                <Text text="Recenter on your friends" weight="medium" style={styles.recenterText} />
              </Pressable>
            </>
          )}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  avatarGroundShadow: {
    backgroundColor: world.pixelShadow,
    borderRadius: 6,
    bottom: 4,
    height: 5,
    position: "absolute",
    width: 24,
  },
  avatarStage: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderRadius: worldShape.rowRadius,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  body: { flexShrink: 1 },
  bodyContent: { gap: 14 },
  buttonDisabled: { opacity: 0.6 },
  cancelButton: {
    alignItems: "center",
    borderRadius: worldShape.rowRadius,
    justifyContent: "center",
    minHeight: 40,
  },
  cancelText: { color: world.forest, fontSize: 14, lineHeight: 20 },
  close: {
    alignItems: "center",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  closePressed: { backgroundColor: world.meadow },
  createCard: {
    backgroundColor: world.highlight,
    borderColor: world.outline,
    borderRadius: worldShape.rowRadius,
    borderWidth: worldShape.border,
    gap: 8,
    padding: 14,
  },
  createHint: { color: world.text, fontSize: 14, lineHeight: 20, marginBottom: 2 },
  createLabel: { color: world.forest, fontSize: 13, lineHeight: 18 },
  crest: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.outline,
    borderRadius: worldShape.rowRadius,
    borderWidth: 2,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  crestShadow: {
    backgroundColor: world.pixelShadow,
    borderRadius: 4,
    bottom: 4,
    height: 4,
    position: "absolute",
    width: 24,
  },
  errorText: { color: world.error, fontSize: 13, lineHeight: 18 },
  field: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    minHeight: 46,
  },
  fieldText: {
    color: world.ink,
    fontSize: 16,
    marginHorizontal: 12,
    marginVertical: 0,
    minHeight: 42,
    textAlignVertical: "center",
  },
  grabber: {
    alignSelf: "center",
    backgroundColor: world.meadowBorder,
    borderRadius: 3,
    height: 5,
    marginBottom: 4,
    width: 36,
  },
  header: { alignItems: "center", flexDirection: "row", gap: 12 },
  headerText: { flex: 1, gap: 1 },
  memberChip: { alignItems: "center", gap: 4, width: 68 },
  memberName: { color: world.text, fontSize: 11, lineHeight: 15, textAlign: "center" },
  metaRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
  },
  oakBadge: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderRadius: 6,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  oakText: { color: world.forest, fontSize: 11, lineHeight: 15 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 8,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderBottomColor: world.forestLip,
    borderBottomWidth: 3,
    borderRadius: worldShape.rowRadius,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: worldShape.control,
    paddingHorizontal: 16,
  },
  primaryButtonPressed: {
    borderBottomWidth: 1,
    transform: [{ translateY: 2 }],
  },
  primaryButtonText: { color: world.onForest, fontSize: 15, lineHeight: 20 },
  recenterButton: {
    alignItems: "center",
    borderRadius: worldShape.rowRadius,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: 14,
  },
  recenterPressed: { backgroundColor: world.meadow },
  recenterText: { color: world.text, fontSize: 14, lineHeight: 20 },
  roster: { gap: 10, paddingTop: 2 },
  rosterCentered: { flexGrow: 1, justifyContent: "space-around" },
  section: { gap: 4 },
  sheet: {
    alignSelf: "center",
    backgroundColor: world.paper,
    borderBottomWidth: 0,
    borderColor: world.outline,
    borderTopLeftRadius: worldShape.sheetRadius,
    borderTopRightRadius: worldShape.sheetRadius,
    borderWidth: 2,
    boxShadow: "0 -6px 20px rgba(23, 38, 28, 0.24)",
    gap: 14,
    maxHeight: "92%",
    maxWidth: 520,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingTop: 10,
    width: "100%",
  },
  stats: { color: world.text, fontSize: 13, lineHeight: 18 },
  summaryCard: {
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 2,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  title: { color: world.ink, fontSize: 22, lineHeight: 27 },
  topHighlight: {
    backgroundColor: world.highlight,
    height: 1,
    left: 18,
    position: "absolute",
    right: 18,
    top: 0,
  },
})
