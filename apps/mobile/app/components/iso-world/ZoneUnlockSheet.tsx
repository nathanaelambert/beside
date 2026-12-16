import { useEffect, useState } from "react"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import type { ExpansionRequirementProgress, IslandExpansion } from "@beside/api-client"
import { EXPANSION_ZONES, type ExpansionZoneId } from "@beside/api-client/garden"
import type { PixelArt } from "@beside/rewards"
import { Canvas, Group, Image } from "@shopify/react-native-skia"
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { PixelArtSprite } from "@/components/BesideMark"
import { Text } from "@/components/Text"
import type { TxKeyPath } from "@/i18n"
import { zoneCopy } from "@/i18n/catalog"
import { translate } from "@/i18n/translate"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import { useWideLayout } from "@/utils/useWideLayout"

import type { Bitmap } from "./bitmap"
import { paintIsland } from "./coastPaint"
import { requirementSteps, zonePictogramArt } from "./IslandMapCard"
import { recolor } from "./islandPalettes"
import { zoneOverlay } from "./mistArt"
import { isoToScreen } from "./projection"
import { homeFrame, homeIslandMap, islandLiftAt } from "./scene"
import { SheetScrim } from "./SheetScrim"
import { bitmapImage, sampling } from "./skia"
import { wideSheet } from "./wideSheet"
import { landmarkSilhouette, landmarkSprite } from "./wildsArt"

export const zoneLandmarkName: Record<ExpansionZoneId, TxKeyPath> = {
  "driftwood-cove": "island:wreck",
  "mossback-rise": "island:arch",
  "gull-point": "island:beacon",
}

const zoneFeature: Record<ExpansionZoneId, TxKeyPath> = {
  "driftwood-cove": "island:dunes",
  "mossback-rise": "island:terraces",
  "gull-point": "island:heath",
}

const zoneName = (id: ExpansionZoneId) =>
  zoneCopy(EXPANSION_ZONES.find((zone) => zone.id === id)!).name

export function requirementLabel(requirement: ExpansionRequirementProgress) {
  const n = requirement.required
  switch (requirement.kind) {
    case "starterOak":
      return translate("island:starter")
    case "earnedRewards":
      return n === 1 ? translate("island:earnOne") : translate("island:earn", { amount: n })
    case "placedRewards":
      return n === 1 ? translate("island:placeOne") : translate("island:placeMany", { amount: n })
    default:
      return translate("island:clearFirst", { zone: zoneName(requirement.zoneId) })
  }
}

const closeGlyphArt: PixelArt = {
  format: "pixel-art",
  palette: { m: world.muted },
  pixels: ["m....m", ".m..m.", "..mm..", "..mm..", ".m..m.", "m....m"],
}

const padlockArt: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, s: "#9aa59f", g: "#d9b04a", d: "#b08a2e" },
  pixels: ["..ooo..", ".os.so.", ".o...o.", "ooooooo", "oggdddo", "ogg.ddo", "ooooooo"],
}

const trailArt: PixelArt = {
  format: "pixel-art",
  palette: { o: world.outline, w: "#c4ae90", d: "#6b5440", g: world.onForest },
  pixels: [
    "..o....o..",
    ".owo..owo.",
    ".owo..owo.",
    "oooooooooo",
    ".owo..owo.",
    ".owo..owo.",
    ".odo..odo.",
  ],
}

/** A live crop of the island around the zone: its real ground, scrub, mist and landmark. */
function ZonePreview({
  zoneId,
  palette,
  locked,
}: {
  zoneId: ExpansionZoneId
  palette: number
  locked: boolean
}) {
  const [width, setWidth] = useState(0)
  const height = 136
  const ground = paintIsland(homeIslandMap(), homeFrame).ground
  const shown: Bitmap = recolor(ground, palette)
  const overlay = zoneOverlay(homeFrame, zoneId, ground)
  const zone = EXPANSION_ZONES.find((item) => item.id === zoneId)!
  const scale = width
    ? Math.max(1, Math.floor(Math.min(width / overlay.width, height / overlay.height) * 2) / 2)
    : 1
  const cx = overlay.x + overlay.width / 2
  const cy = overlay.y + overlay.height / 2
  const landmark = locked ? landmarkSilhouette(zoneId) : landmarkSprite(zoneId)
  const at = isoToScreen(
    homeFrame,
    zone.landmark.u,
    zone.landmark.v,
    islandLiftAt(zone.landmark.u, zone.landmark.v),
  )
  return (
    <View
      style={styles.preview}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      testID="zone-preview"
    >
      {width > 0 && (
        <Canvas
          style={{ width, height }}
          accessibilityLabel={translate("island:glimpse", { zone: zoneCopy(zone).name })}
        >
          <Group
            transform={[
              { translateX: Math.round(width / 2 - cx * scale) },
              { translateY: Math.round(height / 2 - cy * scale) },
              { scale },
            ]}
          >
            <Image
              image={bitmapImage(shown)}
              x={0}
              y={0}
              width={shown.width}
              height={shown.height}
              sampling={sampling}
            />
            {locked && (
              <Image
                image={bitmapImage(overlay.wilds)}
                x={overlay.x}
                y={overlay.y}
                width={overlay.width}
                height={overlay.height}
                sampling={sampling}
              />
            )}
            <Image
              image={bitmapImage(landmark.bitmap)}
              x={Math.round(at.x - landmark.anchorX)}
              y={Math.round(at.y - landmark.anchorY)}
              width={landmark.bitmap.width}
              height={landmark.bitmap.height}
              sampling={sampling}
            />
            {locked && (
              <Image
                image={bitmapImage(overlay.mist[0]!)}
                x={overlay.x}
                y={overlay.y}
                width={overlay.width}
                height={overlay.height}
                sampling={sampling}
              />
            )}
          </Group>
        </Canvas>
      )}
    </View>
  )
}

