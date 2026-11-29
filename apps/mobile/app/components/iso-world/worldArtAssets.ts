import { additionalCottageArt } from "./additionalCottageArt"
import type { CottageArtSeries, CottageItemId } from "./cottageGrowthArt"
import { terracottaArt } from "./terracottaArt"

/** Shared, fixed-size hero sprites for the island and reward previews. */
export const worldArtAssets = {
  cottages: {
    "cozy-cottage": terracottaArt,
    "woodland-cottage": additionalCottageArt.teal,
    "plum-cottage": additionalCottageArt.plum,
    "moss-cottage": additionalCottageArt.moss,
    "clubhouse-cottage": additionalCottageArt.slate,
  } satisfies Record<CottageItemId, CottageArtSeries>,
  jetty: require("@assets/images/bay-art/jetty.png") as number,
}
