// Locked-zone overlays for the organic island: untamed thickets under a cool tone-shifted veil,
// rolling metaball sea-fog banks with lit crests, shaded undersides and cast shadows, tapered
// wisps, the stepped reveal that clears them, and the little in-world UI pixel art (compass pin,
// plaque, banner). Everything is pre-baked into palette-exact bitmaps: no shaders, so Skia Web
// draws it as is. Taps follow the shared zone mask exactly; only the art spills organically over
// the coast and the meadow's woods rim.

import { Ground, EXPANSION_ZONES, type ExpansionZoneId } from "@beside/api-client/garden"

import { drawSignText, signTextWidth } from "./archipelagoProps"
import { createBitmap, hash, noise, outline, put, type Bitmap } from "./bitmap"
import { bayerAt } from "./coastArt"
import { islandSurface, SURFACE_FACE, SURFACE_SEA, SURFACE_TOP } from "./coastPaint"
import { fbm } from "./islandBiomes"
import { isoToScreen, type MapFrame, type ScreenPoint } from "./projection"
import { RES, sampleIndex, sampleU, sampleV, terrainRaster, ZONE_INDEX } from "./terrainRaster"
import { veilTone } from "./veil"
import { brambleColor, brambleRamp } from "./wildsArt"

const { abs, floor, max, min, round, sin, sqrt, PI } = Math

/** Mist tones, light to dark: sunlit crests, body, shade and the flat underside. */
export const mistTones = ["#eef0e2", "#dde5d9", "#c2d2ca", "#a3b9b4"] as const
export const MIST_FRAMES = 4
export const REVEAL_STEPS = 7

export { veilTone }

const hex2 = (n: number) =>
  max(0, min(255, round(n)))
    .toString(16)
    .padStart(2, "0")
const rgbHex = (rgba: Uint8Array, i: number) =>
  `#${hex2(rgba[i]!)}${hex2(rgba[i + 1]!)}${hex2(rgba[i + 2]!)}`

export interface ZoneOverlay {
  zone: ExpansionZoneId
  /** Top-left of every overlay bitmap in the map frame. */
  x: number
  y: number
  width: number
  height: number
  /** 1 where the zone's mist art may be drawn (organically past its rim). */
  mask: Uint8Array
  /** 1 on the zone's own visible ground: the only pixels whose taps open the zone. */
  hit: Uint8Array
  /** 1 on the zone's own ground pixels. */
  land: Uint8Array
  wilds: Bitmap
  mist: Bitmap[]
  /** Centre of the zone's ground, in frame pixels. */
  center: ScreenPoint
}

const overlays = new WeakMap<MapFrame, Map<ExpansionZoneId, ZoneOverlay>>()

/** Coastal band the scrub leaves open, so the beach and rocks keep the island's shape. */
const openShore: Record<ExpansionZoneId, number> = {
  "driftwood-cove": 1.35,
  "mossback-rise": 0.8,
  "gull-point": 1.1,
}

/** How often the fog banks part over each zone, tuned so ~80% of its ground stays veiled. */
const bankGaps: Record<ExpansionZoneId, number> = {
  "driftwood-cove": 0.22,
  "mossback-rise": 0.2,
  "gull-point": 0.27,
}

/** Chamfer distance, in tiles, from every raster sample to the zone's own land. */
const zoneDistances = new Map<number, Float32Array>()
export function zoneDistance(zi: number) {
  let d = zoneDistances.get(zi)
  if (d) return d
  const r = terrainRaster()
  const { width: w, height: h } = r
  d = new Float32Array(w * h)
  for (let k = 0; k < d.length; k++) d[k] = r.zone[k] === zi && r.S[k]! > 0 ? 0 : 1e6
  const diagonal = Math.SQRT2
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      let best = d[k]!
      if (i > 0) best = min(best, d[k - 1]! + 1)
      if (j > 0) {
        best = min(best, d[k - w]! + 1)
        if (i > 0) best = min(best, d[k - w - 1]! + diagonal)
        if (i < w - 1) best = min(best, d[k - w + 1]! + diagonal)
      }
      d[k] = best
    }
  for (let j = h - 1; j >= 0; j--)
    for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i
      let best = d[k]!
      if (i < w - 1) best = min(best, d[k + 1]! + 1)
      if (j < h - 1) {
        best = min(best, d[k + w]! + 1)
        if (i < w - 1) best = min(best, d[k + w + 1]! + diagonal)
        if (i > 0) best = min(best, d[k + w - 1]! + diagonal)
      }
      d[k] = best
    }
  for (let k = 0; k < d.length; k++) d[k] = d[k]! / RES
  zoneDistances.set(zi, d)
  return d
}

