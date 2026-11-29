import { cottageLayers } from "./cottageDepth"
import {
  cottageArtStage,
  cottageStage,
  cottageStyles,
  type CottageItemId,
} from "./cottageGrowthArt"
import {
  buildGatheringScene,
  buildHomeScene,
  homeFrame,
  hitTest,
  itemDrawables,
  opaqueAt,
  type Drawable,
} from "./scene"
import { worldArtAssets } from "./worldArtAssets"

const { cottages } = worldArtAssets
const styles = Object.keys(cottageStyles) as CottageItemId[]

const placement = ({ x, y, baseX, baseY, width, height, depth }: Drawable) => ({
  x,
  y,
  baseX,
  baseY,
  width,
  height,
  depth,
})
const tile = (col: number, row: number) => ({ x: col * 16 + 8, y: row * 16 + 8 })
const placed = (itemId: string, upgradeCount: number, at = tile(8, 6), key = "reward-c") =>
  buildHomeScene({ avatars: [], items: [{ key, itemId, ...at, upgradeCount }] }).drawables

it("maps levels to the starter, wing and loft stages without capping upgrades", () => {
  expect([0, 1, 2, 3, 4, 9].map(cottageArtStage)).toEqual([1, 2, 3, 3, 3, 3])
  for (const id of styles) {
    expect(cottageStage(id, 0, cottages)).toBe(cottages[id][1])
    expect(cottageStage(id, 1, cottages)).toBe(cottages[id][2])
    expect(cottageStage(id, 2, cottages)).toBe(cottages[id][3])
    expect(cottageStage(id, 7, cottages)).toBe(cottages[id][3])
  }
  expect(cottageStage("oak-tree", 2, cottages)).toBeUndefined()
  expect(cottageStage("cozy-cottage", 0)).toBeUndefined()
})

it.each(styles)("%s gains an annex and a loft around the same grounded front step", (id) => {
  const images = ([1, 2, 3] as const).map((stage) => cottages[id][stage])
  const spans = images.map(({ rows }) => {
    expect(rows).toHaveLength(70)
    expect(rows.slice(67)).toEqual([0, 0, 0])
    expect(rows[66]! >> 7).toBeLessThanOrEqual(27)
    expect(rows[66]! & 127).toBeGreaterThan(27)
    return {
      area: rows.reduce((sum, span) => sum + (span & 127) - (span >> 7), 0),
      end: Math.max(...rows.map((span) => span & 127)),
      top: rows.findIndex(Boolean),
    }
  })
  expect(spans[1]!.end).toBeGreaterThan(spans[0]!.end)
  expect(spans[1]!.area).toBeGreaterThan(spans[0]!.area)
  expect(spans[2]!.area).toBeGreaterThan(spans[1]!.area)
  expect(spans[2]!.top).toBeLessThan(spans[1]!.top)
})

it.each(styles)("keeps a placed %s on its anchor and selectable at every level", (id) => {
  const levels = [0, 1, 2, 3, 5].map((upgradeCount) =>
    placed(id, upgradeCount).find((d) => d.key === "reward-c")!,
  )
  const footing = levels[0]!.contactShadow
  expect(footing).toBeTruthy()
  expect(levels.map(placement)).toEqual(Array(5).fill(placement(levels[0]!)))
  expect(levels.map((d) => d.artAsset)).toEqual([
    cottages[id][1].asset,
    cottages[id][2].asset,
    cottages[id][3].asset,
    cottages[id][3].asset,
    cottages[id][3].asset,
  ])
  for (const cottage of levels) {
    expect(cottage.contactShadow).toBe(footing)
    expect(cottage.hit).toEqual({ type: "item", id: "reward-c", itemId: id })
    expect(cottage.top).toBe(cottage.y + cottage.artRows!.findIndex(Boolean))
    // The painted ground contact adds no opaque hit pixels below the step.
    expect(opaqueAt(cottage, cottage.x + 29, cottage.y + 68)).toBe(false)
    expect(hitTest([cottage], cottage.baseX, cottage.baseY - 12, 22)).toEqual(cottage.hit)
  }
})

