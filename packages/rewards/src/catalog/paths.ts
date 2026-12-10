import { traitsFor } from "../item-traits.ts";
import type { RewardItem } from "../types.ts";
import { generatedPixelArt } from "./art.generated.ts";

// Paths: lamps, posts and stones that line a walk; each reads as a finished piece on its
// own. Island art: scripts/reward-art (3x).
export const paths: RewardItem[] = [
  {
    id: "stepping-stones",
    name: "Stepping-stone trio",
    category: "Paths",
    artifact: generatedPixelArt["stepping-stones"],
  },
  {
    id: "iron-lamppost",
    name: "Iron lamppost",
    category: "Paths",
    artifact: generatedPixelArt["iron-lamppost"],
  },
  {
    id: "paper-lantern-pole",
    name: "Paper-lantern pole",
    category: "Paths",
    artifact: generatedPixelArt["paper-lantern-pole"],
  },
  {
    id: "string-light-post",
    name: "String-light post",
    category: "Paths",
    artifact: generatedPixelArt["string-light-post"],
  },
  {
    id: "birdhouse-post",
    name: "Birdhouse post",
    category: "Paths",
    artifact: generatedPixelArt["birdhouse-post"],
  },
  {
    id: "milestone-stone",
    name: "Milestone stone",
    category: "Paths",
    artifact: generatedPixelArt["milestone-stone"],
  },
  {
    id: "rose-trellis",
    name: "Rose trellis",
    category: "Paths",
    artifact: generatedPixelArt["rose-trellis"],
  },
  {
    id: "stone-urn",
    name: "Stone urn",
    category: "Paths",
    artifact: generatedPixelArt["stone-urn"],
  },
];

export const pathsTraits = traitsFor(paths);
