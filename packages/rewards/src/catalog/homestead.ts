import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Homestead: everyday comforts, for settling into a routine together. Island art: scripts/reward-art (3x).
export const homestead: RewardItem[] = [
  {
    id: "clothesline",
    name: "Clothesline",
    category: "Homestead",
    artifact: generatedPixelArt["clothesline"],
  },
  {
    id: "washtub",
    name: "Washtub & board",
    category: "Homestead",
    artifact: generatedPixelArt["washtub"],
  },
  {
    id: "firewood-stack",
    name: "Firewood stack",
    category: "Homestead",
    artifact: generatedPixelArt["firewood-stack"],
  },
  {
    id: "sorting-bay",
    name: "Timber sorting bay",
    category: "Homestead",
    artifact: generatedPixelArt["sorting-bay"],
  },
  {
    id: "rain-barrel",
    name: "Rain barrel",
    category: "Homestead",
    artifact: generatedPixelArt["rain-barrel"],
  },
  {
    id: "potting-bench",
    name: "Potting bench",
    category: "Homestead",
    artifact: generatedPixelArt["potting-bench"],
  },
  {
    id: "herb-planter",
    name: "Herb planter",
    category: "Homestead",
    artifact: generatedPixelArt["herb-planter"],
  },
  {
    id: "wheelbarrow",
    name: "Wheelbarrow",
    category: "Homestead",
    artifact: generatedPixelArt["wheelbarrow"],
  },
  {
    id: "broom-rack",
    name: "Broom & mop rack",
    category: "Homestead",
    artifact: generatedPixelArt["broom-rack"],
  },
  {
    id: "rug-rack",
    name: "Rug rack",
    category: "Homestead",
    artifact: generatedPixelArt["rug-rack"],
  },
  {
    id: "watering-station",
    name: "Watering station",
    category: "Homestead",
    artifact: generatedPixelArt["watering-station"],
  },
  {
    id: "brick-bread-oven",
    name: "Brick bread oven",
    category: "Homestead",
    artifact: generatedPixelArt["brick-bread-oven"],
  },
  {
    id: "market-cart",
    name: "Market cart",
    category: "Homestead",
    artifact: generatedPixelArt["market-cart"],
  },
  {
    id: "cider-press",
    name: "Cider press",
    category: "Homestead",
    artifact: generatedPixelArt["cider-press"],
  },
];

export const homesteadTraits = traitsFor(
  homestead,
  {},
  {
    // Larger pieces use a 40 x 40 frame.
    clothesline: { size: { width: 40, height: 40 } },
    "sorting-bay": { size: { width: 40, height: 40 } },
    "brick-bread-oven": { size: { width: 40, height: 40 } },
    "market-cart": { size: { width: 40, height: 40 } },
  },
);
