import { useEffect, useMemo, useState } from "react"
import { Pressable, ScrollView, TextStyle, View, ViewStyle } from "react-native"
import type { RewardItem } from "@beside/rewards"
import { categoryGuides, guideFor, type RewardRole } from "@beside/rewards/guidance"

import { rewardName, categoryHint, categoryLabel } from "@/i18n/catalog"
import { translate } from "@/i18n/translate"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import { namesLabel, rewardMirror, suggestion, type Cadence } from "@/utils/rewardChoice"

import { activityWorldStyles } from "./ActivityWorld"
import { PixelArtSprite } from "./BesideMark"
import { Text } from "./Text"

const roleTabs = (): { role: RewardRole; label: string; fit: string }[] => [
  {
    role: "collection",
    label: translate("reward:collections"),
    fit: translate("reward:groups"),
  },
  { role: "marker", label: translate("reward:markers"), fit: translate("reward:starts") },
  { role: "landmark", label: translate("reward:landmarks"), fit: translate("reward:moment") },
]

/** Tiles render a page at a time. RewardPicker lives inside screen and sheet ScrollViews,
 * so a nested virtualized list would warn and lose its windowing; paging keeps the
 * mounted tile count small as the catalog grows. */
export const rewardPickerPageSize = 24

const categoryOrder = Object.keys(categoryGuides)
const categoryRank = (category: string) => {
  const index = categoryOrder.indexOf(category)
  return index === -1 ? categoryOrder.length : index
}

/** Each role's categories (guide order, then unknown ones in catalog order) and items. */
function groupByRole(items: RewardItem[]) {
  const roles = new Map<RewardRole, { categories: string[]; items: RewardItem[] }>()
  for (const item of items) {
    const { role } = guideFor(item.category)
    const group = roles.get(role) ?? { categories: [], items: [] }
    if (!group.categories.includes(item.category)) group.categories.push(item.category)
    group.items.push(item)
    roles.set(role, group)
  }
  for (const group of roles.values()) {
    group.categories.sort((a, b) => categoryRank(a) - categoryRank(b))
    // Stable: catalog order within each category.
    group.items.sort((a, b) => categoryRank(a.category) - categoryRank(b.category))
  }
  return roles
}

