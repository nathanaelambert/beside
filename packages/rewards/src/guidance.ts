// Equal-value rewards: every catalog item is worth exactly one milestone. Nothing
// here is a price or a rarity. It describes what kind of moment an item suits,
// so pickers can suggest a fit without inventing an economy.

/**
 * - `collection`: small things that read best in groups (a flower bed, a grove).
 *   Suited to repeating milestones, where one lands per session.
 * - `marker`: a first, a start, a kick-off.
 * - `landmark`: one memorable moment, like finishing something big. A meadow
 *   full of the same landmark loses what made it special.
 */
export type RewardRole = "collection" | "marker" | "landmark";

export const rewardRoles: readonly RewardRole[] = [
  "collection",
  "marker",
  "landmark",
];

export interface CategoryGuide {
  role: RewardRole;
  /** One line shown in the picker, describing the moment this category suits. */
  fit: string;
}

/** Every catalog category, grouped by role in picker order. */
export const categoryGuides: Record<string, CategoryGuide> = {
  Trees: {
    role: "collection",
    fit: "For steady habits. A grove grows one tree at a time.",
  },
  Flowers: {
    role: "collection",
    fit: "Small and repeatable. One per session and a flower bed fills in.",
  },
  Wilds: {
    role: "collection",
    fit: "Ferns, mushrooms and stones that gather like a walk you keep taking.",
  },
  Paths: {
    role: "collection",
    fit: "One stone per session, until the steps lead somewhere together.",
  },
  Flagpoles: {
    role: "marker",
    fit: "For firsts and kick-offs. Plant a flag where something started.",
  },
  Furniture: {
    role: "marker",
    fit: "A place to sit together, for something you did side by side.",
  },
  Homestead: {
    role: "marker",
    fit: "Everyday comforts, for settling into a new routine together.",
  },
  Studio: {
    role: "marker",
    fit: "Tools of a craft, for the first thing you made or learned together.",
  },
  Outdoors: {
    role: "marker",
    fit: "For the day you set out: a first trip, a first race, a first camp.",
  },
  Statues: {
    role: "landmark",
    fit: "Landmarks for one big moment: a finish line, a last chapter.",
  },
  Buildings: {
    role: "landmark",
    fit: "For a moment you want to give a permanent place on the island.",
  },
};

const fallback: CategoryGuide = {
  role: "marker",
  fit: "A keepsake for this milestone.",
};

export function guideFor(category: string): CategoryGuide {
  return Object.prototype.hasOwnProperty.call(categoryGuides, category)
    ? categoryGuides[category]!
    : fallback;
}

/** Categories that belong to a role, in guide order. */
export function categoriesFor(role: RewardRole): string[] {
  return Object.entries(categoryGuides)
    .filter(([, guide]) => guide.role === role)
    .map(([category]) => category);
}
