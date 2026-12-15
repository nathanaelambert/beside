// A quarter-scale pixel map of the organic island for the lighthouse sheet: discovered ground in
// the same organic biomes the island is painted with (no square woods frame), locked zones under
// a soft two-tone cloud veil that still lets their terraces and crags read, crisp 5 × 7 badges
// (a padlock, or a clay "!" when ready), and outlined markers for the picnic, lighthouse and jetty.

import { EXPANSION_ZONES, Ground, type ExpansionZoneId } from "@beside/api-client/garden"

import { JETTY } from "./archipelagoProps"
import { createBitmap, hash, isSet, noise, outline, put, type Bitmap } from "./bitmap"
import {
  groundClassAt,
  islandSurface,
  SURFACE_FACE,
  SURFACE_SEA,
  SURFACE_TOP,
  type GroundClass,
} from "./coastPaint"
import { fbm } from "./islandBiomes"
import { zoneDistance } from "./mistArt"
import { isoToScreen, type MapFrame } from "./projection"
import { homeIslandMap, rimTreeSpots } from "./scene"
import { sampleU, sampleV, terrainRaster, ZONE_INDEX, zoneOfIndex } from "./terrainRaster"

const { floor, max, min, round } = Math

export const MINI_SCALE = 4

const tones = {
  shallows: "#8fcbb8",
  surf: "#e4efe0",
  rim: "#6f6956",
  lawn: "#8faa58",
  lawnShade: "#7d984d",
  woods: "#78944c",
  woodsLight: "#6f8c49",
  pine: "#3f6a3f",
  pineLit: "#5d8a4c",
  oak: "#5a8a3e",
  oakLit: "#86b25a",
  path: "#d8c08f",
  pond: "#4e948f",
  blanket: "#ec9aa6",
  sand: "#e8d8ae",
  dune: "#b8b86f",
  moss: "#78a055",
  heath: "#8d9667",
  rock: "#c7bea4",
  cliffMid: "#968b70",
  riser: "#5f6a50",
  cloud: "#e6ebe0",
  cloudShade: "#c9d6ce",
  outline: "#3b2a2e",
} as const

export type MiniZoneStatus = "locked" | "eligible" | "unlocked"

export interface MiniMap {
  bitmap: Bitmap
  /** Where each zone's badge sits, in mini-map pixels. */
  badges: Record<ExpansionZoneId, { x: number; y: number }>
}

/** 5 × 7 badges of equal weight: a padlock, and a rounded clay badge with a "!". */
const badgeGlyphs = {
  locked: [".sss.", "s...s", "s...s", "ggggg", "ggkgg", "ggkgg", ".ggg."],
  eligible: [".ccc.", "ccwcc", "ccwcc", "ccwcc", "ccccc", "ccwcc", ".ccc."],
} as const
const badgeInk: Record<string, string> = {
  s: "#9aa59f",
  g: "#d9b04a",
  k: "#6b4a2a",
  c: "#c8573a",
  w: "#fff9ed",
}

/** A little heart for the picnic, a striped lighthouse with its lamp. */
const heart = [".r.r.", "rlrrr", "rrrrr", ".rrr.", "..r.."]
const lighthouse = [".y.", "ooo", "www", "rrr", "www", "rrr"]
const markerInk: Record<string, string> = {
  r: "#c4677b",
  l: "#f5c3cc",
  y: "#ffe8a2",
  o: "#3b2a2e",
  w: "#f6ecd4",
}

const classTone: Record<GroundClass, string> = {
  tile: tones.lawn,
  path: tones.path,
  beach: tones.sand,
  rock: tones.rock,
  riser: tones.riser,
  lawn: tones.lawn,
  woods: tones.woods,
  dune: tones.dune,
  moss: tones.moss,
  heath: tones.heath,
}

function stampOutlined(
  target: Bitmap,
  rows: readonly string[],
  ink: Record<string, string>,
  x: number,
  y: number,
) {
  const w = rows[0]!.length + 2
  const h = rows.length + 2
  const glyph = createBitmap(w, h)
  rows.forEach((row, gy) =>
    [...row].forEach((cell, gx) => {
      if (cell !== ".") put(glyph, gx + 1, gy + 1, ink[cell]!)
    }),
  )
  outline(glyph, tones.outline)
  for (let gy = 0; gy < h; gy++)
    for (let gx = 0; gx < w; gx++) {
      if (!isSet(glyph, gx, gy)) continue
      const i = (gy * w + gx) * 4
      put(target, x + gx - 1, y + gy - 1, [glyph.rgba[i]!, glyph.rgba[i + 1]!, glyph.rgba[i + 2]!])
    }
}

