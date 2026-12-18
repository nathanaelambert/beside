import { Pressable, StyleSheet, View } from "react-native"
import type { HomebaseGarden } from "@beside/api-client"

import { Text } from "@/components/Text"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"

// Keep previously pinned activities accessible to people who used the original guide.
export function BoardMilestoneNote({
  milestone,
  onOpen,
}: {
  milestone: NonNullable<HomebaseGarden["introMilestone"]>
  onOpen?: () => void
}) {
  const testID = milestone.completed ? "intro-milestone-completed" : "intro-milestone-pending"
  const body = (
    <>
      <View style={s.badgeRow}>
        <View style={[s.badge, milestone.completed && s.badgeDone]}>
          <Text
            tx={
              milestone.completed ? "islandTour:milestoneComplete" : "islandTour:milestonePending"
            }
            accessibilityLiveRegion="polite"
            weight="semiBold"
            style={[s.badgeText, milestone.completed && s.badgeTextDone]}
          />
        </View>
      </View>
      <Text text={milestone.name} weight="semiBold" style={s.title} />
      {onOpen && <Text tx="islandTour:milestoneOpenActivity" style={s.hint} />}
    </>
  )
  return onOpen ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={milestone.name}
      accessibilityHint={translate("islandTour:milestoneOpenActivity")}
      testID={testID}
      style={({ pressed }) => [s.note, pressed && s.notePressed]}
      onPress={onOpen}
    >
      {body}
    </Pressable>
  ) : (
    <View style={s.note} testID={testID}>
      {body}
    </View>
  )
}

const s = StyleSheet.create({
  badge: {
    backgroundColor: world.meadow,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeDone: { backgroundColor: world.forest },
  badgeRow: { alignItems: "flex-start" },
  badgeText: { color: world.forest, fontSize: 12 },
  badgeTextDone: { color: world.onForest },
  hint: { color: world.text, fontSize: 14, lineHeight: 20, marginBottom: 4 },
  note: {
    backgroundColor: world.highlight,
    borderColor: world.outline,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    gap: 6,
    padding: 14,
  },
  notePressed: { backgroundColor: world.meadow },
  title: { color: world.ink, fontSize: 18, lineHeight: 24 },
})