/**
 * How strongly a locked zone's mist covers neighbouring ground `d` tiles from it: fully up to
 * 1-1.5 tiles out (an fbm-wandering limit), then feathered over about half a tile.
 */
export function mistReach(d: number, u: number, v: number) {
  const limit = 1.25 + 0.3 * fbm(u, v, 2, 0.8, 751)
  return max(0, min(1, (limit - d) / 0.55))
}

function liftAt(u: number, v: number) {
  const r = terrainRaster()
  const k = sampleIndex(r, u, v)
  return k < 0 ? 0 : r.H[k]!
}

interface Lobe {
  cx: number
  cy: number
  rx: number
  ry: number
}

/** Overlays for one zone, cached per frame. `ground` is the painted island it sits on. */
export function zoneOverlay(frame: MapFrame, zone: ExpansionZoneId, ground: Bitmap): ZoneOverlay {
  let byZone = overlays.get(frame)
  if (!byZone) overlays.set(frame, (byZone = new Map()))
  const cached = byZone.get(zone)
  if (cached) return cached
  const surface = islandSurface(frame)
  const r = terrainRaster()
  const zi = ZONE_INDEX[zone]
  const distance = zoneDistance(zi)
  const { width: W, height: H } = surface

  // 1. How strongly the zone's art reaches each frame pixel: fully over its own land, rolling
  // 1-1.5 tiles over the neighbouring ground (the woods rim, another zone) and ~4px over the sea.
  const reach = new Float32Array(W * H)
  let x0 = W
  let y0 = H
  let x1 = -1
  let y1 = -1
  let sumX = 0
  let sumY = 0
  let count = 0
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x
      const idx = surface.owner[p]!
      if (idx < 0) continue
      const kind = surface.kind[p]
      let weight = 0
      if (kind !== SURFACE_SEA && surface.zone[p] === zi) {
        weight = 1
        sumX += x
        sumY += y
        count++
      } else {
        const d = distance[idx]!
        if (d > 2) continue
        if (kind === SURFACE_SEA) weight = (0.3 - d) / 0.3
        else weight = mistReach(d, sampleU(r, idx), sampleV(r, idx))
        weight = max(0, min(1, weight))
      }
      if (!weight) continue
      reach[p] = weight
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  const padUp = 12
  const ox = max(0, x0 - 4)
  const oy = max(0, y0 - padUp)
  const width = min(W, x1 + 5) - ox
  const height = min(H, y1 + 4) - oy
  const land = new Uint8Array(width * height)
  const hit = new Uint8Array(width * height)
  const mask = new Uint8Array(width * height)
  const weightAt = new Float32Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = (y + oy) * W + x + ox
      const i = y * width + x
      const kind = surface.kind[p]
      if ((kind === SURFACE_TOP || kind === SURFACE_FACE) && surface.zone[p] === zi) {
        land[i] = 1
        hit[i] = 1
      }
      weightAt[i] = reach[p]!
      if (reach[p]! > 0) mask[i] = 1
    }
  // Feathered edges fray in clumpy value noise (never an ordered dither) inside a gentle band.
  const shows = (i: number, x: number, y: number) => {
    const weight = weightAt[i]!
    return weight >= 1 || (weight > 0 && noise(x, y, 3, 739) * 0.9 + 0.05 < weight)
  }

  // 2. The wilds: untamed bramble thickets over the zone's interior, and every pixel under the
  // veil's cool tone shift; the veil itself feathers out over the neighbouring ground.
  const wilds = createBitmap(width, height)
  const baseColor: (string | undefined)[] = new Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (!mask[i]) continue
      const fx = x + ox
      const fy = y + oy
      const p = fy * W + fx
      const kind = surface.kind[p]
      if (kind !== SURFACE_TOP && kind !== SURFACE_FACE) continue
      if (!land[i] && !shows(i, fx, fy)) continue
      const idx = surface.owner[p]!
      let color: string | undefined
      if (
        land[i] &&
        kind === SURFACE_TOP &&
        r.S[idx]! > openShore[zone] + (noise(fx, fy, 6, 701) - 0.5) * 0.5 &&
        r.ground[idx] !== Ground.Path
      ) {
        // Thickets gather in broad clumps; inside one, the gaps between bushes fill with shade.
        const thicket = noise(fx * 0.7, fy, 22, 702) + (noise(fx, fy, 7, 703) - 0.5) * 0.25
        if (thicket > 0.47)
          color = brambleColor(fx, fy, zone) ?? brambleRamp[thicket > 0.56 ? 0 : 1]
        else if (thicket > 0.4) color = brambleColor(fx, fy, zone)
      }
      const gi = p * 4
      if (!color && !ground.rgba[gi + 3]) continue
      baseColor[i] = color ?? rgbHex(ground.rgba, gi)
      put(wilds, x, y, veilTone(baseColor[i]!))
    }

  // 3. Sea-fog banks: clusters of 3-6 overlapping lobes summed into one scalar fog field and
  // thresholded into contiguous rolling banks over ~80% of the interior, leaving the odd pocket
  // of dark wildwood peeking through. Around the landmark the field thins rather than stopping,
  // so its silhouette peeks out of soft wisps instead of a cut-out clearing.
  const landmark = EXPANSION_ZONES.find(({ id }) => id === zone)!.landmark
  const mark = isoToScreen(frame, landmark.u, landmark.v, max(0, liftAt(landmark.u, landmark.v)))
  const lobes: Lobe[] = []
  const cellW = 26
  const cellH = 15
  for (let gy = floor(oy / cellH) - 1; gy * cellH < oy + height + cellH; gy++)
    for (let gx = floor(ox / cellW) - 1; gx * cellW < ox + width + cellW; gx++) {
      // A few broad gaps between banks, where the wildwood shows through.
      if (noise(gx * 1.3, gy * 2.2, 3, 720) < bankGaps[zone] || hash(gx, gy, 721) < 0.06) continue
      const cx = gx * cellW + 3 + hash(gx, gy, 722) * (cellW - 6)
      const cy = gy * cellH + 2 + hash(gx, gy, 723) * (cellH - 4)
      const li = round(cy) - oy
      const lj = round(cx) - ox
      if (li < 0 || lj < 0 || li >= height || lj >= width) continue
      if (weightAt[li * width + lj]! < 0.45) continue
      const size = 14 + hash(gx, gy, 724) * 10
      const cluster = 3 + floor(hash(gx, gy, 725) * 3.99)
      for (let k = 0; k < cluster; k++) {
        const a = hash(gx * 7 + k, gy, 726) * PI * 2
        const spread = k === 0 ? 0 : size * (0.5 + hash(gx, gy * 7 + k, 727) * 0.4)
        const rx = size * (k === 0 ? 1 : 0.55 + hash(gx + k, gy, 728) * 0.4)
        lobes.push({
          cx: cx + Math.cos(a) * spread,
          // Lobes heap up into crests and sit on a flatter base.
          cy: cy + Math.sin(a) * spread * 0.45 - (k ? rx * 0.15 : 0),
          rx,
          ry: rx * 0.62,
        })
      }
    }
  // The landmark's veil: thinnest over its crown, so it peeks out through drifting wisps.
  const thinAt = (x: number, y: number) => {
    const dx = (x + ox - mark.x) / 22
    const dy = (y + oy - (mark.y - 18)) / 20
    const d2 = dx * dx + dy * dy
    if (d2 >= 1) return 0
    return (1 - d2) * (0.75 + 0.25 * noise(x + ox, y + oy, 5, 736))
  }
  const mist: Bitmap[] = []
  const drift = [0, 1, 2, 1]
  const F = new Float32Array(width * height)
  const thin = new Float32Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) thin[y * width + x] = thinAt(x, y)
  // The bank's edge billows: a gently noise-perturbed threshold, never a ruled outline.
  const threshold = new Float32Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      threshold[y * width + x] = 0.2 + (noise(x + ox, y + oy, 7, 737) - 0.5) * 0.1
  for (let f = 0; f < MIST_FRAMES; f++) {
    const shift = drift[f]! * 2
    F.fill(0)
    for (const lobe of lobes) {
      const cx = lobe.cx + shift - ox
      const cy = lobe.cy - oy
      for (let y = max(0, floor(cy - lobe.ry)); y <= min(height - 1, cy + lobe.ry); y++)
        for (let x = max(0, floor(cx - lobe.rx)); x <= min(width - 1, cx + lobe.rx); x++) {
          const nx = (x + 0.5 - cx) / lobe.rx
          const ny = (y + 0.5 - cy) / lobe.ry
          const d2 = nx * nx + ny * ny
          if (d2 >= 1) continue
          const i = y * width + x
          F[i] = F[i]! + (1 - d2) * (1 - d2)
        }
    }
    for (let i = 0; i < F.length; i++) if (thin[i]) F[i] = F[i]! * (1 - 0.85 * thin[i]!)
    const fogAt = (x: number, y: number) =>
      x >= 0 &&
      y >= 0 &&
      x < width &&
      y < height &&
      F[y * width + x]! >= threshold[y * width + x]! &&
      mask[y * width + x] === 1
    // The unified field, capped so a dense bank's interior reads as one smooth body.
    const level = (x: number, y: number) =>
      min(1.3, F[max(0, min(height - 1, y)) * width + max(0, min(width - 1, x))]!)
    const frameBitmap = createBitmap(width, height)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        if (!mask[i]) continue
        const fx = x + ox
        const fy = y + oy
        if (!fogAt(x, y)) {
          // A one-step-darker cast shadow on the ground, offset down-right of each bank.
          if (fogAt(x - 3, y - 4) && baseColor[i] && shows(i, fx, fy))
            put(frameBitmap, x, y, veilTone(baseColor[i]!, 2))
          continue
        }
        if (!shows(i, fx, fy)) continue
        let color: string
        // Only the bank's outer, south-facing rim takes the flat shaded underside.
        if (!fogAt(x, y + 1)) color = mistTones[3]
        else if (!fogAt(x, y + 2)) color = mistTones[2]
        // The lit crest along the bank's upper and upper-left rim.
        else if (!fogAt(x, y - 1) || !fogAt(x, y - 2) || !fogAt(x - 1, y - 1)) color = mistTones[0]
        else {
          // Inside, the summed field's own slope shades gentle billows: lit where it rises
          // towards the upper left, shaded where it falls away down-right. No lobe outlines.
          const gx = level(x + 1, y) - level(x - 2, y)
          const gy = level(x, y + 1) - level(x, y - 2)
          const lit = (gx * 0.5 + gy * 0.85) * 5 + (noise(fx, fy, 9, 738) - 0.5) * 0.25
          color = lit > 0.3 ? mistTones[0] : lit < -0.34 ? mistTones[2] : mistTones[1]
        }
        put(frameBitmap, x, y, color)
      }
    // 4. Wisps: graceful tapered strokes, 1px at the tips and 3px through the middle, lit above
    // and shaded beneath, drifting faster than the banks.
    const wispShift = drift[f]! * 3
    for (let k = 0; k < 7; k++) {
      const wx = floor(hash(k, zi, 731) * width)
      const wy = floor(hash(k, zi, 732) * height)
      if (!weightAt[wy * width + wx] || weightAt[wy * width + wx]! < 1) continue
      const length = 18 + floor(hash(k, zi, 733) * 20)
      const bend = (hash(k, zi, 734) - 0.5) * 3
      for (let t = 0; t < length; t++) {
        const s = t / (length - 1)
        const thick = 1 + round(2 * sin(PI * s) ** 1.2)
        const x = wx + t + wispShift
        const top = wy + round(sin(PI * s) * bend) - (thick >> 1)
        for (let dy = 0; dy < thick; dy++) {
          const y = top + dy
          if (x < 0 || y < 0 || x >= width || y >= height || !mask[y * width + x]) continue
          put(
            frameBitmap,
            x,
            y,
            thick === 1
              ? mistTones[1]
              : dy === 0
                ? mistTones[0]
                : dy === thick - 1
                  ? mistTones[2]
                  : mistTones[1],
          )
        }
      }
    }
    mist.push(frameBitmap)
  }
  const overlay: ZoneOverlay = {
    zone,
    x: ox,
    y: oy,
    width,
    height,
    mask,
    hit,
    land,
    wilds,
    mist,
    center: count ? { x: round(sumX / count), y: round(sumY / count) } : { x: ox, y: oy },
  }
  byZone.set(zone, overlay)
  return overlay
}

