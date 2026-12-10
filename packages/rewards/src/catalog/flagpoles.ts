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
  {
    id: "weathervane",
    name: "Weathervane",
    category: "Flagpoles",
    artifact: generatedPixelArt["weathervane"],
  },
  {
    id: "windsock",
    name: "Windsock",
    category: "Flagpoles",
    artifact: generatedPixelArt["windsock"],
  },
  {
    id: "bunting-mast",
    name: "Bunting mast",
    category: "Flagpoles",
    artifact: generatedPixelArt["bunting-mast"],
  },
  {
    id: "crest-banner",
    name: "Crest banner",
    category: "Flagpoles",
    artifact: generatedPixelArt["crest-banner"],
  },
  {
    id: "trail-signpost",
    name: "Trail signpost",
    category: "Flagpoles",
    artifact: generatedPixelArt["trail-signpost"],
  },
  {
    id: "signal-flag-mast",
    name: "Signal-flag mast",
    category: "Flagpoles",
    artifact: generatedPixelArt["signal-flag-mast"],
  },
];

export const flagpolesTraits = traitsFor(flagpoles);
