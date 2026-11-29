import type { CottageArtSeries } from "./cottageGrowthArt"
import { buildHomeScene, opaqueAt } from "./scene"
import { terracottaArt } from "./terracottaArt"
import { terracottaSilhouettes } from "./terracottaSilhouettes"

const art: CottageArtSeries = {
  1: { asset: 41, rows: terracottaSilhouettes[1] },
  2: { asset: 42, rows: terracottaSilhouettes[2] },
  3: { asset: 43, rows: terracottaSilhouettes[3] },
}

it("adds width for the wing and height for the loft without shifting the front step", () => {
  const sizes = [art[1], art[2], art[3]].map(({ rows }) => {
    expect(rows).toHaveLength(70)
    expect(rows.slice(67)).toEqual([0, 0, 0])
    const foot = rows[66]!
    expect(foot >> 7).toBeLessThanOrEqual(27)
    expect(foot & 127).toBeGreaterThan(27)
    return rows.reduce((area, span) => area + (span & 127) - (span >> 7), 0)
  })
  expect(sizes[1]).toBeGreaterThan(sizes[0]!)
  expect(sizes[2]).toBeGreaterThan(sizes[1]!)
  expect(art[3].rows.findIndex(Boolean)).toBeLessThan(art[2].rows.findIndex(Boolean))
})

it("shares the same enlargement sequence for every level of a placed cottage", () => {
  const houses = [0, 1, 2, 3].map((upgradeCount) =>
    buildHomeScene({
      avatars: [],
      items: [{ key: "reward-a", itemId: "cozy-cottage", x: 136, y: 104, upgradeCount }],
    }).drawables.find((d) => d.key === "reward-a")!,
  )
  const anchors = houses.map(({ x, y, baseX, baseY, width, height, depth }) => [
    x,
    y,
    baseX,
    baseY,
    width,
    height,
    depth,
  ])
  expect(anchors).toEqual(Array(4).fill(anchors[0]))
  expect(houses.map((d) => d.artAsset)).toEqual([
    terracottaArt[1].asset,
    terracottaArt[2].asset,
    terracottaArt[3].asset,
    terracottaArt[3].asset,
  ])
  expect(houses.map((d) => d.artRows)).toEqual([art[1].rows, art[2].rows, art[3].rows, art[3].rows])
  const loft = houses[3]!
  expect(opaqueAt(loft, loft.x + 32, loft.y + 22)).toBe(false)
  expect(opaqueAt(loft, loft.x + 34, loft.y + 22)).toBe(true)
})
