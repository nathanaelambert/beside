import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Wilds: ferns, mushrooms, kitchen-garden patches and stones. Growing plants sprout from
// a seedling on first planting; stones arrive whole. Island art: scripts/reward-art (3x).
export const wilds: RewardItem[] = [
  {
    id: "fern",
    name: "Woodland fern",
    category: "Wilds",
    artifact: generatedPixelArt["fern"],
  },
  {
    id: "toadstool-ring",
    name: "Toadstool ring",
    category: "Wilds",
    artifact: generatedPixelArt["toadstool-ring"],
  },
  {
    id: "cattail-reeds",
    name: "Cattail reeds",
    category: "Wilds",
    artifact: generatedPixelArt["cattail-reeds"],
  },
  {
    id: "blueberry-bush",
    name: "Blueberry bush",
    category: "Wilds",
    artifact: generatedPixelArt["blueberry-bush"],
  },
  {
    id: "pumpkin-patch",
    name: "Pumpkin patch",
    category: "Wilds",
    artifact: generatedPixelArt["pumpkin-patch"],
  },
  {
    id: "lettuce-row",
    name: "Lettuce row",
    category: "Wilds",
    artifact: generatedPixelArt["lettuce-row"],
  },
  {
    id: "strawberry-patch",
    name: "Strawberry patch",
    category: "Wilds",
    artifact: generatedPixelArt["strawberry-patch"],
  },
  {
    id: "boxwood-ball",
    name: "Boxwood ball",
    category: "Wilds",
    artifact: generatedPixelArt["boxwood-ball"],
  },
  {
    id: "pampas-grass",
    name: "Pampas grass",
    category: "Wilds",
    artifact: generatedPixelArt["pampas-grass"],
  },
  {
    id: "bamboo-clump",
    name: "Bamboo clump",
    category: "Wilds",
    artifact: generatedPixelArt["bamboo-clump"],
  },
  {
    id: "mossy-boulder",
    name: "Mossy boulder",
    category: "Wilds",
    artifact: generatedPixelArt["mossy-boulder"],
  },
  {
    id: "river-pebbles",
    name: "River pebbles",
    category: "Wilds",
    artifact: generatedPixelArt["river-pebbles"],
  },
];

const swaying = new Set([
  "fern",
  "cattail-reeds",
  "blueberry-bush",
  "strawberry-patch",
  "pampas-grass",
  "bamboo-clump",
]);
const stones = new Set(["mossy-boulder", "river-pebbles"]);

export const wildsTraits = traitsFor(
  wilds,
  {},
  Object.fromEntries(
    wilds.map(({ id }) => [
      id,
      {
        sway: swaying.has(id) ? "flower" : "none",
        growth: !stones.has(id),
      } as const,
    ]),
  ),
);