/** True when a frame pixel lies on the zone's own ground (its tap target while locked). */
export function overlayHit(overlay: ZoneOverlay, x: number, y: number) {
  const px = floor(x) - overlay.x
  const py = floor(y) - overlay.y
  if (px < 0 || py < 0 || px >= overlay.width || py >= overlay.height) return false
  return overlay.hit[py * overlay.width + px] === 1
}

export interface RevealFrame {
  wilds: Bitmap
  mist: Bitmap
}

const reveals = new WeakMap<ZoneOverlay, RevealFrame[]>()

/**
 * The clearing wave: REVEAL_STEPS bitmaps where scrub and mist recede from the trailhead
 * outward. The front is eroded by layered value noise, like real drifting fog thinning out:
 * ragged tongues and pockets, never an ordered checker. Step 0 is the full overlay; the last is
 * empty.
 */
export function revealFrames(overlay: ZoneOverlay, origin: ScreenPoint): RevealFrame[] {
  const hit = reveals.get(overlay)
  if (hit) return hit
  const { width, height } = overlay
  const ox = origin.x - overlay.x
  const oy = origin.y - overlay.y
  let far = 1
  for (const [cx, cy] of [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ] as const)
    far = max(far, sqrt((cx - ox) ** 2 + ((cy - oy) * 1.6) ** 2))
  const time = new Float32Array(width * height)
  const wisp = new Float32Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const fx = x + overlay.x
      const fy = y + overlay.y
      const t = sqrt((x - ox) ** 2 + ((y - oy) * 1.6) ** 2) / far
      time[y * width + x] =
        t +
        (noise(fx, fy, 14, 741) - 0.5) * 0.24 +
        (noise(fx, fy * 1.4, 6, 742) - 0.5) * 0.12 +
        (noise(fx, fy, 2.5, 743) - 0.5) * 0.05
      wisp[y * width + x] = noise(fx * 0.8, fy * 1.6, 4, 744)
    }
  const frames: RevealFrame[] = []
  for (let step = 0; step <= REVEAL_STEPS; step++) {
    const threshold = (step / REVEAL_STEPS - 0.04) * 1.15
    const wilds = createBitmap(width, height)
    const mist = createBitmap(width, height)
    for (let i = 0; i < width * height; i++) {
      const lead = time[i]! - threshold
      if (lead < 0) continue
      const a = i * 4
      // Mist lingers a beat behind the scrub.
      if (lead >= 0.06 && overlay.wilds.rgba[a + 3])
        wilds.rgba.set(overlay.wilds.rgba.subarray(a, a + 4), a)
      // Along the front the fog frays into tongues before it lifts.
      if (step && lead < 0.07 && wisp[i]! < 0.35 + (0.07 - lead) * 4) continue
      if (overlay.mist[0]!.rgba[a + 3]) mist.rgba.set(overlay.mist[0]!.rgba.subarray(a, a + 4), a)
    }
    frames.push({ wilds, mist })
  }
  reveals.set(overlay, frames)
  return frames
}

