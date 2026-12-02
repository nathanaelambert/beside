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

export const starterOakItemId = "oak-tree";
export const meadowGridSize = 8;

export interface MeadowPoint {
  x: number;
  y: number;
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

/** Two decorations closer than this would overlap on screen. */
export function overlapsMeadowItem(a: MeadowPoint, b: MeadowPoint) {
  return Math.abs(a.x - b.x) < 22 && Math.abs(a.y - b.y) < 18;
}

/**
 * The one placement rule for anything standing in the meadow: the starter oak and
 * every earned reward. `occupied` lists decorations already saved for this home base
 * (the oak and placed rewards); the original scenery is always included.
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
  { x, y }: MeadowPoint,
  occupied: readonly MeadowPoint[],
  unlockedZones: ReadonlySet<ExpansionZoneId>,
): PlacementRejection | null {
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
    [...initialMeadowItems, ...occupied].some((item) =>
      overlapsMeadowItem(item, { x, y }),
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

/** Every grid point where a decoration could stand, given what is already placed. */
export function meadowPlacements(
  occupied: readonly MeadowPoint[] = [],
  unlockedZones: Iterable<ExpansionZoneId> = [],
): MeadowPoint[] {
  const unlocked = new Set(unlockedZones);
  const minX = unlocked.size ? ISLAND_MIN_X : 0;
  const maxX = unlocked.size ? ISLAND_MAX_X : WORLD_WIDTH;
  const minY = unlocked.size ? ISLAND_MIN_Y : 0;
  const points: MeadowPoint[] = [];
  for (let y = minY; y < ISLAND_MAX_Y; y += meadowGridSize)
    for (let x = minX; x < maxX; x += meadowGridSize)
      if (!checkPlacement({ x, y }, occupied, unlocked)) points.push({ x, y });
  return points;
}

export function starterOakPlacements(): MeadowPoint[] {
  return meadowPlacements();
}
