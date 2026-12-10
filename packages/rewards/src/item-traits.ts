// Per-item rendering behavior, kept apart from `RewardItem` so the API shape and
// saved catalogs never change when the island learns a new trick.

/** Idle motion on the island. Visual only: anchors and hit targets never move. */
export type Sway = "tree" | "flower" | "none";

export interface ItemSize {
  width: number;
  height: number;
}

export interface ItemTraits {
  sway: Sway;
  /** A first planting shows sprout and young stages before the mature art. */
  growth: boolean;
  /** Logical frame of the finished island art. PNGs ship at 3× this size. */
  size: ItemSize;
  /**
   * How upgrades read on the island: `stages` swaps in a larger build (cottages);
   * `accents` adds small ground accents around the same art.
   */
  upgrades: "stages" | "accents";
}

/** The 32 × 32 catalog cell: base on row 29, like every catalog sprite. */
export const catalogCell: ItemSize = { width: 32, height: 32 };

export const defaultTraits: ItemTraits = {
  sway: "none",
  growth: false,
  size: catalogCell,
  upgrades: "accents",
};

/**
 * Traits for every item in a category module: shared category behavior plus
 * per-item overrides (usually a larger `size`).
 */
export function traitsFor(
  items: readonly { id: string }[],
  shared: Partial<ItemTraits> = {},
  overrides: Readonly<Record<string, Partial<ItemTraits>>> = {},
): Record<string, ItemTraits> {
  return Object.fromEntries(
    items.map(({ id }) => [
      id,
      { ...defaultTraits, ...shared, ...overrides[id] } satisfies ItemTraits,
    ]),
  );
}
