import { useRef, useState } from "react"
import { Pressable, ScrollView, TextStyle, View, ViewStyle } from "react-native"
import { rewardItems } from "@beside/rewards"

import { Button } from "@/components/Button"
import { RewardSprite } from "@/components/RewardSprite"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { useAuth } from "@/context/AuthContext"
import { rewardName, categoryLabel } from "@/i18n/catalog"
import { useLanguage } from "@/i18n/language"
import { translate } from "@/i18n/translate"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { useAppTheme } from "@/theme/context"
import type { ThemedStyle } from "@/theme/types"
import { useHeader } from "@/utils/useHeader"

const categories = [null, ...new Set(rewardItems.map((item) => item.category))]
const displayCategory = (value: string | null) =>
  value ? categoryLabel(value) : translate("actions:all")

function plotPosition(index: number) {
  return translate("preview:location", { row: Math.floor(index / 3) + 1, column: (index % 3) + 1 })
}

type PlotUpdate =
  "cleared" | { removed: boolean; index: number; item: (typeof rewardItems)[number] }

export function RewardItemsScreen({ navigation }: AppStackScreenProps<"RewardItems">) {
  const { language } = useLanguage()
  const {
    themed,
    theme: { colors },
  } = useAppTheme()
  const { isAuthenticated } = useAuth()
  const [category, setCategory] = useState<string | null>(null)
  const [mode, setMode] = useState<"collection" | "preview">("collection")
  const [selectedId, setSelectedId] = useState<string>()
  const [placements, setPlacements] = useState<Record<number, string>>({})
  const [erasing, setErasing] = useState(false)
  const [status, setStatus] = useState<PlotUpdate>()
  const scrollRef = useRef<ScrollView>(null)
  const selected = rewardItems.find((item) => item.id === selectedId)
  const filtered = rewardItems.filter((item) => category === null || item.category === category)
  const filled = Object.keys(placements).length
  function showMode(value: "collection" | "preview") {
    setMode(value)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }

  useHeader(
    {
      title: translate("preview:items"),
      leftTx: "common:back",
      onLeftPress: () =>
        navigation.canGoBack()
          ? navigation.goBack()
          : navigation.navigate(isAuthenticated ? "Welcome" : "Login"),
    },
    [navigation, isAuthenticated, language],
  )

  return (
    <Screen preset="fixed" safeAreaEdges={["bottom"]} contentContainerStyle={$screen}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={themed($content)}
        showsVerticalScrollIndicator={false}
        testID="reward-items-scroll"
      >
        <View style={$intro}>
          <Text
            text={translate("preview:intro")}
            preset="heading"
            style={$heading}
            accessibilityRole="header"
          />
          <Text text={translate("preview:eight")} size="sm" style={themed($muted)} />
        </View>

        <View style={themed($modeSwitch)}>
          {(
            [
              ["collection", translate("preview:collection")],
              ["preview", translate("preview:world")],
            ] as const
          ).map(([value, label]) => (
            <Pressable
              key={value ?? "all"}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === value }}
              onPress={() => showMode(value)}
              style={({ pressed }) => [
                themed($modeButton),
                mode === value && themed($activeMode),
                pressed && $pressed,
              ]}
            >
              <Text text={label} size="sm" weight="medium" />
            </Pressable>
          ))}
        </View>

        {mode === "collection" ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={$categories}
            >
              {categories.map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityLabel={translate("preview:category", {
                    label: displayCategory(value),
                    amount: rewardItems.filter((item) => value === null || item.category === value)
                      .length,
                  })}
                  accessibilityState={{ selected: category === value }}
                  style={({ pressed }) => [
                    themed($category),
                    category === value && themed($selectedBorder),
                    pressed && $pressed,
                  ]}
                  onPress={() => setCategory(value)}
                >
                  <Text
                    text={displayCategory(value)}
                    size="sm"
                    weight={category === value ? "semiBold" : "normal"}
                  />
                </Pressable>
              ))}
            </ScrollView>
            <Text
              text={translate("preview:pixels", { amount: filtered.length })}
              size="xs"
              style={themed($muted)}
            />
            <View style={$grid}>
              {filtered.map((item) => (
                <Pressable
                  key={item.id}
                  testID={`reward-item-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${rewardName(item)}, ${categoryLabel(item.category)}`}
                  accessibilityHint={translate("preview:select")}
                  accessibilityState={{ selected: selectedId === item.id }}
                  onPress={() => {
                    setSelectedId(item.id)
                    setErasing(false)
                    setStatus(undefined)
                  }}
                  style={({ pressed }) => [
                    themed($item),
                    selectedId === item.id && themed($selectedBorder),
                    pressed && $pressed,
                  ]}
                >
                  <View style={$art}>
                    <RewardSprite item={item} />
                  </View>
                  <Text text={rewardName(item)} weight="semiBold" size="sm" />
                  <Text text={categoryLabel(item.category)} size="xs" style={themed($muted)} />
                </Pressable>
              ))}
            </View>
            <Text text={translate("preview:future")} size="xs" style={themed($muted)} />
          </>
        ) : (
          <>
            <View style={$previewHeading}>
              <Text
                text={translate("preview:patch")}
                preset="subheading"
                accessibilityRole="header"
              />
              <Text
                text={translate("preview:plots", { amount: filled })}
                size="xs"
                style={themed($muted)}
              />
            </View>
            <Text
              text={
                erasing
                  ? translate("preview:removeHint")
                  : selected
                    ? translate("preview:reuse", { item: rewardName(selected) })
                    : translate("preview:pick")
              }
              size="sm"
              style={themed($muted)}
            />
            <View style={themed($world)}>
              {Array.from({ length: 9 }, (_, index) => {
                const item = rewardItems.find((item) => item.id === placements[index])
                const position = plotPosition(index)
                const disabled = erasing ? !item : !selected
                return (
                  <Pressable
                    key={index}
                    testID={`reward-plot-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={
                      erasing
                        ? translate("preview:remove", {
                            item: item ? rewardName(item) : translate("preview:item"),
                            position,
                          })
                        : translate("preview:place", {
                            item: selected ? rewardName(selected) : translate("preview:item"),
                            position,
                            current: item
                              ? translate("preview:current", { item: rewardName(item) })
                              : translate("preview:empty"),
                          })
                    }
                    accessibilityState={{ disabled }}
                    disabled={disabled}
                    style={({ pressed }) => [
                      themed($plot),
                      {
                        backgroundColor:
                          index % 2 ? colors.rewards.groundAlt : colors.rewards.ground,
                      },
                      pressed && $pressed,
                    ]}
                    onPress={() => {
                      const next = { ...placements }
                      if (erasing) delete next[index]
                      else if (selected) next[index] = selected.id
                      setPlacements(next)
                      if (!Object.keys(next).length) setErasing(false)
                      const changedItem = erasing ? item : selected
                      if (changedItem) setStatus({ removed: erasing, index, item: changedItem })
                    }}
                  >
                    {item ? (
                      <RewardSprite item={item} scale={2} />
                    ) : (
                      <Text text="+" size="lg" style={themed($plotPlus)} />
                    )}
                  </Pressable>
                )
              })}
            </View>
            <View style={$tools}>
              <Button
                text={erasing ? translate("preview:done") : translate("preview:removeItems")}
                disabled={!filled}
                disabledStyle={$disabled}
                accessibilityState={{ selected: erasing, disabled: !filled }}
                onPress={() => setErasing(!erasing)}
                style={$tool}
              />
              <Button
                text={translate("preview:clear")}
                disabled={!filled}
                disabledStyle={$disabled}
                onPress={() => {
                  setPlacements({})
                  setErasing(false)
                  setStatus("cleared")
                }}
                style={$tool}
              />
            </View>
            <Text
              text={
                !status
                  ? ""
                  : status === "cleared"
                    ? translate("preview:cleared")
                    : translate(status.removed ? "preview:removed" : "preview:placedAt", {
                        item: rewardName(status.item),
                        position: plotPosition(status.index),
                      })
              }
              size="xs"
              style={themed($accent)}
              accessibilityLiveRegion="polite"
            />
            <Text text={translate("preview:temporary")} size="xs" style={themed($muted)} />
          </>
        )}
      </ScrollView>
      <View style={themed($selectionDock)}>
        <View style={$selectionInfo}>
          {selected && <RewardSprite item={selected} scale={1} />}
          <View style={$selectionText}>
            <Text
              text={selected ? rewardName(selected) : translate("preview:pickSomething")}
              size="sm"
              weight="semiBold"
            />
            <Text
              text={
                selected
                  ? translate("preview:art", { category: categoryLabel(selected.category) })
                  : translate("preview:selectItem")
              }
              size="xs"
              style={themed($muted)}
            />
          </View>
        </View>
        <Button
          text={mode === "collection" ? translate("preview:try") : translate("preview:change")}
          disabled={mode === "collection" && !selected}
          disabledStyle={$disabled}
          onPress={() => {
            showMode(mode === "collection" ? "preview" : "collection")
            setErasing(false)
          }}
          style={$dockButton}
          textStyle={$dockButtonText}
        />
      </View>
    </Screen>
  )
}

const $screen: ViewStyle = { flex: 1 }
const $content: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  padding: spacing.lg,
  gap: spacing.md,
  maxWidth: 600,
  width: "100%",
  alignSelf: "center",
})
const $intro: ViewStyle = { gap: 12, marginBottom: 4 }
const $heading: TextStyle = { fontSize: 28, lineHeight: 34 }
const $muted: ThemedStyle<TextStyle> = ({ colors }) => ({ color: colors.textDim })
const $accent: ThemedStyle<TextStyle> = ({ colors }) => ({ color: colors.rewards.accent })
const $modeSwitch: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flexDirection: "row",
  backgroundColor: colors.separator,
  padding: 4,
  borderRadius: 12,
})
const $modeButton: ThemedStyle<ViewStyle> = () => ({
  flex: 1,
  minHeight: 44,
  paddingVertical: 10,
  paddingHorizontal: 4,
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 8,
})
const $activeMode: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.palette.neutral100,
})
const $categories: ViewStyle = { gap: 8 }
const $category: ThemedStyle<ViewStyle> = ({ colors }) => ({
  minHeight: 44,
  paddingHorizontal: 16,
  paddingVertical: 10,
  borderRadius: 22,
  borderWidth: 1,
  borderColor: colors.separator,
  justifyContent: "center",
})
const $selectedBorder: ThemedStyle<ViewStyle> = ({ colors }) => ({
  borderColor: colors.rewards.accent,
  backgroundColor: colors.rewards.selected,
})
const $grid: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 12,
  alignItems: "flex-start",
}
const $item: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flexBasis: "46%",
  flexGrow: 1,
  borderWidth: 1,
  borderColor: colors.separator,
  borderRadius: 16,
  backgroundColor: colors.palette.neutral100,
  padding: 12,
  gap: 3,
  minHeight: 186,
})
const $art: ViewStyle = {
  alignItems: "center",
  justifyContent: "center",
  height: 112,
  marginBottom: 8,
}
const $pressed: ViewStyle = { opacity: 0.7 }
const $disabled: ViewStyle = { opacity: 0.45 }
const $previewHeading: ViewStyle = { gap: 4, marginTop: 8 }
const $world: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 4,
  padding: 8,
  borderRadius: 12,
  backgroundColor: colors.rewards.groundBorder,
})
const $plot: ThemedStyle<ViewStyle> = () => ({
  flexBasis: "30%",
  flexGrow: 1,
  aspectRatio: 1,
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 4,
})
const $plotPlus: ThemedStyle<TextStyle> = ({ colors }) => ({ color: colors.rewards.accent })
const $tools: ViewStyle = { flexDirection: "row", flexWrap: "wrap", gap: 8 }
const $tool: ViewStyle = { flexGrow: 1, minWidth: 120 }
const $selectionDock: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  borderTopWidth: 1,
  borderTopColor: colors.separator,
  backgroundColor: colors.palette.neutral100,
  padding: spacing.md,
  gap: 12,
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
})
const $selectionInfo: ViewStyle = {
  flexDirection: "row",
  gap: 8,
  alignItems: "center",
  flexGrow: 1,
  flexBasis: 160,
}
const $selectionText: ViewStyle = { flex: 1 }
const $dockButton: ViewStyle = { paddingHorizontal: 12, minHeight: 44 }
const $dockButtonText: TextStyle = { fontSize: 14 }
