import {
  Ground,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  groundAt,
  type GroundKind,
  type PicnicLayout,
} from "./meadow-terrain.ts";

export const ISLAND_CELL_SIZE = 16;
export const ISLAND_MIN_COL = -10;
export const ISLAND_MAX_COL = 25;
export const ISLAND_MIN_ROW = -7;
export const ISLAND_MAX_ROW = 18;
export const ISLAND_MIN_X = ISLAND_MIN_COL * ISLAND_CELL_SIZE;
export const ISLAND_MAX_X = (ISLAND_MAX_COL + 1) * ISLAND_CELL_SIZE;
export const ISLAND_MIN_Y = ISLAND_MIN_ROW * ISLAND_CELL_SIZE;
export const ISLAND_MAX_Y = (ISLAND_MAX_ROW + 1) * ISLAND_CELL_SIZE;

const CORE_COLS = WORLD_WIDTH / ISLAND_CELL_SIZE;
const CORE_ROWS = WORLD_HEIGHT / ISLAND_CELL_SIZE;
export const MEADOW_LAYOUT_ID = "meadow-v1";

export const EXPANSION_ZONE_IDS = [
  "driftwood-cove",
  "mossback-rise",
  "gull-point",
] as const;
export type ExpansionZoneId = (typeof EXPANSION_ZONE_IDS)[number];
export type IslandZone = "core" | ExpansionZoneId;
export type ExpansionRequirement =
  | { kind: "starterOak" | "earnedRewards" | "placedRewards"; required: number }
  | { kind: "zoneUnlocked"; zoneId: ExpansionZoneId; required: 1 };

export interface IslandTilePoint {
  readonly u: number;
  readonly v: number;
}

export interface IslandCell {
  readonly col: number;
  readonly row: number;
}

export interface IslandTrailhead extends IslandTilePoint {
  readonly gateCells: readonly IslandCell[];
}

export const islandTrailheads = {
  "driftwood-cove": {
    u: 0.2,
    v: 7.5,
    gateCells: [
      { col: -1, row: 7 },
      { col: 0, row: 7 },
      { col: 1, row: 7 },
    ],
  },
  "mossback-rise": {
    u: 6.5,
    v: 0.2,
    gateCells: [
      { col: 6, row: -1 },
      { col: 6, row: 0 },
      { col: 6, row: 1 },
    ],
  },
  "gull-point": {
    u: 17.6,
    v: 6.5,
    gateCells: [
      { col: 16, row: 6 },
      { col: 17, row: 6 },
      { col: 18, row: 6 },
    ],
  },
} as const satisfies Record<ExpansionZoneId, IslandTrailhead>;

export interface ExpansionZone {
  readonly id: ExpansionZoneId;
  readonly name: string;
  readonly subtitle: string;
  readonly order: number;
  readonly requirements: readonly ExpansionRequirement[];
  readonly trailhead: IslandTrailhead;
  readonly landmark: IslandTilePoint;
  readonly flavorText: string;
}

export const EXPANSION_ZONES: readonly ExpansionZone[] = [
  {
    id: "driftwood-cove",
    name: "Driftwood Cove",
    subtitle: "West shore",
    order: 1,
    requirements: [{ kind: "starterOak", required: 1 }],
    trailhead: islandTrailheads["driftwood-cove"],
    landmark: { u: -5.5, v: 10.5 },
    flavorText: "Marram grass shelters the meadow above a sandy cove.",
  },
  {
    id: "mossback-rise",
    name: "Mossback Rise",
    subtitle: "North highland",
    order: 2,
    requirements: [
      { kind: "zoneUnlocked", zoneId: "driftwood-cove", required: 1 },
      { kind: "earnedRewards", required: 2 },
      { kind: "placedRewards", required: 1 },
    ],
    trailhead: islandTrailheads["mossback-rise"],
    landmark: { u: 10.5, v: -4 },
    flavorText: "Moss softens the old stone steps up to the crest.",
  },
  {
    id: "gull-point",
    name: "Gull Point",
    subtitle: "East crags",
    order: 3,
    requirements: [
      { kind: "zoneUnlocked", zoneId: "mossback-rise", required: 1 },
      { kind: "earnedRewards", required: 5 },
      { kind: "placedRewards", required: 3 },
    ],
    trailhead: islandTrailheads["gull-point"],
    landmark: { u: 21.5, v: 8.5 },
    flavorText: "An old beacon looks out over granite ledges and open water.",
  },
];

