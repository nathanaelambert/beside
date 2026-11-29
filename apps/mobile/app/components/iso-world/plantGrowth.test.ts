import { plantArtStage, plantGrowthMidpoint, plantStageLabel } from "./plantGrowth"
import { isoToScreen, meadowToIso } from "./projection"
import { activeDrawable, buildHomeScene, hitTest, type Drawable } from "./scene"

const placedAt = "2026-11-20T00:00:00.000Z"
const start = Date.parse(placedAt)
const buildReadyAt = new Date(start + 10_000).toISOString()

it("grows a first planting through the build window and keeps everything else mature", () => {
  const sunflower = { itemId: "sunflower", placedAt, buildReadyAt, upgradeCount: 0 }
  expect(plantGrowthMidpoint(sunflower, start)).toBe(start + 5_000)
  // Seen later, the same build keeps its planting midpoint.
  expect(plantGrowthMidpoint(sunflower, start + 4_000)).toBe(start + 5_000)
  // Without a planting time, the remaining window is split from the snapshot.
  expect(plantGrowthMidpoint({ ...sunflower, placedAt: undefined }, start + 4_000)).toBe(
    start + 7_000,
  )
  for (const settled of [
    { ...sunflower, buildReadyAt: null },
    { ...sunflower, buildReadyAt: undefined },
    { ...sunflower, buildReadyAt: "not a date" },
    // An upgrade never turns a grown plant back into a sprout.
    { ...sunflower, upgradeCount: 1 },
    { ...sunflower, upgradeCount: 4 },
    { ...sunflower, itemId: "stone-lantern" },
    { ...sunflower, itemId: "cozy-cottage" },
  ])
    expect(plantGrowthMidpoint(settled, start)).toBeUndefined()
  expect(plantGrowthMidpoint(sunflower, start + 10_000)).toBeUndefined()
  expect(plantGrowthMidpoint({ ...sunflower, itemId: "oak-tree" }, start)).toBe(start + 5_000)
})

it("steps sprout, young and mature at the midpoint and the build deadline", () => {
  const growth = { youngAt: 500, buildDeadline: 1000 }
  expect([0, 499, 500, 999, 1000, 5000].map((now) => plantArtStage(growth, now))).toEqual([
    "sprout",
    "sprout",
    "young",
    "young",
    "mature",
    "mature",
  ])
  expect(plantArtStage({ buildDeadline: 1000 }, 0)).toBe("mature")
  expect(plantArtStage({ youngAt: 500 }, 0)).toBe("mature")
  expect(plantStageLabel("young", true)).toBe("Bud")
  expect(plantStageLabel("mature", true)).toBe("In bloom")
  expect(plantStageLabel("young", false)).toBe("Young")
  expect(plantStageLabel("sprout", false)).toBe("Sprout")
})

it("changes only the staged art while retaining Home Base anchors and selections", () => {
  const items = [
    { key: "reward-oak", itemId: "oak-tree", x: 104, y: 104 },
    { key: "reward-flower", itemId: "sunflower", x: 184, y: 104 },
  ]
  const where = ({ baseX, baseY, depth, hit }: Drawable) => ({ baseX, baseY, depth, hit })
  const scene = buildHomeScene({
    avatars: [],
    items: items.map((item) => ({ ...item, buildDeadline: 2000, growthYoungAt: 1000 })),
  })
  for (const item of items) {
    const mature = scene.drawables.find((d) => d.key === item.key)!
    const { sprout, young } = mature.growth!
    const examples = [sprout, young, mature]
    const { u, v } = meadowToIso(item.x, item.y)
    const anchor = isoToScreen(scene.frame, u, v)
    expect(examples.map((d) => [d.baseX, d.baseY])).toEqual(
      examples.map(() => [anchor.x, anchor.y]),
    )
    expect(examples.map(where)).toEqual(examples.map(() => where(mature)))
    expect(examples.map((d) => d.buildDeadline)).toEqual([2000, 2000, 2000])
    expect(sprout.top).toBeGreaterThan(young.top)
    expect(young.top).toBeGreaterThan(mature.top)
    expect(new Set(examples.map((d) => d.source.type === "art" && d.source.art)).size).toBe(3)
  }
  // Legacy placements and upgraded plants have no growth stages.
  const settled = buildHomeScene({
    avatars: [],
    items: [
      { ...items[0]!, buildDeadline: 2000 },
      { ...items[1]!, buildDeadline: 2000, growthYoungAt: 1000, upgradeCount: 1 },
    ],
  })
  for (const item of items)
    expect(settled.drawables.find((d) => d.key === item.key)?.growth).toBeUndefined()
})

it("selects and marks a growing plant where its current stage is drawn", () => {
  const { drawables } = buildHomeScene({
    avatars: [],
    items: [
      {
        key: "reward-oak",
        itemId: "oak-tree",
        x: 104,
        y: 104,
        buildDeadline: 2000,
        growthYoungAt: 1000,
      },
    ],
  })
  const mature = drawables.find((d) => d.key === "reward-oak")!
  const { sprout, young } = mature.growth!
  expect([0, 999, 1000, 1999, 2000].map((now) => activeDrawable(mature, now))).toEqual([
    sprout,
    sprout,
    young,
    young,
    mature,
  ])
  // The marker sits on the sprout, far below the mature crown.
  expect(sprout.top - mature.top).toBeGreaterThan(15)
  const crown = { x: mature.baseX, y: mature.top + 2 }
  const oak = { type: "item", id: "reward-oak", itemId: "oak-tree" }
  // A tap on the empty space where the crown will grow does not select the sprout...
  expect(hitTest(drawables, crown.x, crown.y, 22, 0)).toBeUndefined()
  // ...but it does once the tree is mature, and the sprout itself is always selectable.
  expect(hitTest(drawables, crown.x, crown.y, 22, 2000)).toEqual(oak)
  expect(hitTest(drawables, sprout.baseX, sprout.baseY - 3, 22, 0)).toEqual(oak)
})
