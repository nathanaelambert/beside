import { memo } from "react"
import { Image, View, type ImageStyle, type ViewStyle } from "react-native"
import type { RewardItem } from "@beside/rewards"

import { PixelArtSprite, snapScale } from "@/components/BesideMark"
import { islandArt, type IslandArtKind } from "@/components/iso-world/catalogArt"
import { upgradedRewardArt } from "@/components/iso-world/rewardArt"
import { detailedCatalogArt, type TreeArtStage } from "@/components/iso-world/worldDetailArt"

const artTestIds: Record<Exclude<IslandArtKind, "cottage">, string> = {
  tree: "reward-mature-tree",
  flower: "reward-flower",
  sprite: "reward-island-art",
}

/**
 * A catalog item in a 32-pixel cell. `detailed` previews use the island's 3× art: a cottage's
 * stage for its level, a tree or flower's growth stage, or the item's pipeline sprite, with
 * upgrade accents for anything without its own 3× frame.
 * Without it (catalog lists, pickers) the item's own 32 × 32 sprite is shown.
 */
export const RewardSprite = memo(function RewardSprite({
  item,
  scale = 3,
  detailed = false,
  upgradeCount = 0,
  growthStage = "mature",
}: {
  item: RewardItem
  scale?: number
  detailed?: boolean
  upgradeCount?: number
  growthStage?: TreeArtStage
}) {
  const size = 32 * snapScale(scale)
  if (detailed) {
    const art = islandArt(item.id, { stage: growthStage, upgradeCount })
    if (art?.kind === "cottage") {
      // Cottage frames are 64 × 70; the bottom 64 × 64 holds every stage.
      const unit = size / art.width
      return (
        <View testID="reward-cottage-stage" style={[$cell, { width: size, height: size }]}>
          <Image
            testID="reward-cottage-art"
            source={art.asset}
            resizeMode="stretch"
            fadeDuration={0}
            style={[
              $cottage,
              {
                top: -(art.height - art.width) * unit,
                width: size,
                height: art.height * unit,
              },
            ]}
          />
        </View>
      )
    }
    if (art)
      return (
        <Image
          testID={
            art.tree && art.tree.stage !== "mature" ? "reward-growing-tree" : artTestIds[art.kind]
          }
          source={art.asset}
          resizeMode="contain"
          fadeDuration={0}
          style={{ width: size, height: size }}
        />
      )
  }
  const art = (detailed && detailedCatalogArt(item.id)) || item.artifact
  return <PixelArtSprite art={upgradedRewardArt(art, upgradeCount)} scale={scale} />
})

const $cell: ViewStyle = { overflow: "hidden" }
const $cottage: ImageStyle = { left: 0, position: "absolute" }
