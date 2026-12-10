import { rgb, type Bitmap } from "./bitmap"
import { generatedCatalogArt } from "./catalogArt.generated"
import { islandPalettes, recolor } from "./islandPalettes"
import { paintGround, palette } from "./paint"
import { linenGrain, picnicClothRamp, wovenBlanketColor } from "./picnicArt"
import { mapFrame } from "./projection"
import { buildHomeScene, hitTest, itemDrawable, opaqueAt, type Drawable } from "./scene"
import { tileMapFromRows } from "./tilemap"

function clothMask({ rgba }: Bitmap, colors: readonly string[]) {
  const tones = new Set(colors.map((c) => rgb(c).join(",")))
  const result: boolean[] = []
  for (let i = 0; i < rgba.length; i += 4)
    result.push(!!rgba[i + 3] && tones.has(rgba.subarray(i, i + 3).join(",")))
  return result
}

it("weaves across adjacent tiles without moving the blanket edge or changing regional colors", () => {
  // Isolate the cloth: Original art also uses a blanket accent for occasional grass petals.
  const map = tileMapFromRows(["....", ".bb.", ".bb.", "...."])
  const frame = mapFrame(map.cols, map.rows)
  const before = paintGround(map, frame)
  const detailed = paintGround({ ...map, art: "detailed" }, frame)
  const cloth = clothMask(detailed, picnicClothRamp)
  expect(cloth.filter(Boolean).length).toBeGreaterThan(500)
  expect(cloth).toEqual(clothMask(before, palette.blanket))
  expect(detailed.rgba).not.toEqual(before.rgba)
  for (const [variant, { swap }] of islandPalettes.entries()) {
    if (variant === 0) continue
    const mapped = picnicClothRamp.map((color) => swap[color]!)
    expect(mapped.every(Boolean)).toBe(true)
    expect(recolor(detailed, variant).rgba).not.toEqual(detailed.rgba)
    expect(clothMask(recolor(detailed, variant), mapped)).toEqual(cloth)
  }
})

it("alternates check color across neighboring tiles and only stitches where there is a hem", () => {
  const interior = wovenBlanketColor(0.14, 0.18, 1, 1, 0.07)
  expect(wovenBlanketColor(1.14, 0.18, 1, 1, 0.07)).not.toBe(interior)
  expect(wovenBlanketColor(0.14, 0.18, 0.01, 1, 0.07)).toBe(picnicClothRamp[0])
  expect(wovenBlanketColor(0.14, 0.18, 0.044, 1, 0.07)).toBe(picnicClothRamp[2])
  expect(wovenBlanketColor(0.14, 0.21, 0.044, 1, 0.07)).toBe(picnicClothRamp[2])
  expect(wovenBlanketColor(0.14, 0.26, 0.044, 1, 0.07)).toBe(picnicClothRamp[1])
  expect(wovenBlanketColor(0.46, 0.46, 1, 1, 0.07)).toBe(picnicClothRamp[3])
  expect(wovenBlanketColor(0.46, 0.18, 1, 1, 0.07)).toBe(picnicClothRamp[4])
  expect(interior).toBe(picnicClothRamp[7])
})

it("groups the native weave into short muted strands and leaves the hem finish unlayered", () => {
  const shade = (u: number, v: number, hem = false) =>
    linenGrain((u + 0.5) / 32, (v + 0.5) / 32, hem)

  // Woven pair and its trailing shadow, with a gap before the next motif.
  expect([2, 3, 4, 5, 6, 7, 8, 9].map((u) => shade(u, 5))).toEqual([0, 12, 12, 12, 12, 12, 12, 0])
  expect([4, 5, 6, 7, 8, 9].map((u) => shade(u, 7))).toEqual([-8, -8, -8, -8, -8, 0])
  expect([9, 10, 11, 12, 13, 14].map((v) => shade(12, v))).toEqual([0, 8, 8, 8, 8, 0])
  expect(shade(5, 5, true)).toBe(0)
})

const place = ({ key, depth, x, y, baseX, baseY, top, width, height, hit, shadow }: Drawable) => ({
  key,
  depth,
  x,
  y,
  baseX,
  baseY,
  top,
  width,
  height,
  hit,
  shadow,
})

it("shares the 3× pipeline bench on Home Base, registered on the same ground point", () => {
  const id = "reading-bench"
  const bench = generatedCatalogArt[id]
  const lawn = tileMapFromRows(Array<string>(9).fill("ggggggggg"))
  const frame = mapFrame(lawn.cols, lawn.rows)
  const old = itemDrawable(frame, lawn, "bench", id, 4.15, 7.5)!
  const newBench = itemDrawable(frame, { ...lawn, art: "detailed" }, "bench", id, 4.15, 7.5)!
  expect(place(newBench)).toEqual({
    ...place(old),
    top: newBench.y + bench.rows.findIndex(Boolean),
  })
  // The catalog sprite is derived from the same art, so it is also the loading fallback.
  expect(newBench.source).toEqual(old.source)
  expect(newBench.artAsset).toBe(bench.asset)
  expect(old.artAsset).toBeUndefined()
  expect(newBench.artRows).toBe(bench.rows)
  // Every opaque catalog pixel stays selectable on the 3× texture's alpha rows.
  for (let y = old.y; y < old.y + old.height; y++)
    for (let x = old.x; x < old.x + old.width; x++)
      if (opaqueAt(old, x, y)) expect(opaqueAt(newBench, x, y)).toBe(true)
  expect(hitTest([newBench], newBench.baseX, newBench.baseY - 10, 22)).toEqual(old.hit)
  const home = buildHomeScene({
    avatars: [],
    items: [{ key: "placed", itemId: id, x: 104, y: 104 }],
  }).drawables.find((d) => d.key === "placed")!
  expect(home.source).toEqual(newBench.source)
  expect(home.artAsset).toBe(bench.asset)
  expect(home.foliage).toBeUndefined()
})
