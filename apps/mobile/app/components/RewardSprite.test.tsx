import { rewardItems } from "@beside/rewards"
import { render } from "@testing-library/react-native"

import { generatedCatalogArt } from "@/components/iso-world/catalogArt.generated"
import { flowerFamilyArt } from "@/components/iso-world/flowerFamilyArt"
import { treeFamilyAsset } from "@/components/iso-world/matureTreeAssets"
import { worldArtAssets } from "@/components/iso-world/worldArtAssets"
import { treeArtStages } from "@/components/iso-world/worldDetailArt"

import { RewardSprite } from "./RewardSprite"

const item = (id: string) => rewardItems.find((candidate) => candidate.id === id)!
const source = (screen: ReturnType<typeof render>, testID: string) =>
  screen.getByTestId(testID).props.source

it.each([
  [0, 1],
  [1, 2],
  [2, 3],
  [5, 3],
] as const)("shows a cottage with %i upgrades at stage %i", (upgradeCount, stage) => {
  for (const id of ["cozy-cottage", "woodland-cottage", "clubhouse-cottage"] as const) {
    const screen = render(
      <RewardSprite item={item(id)} scale={1} detailed upgradeCount={upgradeCount} />,
    )
    expect(screen.getByTestId("reward-cottage-stage")).toBeTruthy()
    expect(source(screen, "reward-cottage-art")).toBe(worldArtAssets.cottages[id][stage].asset)
  }
})

it.each(treeArtStages)("shows the %s tree and flower art", (stage) => {
  const tree = render(<RewardSprite item={item("cherry-tree")} detailed growthStage={stage} />)
  const treeId = stage === "mature" ? "reward-mature-tree" : "reward-growing-tree"
  expect(source(tree, treeId)).toBe(treeFamilyAsset("cherry-tree", stage))
  const flower = render(<RewardSprite item={item("lavender")} detailed growthStage={stage} />)
  expect(source(flower, "reward-flower")).toBe(flowerFamilyArt("lavender", stage)!.asset)
})

it("keeps the catalog sprite outside detailed previews", () => {
  for (const id of ["cozy-cottage", "oak-tree", "sunflower"]) {
    const screen = render(<RewardSprite item={item(id)} upgradeCount={2} />)
    expect(screen.queryByTestId("reward-cottage-stage")).toBeNull()
    expect(screen.queryByTestId("reward-mature-tree")).toBeNull()
    expect(screen.queryByTestId("reward-flower")).toBeNull()
  }
})

it("shows the 3× pipeline art in detailed previews, at the growth stage for growing plants", () => {
  for (const [id, art] of Object.entries(generatedCatalogArt)) {
    const screen = render(<RewardSprite item={item(id)} detailed growthStage="sprout" />)
    const sprout = "stages" in art ? art.stages.sprout.asset : art.asset
    expect(source(screen, "reward-island-art")).toBe(sprout)
    if ("stages" in art) {
      const mature = render(<RewardSprite item={item(id)} detailed />)
      expect(source(mature, "reward-island-art")).toBe(art.asset)
    }
  }
})
