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
  {
    id: "picnic-table",
    name: "Gingham picnic table",
    category: "Furniture",
    artifact: generatedPixelArt["picnic-table"],
  },
  {
    id: "porch-swing",
    name: "Porch swing",
    category: "Furniture",
    artifact: generatedPixelArt["porch-swing"],
  },
  {
    id: "hammock",
    name: "Garden hammock",
    category: "Furniture",
    artifact: generatedPixelArt["hammock"],
  },
  {
    id: "adirondack-pair",
    name: "Adirondack pair",
    category: "Furniture",
    artifact: generatedPixelArt["adirondack-pair"],
  },
  {
    id: "tea-table",
    name: "Tea table",
    category: "Furniture",
    artifact: generatedPixelArt["tea-table"],
  },
  {
    id: "bistro-parasol",
    name: "Bistro parasol",
    category: "Furniture",
    artifact: generatedPixelArt["bistro-parasol"],
  },
  {
    id: "rocking-chair",
    name: "Rocking chair",
    category: "Furniture",
    artifact: generatedPixelArt["rocking-chair"],
  },
  {
    id: "log-stool-circle",
    name: "Log-stool circle",
    category: "Furniture",
    artifact: generatedPixelArt["log-stool-circle"],
  },
  {
    id: "cushion-nook",
    name: "Cushion nook",
    category: "Furniture",
    artifact: generatedPixelArt["cushion-nook"],
  },
];

export const furnitureTraits = traitsFor(
  furniture,
  {},
  {
    // Larger pieces use a 40 x 40 frame; the rest share the reading bench's 32 x 32.
    "porch-swing": { size: { width: 40, height: 40 } },
    hammock: { size: { width: 40, height: 40 } },
    "adirondack-pair": { size: { width: 40, height: 40 } },
    "bistro-parasol": { size: { width: 40, height: 40 } },
  },
);
