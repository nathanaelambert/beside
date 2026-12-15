import {
  catalogArtHeader,
  catalogArtOmit,
  type ApiState,
  type WireState,
} from "@beside/domain/api";
import { rewardItems } from "@beside/domain/catalog";
import type { PixelArt } from "@beside/domain/types";

export { catalogArtHeader, catalogArtOmit };

const bundled = new Map(rewardItems.map((item) => [item.id, item.artifact]));

/**
 * A valid 32 × 32 sprite for items this build does not know yet (a newer server's
 * catalog): a small wrapped parcel standing on row 29, so footprints, shadows and
 * previews always have something to measure.
 */
export const placeholderArtifact: PixelArt = {
  format: "pixel-art",
  palette: { a: "#5a4a3c", b: "#a88a64", c: "#d8c29a", d: "#c8573a" },
  pixels: Array.from({ length: 32 }, (_, y) => {
    if (y < 20 || y > 29) return ".".repeat(32);
    const edge = y === 20 || y === 29;
    const row = Array.from({ length: 32 }, (_, x) => {
      if (x < 10 || x > 21) return ".";
      if (edge || x === 10 || x === 21) return "a";
      if (x === 15 || x === 16 || y === 24) return "d";
      return y < 24 ? "c" : "b";
    });
    return row.join("");
  }),
};

/**
 * Restore artifacts the server omitted for built-in items. An inline artifact (a
 * custom item, or an older server) always wins; unknown ids get the placeholder.
 */
export function hydrateRewardItems(
  items: WireState["rewardItems"],
): ApiState["rewardItems"] {
  return items.map((item) =>
    item.artifact
      ? { ...item, artifact: item.artifact }
      : { ...item, artifact: bundled.get(item.id) ?? placeholderArtifact },
  );
}

export function hydrateState(state: WireState): ApiState {
  // Tolerate partial payloads (test doubles, proxies): there is nothing to hydrate.
  if (!Array.isArray(state?.rewardItems)) return state as ApiState;
  return { ...state, rewardItems: hydrateRewardItems(state.rewardItems) };
}
