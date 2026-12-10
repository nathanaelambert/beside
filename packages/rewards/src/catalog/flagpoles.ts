import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Flagpoles mark firsts and kick-offs. Island art: scripts/reward-art (3x).
export const flagpoles: RewardItem[] = [
  {
    id: "rose-pennant",
    name: "Rose pennant",
    category: "Flagpoles",
    artifact: generatedPixelArt["rose-pennant"],
  },
  {
    id: "blue-banner",
    name: "Blue swallowtail",
    category: "Flagpoles",
    artifact: generatedPixelArt["blue-banner"],
  },
];

export const flagpolesTraits = traitsFor(flagpoles);
