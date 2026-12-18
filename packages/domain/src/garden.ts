import {
  ISLAND_CELL_SIZE,
  ISLAND_MAX_X,
  ISLAND_MAX_Y,
  ISLAND_MIN_X,
  ISLAND_MIN_Y,
  islandGroundAt,
  islandZoneAt,
  type ExpansionZoneId,
} from "./island-layout.ts";
import { Ground, GROUP_BLANKET, WORLD_WIDTH } from "./meadow-terrain.ts";
import { rewardItems } from "@beside/rewards";
import { guideFor, type RewardRole } from "@beside/rewards/guidance";

export const starterOakItemId = "oak-tree";
export const meadowGridSize = 8;

export interface MeadowPoint {
  x: number;
  y: number;
  /**
   * The catalog item standing (or about to stand) here. Landmarks need more room;
   * points without an item, or with an unknown one, keep the regular spacing.
   */
  itemId?: string;
  /** Overrides the role looked up from `itemId`. */
  role?: RewardRole;
}

/** Minimum distance between two item centers, per axis. */
export interface MeadowSpacing {
  x: number;
  y: number;
}

export const meadowSpacing: Readonly<
  Record<"default" | "landmark", MeadowSpacing>
> = {
  default: { x: 22, y: 18 },
  // Statues and buildings are big, singular moments: give them a clear patch of lawn.
  landmark: { x: 40, y: 30 },
};

const categoryById = new Map(
  rewardItems.map((item) => [item.id, item.category]),
);

/** The role that decides how much room a meadow point needs. */
export function meadowRole(
  point: Pick<MeadowPoint, "itemId" | "role">,
): RewardRole | undefined {
  if (point.role) return point.role;
  const category =
    point.itemId === undefined ? undefined : categoryById.get(point.itemId);
  return category === undefined ? undefined : guideFor(category).role;
}

export function spacingFor(
  point: Pick<MeadowPoint, "itemId" | "role">,
): MeadowSpacing {
  return meadowRole(point) === "landmark"
    ? meadowSpacing.landmark
    : meadowSpacing.default;
}

export function snapMeadowPoint(x: number, y: number): MeadowPoint {
  return {
    x: Math.round(x / meadowGridSize) * meadowGridSize,
    y: Math.round(y / meadowGridSize) * meadowGridSize,
  };
}

export const initialMeadowItems = [
  { key: "oak-west", itemId: "oak-tree", x: 62, y: 86 },
  { key: "oak-north", itemId: "oak-tree", x: 100, y: 64 },
  { key: "pine-north", itemId: "pine-tree", x: 176, y: 66 },
  { key: "pine-east", itemId: "pine-tree", x: 220, y: 94 },
  { key: "oak-east", itemId: "oak-tree", x: 252, y: 108 },
  { key: "pine-west", itemId: "pine-tree", x: 44, y: 140 },
  { key: "tulip-west", itemId: "pink-tulip", x: 82, y: 146 },
  { key: "sunflower-west", itemId: "sunflower", x: 68, y: 174 },
  { key: "owl", itemId: "owl-statue", x: 142, y: 107 },
  { key: "pennant", itemId: "rose-pennant", x: 114, y: 132 },
  { key: "star", itemId: "star-statue", x: 180, y: 190 },
  { key: "banner", itemId: "blue-banner", x: 222, y: 204 },
  { key: "oak-south", itemId: "oak-tree", x: 82, y: 214 },
  { key: "tulip-south", itemId: "pink-tulip", x: 112, y: 202 },
];

export type PlacementRejection =
  "off-grid" | "terrain" | "locked-zone" | "occupied";

/**
 * Two decorations closer than this would overlap on screen. Each item brings its own
 * spacing box (larger for landmarks); the larger of the two boxes applies.
 */
export function overlapsMeadowItem(a: MeadowPoint, b: MeadowPoint) {
  const sa = spacingFor(a);
  const sb = spacingFor(b);
  return (
    Math.abs(a.x - b.x) < Math.max(sa.x, sb.x) &&
    Math.abs(a.y - b.y) < Math.max(sa.y, sb.y)
  );
}

// Interactive island fixtures (bulletin board and lighthouse; the mailbox sits inside the
// protected gathering area) keep their legacy footprints so every previously legal placement
// stays valid while removing the old native trees and ghost keepsakes to free up the meadow.
const fixtureFootprints: readonly MeadowPoint[] = [
  { x: 142, y: 107 }, // Bulletin board
  { x: 222, y: 204 }, // Lighthouse
];

