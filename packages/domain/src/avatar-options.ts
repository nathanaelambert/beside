import type { AvatarAppearance } from "./avatar.ts";

const starterHair = ["cropped", "swept", "curly", "bob"] as const;
const starterOutfits = [
  "moss-jacket",
  "indigo-jacket",
  "clay-sweater",
  "ochre-sweater",
] as const;

export const avatarOptions = {
  version: 1,
  skin: ["porcelain", "sand", "bronze", "deep"],
  hair: ["bald", ...starterHair, "long", "ponytail"],
  hairColor: ["espresso", "chestnut", "copper"],
  glasses: ["none", "round", "square"],
  outfit: [...starterOutfits, "plum-cardigan", "sage-tunic"],
} as const;

function pick<T>(options: readonly [T, ...T[]]): T {
  return options[Math.floor(Math.random() * options.length)]!;
}

export function randomStarterAvatarAppearance(): AvatarAppearance {
  return {
    version: avatarOptions.version,
    skin: pick<AvatarAppearance["skin"]>(avatarOptions.skin),
    hair: pick(starterHair),
    hairColor: pick<AvatarAppearance["hairColor"]>(avatarOptions.hairColor),
    glasses: pick<AvatarAppearance["glasses"]>(avatarOptions.glasses),
    outfit: pick(starterOutfits),
  };
}
