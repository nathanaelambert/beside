import assert from "node:assert/strict";
import { it } from "node:test";
import {
  checkMeadowPlacement,
  initialMeadowItems,
  meadowGridSize,
  meadowPlacements,
  meadowRole,
  meadowSpacing,
  overlapsMeadowItem,
  spacingFor,
  starterOakPlacements,
} from "../src/garden.ts";
import { placeRewardSchema, plantStarterOakSchema } from "../src/api.ts";
import { EXPANSION_ZONE_IDS, islandZoneAt } from "../src/island-layout.ts";
import {
  Ground,
  GROUP_BLANKET,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  groundAt,
} from "../src/meadow-terrain.ts";

it("preserves every previously legal core placement, including the legacy fringe anchor", () => {
  const original = [];
  for (let y = 0; y < WORLD_HEIGHT; y += meadowGridSize) {
    for (let x = 0; x < WORLD_WIDTH; x += meadowGridSize) {
      if (
        x >= GROUP_BLANKET.x0 - 12 &&
        x <= GROUP_BLANKET.x1 + 12 &&
        y >= GROUP_BLANKET.y0 - 4
      )
        continue;
      // The original scenery keeps its legacy footprint (no landmark spacing).
      if (
        initialMeadowItems.some((item) =>
          overlapsMeadowItem({ x: item.x, y: item.y }, { x, y }),
        )
      )
        continue;
      let lawn = true;
      for (let dx = -8; dx <= 8; dx++)
        for (let dy = -7; dy <= -3; dy++)
          lawn &&= groundAt(x + dx, y + dy, "group") === Ground.Lawn;
      if (lawn) original.push({ x, y });
    }
  }
  assert.equal(original.length, 243);
  for (const point of original)
    assert.equal(checkMeadowPlacement(point), null, JSON.stringify(point));
  assert.equal(checkMeadowPlacement({ x: 216, y: 224 }), null);
  // Former native tree spots are now open lawn for user-placed rewards.
  assert.equal(checkMeadowPlacement({ x: 64, y: 88 }), null);
  assert.equal(checkMeadowPlacement({ x: 96, y: 136 }), "occupied");
  assert.equal(checkMeadowPlacement({ x: 144, y: 104 }), "occupied");
  assert.equal(
    checkMeadowPlacement({ x: 104, y: 104 }, [{ x: 112, y: 104 }]),
    "occupied",
  );
});

it("checks the signed grid, land and the unlocks for the entire placement footprint", () => {
  const west = { x: -72, y: 120 };
  assert.equal(checkMeadowPlacement(west), "locked-zone");
  assert.equal(checkMeadowPlacement(west, [], ["driftwood-cove"]), null);
  assert.equal(checkMeadowPlacement({ x: -71, y: 120 }), "off-grid");
  assert.equal(
    checkMeadowPlacement({ x: -160, y: -112 }, [], EXPANSION_ZONE_IDS),
    "terrain",
  );
  assert.equal(checkMeadowPlacement({ x: 416, y: 0 }), "off-grid");
  assert.equal(checkMeadowPlacement({ x: 0, y: 304 }), "off-grid");
  assert.equal(checkMeadowPlacement({ x: 352, y: 136 }), "terrain"); // Beacon.
  const seam = { x: -88, y: 24 };
  assert.equal(islandZoneAt(seam.x / 16, seam.y / 16), "driftwood-cove");
  assert.equal(
    checkMeadowPlacement(seam, [], ["driftwood-cove"]),
    "locked-zone",
  );
  assert.equal(
    checkMeadowPlacement(seam, [], ["driftwood-cove", "mossback-rise"]),
    null,
  );

  function* unlocked() {
    yield "driftwood-cove" as const;
  }
  const placementZones = meadowPlacements([], unlocked()).map(({ x, y }) =>
    islandZoneAt(x / 16, y / 16),
  );
  assert.deepEqual(
    new Set(placementZones),
    new Set(["core", "driftwood-cove"]),
  );
  assert.ok(
    starterOakPlacements().every(
      ({ x, y }) => islandZoneAt(x / 16, y / 16) === "core",
    ),
  );
});

