// Each island in an archipelago gets its own look, so they read as different places rather than
// copies: a grass tone and a picnic-blanket colour. The terrain painter only uses exact palette
// colours, so a variant is a straight colour swap over the painted bitmaps.

import { createBitmap, rgb, type Bitmap } from "./bitmap"
import {
  duneRamp,
  ecotoneBridge,
  heathRamp,
  lawnAccents,
  meadowRamps,
  mossRamp,
  woodlandRamp,
} from "./meadowArt"
import { palette } from "./paint"
import { picnicClothRamp } from "./picnicArt"
import type { Drawable } from "./scene"
import { veilTone } from "./veil"
import { brambleRamp } from "./wildsArt"

type Swap = Record<string, string>

const tones = (from: readonly string[], to: readonly string[]): Swap =>
  Object.fromEntries(from.map((color, i) => [color, to[i]!]))

export interface IslandPalette {
  name: string
  swap: Swap
}

/** Variant 0 is the original meadow with its rose gingham. */
export const islandPalettes: IslandPalette[] = [
  { name: "meadow", swap: {} },
  {
    // Late summer: warmer, drier grass and a blue gingham.
    name: "harvest",
    swap: {
      ...tones(palette.grass, ["#6a7d3b", "#7b8f43", "#8ea04b", "#a2b15a", "#b8c26d"]),
      [palette.grassLight]: "#d6d690",
      ...tones(palette.forest, ["#3d5a31", "#476836", "#52763d", "#5e8445"]),
      ...tones(meadowRamps.grass, ["#6c783e", "#778343", "#858f49", "#929d50", "#a1aa59"]),
      ...tones(meadowRamps.forest, ["#475532", "#505f37", "#58693b", "#647744"]),
      ...tones(woodlandRamp, ["#434f2e", "#4c5833", "#556238", "#606d3d", "#6c7a45"]),
      ...tones(duneRamp, ["#8b8a4a", "#9b9854", "#aba65e", "#bcb46a", "#cfc27d"]),
      ...tones(mossRamp, ["#5d6c3c", "#687742", "#748347", "#808f4e", "#8f9c57", "#a0aa62"]),
      ...tones(heathRamp, ["#6a6a45", "#76764d", "#828255", "#8f8e5d", "#9e9b68"]),
      ...tones(brambleRamp, ["#3a452c", "#485531", "#596637", "#6d7a40", "#85904d"]),
      ...tones(ecotoneBridge.core, ["#5c6a3a", "#687542"]),
      ...tones(ecotoneBridge["driftwood-cove"], ["#6e7440", "#82844a"]),
      ...tones(ecotoneBridge["mossback-rise"], ["#56603a", "#646e40"]),
      ...tones(ecotoneBridge["gull-point"], ["#585c3e", "#666845"]),
      ...tones([lawnAccents.clover, lawnAccents.cloverLight], ["#69733a", "#a4aa58"]),
      ...tones(palette.blanket, ["#2f4f7a", "#4f74a8", "#8fb0d6", "#f5e6cf"]),
      ...tones(picnicClothRamp, [
        "#3e546e",
        "#597485",
        "#aab8bc",
        "#647f94",
        "#839ba8",
        "#98aebb",
        "#e0ccb1",
        "#ebdac0",
      ]),
    },
  },
  {
    // Cool and lush: bluer greens and a mustard gingham.
    name: "fern",
    swap: {
      ...tones(palette.grass, ["#447a4a", "#4f8954", "#5b985d", "#6ca86a", "#82ba79"]),
      [palette.grassLight]: "#b4dc9a",
      ...tones(palette.forest, ["#2c5636", "#33623d", "#3c7044", "#467e4c"]),
      ...tones(meadowRamps.grass, ["#457849", "#508451", "#5b9058", "#669c60", "#73aa69"]),
      ...tones(meadowRamps.forest, ["#34523b", "#3a5c41", "#44674a", "#4d7451"]),
      ...tones(woodlandRamp, ["#30503a", "#375a40", "#3f6446", "#486f4c", "#527d55"]),
      ...tones(duneRamp, ["#6f8a52", "#7d995c", "#8ba866", "#9ab672", "#adc485"]),
      ...tones(mossRamp, ["#3f7148", "#487d4e", "#528955", "#5d975d", "#6ba566", "#7db472"]),
      ...tones(heathRamp, ["#516c52", "#5b785a", "#668462", "#71906a", "#7f9d75"]),
      ...tones(brambleRamp, ["#264536", "#30563f", "#3d6948", "#4f7e54", "#679461"]),
      ...tones(ecotoneBridge.core, ["#3c6644", "#47724c"]),
      ...tones(ecotoneBridge["driftwood-cove"], ["#557a4a", "#698a56"]),
      ...tones(ecotoneBridge["mossback-rise"], ["#355f40", "#40704a"]),
      ...tones(ecotoneBridge["gull-point"], ["#3f5c46", "#4a6a50"]),
      ...tones([lawnAccents.clover, lawnAccents.cloverLight], ["#3f6e43", "#7fb07a"]),
      ...tones(palette.blanket, ["#8a6a1f", "#c99a36", "#f2c96b", "#f5e6cf"]),
      ...tones(picnicClothRamp, [
        "#7e612d",
        "#a08043",
        "#d1ae75",
        "#b49351",
        "#c5aa6d",
        "#d5b97b",
        "#ead3a9",
        "#efdfbc",
      ]),
    },
  },
  {
    // Spring: fresh greens and a teal gingham.
    name: "spring",
    swap: {
      ...tones(palette.grass, ["#5a8a43", "#69994c", "#78a856", "#8bb862", "#a2c972"]),
      ...tones(meadowRamps.grass, ["#5e8643", "#699149", "#749d4e", "#82aa55", "#91b75e"]),
      ...tones(woodlandRamp, ["#3b5734", "#436238", "#4c6d3d", "#577942", "#63884c"]),
      ...tones(duneRamp, ["#809350", "#8fa25b", "#a0b066", "#b2bd72", "#c6cc86"]),
      ...tones(mossRamp, ["#4f7a42", "#5a8647", "#67924e", "#73a055", "#83ae5f", "#96bd6b"]),
      ...tones(heathRamp, ["#5c724a", "#687e53", "#748a5b", "#819664", "#90a46f"]),
      ...tones(ecotoneBridge.core, ["#557a40", "#62874a"]),
      ...tones(ecotoneBridge["driftwood-cove"], ["#6b8445", "#7f924f"]),
      ...tones(ecotoneBridge["mossback-rise"], ["#507440", "#5d8248"]),
      ...tones(ecotoneBridge["gull-point"], ["#526a42", "#5f784a"]),
      ...tones([lawnAccents.clover, lawnAccents.cloverLight], ["#5a8540", "#a3c56a"]),
      ...tones(palette.blanket, ["#24505a", "#3f8088", "#8cc4bd", "#f5e6cf"]),
      ...tones(picnicClothRamp, [
        "#375754",
        "#537b72",
        "#a8b8a2",
        "#638f83",
        "#82a695",
        "#96b4a3",
        "#decfb0",
        "#e8dbc1",
      ]),
    },
  },
]