/** How far past a locked zone its mini-map veil reaches, in tiles: an fbm-wandering edge. */
function veilReach(u: number, v: number) {
  return 1.1 + 0.9 * fbm(u, v, 3.4, 1.1, 863)
}

/**
 * A cliff seen from the sea at quarter scale: a weathered rock band with turf spilling over its
 * lip here and there, darkening towards the waterline, rather than one ruled dark line.
 */
function cliffTone(depth: number, mx: number, my: number) {
  const n = noise(mx, my, 3, 864)
  if (depth < 4) return n > 0.62 ? tones.lawnShade : n > 0.3 ? tones.rock : tones.cliffMid
  if (depth < 9) return n > 0.55 ? tones.rock : tones.cliffMid
  return n > 0.7 ? tones.cliffMid : tones.rim
}

const cache = new Map<string, MiniMap>()

export function islandMiniMap(
  frame: MapFrame,
  statuses: Partial<Record<ExpansionZoneId, MiniZoneStatus>>,
): MiniMap {
  const key = EXPANSION_ZONES.map(({ id }) => statuses[id] ?? "locked").join("|")
  const hit = cache.get(key)
  if (hit) return hit
  const surface = islandSurface(frame)
  const r = terrainRaster()
  // Crop to the island and its surf, then sample each mini pixel's 4 × 4 block.
  let x0 = surface.width
  let y0 = surface.height
  let x1 = 0
  let y1 = 0
  for (let y = 0; y < surface.height; y++)
    for (let x = 0; x < surface.width; x++) {
      const kind = surface.kind[y * surface.width + x]
      if (kind !== SURFACE_TOP && kind !== SURFACE_FACE) continue
      x0 = min(x0, x)
      y0 = min(y0, y)
      x1 = max(x1, x)
      y1 = max(y1, y)
    }
  const pad = 8
  x0 = max(0, x0 - pad)
  y0 = max(0, y0 - pad)
  const width = floor((min(surface.width - 1, x1 + pad) - x0) / MINI_SCALE) + 1
  const height = floor((min(surface.height - 1, y1 + pad) - y0) / MINI_SCALE) + 1
  const b = createBitmap(width + 2, height + 2)
  const veiled = new Uint8Array(b.width * b.height)
  const zoneStatus = (index: number) => {
    const zone = zoneOfIndex[index]
    return !zone || zone === "core" ? "unlocked" : (statuses[zone] ?? "locked")
  }
  const samples = [
    [1, 1],
    [3, 1],
    [1, 3],
    [3, 3],
    [2, 2],
  ] as const
  for (let my = 0; my < height; my++)
    for (let mx = 0; mx < width; mx++) {
      const sx = x0 + mx * MINI_SCALE + 2
      const sy = y0 + my * MINI_SCALE + 2
      const p = sy * surface.width + sx
      const kind = surface.kind[p]
      const idx = surface.owner[p]!
      const out = mx + 1
      const outY = my + 1
      if (kind === SURFACE_SEA || idx < 0) {
        const depth = idx >= 0 ? -r.S[idx]! : 9
        if (depth < 0.35) put(b, out, outY, tones.surf)
        else if (depth < 0.9 || (depth < 1.3 && (mx + my) % 2 === 0))
          put(b, out, outY, tones.shallows)
        continue
      }
      let status = zoneStatus(surface.zone[p]!)
      if (status === "unlocked")
        // The veil rolls organically over the neighbouring ground, as the mist does in-world: a
        // clean edge that wanders 0.2-2 tiles past the zone, so it never traces the core's box.
        for (const zone of EXPANSION_ZONES) {
          if ((statuses[zone.id] ?? "locked") === "unlocked") continue
          const d = zoneDistance(ZONE_INDEX[zone.id])[idx]!
          if (d > 2.2) continue
          if (d < veilReach(sampleU(r, idx), sampleV(r, idx))) status = "locked"
        }
      if (status !== "unlocked") {
        veiled[outY * b.width + out] = 1
        // A gentle two-tone cloud veil: soft lit billows over shaded hollows, one clean sheet
        // over terraces and crags alike (no ridge lines scratched through it).
        const cloud = noise(mx, my * 1.7, 5, 861) * 0.75 + noise(mx, my, 2.5, 862) * 0.25
        put(b, out, outY, cloud > 0.47 ? tones.cloud : tones.cloudShade)
        continue
      }
      if (kind === SURFACE_FACE) {
        put(b, out, outY, cliffTone(surface.depth[p]!, mx, my))
        continue
      }
      // Majority vote across the block, so dithered seams read as clean organic shapes.
      const votes = new Map<GroundClass, number>()
      for (const [dx, dy] of samples) {
        const q = (y0 + my * MINI_SCALE + dy) * surface.width + x0 + mx * MINI_SCALE + dx
        const owner = surface.owner[q]!
        if (owner < 0 || surface.kind[q] !== SURFACE_TOP) continue
        const cls = groundClassAt(
          frame,
          owner,
          x0 + mx * MINI_SCALE + dx,
          y0 + my * MINI_SCALE + dy,
        )
        votes.set(cls, (votes.get(cls) ?? 0) + 1)
      }
      let cls: GroundClass = groundClassAt(frame, idx, sx, sy)
      let best = 0
      for (const [candidate, count] of votes)
        if (count > best) {
          best = count
          cls = candidate
        }
      let color: string = classTone[cls]
      if (cls === "tile") {
        const ground =
          r.H[idx]! < -2 ? "pond" : r.ground[idx] === Ground.Blanket ? "blanket" : "lawn"
        color = ground === "pond" ? tones.pond : ground === "blanket" ? tones.blanket : tones.lawn
      } else if (cls === "lawn" && hash(mx >> 1, my, 851) > 0.8) color = tones.lawnShade
      else if (cls === "woods" && hash(mx, my, 852) > 0.85) color = tones.woodsLight
      put(b, out, outY, color)
    }
  const at = (u: number, v: number) => {
    const p = isoToScreen(frame, u, v)
    return { x: round((p.x - x0) / MINI_SCALE) + 1, y: round((p.y - y0) / MINI_SCALE) + 1 }
  }
  // The rim's trees as little crowns, so the woodland reads as a broken ring of trees.
  const unlocked = new Set(
    EXPANSION_ZONES.filter(({ id }) => statuses[id] === "unlocked").map(({ id }) => id),
  )
  const crowns = rimTreeSpots(homeIslandMap(), 0, unlocked)
    .map((spot) => ({ ...spot, ...at(spot.u, spot.v) }))
    .sort((a, b) => a.y - b.y)
  for (const { x, y, itemId } of crowns) {
    // Trees under a locked zone's veil stay hidden in the cloud.
    if (veiled[y * b.width + x] || veiled[(y - 3) * b.width + x]) continue
    const pine = itemId === "pine-tree"
    const dark = pine ? tones.pine : tones.oak
    const lit = pine ? tones.pineLit : tones.oakLit
    const cy = y - 3
    const shape = pine
      ? [
          [0, -2],
          [0, -1],
          [-1, 0],
          [0, 0],
          [1, 0],
          [-1, 1],
          [0, 1],
          [1, 1],
        ]
      : [
          [0, -1],
          [-1, 0],
          [0, 0],
          [1, 0],
          [-1, 1],
          [0, 1],
          [1, 1],
          [-1, -1],
          [1, -1],
        ]
    for (const [dx, dy] of shape as [number, number][]) {
      if (!pine && dx !== 0 && dy === -1) continue
      put(b, x + dx, cy + dy, dx < 0 || dy < -0 || (dx === 0 && dy <= -1) ? lit : dark)
    }
    put(b, x, cy + 2, "#5b4a32")
  }
  // Markers: the jetty's planks, the picnic heart and the lighthouse, each outlined.
  const jetty = createBitmap(b.width, b.height)
  for (let t = 0; t <= 4; t++) {
    const p = at(JETTY.u, JETTY.v + t * 0.5)
    put(jetty, p.x, p.y, "#a07a50")
    put(jetty, p.x + 1, p.y, "#7a5538")
  }
  outline(jetty, tones.outline)
  for (let y = 0; y < b.height; y++)
    for (let x = 0; x < b.width; x++) {
      if (!isSet(jetty, x, y)) continue
      const i = (y * b.width + x) * 4
      put(b, x, y, [jetty.rgba[i]!, jetty.rgba[i + 1]!, jetty.rgba[i + 2]!])
    }
  const picnic = at(8.6, 8.6)
  stampOutlined(b, heart, markerInk, picnic.x - 2, picnic.y - 2)
  const light = at(13.7, 13.85)
  stampOutlined(b, lighthouse, markerInk, light.x - 1, light.y - 5)
  // Zone badges: a padlock while locked, a clay "!" badge when ready.
  const badges = {} as Record<ExpansionZoneId, { x: number; y: number }>
  for (const zone of EXPANSION_ZONES) {
    const status = statuses[zone.id] ?? "locked"
    const p = at(
      zone.landmark.u * 0.55 + zone.trailhead.u * 0.45,
      zone.landmark.v * 0.55 + zone.trailhead.v * 0.45,
    )
    badges[zone.id] = p
    if (status === "unlocked") continue
    const glyph = badgeGlyphs[status === "eligible" ? "eligible" : "locked"]
    stampOutlined(b, glyph, badgeInk, p.x - 2, p.y - 3)
  }
  const result = { bitmap: b, badges }
  cache.set(key, result)
  return result
}