/**
 * The one placement rule for anything standing in the meadow: the starter oak and
 * every earned reward. `occupied` lists decorations already saved for this home base
 * (the oak and placed rewards); interactive island fixtures are always reserved.
 * Pass `itemId` on the point and on occupied entries for role-aware spacing.
 * Keep the shared gathering area clear regardless of the current avatar count.
 */
export function checkMeadowPlacement(
  point: MeadowPoint,
  occupied: readonly MeadowPoint[] = [],
  unlockedZones: Iterable<ExpansionZoneId> = [],
): PlacementRejection | null {
  return checkPlacement(point, occupied, new Set(unlockedZones));
}

// Terrain is fixed for this layout. Repeated guides and taps reuse the same
// footprint checks as unlocks and occupied positions change.
const footprintZones = new Map<number, readonly ExpansionZoneId[] | null>();
const columns = (ISLAND_MAX_X - ISLAND_MIN_X) / meadowGridSize;

function sampleFootprint(x: number, y: number) {
  const zones = new Set<ExpansionZoneId>();
  const onLawn = (px: number, py: number) => {
    if (islandGroundAt(px, py) !== Ground.Lawn) return false;
    // Land in the core longitude band, from the equator south, is always core.
    if (px < 0 || px >= WORLD_WIDTH || py < 0) {
      const zone = islandZoneAt(px / ISLAND_CELL_SIZE, py / ISLAND_CELL_SIZE);
      if (zone && zone !== "core") zones.add(zone);
    }
    return true;
  };
  if (!onLawn(x, y)) return null;
  for (let dx = -8; dx <= 8; dx++)
    for (let dy = -7; dy <= -3; dy++) if (!onLawn(x + dx, y + dy)) return null;
  return [...zones];
}

function checkPlacement(
  point: MeadowPoint,
  occupied: readonly MeadowPoint[],
  unlockedZones: ReadonlySet<ExpansionZoneId>,
): PlacementRejection | null {
  const { x, y } = point;
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < ISLAND_MIN_X ||
    y < ISLAND_MIN_Y ||
    x >= ISLAND_MAX_X ||
    y >= ISLAND_MAX_Y ||
    x % meadowGridSize !== 0 ||
    y % meadowGridSize !== 0
  )
    return "off-grid";

  const key =
    ((y - ISLAND_MIN_Y) / meadowGridSize) * columns +
    (x - ISLAND_MIN_X) / meadowGridSize;
  let zones = footprintZones.get(key);
  if (zones === undefined) {
    zones = sampleFootprint(x, y);
    footprintZones.set(key, zones);
  }
  if (!zones) return "terrain";
  if (zones.some((zone) => !unlockedZones.has(zone))) return "locked-zone";

  // Extend the protected picnic area south to cover additional rows of friends.
  if (
    x >= GROUP_BLANKET.x0 - 12 &&
    x <= GROUP_BLANKET.x1 + 12 &&
    y >= GROUP_BLANKET.y0 - 4
  )
    return "occupied";
  if (
    [...fixtureFootprints, ...occupied].some((item) =>
      overlapsMeadowItem(item, point),
    )
  )
    return "occupied";

  return null;
}

export function checkStarterOakPlacement(
  point: MeadowPoint,
  occupied: readonly MeadowPoint[] = [],
) {
  return checkMeadowPlacement(point, occupied);
}

/**
 * Every grid point where a decoration could stand, given what is already placed.
 * Pass the `itemId` about to be placed so a landmark only offers roomy spots.
 */
export function meadowPlacements(
  occupied: readonly MeadowPoint[] = [],
  unlockedZones: Iterable<ExpansionZoneId> = [],
  itemId?: string,
): MeadowPoint[] {
  const unlocked = new Set(unlockedZones);
  const minX = unlocked.size ? ISLAND_MIN_X : 0;
  const maxX = unlocked.size ? ISLAND_MAX_X : WORLD_WIDTH;
  const minY = unlocked.size ? ISLAND_MIN_Y : 0;
  const points: MeadowPoint[] = [];
  for (let y = minY; y < ISLAND_MAX_Y; y += meadowGridSize)
    for (let x = minX; x < maxX; x += meadowGridSize)
      if (!checkPlacement({ x, y, itemId }, occupied, unlocked))
        points.push({ x, y });
  return points;
}

export function starterOakPlacements(): MeadowPoint[] {
  return meadowPlacements();
}