// --- In-world UI art -----------------------------------------------------------------------------

const ink = "#3a2820"
const board = { pale: "#ab8155", light: "#c8a06c", shade: "#7a5538", top: "#d9b88a" } as const
const clay = { dark: "#8e3a26", mid: "#c8573a", light: "#e07a4a", glint: "#f6c39a" } as const
const paper = { light: "#fff9ed", mid: "#f3f0d8", shade: "#d8cba6" } as const

const art = new Map<string, Bitmap>()
function once(key: string, make: () => Bitmap) {
  let bitmap = art.get(key)
  if (!bitmap) art.set(key, (bitmap = make()))
  return bitmap
}

const padlock = ["..###..", ".#...#.", ".#...#.", "#######", "##.#.##", "###.###", "#######"]

/** A compass map-pin that bobs over a locked trailhead. 13 × 19, tip at the bottom centre. */
export function compassPin(): Bitmap {
  return once("pin", () => {
    const b = createBitmap(13, 19)
    for (let y = 0; y < 19; y++)
      for (let x = 0; x < 13; x++) {
        const nx = (x + 0.5 - 6.5) / 6
        const ny = (y + 0.5 - 6.5) / 6
        const head = nx * nx + ny * ny < 1
        const tail = y >= 10 && abs(x + 0.5 - 6.5) < (18.5 - y) * 0.42
        if (!head && !tail) continue
        const lit = -nx * 0.6 - ny * 0.7
        put(b, x, y, lit > 0.35 ? paper.light : lit > -0.25 ? paper.mid : paper.shade)
      }
    // Compass star with a clay north needle.
    for (const [x, y, c] of [
      [6, 2, clay.mid],
      [6, 3, clay.mid],
      [6, 4, clay.dark],
      [6, 8, "#405d46"],
      [6, 9, "#405d46"],
      [3, 6, "#405d46"],
      [4, 6, "#405d46"],
      [8, 6, "#405d46"],
      [9, 6, "#405d46"],
      [6, 6, ink],
      [5, 5, "#8a9a86"],
      [7, 7, "#8a9a86"],
      [7, 5, "#8a9a86"],
      [5, 7, "#8a9a86"],
    ] as const)
      put(b, x, y, c)
    outline(b, "#3b2a2e")
    return b
  })
}