export const ISLAND_OUTLINE_KNOTS = [
  // Southwest beach and picnic headland.
  [-7.5, 12],
  [-5, 14.2],
  [-2, 15.6],
  [0.5, 15.2],
  [2.5, 16],
  [5, 16.8],
  [8, 16.9],
  [9.4, 16.2],
  // Harbor cove.
  [10, 15.2],
  [11.4, 14.95],
  [13, 15.05],
  // Lighthouse bluff.
  [13.8, 15.9],
  [15.5, 16.5],
  [17.2, 16],
  // East crags.
  [19, 14.8],
  [20.5, 13],
  [22.5, 11.5],
  [24, 9],
  [23, 6.5],
  [24.2, 4],
  [23, 1],
  [21, -1.2],
  // North back coast.
  [18, -3.2],
  [14, -4.4],
  [10, -5.2],
  [6, -4.7],
  [2, -5.4],
  [-1.5, -4.4],
  [-4.5, -2.2],
  // West back coast.
  [-7, 0.5],
  [-8, 4],
  [-7.2, 8],
  [-8.2, 10.5],
] as const;
export const ISLAND_PINNED_KNOT_INDICES = [8, 9, 10] as const;

const pinnedKnots = ISLAND_PINNED_KNOT_INDICES.map(
  (index) => ISLAND_OUTLINE_KNOTS[index],
);
const SAMPLES_PER_KNOT = 16;

export interface IslandCoastPoint extends IslandTilePoint {
  /** Distance in tiles along the closed spline, starting at the first outline knot. */
  readonly along: number;
}

export interface IslandCoastQuery extends IslandCoastPoint {
  readonly distance: number;
}

function catmullRom(a: number, b: number, c: number, d: number, t: number) {
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}

function buildCoast() {
  const knots = ISLAND_OUTLINE_KNOTS;
  const knotAt = (i: number) => knots[(i + knots.length) % knots.length]!;
  const samples: IslandCoastPoint[] = [];
  let along = 0;
  for (let i = 0; i < knots.length; i++) {
    const [a, b, c, d] = [
      knotAt(i - 1),
      knotAt(i),
      knotAt(i + 1),
      knotAt(i + 2),
    ];
    for (let step = 0; step < SAMPLES_PER_KNOT; step++) {
      const t = step / SAMPLES_PER_KNOT;
      const u = catmullRom(a[0], b[0], c[0], d[0], t);
      const v = catmullRom(a[1], b[1], c[1], d[1], t);
      const previous = samples.at(-1);
      if (previous) along += Math.hypot(u - previous.u, v - previous.v);
      samples.push({ u, v, along });
    }
  }
  const first = samples[0]!;
  const last = samples.at(-1)!;
  const length = last.along + Math.hypot(first.u - last.u, first.v - last.v);
  const spans = knots.map((_, i) => {
    const start = i * SAMPLES_PER_KNOT;
    const end = start + SAMPLES_PER_KNOT;
    const points = [...samples.slice(start, end), samples[end] ?? first];
    return {
      segments: points.slice(0, -1).map((a, index) => {
        const b = points[index + 1]!;
        const du = b.u - a.u;
        const dv = b.v - a.v;
        const length = Math.hypot(du, dv);
        return {
          a,
          b,
          du,
          dv,
          length,
          inverseSquaredLength: 1 / (du * du + dv * dv),
        };
      }),
      minU: Math.min(...points.map(({ u }) => u)),
      maxU: Math.max(...points.map(({ u }) => u)),
      minV: Math.min(...points.map(({ v }) => v)),
      maxV: Math.max(...points.map(({ v }) => v)),
    };
  });
  return { samples, length, spans };
}