function SegmentBar({ current, required }: { current: number; required: number }) {
  const segments = Math.min(required, 8)
  const filled = Math.min(segments, Math.floor((Math.min(current, required) / required) * segments))
  return (
    <View style={styles.segments} accessibilityElementsHidden importantForAccessibility="no">
      {Array.from({ length: segments }, (_, index) => (
        <View key={index} style={[styles.segment, index < filled && styles.segmentFilled]} />
      ))}
    </View>
  )
}

export function ZoneUnlockSheet({
  expansion,
  palette = 0,
  plantableSpots,
  busy,
  error,
  onUnlock,
  onClose,
}: {
  expansion: IslandExpansion
  palette?: number
  plantableSpots: number
  busy: boolean
  error?: string
  onUnlock: () => void
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const { wide } = useWideLayout()
  const reduceMotion = useReducedMotion()
  const reveal = useSharedValue(reduceMotion ? 1 : 0)
  useEffect(() => {
    reveal.value = reduceMotion ? 1 : withTiming(1, { duration: 190 })
  }, [reduceMotion, reveal])
  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 16 }],
  }))
  const zone = EXPANSION_ZONES.find((item) => item.id === expansion.zoneId)!
  const eligible = expansion.status === "eligible"
  const { met, total } = requirementSteps(expansion)
  const unmet = expansion.requirements.find(({ current, required }) => current < required)
  const chips = [
    translate(zoneFeature[zone.id]),
    translate(zoneLandmarkName[zone.id]),
    translate("island:spots", { amount: plantableSpots }),
  ]

  return (
    <View style={styles.overlay} pointerEvents="box-none" testID="zone-unlock-sheet">
      <SheetScrim onClose={onClose} />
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
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={[styles.crest, eligible && styles.crestReady]}>
              <PixelArtSprite
                art={zonePictogramArt(zone.id, eligible ? world.onForest : world.forest)}
                scale={4}
              />
            </View>
            <View style={styles.headerText}>
              <Text
                text={`${zoneCopy(zone).subtitle.toUpperCase()} · ${eligible ? translate("island:ready") : translate("island:overgrown")}`}
                style={worldEyebrow}
              />
              <Text
                testID="zone-unlock-name"
                text={zoneCopy(zone).name}
                weight="semiBold"
                accessibilityRole="header"
                style={styles.title}
              />
            </View>
            <Pressable
              testID="zone-unlock-close"
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={translate("island:closeZone", { zone: zoneCopy(zone).name })}
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
            >
              <PixelArtSprite art={closeGlyphArt} scale={2} />
            </Pressable>
          </View>

          <View>
            <ZonePreview zoneId={zone.id} palette={palette} locked />
            <View style={[styles.previewTag, eligible && styles.previewTagReady]}>
              {eligible ? (
                <Text text="!" weight="semiBold" style={styles.previewTagBang} />
              ) : (
                <PixelArtSprite art={padlockArt} scale={2} />
              )}
            </View>
          </View>

          <Text text={zoneCopy(zone).flavorText} style={styles.flavor} />

          <View style={styles.section}>
            <Text text={translate("island:waiting")} style={worldEyebrow} />
            <View style={styles.chips}>
              {chips.map((chip) => (
                <View key={chip} style={styles.chip}>
                  <View style={styles.chipDot} />
                  <Text text={chip} weight="medium" style={styles.chipText} />
                </View>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text text={translate("island:trail", { done: met, total })} style={worldEyebrow} />
            {expansion.requirements.map((requirement, index) => {
              const done = requirement.current >= requirement.required
              return (
                <View
                  key={index}
                  style={styles.requirement}
                  testID={`zone-requirement-${requirement.kind}`}
                  accessibilityLabel={translate("island:requirement", {
                    label: requirementLabel(requirement),
                    done: Math.min(requirement.current, requirement.required),
                    total: requirement.required,
                  })}
                >
                  <View style={styles.requirementTop}>
                    <Text
                      text={requirementLabel(requirement)}
                      weight={done ? "medium" : "normal"}
                      style={[styles.requirementText, done && styles.requirementDone]}
                    />
                    <Text
                      text={`${Math.min(requirement.current, requirement.required)}/${requirement.required}`}
                      weight="medium"
                      style={styles.requirementCount}
                    />
                  </View>
                  <SegmentBar current={requirement.current} required={requirement.required} />
                </View>
              )
            })}
          </View>

          {!!error && <Text text={error} accessibilityRole="alert" style={styles.error} />}

          {eligible ? (
            <Pressable
              testID="zone-unlock-confirm"
              accessibilityRole="button"
              accessibilityLabel={translate("island:clearTo", { zone: zoneCopy(zone).name })}
              disabled={busy}
              onPress={onUnlock}
              style={({ pressed }) => [styles.primary, (pressed || busy) && styles.primaryPressed]}
            >
              <PixelArtSprite art={trailArt} scale={2} />
              <Text
                text={busy ? translate("island:clearing") : translate("island:clear")}
                weight="semiBold"
                style={styles.primaryText}
              />
            </Pressable>
          ) : (
            <View style={styles.lockedStrip} testID="zone-unlock-locked">
              <PixelArtSprite art={padlockArt} scale={2} />
              <Text
                text={translate(total - met === 1 ? "island:stepLeft" : "island:stepsLeft", {
                  amount: total - met,
                  hint: unmet ? ` · ${requirementLabel(unmet)}` : "",
                })}
                style={styles.lockedText}
              />
            </View>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  chip: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.meadowBorder,
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  chipDot: { backgroundColor: world.leaf, height: 4, width: 4 },
  chipText: { color: world.forest, fontSize: 12, lineHeight: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  close: {
    alignItems: "center",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  closePressed: { backgroundColor: world.meadow },
  content: { gap: 12, paddingBottom: 4 },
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
  crestReady: { backgroundColor: world.clay },
  error: { color: world.error, fontSize: 13, lineHeight: 19 },
  flavor: { color: world.text, fontSize: 14, fontStyle: "italic", lineHeight: 20 },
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
  lockedStrip: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 2,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: worldShape.control,
    paddingHorizontal: 12,
  },
  lockedText: { color: world.text, flex: 1, fontSize: 13, lineHeight: 18 },
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", zIndex: 8 },
  preview: {
    backgroundColor: world.sea,
    borderColor: world.outline,
    borderRadius: worldShape.rowRadius,
    borderWidth: 2,
    height: 140,
    overflow: "hidden",
  },
  previewTag: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: 6,
    borderWidth: 2,
    height: 28,
    justifyContent: "center",
    position: "absolute",
    right: 8,
    top: 8,
    width: 28,
  },
  previewTagBang: { color: world.onForest, fontSize: 16, lineHeight: 20 },
  previewTagReady: { backgroundColor: world.clay },
  primary: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderBottomColor: world.forestLip,
    borderBottomWidth: 3,
    borderColor: world.outline,
    borderRadius: worldShape.rowRadius,
    borderWidth: 2,
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    minHeight: worldShape.control,
  },
  primaryPressed: { opacity: 0.8 },
  primaryText: { color: world.onForest, fontSize: 16, lineHeight: 22 },
  requirement: { gap: 5 },
  requirementCount: { color: world.forest, fontSize: 12, lineHeight: 16 },
  requirementDone: { color: world.forest },
  requirementText: { color: world.text, flex: 1, fontSize: 13, lineHeight: 18 },
  requirementTop: { alignItems: "center", flexDirection: "row", gap: 8 },
  section: { gap: 8 },
  segment: {
    backgroundColor: world.paper,
    borderColor: world.outline,
    borderWidth: 1,
    flex: 1,
    height: 8,
  },
  segmentFilled: { backgroundColor: world.leaf },
  segments: { flexDirection: "row", gap: 3 },
  sheet: {
    alignSelf: "center",
    backgroundColor: world.paper,
    borderBottomWidth: 0,
    borderColor: world.outline,
    borderTopLeftRadius: worldShape.sheetRadius,
    borderTopRightRadius: worldShape.sheetRadius,
    borderWidth: 2,
    boxShadow: "0 -6px 20px rgba(23, 38, 28, 0.24)",
    maxHeight: "86%",
    maxWidth: 520,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingTop: 10,
    width: "100%",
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