/** Zoomed-out plaque: the zone's name burnt into a board, with a padlock or a clay "!". */
export function zonePlaque(name: string, eligible: boolean): Bitmap {
  return once(`plaque-${name}-${eligible}`, () => {
    const text = name.toUpperCase()
    const textW = signTextWidth(text)
    const W = textW + 22
    const H = 15
    const b = createBitmap(W + 2, H + 2)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if ((x === 0 || x === W - 1) && (y === 0 || y === H - 1)) continue
        put(
          b,
          x + 1,
          y + 1,
          y === 0
            ? board.top
            : y === H - 1
              ? board.shade
              : hash(x, y, 751) > 0.92
                ? board.light
                : board.pale,
        )
      }
    if (eligible) {
      for (let y = 3; y < 12; y++)
        for (let x = 4; x < 11; x++) {
          const nx = (x + 0.5 - 7.5) / 3.6
          const ny = (y + 0.5 - 7.5) / 4.6
          if (nx * nx + ny * ny < 1) put(b, x, y, nx + ny < -0.4 ? clay.light : clay.mid)
        }
      for (const y of [5, 6, 7, 8, 10]) put(b, 7, y, paper.light)
    } else {
      padlock.forEach((row, gy) =>
        [...row].forEach((cell, gx) => {
          if (cell === "#")
            put(b, 4 + gx, 4 + gy, gy < 3 ? "#7d8a84" : gx < 3 ? "#d9b04a" : "#b08a2e")
        }),
      )
    }
    drawSignText(b, text, 15, 4, ink, board.top)
    outline(b, "#3b2a2e")
    return b
  })
}