it("accepts signed in-bounds grid positions at the API boundary", () => {
  for (const schema of [plantStarterOakSchema, placeRewardSchema]) {
    assert.ok(schema.safeParse({ x: -160, y: -112 }).success);
    assert.ok(schema.safeParse({ x: 408, y: 296 }).success);
    for (const [x, y] of [
      [-168, 0],
      [0, -120],
      [416, 0],
      [0, 304],
      [-7, 8],
      [8, -7],
    ])
      assert.equal(schema.safeParse({ x, y }).success, false);
  }
});

it("gives landmarks a larger spacing box and applies the larger of the two boxes", () => {
  assert.deepEqual(meadowSpacing.default, { x: 22, y: 18 });
  assert.deepEqual(meadowSpacing.landmark, { x: 40, y: 30 });
  assert.equal(meadowRole({ itemId: "cozy-cottage" }), "landmark");
  assert.equal(meadowRole({ itemId: "owl-statue" }), "landmark");
  assert.equal(meadowRole({ itemId: "sunflower" }), "collection");
  assert.equal(meadowRole({ itemId: "reading-bench" }), "marker");
  assert.equal(meadowRole({}), undefined);
  assert.equal(meadowRole({ itemId: "custom-keepsake" }), undefined);
  assert.equal(
    meadowRole({ itemId: "sunflower", role: "landmark" }),
    "landmark",
  );
  assert.deepEqual(spacingFor({ itemId: "unknown" }), meadowSpacing.default);

  const flower = { x: 0, y: 0, itemId: "sunflower" };
  const bench = { x: 0, y: 0, itemId: "reading-bench" };
  const cottage = { x: 0, y: 0, itemId: "cozy-cottage" };
  // Regular items: 22 × 18 between centers, exclusive.
  assert.equal(
    overlapsMeadowItem(flower, { x: 16, y: 0, itemId: "lavender" }),
    true,
  );
  assert.equal(
    overlapsMeadowItem(flower, { x: 24, y: 0, itemId: "lavender" }),
    false,
  );
  assert.equal(overlapsMeadowItem(bench, { x: 0, y: 16 }), true);
  assert.equal(overlapsMeadowItem(bench, { x: 0, y: 24 }), false);
  // A landmark on either side widens the check to 40 × 30, in both argument orders.
  for (const [x, y, overlaps] of [
    [24, 0, true],
    [32, 0, true],
    [40, 0, false],
    [0, 24, true],
    [0, 32, false],
    [32, 24, true],
    [40, 24, false],
  ] as const) {
    const other = { x, y, itemId: "sunflower" };
    assert.equal(overlapsMeadowItem(cottage, other), overlaps, `${x},${y}`);
    assert.equal(overlapsMeadowItem(other, cottage), overlaps, `${x},${y}`);
    // Points without an item id keep the legacy footprint unless the other is a landmark.
    assert.equal(
      overlapsMeadowItem({ x: 0, y: 0 }, { x, y }),
      x < 22 && y < 18,
    );
  }
  assert.equal(
    overlapsMeadowItem(cottage, { x: 32, y: 0, itemId: "star-statue" }),
    true,
  );
});

it("checks placements with role-aware spacing, keeping legacy checks unchanged", () => {
  const open = { x: 216, y: 224 };
  assert.equal(checkMeadowPlacement(open), null);
  const neighbor = { x: open.x - 32, y: open.y, itemId: "pink-tulip" };
  // A tulip 32 px away is clear for another flower, but too close for a statue.
  assert.equal(
    checkMeadowPlacement({ ...open, itemId: "sunflower" }, [neighbor]),
    null,
  );
  assert.equal(
    checkMeadowPlacement({ ...open, itemId: "owl-statue" }, [neighbor]),
    "occupied",
  );
  // A saved landmark keeps regular items further away, even if the candidate has no id.
  const statue = { ...neighbor, itemId: "star-statue" };
  assert.equal(checkMeadowPlacement(open, [statue]), "occupied");
  assert.equal(
    checkMeadowPlacement(open, [{ x: statue.x, y: statue.y }]),
    null,
  );
  // Guides offer fewer, roomier spots for landmarks.
  const occupied = [{ x: 104, y: 104, itemId: "oak-tree" }];
  const regular = meadowPlacements(occupied);
  const landmark = meadowPlacements(occupied, [], "cozy-cottage");
  assert.ok(landmark.length < regular.length);
  const offered = new Set(regular.map(({ x, y }) => `${x},${y}`));
  assert.ok(landmark.every(({ x, y }) => offered.has(`${x},${y}`)));
});
