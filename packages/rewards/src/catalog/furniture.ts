import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Furniture: places to sit together. Island art: scripts/reward-art (3x).
export const furniture: RewardItem[] = [
  {
    id: "reading-bench",
    name: "Reading bench",
    category: "Furniture",
    artifact: generatedPixelArt["reading-bench"],
  },
];

export const furnitureTraits = traitsFor(furniture);
