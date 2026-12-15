import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import type { ApiHomebase } from "@beside/api-client"

import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

const islandDots = ["#6b8658", "#5aa0a3", "#c4677b", "#db9d46"] as const

export function IslandSwitcher({
  bases,
  focusedId,
  disabled,
  onTravel,
}: {
  bases: ApiHomebase[]
  focusedId?: string
  disabled: boolean
  onTravel: (id: string) => void
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {bases.map((base, index) => {
        const selected = base.id === focusedId
        return (
          <Pressable
            key={base.id}
            accessibilityRole="button"
            accessibilityLabel={
              selected
                ? translate("island:here", { name: base.name })
                : translate("island:sail", { name: base.name })
            }
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onTravel(base.id)}
            style={({ pressed }) => [
              styles.chip,
              selected && styles.focused,
              pressed && (selected ? styles.focusedPressed : styles.pressed),
              disabled && styles.disabled,
            ]}
          >
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: selected
                    ? world.onForest
                    : islandDots[index % islandDots.length],
                },
              ]}
            />
            <Text
              text={base.name}
              weight={selected ? "semiBold" : "medium"}
              style={[styles.text, selected && styles.focusedText]}
              numberOfLines={1}
            />
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  chip: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderBottomColor: world.paperEdge,
    borderBottomWidth: 3,
    borderColor: world.line,
    borderRadius: worldShape.rowRadius,
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    justifyContent: "center",
    maxWidth: 196,
    minHeight: 44,
    paddingHorizontal: 13,
  },
  disabled: { opacity: 0.6 },
  dot: {
    borderRadius: 4,
    height: 7,
    width: 7,
  },
  focused: {
    backgroundColor: world.forest,
    borderBottomColor: world.forestLip,
    borderColor: world.forest,
  },
  focusedPressed: {
    borderBottomWidth: 1,
    transform: [{ translateY: 2 }],
  },
  focusedText: { color: world.onForest },
  pressed: { backgroundColor: world.meadow },
  row: { gap: 8, paddingTop: 6 },
  text: { color: world.text, fontSize: 13, lineHeight: 18 },
})