const coast = buildCoast();
export const islandCoastLength = coast.length;

/** The unjittered closed shoreline, with the first point omitted from the end. */
export function islandOutlineSamples(): readonly IslandCoastPoint[] {
  return coast.samples;
}

function sampleCoast(u: number, v: number) {
  let inside = false;
  let distanceSquared = Infinity;
  let nearestU = 0;
  let nearestV = 0;
  let along = 0;
  for (const { segments, minU, maxU, minV, maxV } of coast.spans) {
    const offsetU = Math.max(minU - u, u - maxU, 0);
    const offsetV = Math.max(minV - v, v - maxV, 0);
    const mayBeNearest =
      offsetU * offsetU + offsetV * offsetV <= distanceSquared;
    const mayCrossRay = v >= minV && v < maxV && u < maxU;
    if (!mayBeNearest && !mayCrossRay) continue;
    for (const { a, b, du, dv, length, inverseSquaredLength } of segments) {
      if (mayCrossRay && a.v > v !== b.v > v && u < a.u + ((v - a.v) * du) / dv)
        inside = !inside;
      if (!mayBeNearest) continue;
      const t = Math.max(
        0,
        Math.min(1, ((u - a.u) * du + (v - a.v) * dv) * inverseSquaredLength),
      );
      const candidateU = a.u + t * du;
      const candidateV = a.v + t * dv;
      const squared = (u - candidateU) ** 2 + (v - candidateV) ** 2;
      if (squared >= distanceSquared) continue;
      distanceSquared = squared;
      nearestU = candidateU;
      nearestV = candidateV;
      along = a.along + t * length;
    }
  }
  const distance = Math.sqrt(distanceSquared);
  return {
    u: nearestU,
    v: nearestV,
    along: along % coast.length,
    distance,
    signedDistance: inside || distance === 0 ? distance : -distance,
  };
}

/** Nearest point and arc length on the spline underlying the noisy shoreline. */
export function islandNearestCoast(u: number, v: number): IslandCoastQuery {
  const { u: coastU, v: coastV, along, distance } = sampleCoast(u, v);
  return { u: coastU, v: coastV, along, distance };
}

