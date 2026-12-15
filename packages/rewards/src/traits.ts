import { itemTraits } from "./catalog/index.ts";
import { defaultTraits, type ItemTraits } from "./item-traits.ts";

export { itemTraits } from "./catalog/index.ts";
export {
  catalogCell,
  defaultTraits,
  traitsFor,
  type ItemSize,
  type ItemTraits,
  type Sway,
} from "./item-traits.ts";

/** Traits for any item ID; unknown (custom or future) items render as still 32 × 32 props. */
export function traitsOf(id: string): ItemTraits {
  return Object.prototype.hasOwnProperty.call(itemTraits, id)
    ? itemTraits[id]!
    : defaultTraits;
}
