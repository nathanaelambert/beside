/**
 * Form building blocks for the meadow's non-graphic screens.
 *
 * A form here should read top to bottom as: what's needed (plain fields), what's
 * optional (tagged, or folded behind a Disclosure), and one primary action pinned
 * to the bottom. Selects are compact rows (label left, value right) that open a
 * grouped list in place; short either/or choices are segmented controls.
 */
import { ReactNode } from "react"
import { Pressable, TextStyle, View, ViewStyle } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { translate } from "@/i18n/translate"
import { world, worldEyebrow, worldShape } from "@/theme/world"

import { Icon } from "./Icon"
import { Text } from "./Text"

/** A titled group of fields. `optional` adds a quiet tag instead of "(optional)" in the title. */
export function FormSection({
  title,
  hint,
  optional,
  children,
  testID,
  style,
}: {
  title?: string
  hint?: string
  optional?: boolean
  children: ReactNode
  testID?: string
  style?: ViewStyle
}) {
  return (
    <View style={[$section, style]} testID={testID}>
      {!!title && (
        <View style={$sectionHead}>
          <View style={$titleRow}>
            <Text text={title} weight="semiBold" style={$sectionTitle} accessibilityRole="header" />
            {optional && <OptionalTag />}
          </View>
          {!!hint && <Text text={hint} style={formStyles.hint} />}
        </View>
      )}
      {children}
    </View>
  )
}

export function OptionalTag({ text = translate("actions:optional") }: { text?: string }) {
  return (
    <View style={$tag}>
      <Text text={text} style={$tagText} />
    </View>
  )
}

/** Label above a control, with an optional tag and a hint underneath. */
export function FieldLabel({ label, optional }: { label: string; optional?: boolean }) {
  return (
    <View style={$titleRow}>
      <Text text={label} weight="medium" style={formStyles.label} />
      {optional && <OptionalTag />}
    </View>
  )
}

/** Two to four mutually exclusive options that change what the form shows. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  testID,
  accessibilityLabel,
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  testID: string
  accessibilityLabel?: string
}) {
  return (
    <View
      style={$segments}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            key={option.value}
            testID={`${testID}-${option.value}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [$segment, selected && $segmentOn, pressed && $pressed]}
          >
            <Text
              text={option.label}
              weight={selected ? "semiBold" : "normal"}
              numberOfLines={1}
              style={[$segmentText, selected && $segmentTextOn]}
            />
          </Pressable>
        )
      })}
    </View>
  )
}

/** A grouped card of rows separated by hairlines, like a settings list. */
export function RowGroup({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[$group, style]}>{children}</View>
}

/**
 * One settings-style row: label on the left, current value and a chevron on the right.
 * Use inside RowGroup. `expanded` flips the chevron for rows that open in place.
 */
