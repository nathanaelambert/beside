// Original 32 × 32 sprites, lit from the upper left with darker ramp outlines.
// Bases sit on row 29 so world shadows line up. Transparent pixel data travels with exports.
// Items live in per-category modules under ./catalog/.
export { itemTraits, rewardItems } from "./catalog/index.ts";
export type { PixelArt, RewardItem } from "./types.ts";
export type { ItemSize, ItemTraits, Sway } from "./item-traits.ts";
export { traitsOf } from "./traits.ts";