it.each([0, 1, 3])(
  "puts only Terracotta's rear behind a neighboring Plum cottage at %i upgrades",
  (upgradeCount) => {
    const items = [
      { key: "reward-clay", itemId: "cozy-cottage", ...tile(8, 9), upgradeCount },
      { key: "reward-plum", itemId: "plum-cottage", ...tile(7, 9) },
    ]
    const { drawables } = buildHomeScene({ avatars: [], items })
    const { asset, depthLayers } = cottages["cozy-cottage"][cottageArtStage(upgradeCount)]
    const rear = drawables.find((d) => d.key === "reward-clay-rear")!
    const front = drawables.find((d) => d.key === "reward-clay")!
    const plum = drawables.find((d) => d.key === "reward-plum")!
    expect(rear.artAsset).toBe(depthLayers?.rear)
    expect(front.artAsset).toBe(depthLayers?.front)
    expect(drawables.indexOf(rear)).toBeLessThan(drawables.indexOf(plum))
    expect(drawables.indexOf(plum)).toBeLessThan(drawables.indexOf(front))
    expect(placement(rear)).toEqual({ ...placement(front), depth: rear.depth })
    expect(rear.owner).toBe("reward-clay")
    expect(rear.hit).toBeUndefined()
    expect(rear.contactShadow).toBeUndefined()
    // Alone, the full Terracotta texture is drawn as one piece.
    const alone = placed("cozy-cottage", upgradeCount)
    expect(alone.find((d) => d.key === "reward-c")?.artAsset).toBe(asset)
    expect(alone.some((d) => d.key === "reward-c-rear")).toBe(false)
  },
)

it.each(styles.filter((id) => id !== "cozy-cottage"))(
  "%s keeps its facade selectable while drawing a rear in all three stages",
  (id) => {
    for (const upgradeCount of [0, 1, 2]) {
      const image = cottages[id][cottageArtStage(upgradeCount)]
      const drawables = placed(id, upgradeCount)
      const front = drawables.find((d) => d.key === "reward-c")!
      const rear = drawables.find((d) => d.key === "reward-c-rear")!
      expect(front.artAsset).toBe(image.asset)
      expect(front.artRows).toBe(image.rows)
      expect(rear.artAsset).toBe(image.depthLayers?.rear)
      expect(drawables.indexOf(rear)).toBeLessThan(drawables.indexOf(front))
      expect(placement(rear)).toEqual({ ...placement(front), depth: rear.depth })
      expect(rear.owner).toBe("reward-c")
      expect(rear.hit).toBeUndefined()
    }
  },
)

it("fades a building cottage's rear with its facade and previews both while moving", () => {
  const { drawables } = buildHomeScene({
    avatars: [],
    items: [{ key: "reward-c", itemId: "moss-cottage", ...tile(8, 6), buildDeadline: 900 }],
  })
  expect(drawables.find((d) => d.key === "reward-c-rear")?.buildDeadline).toBe(900)
  const preview = itemDrawables(homeFrame, homeMap(), "p", "moss-cottage", 8, 6, {
    opacity: 0.72,
    hit: undefined,
  })
  expect(preview.map((d) => [d.key, d.opacity])).toEqual([
    ["p-rear", 0.72],
    ["p", 0.72],
  ])
})

it("shows the finished Terracotta cottage on the sign-in island", () => {
  const scene = buildGatheringScene([], true)
  const cottage = scene.drawables.find((d) => d.key === "decorative-cottage")!
  expect(cottage.artAsset).toBe(cottages["cozy-cottage"][3].asset)
  expect(cottage.hit).toBeUndefined()
})

it("puts a rear behind every intersecting earlier facade without moving the main drawable", () => {
  const cottage = placed("woodland-cottage", 2).find((d) => d.key === "reward-c")!
  const neighbors = [
    { ...cottage, x: cottage.x - 26, artRows: undefined, depth: cottage.depth - 1 },
    { ...cottage, x: cottage.x - 20, artRows: undefined, depth: cottage.depth - 2 },
    { ...cottage, x: cottage.x + 60, artRows: undefined, depth: cottage.depth - 5 },
  ]
  const [rear, front] = cottageLayers(
    cottage,
    cottages["woodland-cottage"][3].depthLayers,
    neighbors,
  )
  expect(rear?.depth).toBeCloseTo(cottage.depth - 2.01)
  expect(front).toBe(cottage)
})

function homeMap() {
  return buildHomeScene({ avatars: [], items: [] }).map
}
