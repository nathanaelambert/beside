import { TextStyle, View, ViewStyle } from "react-native"
import type { RewardItem } from "@beside/rewards"

import { rewardName } from "@/i18n/catalog"
import { world, worldShape } from "@/theme/world"

import { activityWorldStyles } from "./ActivityWorld"
import { RewardSprite } from "./RewardSprite"
import { Text } from "./Text"

/** An item with its milestone or upgrade status; earned items show their current level. */
export function RewardChip({
  item,
  detail,
  upgradeCount,
}: {
  item: RewardItem
  detail: string
  upgradeCount?: number
}) {
  return (
    <View style={$chip} testID="milestone-reward-chip">
      <View style={$chipArt}>
        <RewardSprite
          item={item}
          scale={1}
          detailed={upgradeCount !== undefined}
          upgradeCount={upgradeCount}
        />
      </View>
      <View style={$flex}>
        <Text text={rewardName(item)} weight="medium" style={$chipName} />
        <Text text={detail} style={activityWorldStyles.muted} />
      </View>
    </View>
  )
}

const $flex: ViewStyle = { flex: 1 }
const $chip: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 10 }
const $chipArt: ViewStyle = {
  width: 40,
  height: 40,
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: world.meadow,
  borderRadius: worldShape.smallRadius,
}
const $chipName: TextStyle = { color: world.ink, fontSize: 13, lineHeight: 18 }