// The locked zones' veil and fog shadows are tone shifts of these same colours, so each variant
// swaps its veiled tones too.
for (const variant of islandPalettes)
  for (const [from, to] of Object.entries({ ...variant.swap })) {
    variant.swap[veilTone(from)] ??= veilTone(to)
    variant.swap[veilTone(from, 2)] ??= veilTone(to, 2)
  }

function hashId(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

/**
 * A palette per home base, given in membership order. The first (your oldest home base) keeps
 * the original meadow, so joining a second one never changes how yours looks. The others hash
 * to a preferred variant so each keeps its look, and clashes move to the next free one.
 */
export function assignIslandPalettes(ids: readonly string[]): Record<string, number> {
  const taken = new Set<number>([0])
  const result: Record<string, number> = {}
  ids.forEach((id, index) => {
    if (index === 0) {
      result[id] = 0
      return
    }
    const others = islandPalettes.length - 1
    let variant = 1 + (hashId(id) % others)
    for (let i = 0; i < others && taken.has(variant); i++) variant = 1 + (variant % others)
    if (taken.size <= others) taken.add(variant)
    result[id] = variant
  })
  return result
}

const swapRgb = new Map<number, Map<number, readonly [number, number, number]>>()
function rgbSwap(variant: number) {
  let table = swapRgb.get(variant)
  if (!table) {
    table = new Map()
    for (const [from, to] of Object.entries(islandPalettes[variant]?.swap ?? {})) {
      const [r, g, b] = rgb(from)
      table.set((r << 16) | (g << 8) | b, rgb(to))
    }
    swapRgb.set(variant, table)
  }
  return table
}

const recolored = new Map<number, WeakMap<Bitmap, Bitmap>>()
/** The bitmap with this variant's colours swapped in. Cached; variant 0 returns the original. */
export function recolor(bitmap: Bitmap, variant: number): Bitmap {
  if (!variant) return bitmap
  let cache = recolored.get(variant)
  if (!cache) recolored.set(variant, (cache = new WeakMap()))
  const hit = cache.get(bitmap)
  if (hit) return hit
  const table = rgbSwap(variant)
  const out = createBitmap(bitmap.width, bitmap.height)
  out.rgba.set(bitmap.rgba)
  for (let i = 0; i < out.rgba.length; i += 4) {
    if (!out.rgba[i + 3]) continue
    const to = table.get((out.rgba[i]! << 16) | (out.rgba[i + 1]! << 8) | out.rgba[i + 2]!)
    if (!to) continue
    out.rgba[i] = to[0]
    out.rgba[i + 1] = to[1]
    out.rgba[i + 2] = to[2]
  }
  cache.set(bitmap, out)
  return out
}

/** Raised terrain blocks carry the same grass and forest colours as the ground. */
export function recolorTerrain(drawables: Drawable[], variant: number): Drawable[] {
  if (!variant) return drawables
  return drawables.map((d) =>
    d.key.startsWith("block-") && d.source.type === "bitmap"
      ? { ...d, source: { type: "bitmap", bitmap: recolor(d.source.bitmap, variant) } }
      : d,
  )
}