/** "<ZONE NAME> · DISCOVERED" on a paper ribbon with folded clay tails. */
export function discoveryBanner(name: string): Bitmap {
  return once(`banner-${name}`, () => {
    const text = `${name.toUpperCase()} · DISCOVERED`
    const textW = signTextWidth(text)
    const W = textW + 16
    const H = 15
    const tail = 7
    const b = createBitmap(W + tail * 2 + 2, H + 6)
    // Folded tails behind the ribbon.
    for (let y = 0; y < H - 2; y++)
      for (let x = 0; x < tail + 2; x++) {
        const notch = abs(y - (H - 3) / 2) < (tail - x) * 0.7 && x < 3
        if (notch) continue
        put(b, x + 1, y + 5, y === 0 ? clay.light : clay.mid)
        put(b, W + tail * 2 - x, y + 5, y === 0 ? clay.light : clay.mid)
      }
    for (const x of [tail + 1, W + tail - 1])
      for (let y = H + 1; y < H + 3; y++) put(b, x, y, clay.dark)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const edge = y === 0 || y === H - 1
        put(
          b,
          tail + 1 + x,
          y + 1,
          edge ? clay.mid : y === 1 ? paper.light : y === H - 2 ? paper.shade : paper.mid,
        )
      }
    // A pair of sparkles on the ribbon ends.
    for (const sx of [tail + 4, tail + W - 5]) {
      put(b, sx, 7, clay.glint)
      put(b, sx, 9, clay.glint)
      put(b, sx - 1, 8, clay.glint)
      put(b, sx + 1, 8, clay.glint)
      put(b, sx, 8, paper.light)
    }
    drawSignText(b, text, tail + 9, 5, "#344b3d", paper.shade)
    outline(b, "#3b2a2e")
    return b
  })
}

