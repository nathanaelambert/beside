import { rewardItems } from "@beside/rewards"

import { islandArt } from "./catalogArt"
import { flowerFamilyArt } from "./flowerFamilyArt"
import { foliageBands } from "./foliageWind"
import { mapFrame } from "./projection"
import { buildHomeScene, itemDrawable, opaqueAt, type Drawable } from "./scene"
import { tileMapFromRows } from "./tilemap"
import { treeArtStages, type TreeArtStage } from "./worldDetailArt"
import { AVATAR_HEIGHT } from "../pixel-world/avatars"

const lawn = tileMapFromRows(Array<string>(9).fill("ggggggggg"))
const detailedLawn = { ...lawn, art: "detailed" as const }
const lawnFrame = mapFrame(lawn.cols, lawn.rows)

/** A first planting on Home Base, at the given stage of its build window. */
function planted(id: string, stage: TreeArtStage) {
  const d = buildHomeScene({
    avatars: [],
    items: [
      { key: "planted", itemId: id, x: 104, y: 104, buildDeadline: 2000, growthYoungAt: 1000 },
    ],
  }).drawables.find((d) => d.key === "planted")!
  return stage === "mature" ? d : d.growth![stage]
}

// The hand-painted flower family; pipeline flowers are covered in catalogArt.test.ts.
const allFlowerIds = rewardItems
  .filter((item) => item.category === "Flowers")
  .map((item) => item.id)
const flowerIds = allFlowerIds.filter((id) => flowerFamilyArt(id))
const placement = ({ x, y, width, height, baseX, baseY, depth, shadow, hit }: Drawable) => ({
  x,
  y,
  width,
  height,
  baseX,
  baseY,
  depth,
  shadow,
  hit,
})

it.each(flowerIds)("%s uses the same rooted flower art for every stage on Home Base", (id) => {
  const original = itemDrawable(lawnFrame, lawn, "sample", id, 4.15, 7.5)!
  expect(original.artAsset).toBeUndefined()
  expect(original.artRows).toBeUndefined()
  expect(original.foliage).toBeUndefined()

  const tops = treeArtStages.map((stage) => {
    const frame = flowerFamilyArt(id, stage)!
    expect(frame.rows).toHaveLength(32)
    expect(frame.rows.slice(30)).toEqual([0, 0])
    const specimen = itemDrawable(lawnFrame, detailedLawn, "sample", id, 4.15, 7.5, {
      growthStage: stage,
    })!
    expect(placement(specimen)).toEqual(placement(original))
    expect(opaqueAt(specimen, specimen.baseX, specimen.y + 29)).toBe(true)
    expect(opaqueAt(specimen, specimen.baseX, specimen.y + 30)).toBe(false)

    for (const d of [specimen, planted(id, stage)]) {
      expect(d.artRows).toBe(frame.rows)
      expect(d.artAsset).toBe(frame.asset)
      expect(d.foliage).toBe("flower")
      expect(d.top).toBe(d.y + frame.rows.findIndex(Boolean))
      const { canopy, root, tipTravel } = foliageBands(d, "flower")
      expect(canopy).toBeGreaterThan(d.top)
      expect(root).toBeLessThanOrEqual(d.y + 29)
      expect(tipTravel).toBe(1)
    }
    return specimen.top
  })
  expect(tops[0]).toBeGreaterThan(tops[1]!)
  expect(tops[1]).toBeGreaterThan(tops[2]!)
  expect(flowerFamilyArt(id)).toBe(flowerFamilyArt(id, "mature"))
})

it("keeps the tulip compact and the lavender taller without exceeding the avatar scale", () => {
  const heights = (id: string) =>
    treeArtStages.map((stage) => {
      const rows = flowerFamilyArt(id, stage)!.rows
      return rows.length - 2 - rows.findIndex(Boolean)
    })

  expect(heights("pink-tulip")).toEqual([7, 12, 15])
  expect(heights("lavender")).toEqual([8, 13, 18])
  expect(heights("sunflower")).toEqual([8, 13, 17])
  expect(Math.max(...flowerIds.flatMap(heights))).toBeLessThan(AVATAR_HEIGHT)
  // Every flower, pipeline ones included, stays below an avatar at every stage.
  for (const id of allFlowerIds)
    for (const stage of treeArtStages) {
      const { rows } = islandArt(id, { stage })!
      expect(rows.length - 2 - rows.findIndex(Boolean)).toBeLessThan(AVATAR_HEIGHT)
    }
})

it("leaves the tree and prop art paths alone, and keeps the flower placement ghost still", () => {
  expect(flowerFamilyArt("oak-tree")).toBeUndefined()
  expect(flowerFamilyArt("stone-lantern")).toBeUndefined()
  const ghost = itemDrawable(lawnFrame, detailedLawn, "ghost", "sunflower", 4.15, 7.5, {
    opacity: 0.72,
  })!
  expect(ghost.foliage).toBeUndefined()
  expect(ghost.artRows).toBe(flowerFamilyArt("sunflower")?.rows)
})
