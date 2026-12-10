import { artRamps } from "@beside/rewards/art-ramps"

import { buoy, islandSign, jetty, JETTY, MOORING, rowboat, rowboatFront } from "./archipelagoProps"
import { rgb, type Bitmap } from "./bitmap"
import { generatedCatalogArt } from "./catalogArt.generated"
import {
  harborBoardColor,
  harborJettyBoardColor,
  harborTimber,
  jettyTimberGrade,
} from "./harborArt"
import { paintGround } from "./paint"
import { mapFrame } from "./projection"
import type { Sprite } from "./props"
import { homeFrame, itemDrawable, spriteDrawable, type Drawable } from "./scene"
import { tileMapFromRows } from "./tilemap"
import { worldArtAssets } from "./worldArtAssets"

const lawn = tileMapFromRows(Array<string>(8).fill("gggggggg"))
const lawnFrame = mapFrame(lawn.cols, lawn.rows)

const alpha = (bitmap: Bitmap) => bitmap.rgba.filter((_, i) => i % 4 === 3)
const place = ({ x, y, width, height, top, baseX, baseY, depth, hit }: Drawable) => ({
  x,
  y,
  width,
  height,
  top,
  baseX,
  baseY,
  depth,
  hit,
})

function materialChanges(plain: Sprite, detailed: Sprite) {
  expect(detailed).toMatchObject({ anchorX: plain.anchorX, anchorY: plain.anchorY })
  const { width, height, rgba } = plain.bitmap
  expect(detailed.bitmap).toMatchObject({ width, height })
  expect(alpha(detailed.bitmap)).toEqual(alpha(plain.bitmap))
  const pixels = []
  for (let i = 0; i < rgba.length; i += 4) {
    const old = rgba.subarray(i, i + 3)
    const next = detailed.bitmap.rgba.subarray(i, i + 3)
    if (old.some((channel, n) => channel !== next[n])) {
      pixels.push({ x: (i / 4) % width, y: Math.floor(i / 4 / width), rgb: [...old].join(",") })
    }
  }
  expect(pixels.length).toBeGreaterThan(0)
  return pixels
}

it("changes dry hull wood across all strokes and both layers without changing their anchors or alpha", () => {
  const timber = new Set(["#7a5538", "#c8a06c"].map((tone) => rgb(tone).join(",")))
  for (const make of [rowboat, rowboatFront])
    for (const heading of ["se", "sw", "ne", "nw"] as const)
      for (const frame of [0, 1] as const) {
        const changed = materialChanges(make(frame, heading), make(frame, heading, true))
        expect(changed.every((pixel) => timber.has(pixel.rgb))).toBe(true)
      }
})

it("keeps both buoy lights, the waterline, letters, and the active flag untouched", () => {
  for (const frame of [0, 1] as const) {
    const paint = materialChanges(buoy(frame), buoy(frame, true))
    expect(paint.every(({ x, y }) => x >= 3 && x <= 7 && y >= 3 - frame && y <= 11 - frame)).toBe(
      true,
    )
  }
  for (const here of [false, true]) {
    const paint = materialChanges(
      islandSign("Fern landing", here),
      islandSign("Fern landing", here, true),
    )
    expect(paint.every(({ y }) => y === (here ? 8 : 1))).toBe(true)
  }
})

it("preserves the jetty silhouette and anchor, with no change to the mooring", () => {
  const plain = jetty()
  const detailed = jetty(true)
  expect(detailed).toMatchObject({ anchorX: plain.anchorX, anchorY: plain.anchorY })
  expect(detailed.bitmap).toMatchObject({ width: plain.bitmap.width, height: plain.bitmap.height })
  expect(alpha(detailed.bitmap)).toEqual(alpha(plain.bitmap))
  expect(detailed.bitmap.rgba).not.toEqual(plain.bitmap.rgba)
  expect(jetty(true)).toBe(detailed)
  expect(MOORING).toEqual({ u: JETTY.u + 0.82, v: JETTY.v + 1.5 })
})

it("grades the jetty texture without changing alpha or moving the Home Base pier", () => {
  expect(jettyTimberGrade).toHaveLength(20)
  expect(jettyTimberGrade.slice(-5)).toEqual([0, 0, 0, 1, 0])
  const at = { ...JETTY, lift: 0 }
  const plain = spriteDrawable(homeFrame, "jetty", jetty(), at)
  const finished = spriteDrawable(homeFrame, "jetty", jetty(true), at, {
    artAsset: worldArtAssets.jetty,
    artColorMatrix: jettyTimberGrade,
  })
  expect(place(finished)).toEqual(place(plain))
  expect(plain.artColorMatrix).toBeUndefined()
  expect(finished.artAsset).toBeDefined()
})

it("keeps the 3× limestone lantern static and rooted on the catalog's ground point", () => {
  const lamp = (detailed: boolean) =>
    itemDrawable(
      lawnFrame,
      detailed ? { ...lawn, art: "detailed" } : lawn,
      "reward",
      "stone-lantern",
      4,
      5,
    )!
  const plain = lamp(false)
  const lit = lamp(true)
  const art = generatedCatalogArt["stone-lantern"]
  expect(place(lit)).toEqual({ ...place(plain), top: plain.y + art.rows.findIndex(Boolean) })
  expect(lit.foliage).toBeUndefined()
  expect(lit.artAsset).toBe(art.asset)
  if (lit.source.type !== "art" || plain.source.type !== "art")
    throw new Error("Missing lantern art")
  // The catalog sprite is derived from the same art, glowing window included.
  expect(lit.source.art).toBe(plain.source.art)
  const { pixels: rows, palette } = lit.source.art
  // One unbroken silhouette from the finial down to the plinth on row 29.
  const painted = rows.flatMap((row, y) => (/[^.]/.test(row) ? [y] : []))
  expect(painted.at(-1)! - painted[0]! + 1).toBe(painted.length)
  expect(painted.at(-1)).toBe(29)
  const glass = rows.slice(13, 19).join("")
  expect([...glass].some((pixel) => palette[pixel] === artRamps.ember[4])).toBe(true)
})

it("keeps the pond deck shape while painting seams, board edges and pegs", () => {
  const map = tileMapFromRows([".dd.", "wwww"])
  const frame = mapFrame(map.cols, map.rows)
  const ordinary = paintGround(map, frame)
  const detailed = paintGround({ ...map, art: "detailed" }, frame)
  expect(alpha(detailed)).toEqual(alpha(ordinary))
  expect(detailed.rgba).not.toEqual(ordinary.rgba)
  expect(harborBoardColor(0, 0.5, 0.06)).toBe(harborTimber.shade)
  expect(harborBoardColor(0, 0.5, 0.2)).toBe(harborTimber.edge)
  expect(harborBoardColor(0, 0.96, 0.55)).toBe(harborTimber.dark)
  expect(harborJettyBoardColor(0, 0.96, 0.55)).toBe(harborBoardColor(0, 0.96, 0.55))
  expect(harborJettyBoardColor(0, 0.5, 0.06)).toBe(harborBoardColor(0, 0.5, 0.06))
  expect(harborJettyBoardColor(0, 0.5, 0.9)).not.toBe(harborBoardColor(0, 0.5, 0.9))
})