function puffColor(nx: number, ny: number, d: number, x: number, y: number) {
  // Checkerboard edge instead of a soft falloff.
  if (d > 0.84 && bayerAt(x, y) > (1 - d) / 0.16) return undefined
  const lit = -nx * 0.5 - ny * 0.8 + sqrt(max(0, 1 - d * d)) * 0.55
  return lit > 0.72
    ? mistTones[0]
    : lit > 0.3
      ? mistTones[1]
      : lit > -0.12
        ? mistTones[2]
        : mistTones[3]
}

// --- Passage curtain ---------------------------------------------------------------------------

export const CURTAIN = { edge: 40, tileW: 64, tileH: 48 } as const

/** A seamless body of rolling sea-mist: dome-lit puffs that wrap at the tile edges. */
export function mistBodyTile(): Bitmap {
  return once("mist-body", () => {
    const { tileW: W, tileH: H } = CURTAIN
    const b = createBitmap(W, H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(b, x, y, mistTones[1])
    const puffs = [
      [8, 8, 11],
      [34, 6, 13],
      [54, 14, 10],
      [20, 26, 12],
      [46, 32, 14],
      [6, 40, 10],
      [30, 44, 9],
    ] as const
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let best = Infinity
        let color: string | undefined
        for (const [cx, cy, r] of puffs)
          for (const [ox, oy] of [
            [0, 0],
            [W, 0],
            [-W, 0],
            [0, H],
            [0, -H],
          ] as const) {
            const nx = (x + 0.5 - cx - ox) / r
            const ny = (y + 0.5 - cy - oy) / (r * 0.6)
            const d = sqrt(nx * nx + ny * ny)
            if (d >= 1 || d * 0.5 - (cy + oy) * 0.03 >= best) continue
            best = d * 0.5 - (cy + oy) * 0.03
            color = puffColor(nx, ny, d, x, y) ?? mistTones[2]
          }
        if (color) put(b, x, y, color)
      }
    return b
  })
}

/**
 * The curtain's leading edge: opaque on one side, breaking up through a Bayer ramp and a row of
 * puffs to clear on the other. `opaqueRight` for the departing sweep (mist arrives from the right).
 */
export function curtainEdgeTile(opaqueRight: boolean): Bitmap {
  return once(`mist-edge-${opaqueRight}`, () => {
    const { edge: W, tileH: H } = CURTAIN
    const body = mistBodyTile()
    const b = createBitmap(W, H)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const across = opaqueRight ? x : W - 1 - x
        // Puffy lobes along the edge, so it reads as cloud rather than a wipe.
        const lobe =
          6 * Math.sin((y / H) * Math.PI * 2 * 2) + 4 * Math.sin((y / H) * Math.PI * 2 * 3 + 1)
        const density = (across + lobe) / (W * 0.8)
        if (density <= 0) continue
        if (density < 1 && bayerAt(x, y) > density) continue
        const i = (y * CURTAIN.tileW + (x % CURTAIN.tileW)) * 4
        const color = density < 0.35 ? mistTones[0] : density < 0.6 ? mistTones[1] : undefined
        if (color) put(b, x, y, color)
        else put(b, x, y, [body.rgba[i]!, body.rgba[i + 1]!, body.rgba[i + 2]!])
      }
    return b
  })
}

/** "TO <NAME>": a paper ribbon with a tiny compass, shown while the mist covers the swap. */
export function passageCard(name: string): Bitmap {
  return once(`passage-${name}`, () => {
    const text = `TO ${name.toUpperCase()}`
    const textW = min(signTextWidth(text), 150)
    const W = textW + 26
    const H = 17
    const b = createBitmap(W + 2, H + 2)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if ((x === 0 || x === W - 1) && (y === 0 || y === H - 1)) continue
        put(
          b,
          x + 1,
          y + 1,
          y === 0 ? paper.light : y === H - 1 ? paper.shade : y === 1 ? paper.light : paper.mid,
        )
      }
    // Compass rose.
    for (const [x, y, c] of [
      [8, 3, clay.mid],
      [8, 4, clay.mid],
      [8, 5, clay.dark],
      [8, 7, ink],
      [8, 9, "#405d46"],
      [8, 10, "#405d46"],
      [5, 7, "#405d46"],
      [6, 7, "#405d46"],
      [10, 7, "#405d46"],
      [11, 7, "#405d46"],
      [8, 11, "#405d46"],
    ] as const)
      put(b, x, y, c)
    drawSignText(b, text, 16, 5, "#344b3d", paper.shade)
    outline(b, "#3b2a2e")
    return b
  })
}
