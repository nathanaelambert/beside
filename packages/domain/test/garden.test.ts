import assert from "node:assert/strict";
import { it } from "node:test";
import {
  checkMeadowPlacement,
  initialMeadowItems,
  meadowGridSize,
  meadowPlacements,
  overlapsMeadowItem,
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
      if (initialMeadowItems.some((item) => overlapsMeadowItem(item, { x, y })))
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
