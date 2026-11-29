import { rgb, type Bitmap } from "./bitmap"
import { islandPalettes, recolor } from "./islandPalettes"
import { meadowRamps } from "./meadowArt"
import { paintBlock, paintGround } from "./paint"
import { mapFrame } from "./projection"
import { terrainDrawables, type Drawable } from "./scene"
import { meadowTileMap, tileAt } from "./tilemap"

const mask = ({ rgba }: Bitmap) => rgba.filter((_, i) => i % 4 === 3)
const anchor = ({ key, depth, baseX, baseY, hit }: Drawable) => ({
  key,
  depth,
  baseX,
  baseY,
  hit,
})

it("keeps every map prop in place and leaves the rim trees in the breeze", () => {
  const original = meadowTileMap()
  const detailed = { ...original, art: "detailed" as const }
  const frame = mapFrame(original.cols, original.rows)
  const earlier = terrainDrawables(original, frame)
  const now = terrainDrawables(detailed, frame)
  expect(now.map(anchor)).toEqual(earlier.map(anchor))
  const trees = now.filter((entry) => entry.foliage === "tree")
  expect(trees.length).toBeGreaterThan(2)
  for (const tree of trees) {
    // Wild trees render mature, with the detailed tree family art.
    expect(tree.treeArt?.stage).toBe("mature")
    expect(tree.hit).toBeUndefined()
  }
})

it("keeps the top and raised terrain masks, and recolors the meadow for every island variant", () => {
  const original = meadowTileMap()
  const ordinary = { ...original, art: "detailed" as const }
  const detailed = { ...ordinary, surfaceFinish: "fine-grain" as const }
  const frame = mapFrame(original.cols, original.rows)
  const ground = paintGround(detailed, frame)
  expect(mask(ground)).toEqual(mask(paintGround(original, frame)))
  expect(ground.rgba).not.toEqual(paintGround(ordinary, frame).rgba)
  const forest = tileAt(original, 1, 0)!
  expect(forest.kind).toBe("forest")
  const block = paintBlock(detailed, frame, forest)
  const originalBlock = paintBlock(original, frame, forest)
  expect(block).toMatchObject({ x: originalBlock.x, y: originalBlock.y })
  expect(mask(block.bitmap)).toEqual(mask(originalBlock.bitmap))
  expect(block.bitmap.rgba).not.toEqual(originalBlock.bitmap.rgba)
  expect(block.bitmap.rgba).toEqual(paintBlock(ordinary, frame, forest).bitmap.rgba)
  for (const [index, palette] of islandPalettes.entries()) {
    if (index === 0) continue
    const variant = recolor(ground, index)
    expect(mask(variant)).toEqual(mask(ground))
    const [r, g, b] = rgb(meadowRamps.grass[2])
    const bytes = ground.rgba
    const paintedPixel = bytes.findIndex(
      (n, i) =>
        i % 4 === 0 && n === r && bytes[i + 1] === g && bytes[i + 2] === b && bytes[i + 3] > 0,
    )
    expect(paintedPixel).toBeGreaterThanOrEqual(0)
    expect([...variant.rgba.slice(paintedPixel, paintedPixel + 3)]).toEqual(
      rgb(palette.swap[meadowRamps.grass[2]]!),
    )
  }
})
