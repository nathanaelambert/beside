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
  {
    id: "great-cairn",
    name: "Great cairn",
    category: "Statues",
    artifact: generatedPixelArt["great-cairn"],
  },
  {
    id: "zen-sand-garden",
    name: "Zen sand garden",
    category: "Statues",
    artifact: generatedPixelArt["zen-sand-garden"],
  },
  {
    id: "sundial",
    name: "Garden sundial",
    category: "Statues",
    artifact: generatedPixelArt["sundial"],
  },
  {
    id: "armillary-sphere",
    name: "Armillary sphere",
    category: "Statues",
    artifact: generatedPixelArt["armillary-sphere"],
  },
  {
    id: "wishing-well",
    name: "Wishing well",
    category: "Statues",
    artifact: generatedPixelArt["wishing-well"],
  },
  {
    id: "moon-gate",
    name: "Moon gate",
    category: "Statues",
    artifact: generatedPixelArt["moon-gate"],
  },
  {
    id: "tiered-fountain",
    name: "Tiered fountain",
    category: "Statues",
    artifact: generatedPixelArt["tiered-fountain"],
  },
  {
    id: "koi-basin",
    name: "Koi basin",
    category: "Statues",
    artifact: generatedPixelArt["koi-basin"],
  },
  {
    id: "ships-bell",
    name: "Ship's bell",
    category: "Statues",
    artifact: generatedPixelArt["ships-bell"],
  },
  {
    id: "bronze-stag",
    name: "Bronze stag",
    category: "Statues",
    artifact: generatedPixelArt["bronze-stag"],
  },
  {
    id: "rose-arbor",
    name: "Rose arbor",
    category: "Statues",
    artifact: generatedPixelArt["rose-arbor"],
  },
];

export const statuesTraits = traitsFor(
  statues,
  {},
  {
    // Flagship landmarks: a larger 48 x 48 frame.
    "great-cairn": { size: { width: 48, height: 48 } },
    "zen-sand-garden": { size: { width: 48, height: 48 } },
    sundial: { size: { width: 48, height: 48 } },
    "armillary-sphere": { size: { width: 48, height: 48 } },
    "wishing-well": { size: { width: 48, height: 48 } },
    "moon-gate": { size: { width: 48, height: 48 } },
    "tiered-fountain": { size: { width: 48, height: 48 } },
    "koi-basin": { size: { width: 48, height: 48 } },
    "ships-bell": { size: { width: 48, height: 48 } },
    "bronze-stag": { size: { width: 48, height: 48 } },
    "rose-arbor": { size: { width: 48, height: 48 } },
  },
);
