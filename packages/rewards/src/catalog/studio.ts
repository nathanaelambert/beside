import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Studio: tools of a craft, for the first thing you made or learned together. Island art: scripts/reward-art (3x).
export const studio: RewardItem[] = [
  {
    id: "easel",
    name: "Painter's easel",
    category: "Studio",
    artifact: generatedPixelArt["easel"],
  },
  {
    id: "drafting-table",
    name: "Drafting table",
    category: "Studio",
    artifact: generatedPixelArt["drafting-table"],
  },
  {
    id: "little-free-library",
    name: "Little Free Library",
    category: "Studio",
    artifact: generatedPixelArt["little-free-library"],
  },
  {
    id: "brass-telescope",
    name: "Brass telescope",
    category: "Studio",
    artifact: generatedPixelArt["brass-telescope"],
  },
  {
    id: "pottery-wheel",
    name: "Pottery wheel",
    category: "Studio",
    artifact: generatedPixelArt["pottery-wheel"],
  },
  {
    id: "cello-stand",
    name: "Cello & stand",
    category: "Studio",
    artifact: generatedPixelArt["cello-stand"],
  },
  {
    id: "gramophone-stand",
    name: "Gramophone stand",
    category: "Studio",
    artifact: generatedPixelArt["gramophone-stand"],
  },
  {
    id: "cinema-screen",
    name: "Cinema screen",
    category: "Studio",
    artifact: generatedPixelArt["cinema-screen"],
  },
  {
    id: "typewriter-desk",
    name: "Typewriter desk",
    category: "Studio",
    artifact: generatedPixelArt["typewriter-desk"],
  },
  {
    id: "chalkboard",
    name: "Chalkboard",
    category: "Studio",
    artifact: generatedPixelArt["chalkboard"],
  },
  {
    id: "globe-stand",
    name: "Globe stand",
    category: "Studio",
    artifact: generatedPixelArt["globe-stand"],
  },
];

export const studioTraits = traitsFor(
  studio,
  {},
  {
    // Larger pieces use a 40 x 40 frame.
    "cinema-screen": { size: { width: 40, height: 40 } },
  },
);
