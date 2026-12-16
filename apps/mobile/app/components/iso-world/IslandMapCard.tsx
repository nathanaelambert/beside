import { PixelRatio, Pressable, StyleSheet, View } from "react-native"
import type { IslandExpansion } from "@beside/api-client"
import { EXPANSION_ZONES, type ExpansionZoneId } from "@beside/api-client/garden"
import type { PixelArt } from "@beside/rewards"
import { Canvas, Image } from "@shopify/react-native-skia"

import { PixelArtSprite } from "@/components/BesideMark"
import { Text } from "@/components/Text"
import { zoneCopy } from "@/i18n/catalog"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

import { islandMiniMap } from "./islandMiniMap"
import { homeFrame } from "./scene"
import { bitmapImage, sampling } from "./skia"
import { zonePictogram } from "./wildsArt"

/** The zone's trail sign pictogram (shell, apple, feather) as a small badge. */
export function zonePictogramArt(zone: ExpansionZoneId, tone: string = world.forest): PixelArt {
  return {
    format: "pixel-art",
    palette: { "#": tone },
    pixels: zonePictogram[zone].map((row) => row),
  }
}

/** Steps met and total, across a zone's requirements. */
export function requirementSteps(expansion: Pick<IslandExpansion, "requirements">) {
  const met = expansion.requirements.filter(({ current, required }) => current >= required).length
  return { met, total: expansion.requirements.length }
}

export function zoneStatusLabel(expansion: IslandExpansion) {
  if (expansion.status === "unlocked") return translate("island:discovered")
  if (expansion.status === "eligible") return translate("island:clearable")
  const { met, total } = requirementSteps(expansion)
  return translate("island:progress", {
    done: met,
    total,
    label: total === 1 ? translate("island:step") : translate("island:steps"),
  })
}

const chevronArt: PixelArt = {
  format: "pixel-art",
  palette: { m: world.muted },
  pixels: ["m...", ".m..", "..m.", ".m..", "m..."],
}

const checkArt: PixelArt = {
  format: "pixel-art",
  palette: { g: world.leaf },
  pixels: [".....g", "....g.", "g..g..", ".gg...", "..g..."],
}

export function IslandMapCard({
  expansions,
  onSelectZone,
}: {
  expansions: readonly IslandExpansion[]
  onSelectZone: (zone: ExpansionZoneId) => void
}) {
  const statuses = Object.fromEntries(expansions.map(({ zoneId, status }) => [zoneId, status]))
  const map = islandMiniMap(homeFrame, statuses)
  // About 1.5×, snapped so every map pixel covers a whole number of device pixels and the
  // lighthouse, jetty and picnic heart stay crisp.
  const ratio = PixelRatio.get()
  const scale = Math.max(1, Math.round(1.5 * ratio)) / ratio
  const width = map.bitmap.width * scale
  const height = map.bitmap.height * scale
  return (
    <View style={styles.card} testID="island-map-card">
      <View style={styles.mapFrame}>
        <Canvas style={{ width, height }} accessibilityLabel={translate("island:map")}>
          <Image
            image={bitmapImage(map.bitmap)}
            x={0}
            y={0}
            width={width}
            height={height}
            sampling={sampling}
          />
        </Canvas>
      </View>
      {EXPANSION_ZONES.map((zone) => {
        const expansion = expansions.find((item) => item.zoneId === zone.id)
        if (!expansion) return null
        const ready = expansion.status === "eligible"
        const done = expansion.status === "unlocked"
        return (
          <Pressable
            key={zone.id}
            testID={`island-zone-${zone.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${zoneCopy(zone).name}, ${zoneCopy(zone).subtitle}. ${zoneStatusLabel(expansion)}`}
            onPress={() => onSelectZone(zone.id)}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          >
            <View style={[styles.badge, ready && styles.badgeReady, done && styles.badgeDone]}>
              <PixelArtSprite
                art={zonePictogramArt(zone.id, ready ? world.onForest : world.forest)}
                scale={3}
              />
            </View>
            <View style={styles.rowText}>
              <Text text={zoneCopy(zone).name} weight="semiBold" style={styles.zoneName} />
              <Text text={zoneCopy(zone).subtitle} style={styles.zoneSubtitle} />
            </View>
            <View style={[styles.status, ready && styles.statusReady]}>
              {done && <PixelArtSprite art={checkArt} scale={2} />}
              <Text
                testID={`island-zone-status-${zone.id}`}
                text={zoneStatusLabel(expansion)}
                weight="medium"
                style={[styles.statusText, ready && styles.statusTextReady]}
              />
            </View>
            <PixelArtSprite art={chevronArt} scale={2} />
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderColor: world.meadowBorder,
    borderRadius: worldShape.smallRadius,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  badgeDone: { backgroundColor: world.panel },
  badgeReady: { backgroundColor: world.clay, borderColor: world.outline },
  card: {
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 2,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: 1,
    gap: 4,
    padding: 10,
  },
  mapFrame: {
    alignItems: "center",
    backgroundColor: world.mapSea,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: 2,
    marginBottom: 4,
    overflow: "hidden",
    paddingVertical: 6,
  },
  row: {
    alignItems: "center",
    borderRadius: worldShape.smallRadius,
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  rowPressed: { backgroundColor: world.meadow },
  rowText: { flex: 1 },
  status: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  statusReady: { backgroundColor: world.clay, borderRadius: 4 },
  statusText: { color: world.muted, fontSize: 11, lineHeight: 15 },
  statusTextReady: { color: world.onForest },
  zoneName: { color: world.ink, fontSize: 14, lineHeight: 18 },
  zoneSubtitle: { color: world.muted, fontSize: 11, lineHeight: 14 },
})
