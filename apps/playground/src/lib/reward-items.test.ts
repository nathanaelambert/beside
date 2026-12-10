import { test } from "node:test";
import assert from "node:assert/strict";
import { createSeed } from "./seed.ts";
import { parseDatabase } from "./validation.ts";
import { itemTraits, rewardItems } from "@beside/rewards";
import { categoryGuides } from "@beside/rewards/guidance";

test("the seeded catalog has unique, valid 32 × 32 sprites with a guide for every category", () => {
  const db = parseDatabase(createSeed());
  assert.deepEqual(
    db.rewardItems.map((item) => item.id),
    rewardItems.map((item) => item.id),
  );
  assert.ok(db.rewardItems.length >= 17);
  assert.equal(
    new Set(db.rewardItems.map((item) => item.id)).size,
    db.rewardItems.length,
  );
  assert.equal(
    new Set(db.rewardItems.map((item) => JSON.stringify(item.artifact.pixels)))
      .size,
    db.rewardItems.length,
  );
  for (const item of db.rewardItems) {
    assert.ok(Object.hasOwn(categoryGuides, item.category), item.category);
    assert.ok(Object.hasOwn(itemTraits, item.id), item.id);
    assert.equal(item.artifact.pixels.length, 32, item.id);
    assert.ok(
      item.artifact.pixels.every((row) => row.length === 32),
      item.id,
    );
    assert.ok(item.artifact.pixels.join("").includes("."), item.id);
    for (const color of Object.values(item.artifact.palette))
      assert.match(color, /^#[0-9a-f]{6}$/i, item.id);
    for (const key of new Set(
      item.artifact.pixels.join("").replaceAll(".", ""),
    ))
      assert.ok(
        Object.hasOwn(item.artifact.palette, key),
        `${item.id}: ${key}`,
      );
  }
});

test("legacy experiments acquire the catalog without losing records, then round-trip unchanged", () => {
  const db = createSeed();
  const { rewardItems: omitted, ...legacy } = db;
  const migrated = parseDatabase(legacy);
  assert.equal(migrated.rewardItems.length, omitted.length);
  for (const [key, value] of Object.entries(legacy))
    assert.deepEqual(migrated[key as keyof typeof legacy], value);
  assert.deepEqual(
    parseDatabase(JSON.parse(JSON.stringify(migrated))),
    migrated,
  );
  assert.equal(Object.hasOwn(legacy, "rewardItems"), false);
  migrated.rewardItems[0]!.name = "A renamed oak";
  migrated.rewardItems[0]!.category = "Keepsakes";
  assert.deepEqual(parseDatabase(migrated), migrated);
  const empty = {
    ...migrated,
    rewardItems: [],
    rewards: [],
    milestones: migrated.milestones.map((m) => ({ ...m, rewardId: null })),
  };
  assert.deepEqual(parseDatabase(empty), empty);
  assert.notEqual(createSeed().rewardItems[0]!.name, "A renamed oak");
});

test("import rejects duplicate reward IDs, malformed grids, missing colors, and markup", () => {
  const invalid = [
    (db: ReturnType<typeof createSeed>) =>
      db.rewardItems.push(structuredClone(db.rewardItems[0]!)),
    (db: ReturnType<typeof createSeed>) => {
      db.rewardItems[0]!.artifact.pixels[0] = ".";
    },
    (db: ReturnType<typeof createSeed>) => {
      db.rewardItems[0]!.artifact.palette = {};
    },
    (db: ReturnType<typeof createSeed>) => {
      db.rewardItems[0]!.artifact.palette.a = '"/><script>alert(1)</script>';
    },
    (db: ReturnType<typeof createSeed>) => {
      db.rewardItems[0]!.artifact.pixels = ["a".repeat(65)];
    },
    (db: ReturnType<typeof createSeed>) => {
      db.rewardItems[0]!.artifact.pixels = ["...."];
    },
    (db: ReturnType<typeof createSeed>) => {
      db.rewardItems[0]!.name = " ";
    },
  ];
  for (const mutate of invalid) {
    const db = createSeed();
    mutate(db);
    assert.throws(() => parseDatabase(db));
  }
});
