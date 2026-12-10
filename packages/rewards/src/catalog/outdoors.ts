import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Outdoors: for the day you set out together. Island art: scripts/reward-art (3x).
export const outdoors: RewardItem[] = [
  {
    id: "a-frame-tent",
    name: "A-frame tent",
    category: "Outdoors",
    artifact: generatedPixelArt["a-frame-tent"],
  },
  {
    id: "campfire-kettle",
    name: "Campfire & kettle",
    category: "Outdoors",
    artifact: generatedPixelArt["campfire-kettle"],
  },
  {
    id: "kayak-rack",
    name: "Kayak rack",
    category: "Outdoors",
    artifact: generatedPixelArt["kayak-rack"],
  },
  {
    id: "bike-rack",
    name: "Bike rack",
    category: "Outdoors",
    artifact: generatedPixelArt["bike-rack"],
  },
  {
    id: "archery-target",
    name: "Archery target",
    category: "Outdoors",
    artifact: generatedPixelArt["archery-target"],
  },
  {
    id: "yoga-deck",
    name: "Yoga deck",
    category: "Outdoors",
    artifact: generatedPixelArt["yoga-deck"],
  },
  {
    id: "bouldering-rock",
    name: "Bouldering rock",
    category: "Outdoors",
    artifact: generatedPixelArt["bouldering-rock"],
  },
  {
    id: "fishing-spot",
    name: "Fishing spot",
    category: "Outdoors",
    artifact: generatedPixelArt["fishing-spot"],
  },
  {
    id: "trail-pack",
    name: "Trail pack",
    category: "Outdoors",
    artifact: generatedPixelArt["trail-pack"],
  },
  {
    id: "finish-line",
    name: "Finish-line posts",
    category: "Outdoors",
    artifact: generatedPixelArt["finish-line"],
  },
];

export const outdoorsTraits = traitsFor(
  outdoors,
  {},
  {
    // Larger pieces use a 40 x 40 frame.
    "a-frame-tent": { size: { width: 40, height: 40 } },
    "kayak-rack": { size: { width: 40, height: 40 } },
    "bike-rack": { size: { width: 40, height: 40 } },
    "yoga-deck": { size: { width: 40, height: 40 } },
    "bouldering-rock": { size: { width: 40, height: 40 } },
    "finish-line": { size: { width: 40, height: 40 } },
  },
);
