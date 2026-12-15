import type { ItemTraits } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { buildings, buildingsTraits } from "./buildings.ts";
import { flagpoles, flagpolesTraits } from "./flagpoles.ts";
import { flowers, flowersTraits } from "./flowers.ts";
import { furniture, furnitureTraits } from "./furniture.ts";
import { homestead, homesteadTraits } from "./homestead.ts";
import { outdoors, outdoorsTraits } from "./outdoors.ts";
import { paths, pathsTraits } from "./paths.ts";
import { statues, statuesTraits } from "./statues.ts";
import { studio, studioTraits } from "./studio.ts";
import { trees, treesTraits } from "./trees.ts";
import { wilds, wildsTraits } from "./wilds.ts";

// One module per category. Add new categories here, in picker order.
const modules: readonly (readonly [
  RewardItem[],
  Record<string, ItemTraits>,
])[] = [
  [trees, treesTraits],
  [flowers, flowersTraits],
  [wilds, wildsTraits],
  [paths, pathsTraits],
  [flagpoles, flagpolesTraits],
  [furniture, furnitureTraits],
  [homestead, homesteadTraits],
  [studio, studioTraits],
  [outdoors, outdoorsTraits],
  [statues, statuesTraits],
  [buildings, buildingsTraits],
];

// The first seventeen items keep their original order: saved catalogs, the API's
// `row_order` and existing tests all see the catalog in this sequence.
const originalOrder = [
  "oak-tree",
  "pine-tree",
  "sunflower",
  "pink-tulip",
  "owl-statue",
  "star-statue",
  "rose-pennant",
  "blue-banner",
  "cherry-tree",
  "lavender",
  "reading-bench",
  "stone-lantern",
  "cozy-cottage",
  "woodland-cottage",
  "plum-cottage",
  "moss-cottage",
  "clubhouse-cottage",
] as const;

const all = modules.flatMap(([items]) => items);
const byId = new Map(all.map((item) => [item.id, item]));
const original = new Set<string>(originalOrder);

/** Every catalog item: the original seventeen first, then later additions by category. */
export const rewardItems: RewardItem[] = [
  ...originalOrder.map((id) => byId.get(id)!),
  ...all.filter((item) => !original.has(item.id)),
];

/** Rendering behavior for every catalog item, by ID. */
export const itemTraits: Readonly<Record<string, ItemTraits>> = Object.assign(
  {},
  ...modules.map(([, traits]) => traits),
);
