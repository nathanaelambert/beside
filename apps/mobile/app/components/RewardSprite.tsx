import { memo } from "react"
import { Image, View, type ImageStyle, type ViewStyle } from "react-native"
import type { RewardItem } from "@beside/rewards"

import { PixelArtSprite, snapScale } from "@/components/BesideMark"
import { cottageStage } from "@/components/iso-world/cottageGrowthArt"
import { flowerFamilyArt } from "@/components/iso-world/flowerFamilyArt"
import { treeFamilyAsset } from "@/components/iso-world/matureTreeAssets"
import { upgradedRewardArt } from "@/components/iso-world/rewardArt"
import { treeFamilyArt } from "@/components/iso-world/treeFamilyArt"
import { worldArtAssets } from "@/components/iso-world/worldArtAssets"
import { detailedCatalogArt, type TreeArtStage } from "@/components/iso-world/worldDetailArt"

// Detailed cottages are 64 × 70 logical frames; the bottom 64 × 64 holds every stage.
const cottageFrame = { width: 64, height: 70, top: 6 }

/**
 * A catalog item in a 32-pixel cell. `detailed` previews use the island's art: a cottage's
 * stage for its level, a tree or flower's growth stage, and upgrade accents otherwise.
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
    const cottage = cottageStage(item.id, upgradeCount, worldArtAssets.cottages)
    if (cottage) {
      const unit = size / cottageFrame.width
      return (
        <View testID="reward-cottage-stage" style={[$cell, { width: size, height: size }]}>
          <Image
            testID="reward-cottage-art"
            source={cottage.asset}
            resizeMode="stretch"
            fadeDuration={0}
            style={[
              $cottage,
              {
                top: -cottageFrame.top * unit,
                width: size,
                height: cottageFrame.height * unit,
              },
            ]}
          />
        </View>
      )
    }
    const tree = treeFamilyArt(item.id, growthStage)
    const flower = flowerFamilyArt(item.id, growthStage)
    const asset = tree ? treeFamilyAsset(tree.id, tree.stage) : flower?.asset
    if (asset !== undefined)
      return (
        <Image
          testID={
            tree
              ? tree.stage === "mature"
                ? "reward-mature-tree"
                : "reward-growing-tree"
              : "reward-flower"
          }
          source={asset}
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