export function SelectRow({
  label,
  value,
  onPress,
  testID,
  expanded,
  first,
  accessibilityLabel,
  placeholder,
}: {
  label: string
  value?: string
  onPress: () => void
  testID?: string
  expanded?: boolean
  first?: boolean
  accessibilityLabel?: string
  placeholder?: boolean
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${label}, ${value ?? ""}`}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={({ pressed }) => [$row, !first && $rowDivider, pressed && $rowPressed]}
    >
      <Text text={label} style={$rowLabel} />
      <View style={$rowValue}>
        {!!value && (
          <Text
            text={value}
            weight="medium"
            numberOfLines={1}
            style={[$rowValueText, placeholder && { color: world.muted }]}
          />
        )}
        <View style={expanded ? $chevronUp : $chevronDown}>
          <Icon icon="caretRight" size={14} color={world.muted} />
        </View>
      </View>
    </Pressable>
  )
}

/** The options of an open select: left-aligned, with a check on the current one. */
export function OptionList<T extends string>({
  value,
  options,
  onChange,
  testID,
  inset,
}: {
  value: T
  options: readonly { value: T; label: string; detail?: string }[]
  onChange: (value: T) => void
  testID: string
  /** Inside an existing RowGroup: no outer border, just a divider on top. */
  inset?: boolean
}) {
  return (
    <View style={inset ? $optionsInset : $group} accessibilityRole="radiogroup">
      {options.map((option, index) => {
        const selected = option.value === value
        return (
          <Pressable
            key={option.value}
            testID={`${testID}-${option.value}`}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              $option,
              (index > 0 || inset) && $rowDivider,
              selected && $optionOn,
              pressed && $rowPressed,
            ]}
          >
            <View style={$flex}>
              <Text
                text={option.label}
                weight={selected ? "semiBold" : "normal"}
                style={$optionText}
              />
              {!!option.detail && <Text text={option.detail} style={formStyles.hint} />}
            </View>
            {selected && <Icon icon="check" size={16} color={world.forest} />}
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * Folds an optional part of a form away until someone reaches for it. Closed, it is
 * one quiet row ("Add a reward"); open, it shows its content and a way to remove it.
 */
export function Disclosure({
  title,
  summary,
  open,
  onToggle,
  children,
  testID,
  removeLabel,
  icon = "＋",
}: {
  title: string
  summary?: string
  open: boolean
  onToggle: () => void
  children: ReactNode
  testID: string
  removeLabel?: string
  icon?: string
}) {
  return (
    <View style={[$disclosure, open && $disclosureOpen]} testID={testID}>
      <Pressable
        testID={`${testID}-toggle`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [$disclosureHead, pressed && $pressed]}
      >
        {!open && (
          <View style={$plus}>
            <Text text={icon} style={$plusText} />
          </View>
        )}
        <View style={$flex}>
          <Text text={title} weight="semiBold" style={$disclosureTitle} />
          {!!summary && <Text text={summary} style={formStyles.hint} numberOfLines={2} />}
        </View>
        {open ? (
          <Text text={removeLabel ?? translate("actions:hide")} style={$link} />
        ) : (
          <OptionalTag />
        )}
      </Pressable>
      {open && <View style={$disclosureBody}>{children}</View>}
    </View>
  )
}

/** Wrapping chips for picking one of many short options (templates, units). */
export function ChoiceChips<T extends string>({
  value,
  options,
  onChange,
  testID,
}: {
  value: T
  options: readonly { value: T; label: string; lead?: string }[]
  onChange: (value: T) => void
  testID: string
}) {
  return (
    <View style={$chips} accessibilityRole="radiogroup" testID={testID}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            key={option.value}
            testID={`${testID}-${option.value}`}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [$chip, selected && $chipOn, pressed && $pressed]}
          >
            {!!option.lead && (
              <Text text={option.lead} style={[$chipLead, selected && $chipTextOn]} />
            )}
            <Text
              text={option.label}
              weight={selected ? "semiBold" : "normal"}
              style={[$chipText, selected && $chipTextOn]}
            />
          </Pressable>
        )
      })}
    </View>
  )
}

/** Pins the primary action to the bottom of a form screen, above the home indicator. */
export function StickyFooter({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <SafeAreaView edges={["bottom"]} style={$footer}>
      {!!note && <Text text={note} style={[formStyles.hint, $footerNote]} />}
      {children}
    </SafeAreaView>
  )
}

/** "Step 1 of 2" style progress for short multi-step flows. */
export function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <View
      style={$dots}
      accessibilityRole="progressbar"
      accessibilityLabel={translate("actions:step", { current: step, total })}
    >
      {Array.from({ length: total }, (_, index) => (
        <View key={index} style={[$dotStep, index < step && $dotStepOn]} />
      ))}
      <Text
        text={translate("actions:step", { current: step, total })}
        style={[worldEyebrow, $dotLabel]}
      />
    </View>
  )
}

export const formStyles = {
  label: { color: world.ink, fontSize: 14, lineHeight: 20 } satisfies TextStyle,
  hint: { color: world.muted, fontSize: 13, lineHeight: 19 } satisfies TextStyle,
  error: { color: world.error, fontSize: 13, lineHeight: 19 } satisfies TextStyle,
  link: { color: world.forest, fontSize: 14, lineHeight: 20 } satisfies TextStyle,
}

const $flex: ViewStyle = { flex: 1 }
const $pressed: ViewStyle = { opacity: 0.7 }
const $section: ViewStyle = { gap: 12 }
const $sectionHead: ViewStyle = { gap: 2 }
const $sectionTitle: TextStyle = { color: world.ink, fontSize: 17, lineHeight: 24 }
const $titleRow: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 8 }
const $tag: ViewStyle = {
  paddingHorizontal: 6,
  paddingVertical: 1,
  borderRadius: worldShape.smallRadius,
  backgroundColor: world.meadow,
}
const $tagText: TextStyle = { color: world.muted, fontSize: 11, lineHeight: 16 }
const $segments: ViewStyle = {
  flexDirection: "row",
  backgroundColor: world.meadow,
  borderColor: world.meadowBorder,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
  padding: 3,
  gap: 3,
}
const $segment: ViewStyle = {
  flex: 1,
  minHeight: 40,
  alignItems: "center",
  justifyContent: "center",
  borderRadius: worldShape.smallRadius,
  paddingHorizontal: 6,
}
const $segmentOn: ViewStyle = {
  backgroundColor: world.highlight,
  borderWidth: worldShape.border,
  borderColor: world.line,
}
const $segmentText: TextStyle = { color: world.text, fontSize: 14, lineHeight: 20 }
const $segmentTextOn: TextStyle = { color: world.ink }
const $group: ViewStyle = {
  backgroundColor: world.highlight,
  borderColor: world.line,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
  overflow: "hidden",
}
const $row: ViewStyle = {
  minHeight: 50,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingHorizontal: 14,
  gap: 12,
}
const $rowDivider: ViewStyle = { borderTopWidth: worldShape.border, borderTopColor: world.line }
const $rowPressed: ViewStyle = { backgroundColor: world.panel }
const $rowLabel: TextStyle = { color: world.text, fontSize: 15, lineHeight: 21 }
const $rowValue: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  flexShrink: 1,
}
const $rowValueText: TextStyle = {
  color: world.ink,
  fontSize: 15,
  lineHeight: 21,
  textAlign: "right",
  flexShrink: 1,
}
const $chevronDown: ViewStyle = { transform: [{ rotate: "90deg" }] }
const $chevronUp: ViewStyle = { transform: [{ rotate: "-90deg" }] }
const $optionsInset: ViewStyle = { backgroundColor: world.paper }
const $option: ViewStyle = {
  minHeight: 46,
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 14,
  paddingVertical: 8,
  gap: 12,
}
const $optionOn: ViewStyle = { backgroundColor: world.meadow }
const $optionText: TextStyle = { color: world.ink, fontSize: 15, lineHeight: 21 }
const $disclosure: ViewStyle = {
  borderRadius: worldShape.radius,
  borderWidth: worldShape.border,
  borderColor: world.line,
  borderStyle: "dashed",
}
const $disclosureOpen: ViewStyle = { borderStyle: "solid", backgroundColor: world.highlight }
const $disclosureHead: ViewStyle = {
  minHeight: 56,
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingHorizontal: 14,
  paddingVertical: 10,
}
const $disclosureTitle: TextStyle = { color: world.ink, fontSize: 15, lineHeight: 21 }
const $disclosureBody: ViewStyle = { paddingHorizontal: 14, paddingBottom: 16, gap: 14 }
const $plus: ViewStyle = {
  width: 28,
  height: 28,
  borderRadius: worldShape.smallRadius,
  backgroundColor: world.meadow,
  alignItems: "center",
  justifyContent: "center",
}
const $plusText: TextStyle = { color: world.forest, fontSize: 16, lineHeight: 20 }
const $link: TextStyle = { color: world.forest, fontSize: 14, lineHeight: 20 }
const $chips: ViewStyle = { flexDirection: "row", flexWrap: "wrap", gap: 8 }
const $chip: ViewStyle = {
  minHeight: 38,
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
  paddingHorizontal: 12,
  borderRadius: 999,
  borderWidth: worldShape.border,
  borderColor: world.line,
  backgroundColor: world.highlight,
}
const $chipOn: ViewStyle = { backgroundColor: world.forest, borderColor: world.forest }
const $chipText: TextStyle = { color: world.text, fontSize: 14, lineHeight: 20 }
const $chipLead: TextStyle = { color: world.leaf, fontSize: 13, lineHeight: 18 }
const $chipTextOn: TextStyle = { color: world.onForest }
const $footer: ViewStyle = {
  paddingHorizontal: 20,
  paddingTop: 12,
  paddingBottom: 12,
  borderTopWidth: worldShape.border,
  borderColor: world.line,
  backgroundColor: world.paper,
  gap: 8,
}
const $footerNote: TextStyle = { textAlign: "center" }
const $dots: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 6 }
const $dotStep: ViewStyle = {
  width: 18,
  height: 4,
  borderRadius: 2,
  backgroundColor: world.line,
}
const $dotStepOn: ViewStyle = { backgroundColor: world.forest }
const $dotLabel: TextStyle = { marginLeft: 6 }
