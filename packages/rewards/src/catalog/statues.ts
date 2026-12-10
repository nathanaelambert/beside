import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Statues are landmarks on stone plinths. Island art: scripts/reward-art (3x).
export const statues: RewardItem[] = [
  {
    id: "owl-statue",
    name: "Watchful owl",
    category: "Statues",
    artifact: generatedPixelArt["owl-statue"],
  },
  {
    id: "star-statue",
    name: "Wishing star",
    category: "Statues",
    artifact: generatedPixelArt["star-statue"],
  },
  {
    id: "stone-lantern",
    name: "Garden lantern",
    category: "Statues",
    artifact: generatedPixelArt["stone-lantern"],
  },
];

export const statuesTraits = traitsFor(statues);
