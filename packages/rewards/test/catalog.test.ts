import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { artRamps } from "../src/art-ramps.ts";
import { itemTraits, rewardItems, traitsOf } from "../src/catalog.ts";
import { generatedPixelArt } from "../src/catalog/art.generated.ts";
import {
  categoriesFor,
  categoryGuides,
  guideFor,
  rewardRoles,
} from "../src/guidance.ts";

const hex = /^#[0-9a-f]{6}$/;

it("keeps the original seventeen items first, in their saved order", () => {
  assert.deepEqual(
    rewardItems.slice(0, 17).map((item) => item.id),
    [
      "oak-tree",
      "pine-tree",
      "sunflower",
      "pink-tulip",
      "owl-statue",
      "star-statue",
      "rose-pennant",
      "blue-banner",
      "cherry-tree",
      "lavender",
      "reading-bench",
      "stone-lantern",
      "cozy-cottage",
      "woodland-cottage",
      "plum-cottage",
      "moss-cottage",
      "clubhouse-cottage",
    ],
  );
});

it("has unique ids and sprites, and every sprite is a valid 32 × 32 grid on the base row", () => {
  assert.equal(
    new Set(rewardItems.map((item) => item.id)).size,
    rewardItems.length,
  );
  assert.equal(
    new Set(rewardItems.map((item) => JSON.stringify(item.artifact.pixels)))
      .size,
    rewardItems.length,
  );
  for (const { id, category, artifact } of rewardItems) {
    assert.equal(artifact.format, "pixel-art", id);
    assert.equal(artifact.pixels.length, 32, id);
    const keys = new Set(Object.keys(artifact.palette));
    // Pipeline sprites are quantized to 16 colors; hand-drawn originals stay small too.
    const limit = Object.hasOwn(generatedPixelArt, id) ? 16 : 20;
    assert.ok(keys.size <= limit, `${id} uses ${keys.size} colors`);
    for (const color of Object.values(artifact.palette))
      assert.match(color, hex, id);
    for (const row of artifact.pixels) {
      assert.equal(row.length, 32, id);
      for (const key of row)
        assert.ok(key === "." || keys.has(key), `${id}: ${key}`);
    }
    // Row 29 is the shared base; the original cottages stand one row higher.
    const base = artifact.pixels.findLastIndex((row) => /[^.]/.test(row));
    assert.ok(
      base === 29 || (base === 28 && category === "Buildings"),
      `${id} stands on row ${base}`,
    );
  }
});

it("ships 130 items across all eleven categories", () => {
  assert.equal(rewardItems.length, 130);
  const counts: Record<string, number> = {};
  for (const { category } of rewardItems)
    counts[category] = (counts[category] ?? 0) + 1;
  assert.deepEqual(counts, {
    Trees: 14,
    Flowers: 14,
    Wilds: 12,
    Paths: 8,
    Flagpoles: 8,
    Furniture: 10,
    Homestead: 14,
    Studio: 11,
    Outdoors: 10,
    Statues: 14,
    Buildings: 15,
  });
  assert.deepEqual(
    Object.keys(counts).sort(),
    Object.keys(categoryGuides).sort(),
  );
});

it("gives every category a guide and every role at least one category", () => {
  for (const { id, category } of rewardItems)
    assert.ok(Object.hasOwn(categoryGuides, category), `${id}: ${category}`);
  assert.equal(Object.keys(categoryGuides).length, 11);
  for (const role of rewardRoles)
    assert.ok(categoriesFor(role).length > 0, role);
  assert.deepEqual(categoriesFor("landmark"), ["Statues", "Buildings"]);
  assert.equal(guideFor("Unknown").role, "marker");
  assert.equal(guideFor("constructor").role, "marker");
});

it("describes rendering traits for exactly the catalog items", () => {
  assert.deepEqual(
    Object.keys(itemTraits).sort(),
    rewardItems.map((item) => item.id).sort(),
  );
  // Wilds mix growing plants (some swaying) with stones that arrive whole.
  const stones = new Set(["mossy-boulder", "river-pebbles"]);
  for (const { id, category } of rewardItems) {
    const traits = itemTraits[id]!;
    assert.ok(traits.size.width >= 32 && traits.size.height >= 32, id);
    assert.equal(
      traits.growth,
      category === "Trees" ||
        category === "Flowers" ||
        (category === "Wilds" && !stones.has(id)),
      id,
    );
    if (category === "Trees") assert.equal(traits.sway, "tree", id);
    else if (category === "Flowers") assert.equal(traits.sway, "flower", id);
    else if (category === "Wilds") assert.notEqual(traits.sway, "tree", id);
    else assert.equal(traits.sway, "none", id);
    if (stones.has(id)) assert.equal(traits.sway, "none", id);
  }
  assert.equal(itemTraits["cozy-cottage"]!.upgrades, "stages");
  // Landmark buildings are single-stage art in the cottages' frame.
  assert.equal(itemTraits["windmill"]!.upgrades, "accents");
  assert.deepEqual(itemTraits["windmill"]!.size, { width: 64, height: 70 });
  assert.deepEqual(itemTraits["great-cairn"]!.size, { width: 48, height: 48 });
  // Wave 2: larger markers in 40 x 40, landmark statues in 48 x 48, buildings in 64 x 70.
  assert.deepEqual(itemTraits["reading-bench"]!.size, {
    width: 32,
    height: 32,
  });
  assert.deepEqual(itemTraits["porch-swing"]!.size, { width: 40, height: 40 });
  assert.deepEqual(itemTraits["a-frame-tent"]!.size, { width: 40, height: 40 });
  assert.deepEqual(itemTraits["rose-arbor"]!.size, { width: 48, height: 48 });
  assert.equal(itemTraits["garden-shed"]!.upgrades, "accents");
  assert.deepEqual(itemTraits["treehouse"]!.size, { width: 64, height: 70 });
  assert.deepEqual(traitsOf("custom-keepsake").size, { width: 32, height: 32 });
  assert.equal(traitsOf("toString").sway, "none");
});

it("shares one set of material ramps with the PIL builder", () => {
  const json = JSON.parse(
    readFileSync(new URL("../art/ramps.json", import.meta.url), "utf8"),
  ) as { ramps: Record<string, string[]> };
  assert.deepEqual(artRamps, json.ramps);
  for (const tones of Object.values(artRamps))
    for (const tone of tones) assert.match(tone, hex);
});
