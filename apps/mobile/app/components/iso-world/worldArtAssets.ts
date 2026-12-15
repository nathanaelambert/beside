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
  /** South-west harbor jetty, 3x of `jetty(true)`; pre-graded for `jettyTimberGrade`. */
  jetty: require("@assets/images/bay-art/jetty-sw.png") as number,
}
