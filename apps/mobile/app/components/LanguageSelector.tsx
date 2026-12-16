import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import type { PixelArt } from "@beside/rewards"

import { languageOptions, useLanguage } from "@/i18n/language"
import { translate } from "@/i18n/translate"
import { spacing } from "@/theme/spacing"
import { world, worldShape } from "@/theme/world"

import { activityWorldStyles, WorldButton } from "./ActivityWorld"
import { PixelArtSprite } from "./BesideMark"
import { Text } from "./Text"
import { WorldModal } from "./WorldModal"

export const languageIcon: PixelArt = {
  format: "pixel-art",
  palette: { f: world.forest, p: world.paper },
  pixels: [
    "..ffff..",
    ".fpffpf.",
    "fppffppf",
    "ffffffff",
    "fppffppf",
    "fppffppf",
    ".fpffpf.",
    "..ffff..",
  ],
}

export function LanguageSelector() {
  const { language } = useLanguage()
  const [visible, setVisible] = useState(false)
  return (
    <View style={styles.selector}>
      <Pressable
        testID="language-selector"
        accessibilityRole="button"
        accessibilityLabel={translate("language:change", {
          language: translate(`language:${language}`),
        })}
        aria-expanded={visible}
        onPress={() => setVisible(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <PixelArtSprite art={languageIcon} scale={2} />
        <Text text={language.toUpperCase()} weight="semiBold" style={activityWorldStyles.muted} />
      </Pressable>
      <LanguageDialog visible={visible} onClose={() => setVisible(false)} />
    </View>
  )
}

export function LanguageDialog({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { preference, setPreference } = useLanguage()
  const title = translate("language:title")
  return (
    <WorldModal
      visible={visible}
      title={title}
      testID="language-dialog"
      onRequestClose={onClose}
      footer={<WorldButton tx="language:close" testID="language-close" onPress={onClose} />}
    >
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.options}>
        {languageOptions.map((option) => {
          const selected = preference === option
          return (
            <Pressable
              key={option}
              testID={`language-option-${option}`}
              accessibilityRole="radio"
              aria-checked={selected}
              onPress={() => {
                setPreference(option)
                onClose()
              }}
              style={({ pressed }) => [
                styles.option,
                selected && styles.selected,
                pressed && styles.pressed,
              ]}
            >
              <Text
                tx={`language:${option}`}
                weight={selected ? "semiBold" : "normal"}
                style={[activityWorldStyles.body, styles.optionText]}
              />
              <View style={styles.radio} aria-hidden>
                {selected && <View style={styles.dot} />}
              </View>
            </Pressable>
          )
        })}
      </View>
    </WorldModal>
  )
}

const styles = StyleSheet.create({
  dot: {
    backgroundColor: world.forest,
    borderRadius: spacing.xs,
    height: spacing.xs,
    width: spacing.xs,
  },
  option: {
    alignItems: "center",
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
    minHeight: worldShape.control,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  optionText: { flexShrink: 1 },
  options: { gap: spacing.xs },
  pressed: { backgroundColor: world.meadow },
  radio: {
    alignItems: "center",
    borderColor: world.forest,
    borderRadius: spacing.md,
    borderWidth: worldShape.border,
    height: spacing.md,
    justifyContent: "center",
    width: spacing.md,
  },
  selected: { backgroundColor: world.meadow, borderColor: world.forest },
  selector: { marginStart: "auto" },
  trigger: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: spacing.xxs,
    justifyContent: "center",
    minHeight: worldShape.control,
    minWidth: worldShape.control,
    paddingHorizontal: spacing.xs,
  },
})