function hash(x: number, y: number, seed: number) {
  let h =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(seed, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const smoothStep = (t: number) => smooth(Math.max(0, Math.min(1, t)));

function noise(u: number, v: number, scale: number, seed: number) {
  const gx = u / scale;
  const gy = v / scale;
  const x = Math.floor(gx);
  const y = Math.floor(gy);
  const sx = smooth(gx - x);
  const sy = smooth(gy - y);
  const a = hash(x, y, seed);
  const b = hash(x + 1, y, seed);
  const c = hash(x, y + 1, seed);
  const d = hash(x + 1, y + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function jitterCoastDistance(u: number, v: number, signedDistance: number) {
  const harborDistance = Math.min(
    ...pinnedKnots.map(([x, y]) => Math.hypot(u - x, v - y)),
  );
  if (harborDistance <= 1.2) return signedDistance;

  const jitter =
    0.55 * (noise(u, v, 3, 31) - 0.5) +
    0.22 * (noise(u, v, 1, 32) - 0.5) +
    0.08 * (noise(u, v, 0.3, 33) - 0.5);
  return (
    signedDistance + smooth(Math.min(1, (harborDistance - 1.2) / 1.2)) * jitter
  );
}

/** Distance in tiles. Positive is land, zero is coastline, and negative is sea. */
export function islandSignedDistance(u: number, v: number): number {
  return jitterCoastDistance(u, v, sampleCoast(u, v).signedDistance);
}

const westZoneSeamAt = (u: number) => 1.5 + 0.75 * (2 * noise(u, 0, 3, 41) - 1);

function landZoneAt(u: number, v: number): IslandZone {
  if (u < 0) return v < westZoneSeamAt(u) ? "mossback-rise" : "driftwood-cove";
  if (u >= CORE_COLS) {
    const seam = -1 + 0.75 * (2 * noise(u, 0, 3, 42) - 1);
    return v < seam ? "mossback-rise" : "gull-point";
  }
  return v < 0 ? "mossback-rise" : "core";
}

export function islandZoneAt(u: number, v: number): IslandZone | null {
  return islandSignedDistance(u, v) > 0 ? landZoneAt(u, v) : null;
}

const stairMinU = Math.floor(islandTrailheads["mossback-rise"].u);
const stairMaxU = stairMinU + 1;
const riserNoiseScale = 4;
const riserNoiseRange = 0.44;
const riserNoiseGrade = (1.5 * riserNoiseRange) / riserNoiseScale;
const riserBuffer = Math.hypot(1, riserNoiseGrade);
// The lower curve swings north of the west landing to open the base terrace.
const westShelfBend = 0.8;
const westShelfBendWidth = 1.25;
const westShelfBuffer = Math.hypot(
  1,
  riserNoiseGrade + (1.5 * westShelfBend) / westShelfBendWidth,
);

function terraceRiserAt(u: number, baseV: number, seed: number) {
  // Keep the curves level across the stairs and the cells beside them.
  const curveU =
    Math.min(u - (stairMinU - 1), 0) + Math.max(u - (stairMaxU + 1), 0);
  return (
    baseV + riserNoiseRange * (noise(curveU, 0, riserNoiseScale, seed) - 0.5)
  );
}

export interface IslandTerraceStair {
  readonly minU: number;
  readonly maxU: number;
  readonly lowerHeight: number;
  readonly upperHeight: number;
  /** The tile-space v coordinate of the riser at u. */
  readonly riserAt: (u: number) => number;
}

const terraceRisers = [
  {
    stair: {
      minU: stairMinU,
      maxU: stairMaxU,
      lowerHeight: 0,
      upperHeight: 8,
      riserAt: (u: number) =>
        terraceRiserAt(u, -1.25, 43) -
        westShelfBend * smoothStep((stairMinU - u) / westShelfBendWidth),
    },
    bufferAt: (u: number) =>
      u > stairMinU - westShelfBendWidth - 1 && u < stairMinU + 1
        ? westShelfBuffer
        : riserBuffer,
    westFade: [-3.1, -1.25],
    eastFade: [17, 20.25],
  },
  {
    stair: {
      minU: stairMinU,
      maxU: stairMaxU,
      lowerHeight: 8,
      upperHeight: 16,
      riserAt: (u: number) => terraceRiserAt(u, -3.25, 44),
    },
    bufferAt: () => riserBuffer,
    westFade: [-2, 0.5],
    eastFade: [12.75, 16],
  },
] as const;

/** Both stair crossings, bottom to top. Each face spans minU (inclusive) to maxU (exclusive). */
export const ISLAND_TERRACE_STAIRS: readonly IslandTerraceStair[] =
  terraceRisers.map(({ stair }) => stair);

function terraceReliefAt(
  u: number,
  {
    westFade: [westStart, westEnd],
    eastFade: [eastStart, eastEnd],
  }: (typeof terraceRisers)[number],
) {
  // Feather the ends before the steps reach the outer shore.
  return (
    smoothStep((u - westStart) / (westEnd - westStart)) *
    smoothStep((eastEnd - u) / (eastEnd - eastStart))
  );
}

function beachDipAt(u: number, v: number, coastDistance: number) {
  if (u >= 0 || coastDistance >= 1.65) return 0;
  const fromNorthSeam = v - westZoneSeamAt(u);
  const seamFade = 2.5;
  const north = smoothStep(0.4 + fromNorthSeam / seamFade);
  const south = smoothStep(-u / seamFade);
  // Keep the NW beach shallower inland where it meets the shared lawn.
  const beachDepth = 1.1 + 0.55 * smoothStep((fromNorthSeam - 0.25) / 0.75);
  // Elevation follows the underlying spline so the small shoreline jitter
  // stays in the waterline instead of turning into bumps in the sand.
  return 12 * north * south * (1 - smoothStep(coastDistance / beachDepth));
}

/** Ground elevation in art pixels. */
export function islandHeightAt(u: number, v: number): number {
  const coastDistance = sampleCoast(u, v).signedDistance;
  const distance = jitterCoastDistance(u, v, coastDistance);
  if (distance <= 0) return -14;
  let height = 0 - beachDipAt(u, v, coastDistance);
  if (landZoneAt(u, v) !== "mossback-rise") return height;
  for (const riser of terraceRisers) {
    const { stair } = riser;
    if (v < stair.riserAt(u))
      height +=
        (stair.upperHeight - stair.lowerHeight) * terraceReliefAt(u, riser);
  }
  return height;
}

function inCells(u: number, v: number, cells: readonly IslandCell[]) {
  const col = Math.floor(u);
  const row = Math.floor(v);
  return cells.some((cell) => cell.col === col && cell.row === row);
}

// The existing picnic path and the lighthouse approach cross the old south woods.
const southCoastPaths = [
  { col: 8, row: 14 },
  { col: 15, row: 14 },
];

function expansionGroundAt(
  u: number,
  v: number,
  zone: ExpansionZoneId,
  distance: number,
  coastDistance: number,
) {
  const { landmark, trailhead } = EXPANSION_ZONES.find(
    ({ id }) => id === zone,
  )!;
  if (Math.hypot(u - landmark.u, v - landmark.v) < 0.8) return Ground.Shore;
  if (inCells(u, v, trailhead.gateCells)) return Ground.Path;
  const beach = beachDipAt(u, v, coastDistance) > 0;
  if (zone === "driftwood-cove")
    return distance < 1.2 || beach ? Ground.Shore : Ground.Lawn;
  if (zone === "gull-point") return distance >= 1 ? Ground.Lawn : Ground.Shore;
  if (distance < 0.7 || beach) return Ground.Shore;
  for (const riser of terraceRisers) {
    const {
      stair,
      westFade: [westStart],
      eastFade: [, eastEnd],
    } = riser;
    if (u <= westStart - 1 || u >= eastEnd + 1) continue;
    const fromRiser = v - stair.riserAt(u);
    if (fromRiser < 0 && terraceReliefAt(u, riser) < 1) return Ground.Riser;
    // Account for the grade to leave a full tile normal to the curve.
    if (fromRiser >= 0 && fromRiser < riser.bufferAt(u)) {
      const onStairs = u >= stair.minU && u < stair.maxU;
      const onWestLanding =
        stair.lowerHeight === 0 &&
        u >= stair.minU - 1 &&
        u < stair.minU &&
        v >= -0.75;
      return onStairs || onWestLanding ? Ground.Path : Ground.Riser;
    }
  }
  return Ground.Lawn;
}

export function islandGroundAt(
  x: number,
  y: number,
  picnic: PicnicLayout = "group",
): GroundKind {
  const u = x / ISLAND_CELL_SIZE;
  const v = y / ISLAND_CELL_SIZE;
  const zone = landZoneAt(u, v);
  if (zone !== "core") {
    const coastDistance = sampleCoast(u, v).signedDistance;
    const distance = jitterCoastDistance(u, v, coastDistance);
    return distance > 0
      ? expansionGroundAt(u, v, zone, distance, coastDistance)
      : Ground.Water;
  }
  // The meadow above its last row is inland even after shoreline jitter.
  if (v >= CORE_ROWS - 1) {
    const distance = islandSignedDistance(u, v);
    if (distance <= 0) return Ground.Water;
    if (v >= CORE_ROWS) {
      if (distance < 0.85) return Ground.Shore;
      return distance >= 1.4 ? Ground.Lawn : Ground.Path;
    }
  }

  // This legacy grid anchor sits on the woodland fringe with its full support on lawn.
  if (Math.floor(x) === 216 && Math.floor(y) === 224) return Ground.Lawn;
  const ground = groundAt(x, y, picnic);
  if (
    ground === Ground.Woods &&
    (inCells(u, v, southCoastPaths) ||
      EXPANSION_ZONES.some(({ trailhead }) =>
        inCells(u, v, trailhead.gateCells),
      ))
  )
    return Ground.Path;
  return ground;
}

export type IslandCellKind =
  "grass" | "forest" | "path" | "water" | "sand" | "dock" | "blanket" | "void";

export function islandCellKind(col: number, row: number): IslandCellKind {
  const x = col * ISLAND_CELL_SIZE;
  const y = row * ISLAND_CELL_SIZE;
  const u = col + 0.5;
  const v = row + 0.5;
  if (islandZoneAt(u, v) === null) return "void";
  if (u < 0 || u >= CORE_COLS || v < 0 || v >= CORE_ROWS) {
    const ground = islandGroundAt(
      x + ISLAND_CELL_SIZE / 2,
      y + ISLAND_CELL_SIZE / 2,
    );
    return ground === Ground.Path
      ? "path"
      : ground === Ground.Lawn
        ? "grass"
        : "sand";
  }

  // Preserve the meadow's pixel census for partial pond, dock and picnic cells.
  const counts = Array<number>(Ground.Riser + 1).fill(0);
  for (let dy = 0; dy < ISLAND_CELL_SIZE; dy++)
    for (let dx = 0; dx < ISLAND_CELL_SIZE; dx++) {
      const kind = islandGroundAt(x + dx, y + dy);
      counts[kind] = counts[kind]! + 1;
    }
  const share = (kind: GroundKind) => counts[kind]! / ISLAND_CELL_SIZE ** 2;
  if (share(Ground.Water) >= 0.5) return "water";
  if (share(Ground.Dock) >= 0.2) return "dock";
  if (share(Ground.Blanket) >= 0.35) return "blanket";
  if (share(Ground.Woods) >= 0.5) return "forest";
  if (share(Ground.Path) >= 0.22) return "path";
  if (share(Ground.Water) + share(Ground.Shore) >= 0.3) return "sand";
  return "grass";
}

export interface IslandLayout {
  readonly id: string;
  readonly expansions: readonly ExpansionZone[];
  readonly trailheads: Readonly<Record<ExpansionZoneId, IslandTrailhead>>;
  readonly coastLength: number;
  readonly outlineSamples: typeof islandOutlineSamples;
  readonly nearestCoast: typeof islandNearestCoast;
  readonly signedDistance: typeof islandSignedDistance;
  readonly zoneAt: typeof islandZoneAt;
  readonly heightAt: typeof islandHeightAt;
  readonly groundAt: typeof islandGroundAt;
  readonly cellKind: typeof islandCellKind;
}

export const ISLAND_LAYOUTS = {
  [MEADOW_LAYOUT_ID]: {
    id: MEADOW_LAYOUT_ID,
    expansions: EXPANSION_ZONES,
    trailheads: islandTrailheads,
    coastLength: islandCoastLength,
    outlineSamples: islandOutlineSamples,
    nearestCoast: islandNearestCoast,
    signedDistance: islandSignedDistance,
    zoneAt: islandZoneAt,
    heightAt: islandHeightAt,
    groundAt: islandGroundAt,
    cellKind: islandCellKind,
  },
} as const satisfies Record<string, IslandLayout>;

export type IslandLayoutId = keyof typeof ISLAND_LAYOUTS;

export function getIslandLayout(id: IslandLayoutId) {
  return ISLAND_LAYOUTS[id];
}