export function RewardTile({
  item,
  selected,
  count,
  onPress,
  width,
}: {
  item: RewardItem
  selected: boolean
  count: number
  onPress: () => void
  /** Fills the grid's columns; defaults to the compact tile width. */
  width?: number
}) {
  return (
    <Pressable
      testID={`reward-option-${item.id}`}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${rewardName(item)}. ${count ? translate("reward:already", { amount: count }) : ""}`}
      onPress={onPress}
      style={({ pressed }) => [
        $tile,
        width ? { width } : null,
        selected && $tileSelected,
        pressed && $pressed,
      ]}
    >
      <View style={$tileArt}>
        <PixelArtSprite art={item.artifact} scale={2} />
      </View>
      <Text text={rewardName(item)} numberOfLines={2} style={$tileName} />
      <Text
        text={count ? translate("reward:inMeadow", { amount: count }) : " "}
        style={$tileCount}
      />
      {selected && (
        <View style={$check} pointerEvents="none">
          <Text text="✓" style={$checkText} />
        </View>
      )}
    </Pressable>
  )
}

/**
 * Equal-value reward picker. Nothing here has a price: suggestions come from the
 * milestone's shape (one-off or repeating), and a "mirror" says what a choice will
 * look like in the meadow. The group, not a currency, is the check on a choice.
 */
export function RewardPicker({
  items,
  value,
  onChange,
  cadence,
  counts,
  rosterNames,
  proposerNote,
  showNone = true,
}: {
  items: RewardItem[]
  value: string | null
  onChange: (itemId: string | null) => void
  cadence: Cadence
  counts: Map<string, number>
  rosterNames: string[]
  proposerNote?: string
  /** False where removing the reward happens outside the picker (an optional disclosure). */
  showNone?: boolean
}) {
  const picked = items.find((item) => item.id === value)
  const hint = suggestion(cadence)
  const mirror = picked && rewardMirror(picked, cadence)
  const groups = useMemo(() => groupByRole(items), [items])
  const tabs = roleTabs().filter(({ role }) => groups.has(role))
  const primary = hint.roles.find((role) => groups.has(role)) ?? tabs[0]?.role ?? "collection"
  const [role, setRole] = useState<RewardRole>(primary)
  const [category, setCategory] = useState<string | null>(null)
  const [limit, setLimit] = useState(rewardPickerPageSize)
  const [gridWidth, setGridWidth] = useState(0)
  // As many columns as fit at the compact width, then stretch tiles to fill the row.
  const columns = Math.max(3, Math.floor((gridWidth + TILE_GAP) / (TILE_WIDTH + TILE_GAP)))
  const tileWidth = gridWidth
    ? Math.floor((gridWidth - TILE_GAP * (columns - 1)) / columns)
    : undefined

  // A new cadence brings its own suggestion: open that role from the top.
  useEffect(() => {
    setRole(primary)
    setCategory(null)
    setLimit(rewardPickerPageSize)
  }, [primary])

  const group = groups.get(role) ?? groups.get(primary)
  const activeCategory = category && group?.categories.includes(category) ? category : null
  const visible = (group?.items ?? []).filter(
    (item) => !activeCategory || item.category === activeCategory,
  )
  // Never page the current pick out of view.
  const pickedIndex = visible.findIndex((item) => item.id === value)
  const shown = Math.max(limit, pickedIndex + 1)
  const remaining = visible.length - shown
  const activeTab = tabs.find((tab) => tab.role === role) ?? tabs[0]

  const chooseRole = (next: RewardRole) => {
    setRole(next)
    setCategory(null)
    setLimit(rewardPickerPageSize)
  }
  const chooseCategory = (next: string | null) => {
    setCategory(next)
    setLimit(rewardPickerPageSize)
  }

  return (
    <View style={$root} testID="reward-picker">
      <Text
        text={translate("reward:equal", { hint: hint.text })}
        style={activityWorldStyles.muted}
        testID="reward-suggestion"
      />
      <View accessibilityRole="tablist" style={$tabs}>
        {tabs.map((tab) => {
          const selected = tab.role === activeTab?.role
          const suggested = hint.roles.includes(tab.role)
          return (
            <Pressable
              key={tab.role}
              testID={`reward-role-${tab.role}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={translate("reward:tab", {
                label: tab.label,
                amount: groups.get(tab.role)!.items.length,
                hint: suggested ? translate("reward:hint") : "",
              })}
              onPress={() => chooseRole(tab.role)}
              style={({ pressed }) => [$tab, selected && $tabSelected, pressed && $pressed]}
            >
              <Text
                text={tab.label}
                weight={selected ? "semiBold" : "normal"}
                style={[$tabText, selected && $tabTextSelected]}
              />
              {suggested && (
                <Text
                  text={translate("reward:suggested")}
                  style={[$tabNote, selected && $tabTextSelected]}
                  accessibilityElementsHidden
                />
              )}
            </Pressable>
          )
        })}
      </View>
      {!!group && (
        <View style={$section} testID={`reward-role-panel-${activeTab?.role}`}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={$chips}
            keyboardShouldPersistTaps="handled"
          >
            {[null, ...group.categories].map((value) => {
              const selected = value === activeCategory
              const count = value
                ? group.items.filter((item) => item.category === value).length
                : group.items.length
              return (
                <Pressable
                  key={value ?? "all"}
                  testID={`reward-category-${value ?? "all"}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={translate("reward:category", {
                    label: value ? categoryLabel(value) : translate("actions:all"),
                    amount: count,
                  })}
                  onPress={() => chooseCategory(value)}
                  style={({ pressed }) => [$chip, selected && $chipSelected, pressed && $pressed]}
                >
                  <Text
                    text={value ? categoryLabel(value) : translate("actions:all")}
                    style={[$chipText, selected && $chipTextSelected]}
                  />
                </Pressable>
              )
            })}
          </ScrollView>
          {!!activeCategory && (
            <Text
              text={categoryHint(activeCategory)}
              style={activityWorldStyles.muted}
              testID="reward-category-fit"
            />
          )}
        </View>
      )}
      <View accessibilityRole="radiogroup" style={$sections}>
        <View
          style={$tiles}
          testID="reward-grid"
          onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}
        >
          {visible.slice(0, shown).map((item) => (
            <RewardTile
              key={item.id}
              item={item}
              selected={item.id === value}
              count={counts.get(item.id) ?? 0}
              width={tileWidth}
              onPress={() => onChange(item.id)}
            />
          ))}
        </View>
        {remaining > 0 && (
          <Pressable
            testID="reward-show-more"
            accessibilityRole="button"
            onPress={() => setLimit(shown + rewardPickerPageSize)}
            style={({ pressed }) => [$more, pressed && $pressed]}
          >
            <Text
              text={translate("actions:more", {
                amount: Math.min(remaining, rewardPickerPageSize),
              })}
              style={activityWorldStyles.body}
            />
          </Pressable>
        )}
        {showNone && (
          <Pressable
            testID="reward-option-none"
            accessibilityRole="radio"
            accessibilityState={{ selected: !value }}
            onPress={() => onChange(null)}
            style={({ pressed }) => [$none, !value && $noneSelected, pressed && $pressed]}
          >
            <Text
              text={value ? translate("reward:noReward") : translate("reward:noRewardSelected")}
              style={activityWorldStyles.body}
            />
          </Pressable>
        )}
      </View>
      {picked ? (
        <View style={$summary} testID="reward-summary" accessibilityLiveRegion="polite">
          <View style={$summaryHeading}>
            <View style={$summaryArt}>
              <PixelArtSprite art={picked.artifact} scale={3} />
            </View>
            <View style={$flex}>
              <Text text={translate("reward:selection")} style={worldEyebrow} />
              <Text
                text={rewardName(picked)}
                weight="semiBold"
                style={activityWorldStyles.sectionTitle}
                testID="reward-summary-name"
              />
              <Text text={categoryHint(picked.category)} style={activityWorldStyles.muted} />
            </View>
          </View>
          {!!mirror && (
            <View style={$mirror} testID="reward-mirror">
              <Text text={translate("reward:consider")} style={worldEyebrow} />
              <Text text={mirror} style={activityWorldStyles.body} />
            </View>
          )}
          {!!rosterNames.length && (
            <Text
              text={
                cadence.recurring
                  ? translate("reward:recurring", { names: namesLabel(rosterNames) })
                  : translate("reward:once", { names: namesLabel(rosterNames) })
              }
              style={activityWorldStyles.body}
            />
          )}
          {!!proposerNote && <Text text={proposerNote} style={activityWorldStyles.muted} />}
        </View>
      ) : showNone ? (
        <Text text={translate("reward:none")} style={activityWorldStyles.muted} />
      ) : (
        <Text text={translate("reward:choose")} style={activityWorldStyles.muted} />
      )}
    </View>
  )
}

const $root: ViewStyle = { gap: 16 }
const $flex: ViewStyle & TextStyle = { flex: 1 }
const $sections: ViewStyle = { gap: 12 }
const $section: ViewStyle = { gap: 8 }
const $tabs: ViewStyle = {
  flexDirection: "row",
  backgroundColor: world.meadow,
  borderColor: world.meadowBorder,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
  padding: 3,
  gap: 3,
}
const $tab: ViewStyle = {
  flex: 1,
  minHeight: 44,
  alignItems: "center",
  justifyContent: "center",
  borderRadius: worldShape.smallRadius,
  paddingHorizontal: 6,
}
const $tabSelected: ViewStyle = { backgroundColor: world.forest }
const $tabText: TextStyle = { color: world.ink, fontSize: 13, lineHeight: 18 }
const $tabTextSelected: TextStyle = { color: world.onForest }
const $tabNote: TextStyle = { color: world.leaf, fontSize: 10, lineHeight: 13 }
const $chips: ViewStyle = { gap: 6, paddingVertical: 2 }
const $chip: ViewStyle = {
  minHeight: 32,
  justifyContent: "center",
  paddingHorizontal: 12,
  borderRadius: worldShape.smallRadius,
  borderWidth: worldShape.border,
  borderColor: world.line,
  backgroundColor: world.panel,
}
const $chipSelected: ViewStyle = { backgroundColor: world.meadow, borderColor: world.forest }
const $chipText: TextStyle = { color: world.text, fontSize: 12, lineHeight: 16 }
const $chipTextSelected: TextStyle = { color: world.ink }
const $more: ViewStyle = {
  minHeight: worldShape.control,
  alignItems: "center",
  justifyContent: "center",
  borderRadius: worldShape.radius,
  borderWidth: worldShape.border,
  borderColor: world.line,
  backgroundColor: world.panel,
}
const TILE_WIDTH = 78
const TILE_GAP = 8
const $tiles: ViewStyle = { flexDirection: "row", flexWrap: "wrap", gap: TILE_GAP }
const $tile: ViewStyle = {
  width: TILE_WIDTH,
  alignItems: "center",
  backgroundColor: world.panel,
  borderColor: world.line,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
  paddingTop: 6,
  paddingBottom: 4,
  paddingHorizontal: 4,
  gap: 2,
}
const $tileSelected: ViewStyle = {
  backgroundColor: world.meadow,
  borderColor: world.forest,
  borderWidth: 2,
  paddingTop: 5,
  paddingBottom: 3,
  paddingHorizontal: 3,
}
const $tileArt: ViewStyle = { width: 64, height: 64 }
const $tileName: TextStyle = { color: world.ink, fontSize: 11, lineHeight: 14, textAlign: "center" }
const $tileCount: TextStyle = { color: world.muted, fontSize: 9, lineHeight: 12 }
const $check: ViewStyle = {
  position: "absolute",
  top: 3,
  right: 3,
  width: 18,
  height: 18,
  borderRadius: 4,
  backgroundColor: world.forest,
  alignItems: "center",
  justifyContent: "center",
}
const $checkText: TextStyle = { color: world.onForest, fontSize: 11, lineHeight: 14 }
const $pressed: ViewStyle = { opacity: 0.75 }
const $none: ViewStyle = {
  minHeight: worldShape.control,
  justifyContent: "center",
  paddingHorizontal: 14,
  borderRadius: worldShape.radius,
  borderWidth: worldShape.border,
  borderColor: world.line,
  borderStyle: "dashed",
}
const $noneSelected: ViewStyle = { borderStyle: "solid", borderColor: world.forest }
const $summary: ViewStyle = {
  backgroundColor: world.panel,
  borderColor: world.line,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
  padding: 14,
  gap: 12,
}
const $summaryHeading: ViewStyle = { flexDirection: "row", gap: 14, alignItems: "center" }
const $summaryArt: ViewStyle = {
  width: 108,
  height: 108,
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: world.meadow,
  borderColor: world.meadowBorder,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
}
const $mirror: ViewStyle = {
  borderLeftWidth: 3,
  borderLeftColor: world.leaf,
  paddingLeft: 10,
  gap: 2,
}
