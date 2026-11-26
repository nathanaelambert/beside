// Procedural pixel art for the island: the lighthouse (door open or shut, light on or off) and
// the harbour's pier layout per port level. Every pixel is painted from code.

import { createBitmap, hash, isSet, outline, put, type Bitmap } from "../iso-world/bitmap"
import type { Sprite } from "../iso-world/props"

const tower = {
  red: ["#a7392f", "#c64c3c", "#e06a55"],
  white: ["#cfc6b4", "#efe8d8", "#fffaf0"],
  stone: ["#6f797e", "#8a9397", "#a7aeb0"],
  iron: "#3b3634",
  ironLight: "#5d5552",
  door: ["#4a2e1f", "#6e4630", "#8b5a3c"],
  inside: "#20171a",
  glassOff: ["#33414d", "#4b5d6b"],
  glassOn: ["#f6c94f", "#ffe58a", "#fffbe0"],
  beam: "#fff2b0",
  outline: "#2f2528",
}

const cache = new Map<string, Sprite>()

/**
 * A red-and-white striped lighthouse standing on its tile's centre. Its door faces the camera.
 * With the light on, the lamp glows and two dithered beams reach out across the sea.
 */
export function lighthouse({ light, doorOpen }: { light: boolean; doorOpen: boolean }): Sprite {
  const key = `${light}-${doorOpen}`
  const cached = cache.get(key)
  if (cached) return cached
  const W = 72
  const H = 76
  const ax = W / 2
  const ay = H - 6
  const bitmap = createBitmap(W, H)
  const body = createBitmap(W, H)

  // Stone footing, flattened to sit on the iso ground.
  for (let y = -4; y <= 2; y++)
    for (let x = -10; x <= 10; x++) {
      if ((x / 10.5) ** 2 + (y / 4.5) ** 2 > 1) continue
      const tone = y < -1 ? 2 : y < 1 ? 1 : 0
      put(body, ax + x, ay + y, tower.stone[hash(x, y, 3) > 0.85 ? Math.max(0, tone - 1) : tone]!)
    }

  // The tapered tower: 7 px half-width at the base, 5 at the gallery, in 6 px bands.
  const baseY = ay - 1
  const topY = ay - 40
  for (let y = topY; y <= baseY; y++) {
    const t = (baseY - y) / (baseY - topY)
    const half = Math.round(7.5 - t * 2.5)
    const band = Math.floor((baseY - y) / 7) % 2 === 0 ? tower.red : tower.white
    for (let x = -half; x < half; x++) {
      const across = (x + half) / (half * 2)
      const tone = across < 0.28 ? 2 : across > 0.72 ? 0 : 1
      put(body, ax + x, y, band[tone]!)
    }
  }

  // Door at the foot of the tower, with a little arch.
  const doorTop = baseY - 9
  for (let y = doorTop; y <= baseY; y++)
    for (let x = -2; x <= 2; x++) {
      if (y === doorTop && Math.abs(x) === 2) continue
      put(body, ax + x, y, doorOpen ? tower.inside : tower.door[x === -2 ? 2 : x === 2 ? 0 : 1]!)
    }
  if (doorOpen)
    // The open leaf, swung out to the left against the wall.
    for (let y = doorTop + 1; y <= baseY; y++) {
      put(body, ax - 4, y, tower.door[2]!)
      put(body, ax - 3, y, tower.door[1]!)
    }
  else put(body, ax + 1, doorTop + 5, "#d9b45c")

  // A small window halfway up.
  for (let y = ay - 26; y <= ay - 23; y++)
    for (let x = -1; x <= 0; x++)
      put(body, ax + x, y, light ? tower.glassOn[1]! : tower.glassOff[0]!)

  // Gallery: an iron walkway with a railing.
  const gallery = topY - 1
  for (let x = -8; x < 8; x++) {
    put(body, ax + x, gallery, tower.ironLight)
    put(body, ax + x, gallery + 1, tower.iron)
    if (x % 2 === 0 || x === 7) put(body, ax + x, gallery - 2, tower.iron)
    put(body, ax + x, gallery - 3, tower.iron)
  }
  for (let x = -8; x < 8; x += 3) put(body, ax + x, gallery - 1, tower.iron)

  // Lamp room: glass between iron mullions.
  const lampBottom = gallery - 1
  const lampTop = gallery - 9
  for (let y = lampTop; y <= lampBottom; y++)
    for (let x = -4; x < 4; x++) {
      const mullion = x === -4 || x === 3 || x === 0
      const glass = light
        ? Math.abs(x + 0.5) < 2 && y > lampTop + 2 && y < lampBottom - 1
          ? tower.glassOn[2]!
          : tower.glassOn[1]!
        : (x + y) % 5 === 0
          ? tower.glassOff[1]!
          : tower.glassOff[0]!
      put(body, ax + x, y, mullion ? tower.iron : glass)
    }

  // Domed red cap with a finial.
  for (let i = 0; i < 5; i++)
    for (let x = -(5 - i); x < 5 - i; x++)
      put(body, ax + x, lampTop - 1 - i, tower.red[x < -1 ? 2 : x > 1 ? 0 : 1]!)
  put(body, ax, lampTop - 6, tower.iron)
  put(body, ax - 1, lampTop - 7, tower.iron)
  put(body, ax, lampTop - 7, tower.iron)

  outline(body, tower.outline)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!isSet(body, x, y)) continue
      const i = (y * W + x) * 4
      bitmap.rgba.set(body.rgba.subarray(i, i + 4), i)
    }

  if (light) {
    // Two beams, widening away from the lamp, dithered so they read as light, not paint.
    const cy = Math.round((lampTop + lampBottom) / 2)
    for (const side of [-1, 1])
      for (let d = 6; d < W / 2; d++) {
        const spread = Math.floor((d - 4) / 4)
        for (let dy = -spread; dy <= spread; dy++) {
          const x = ax + side * d - (side > 0 ? 1 : 0)
          const y = cy + dy
          if ((x + y) % 2 !== 0 || isSet(bitmap, x, y)) continue
          if (d > W / 2 - 8 && hash(x, y, 5) > 0.5) continue
          put(bitmap, x, y, tower.beam)
        }
      }
  }

  const sprite = { bitmap, anchorX: ax, anchorY: ay }
  cache.set(key, sprite)
  return sprite
}

/** Rows of the harbour turned to pier planks at each port level (island cells). */
const PIERS: [number, number][][] = [
  // Level 1: a single short dock, straight out from the entrance.
  [[3, 4]],
  // Level 2: a walkway along the top and a second dock.
  [
    [4, 3],
    [5, 3],
    [5, 4],
  ],
  // Level 3: both docks reach further out, and the walkway runs west.
  [
    [2, 3],
    [3, 5],
    [5, 5],
  ],
  // Level 4 and up: a long breakwater on the east side.
  [
    [6, 3],
    [6, 4],
  ],
]

export const MAX_PORT_ART_LEVEL = PIERS.length

/** Port cells drawn as pier planks for a given level (they stay water for boats). */
export function pierCells(level: number) {
  return PIERS.slice(0, Math.max(1, Math.min(level, PIERS.length))).flat()
}

/** A mooring post with a pennant, standing at the port entrance. */
export function portPost(level: number): Sprite {
  const key = `post-${Math.min(level, MAX_PORT_ART_LEVEL)}`
  const cached = cache.get(key)
  if (cached) return cached
  const W = 16
  const H = 28
  const bitmap: Bitmap = createBitmap(W, H)
  const ax = 4
  const ay = H - 2
  for (let y = 4; y <= ay; y++) {
    put(bitmap, ax, y, "#5b3e29")
    put(bitmap, ax + 1, y, "#7a5538")
  }
  // One pennant stripe per level, up to the art's limit.
  const colors = ["#c64c3c", "#f2c96b", "#4b90ab", "#73a253"]
  const stripes = Math.min(level, MAX_PORT_ART_LEVEL)
  for (let i = 0; i < stripes; i++)
    for (let x = 0; x < 8 - i; x++) {
      put(bitmap, ax + 2 + x, 4 + i * 2, colors[i]!)
      put(bitmap, ax + 2 + x, 5 + i * 2, colors[i]!)
    }
  outline(bitmap, tower.outline)
  const sprite = { bitmap, anchorX: ax, anchorY: ay }
  cache.set(key, sprite)
  return sprite
}

/**
 * The "new" marker: a little cream plus sign afloat on a ring of foam, so the button reads as
 * something in the water rather than on the screen. Anchor = the waterline centre.
 */
export function plusFloat(): Sprite {
  const cached = cache.get("plus-float")
  if (cached) return cached
  const W = 17
  const H = 17
  const bitmap = createBitmap(W, H)
  const ax = 8
  const ay = 13
  // Foam ring, flattened onto the water.
  for (let x = -7; x <= 7; x++)
    for (let y = -2; y <= 2; y++) {
      const d = (x / 7.5) ** 2 + (y / 2.6) ** 2
      if (d <= 1 && d > 0.45) put(bitmap, ax + x, ay + y, (x + y) % 3 === 0 ? "#9fd2df" : "#e9f6ec")
    }
  // The plus, standing up out of the water.
  const plus = createBitmap(W, H)
  for (let i = -3; i <= 3; i++)
    for (let t = -1; t <= 0; t++) {
      put(plus, ax + i, ay - 6 + t, "#fff4cf")
      put(plus, ax + t, ay - 6 + i, "#fff4cf")
    }
  outline(plus, "#2f4434")
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (isSet(plus, x, y)) {
        const i = (y * W + x) * 4
        bitmap.rgba.set(plus.rgba.subarray(i, i + 4), i)
      }
  const sprite = { bitmap, anchorX: ax, anchorY: ay }
  cache.set("plus-float", sprite)
  return sprite
}

/** Pixel rectangles for a dashed outline of the diamond with these four corners. */
export function dashedDiamond(corners: { x: number; y: number }[]) {
  let d = ""
  for (let side = 0; side < 4; side++) {
    const a = corners[side]!
    const b = corners[(side + 1) % 4]!
    const steps = Math.round(Math.abs(b.x - a.x))
    for (let i = 0; i < steps; i++) {
      if (Math.floor(i / 3) % 2 === 1) continue
      const t = i / steps
      const x = Math.round(a.x + (b.x - a.x) * t)
      const y = Math.round(a.y + (b.y - a.y) * t)
      d += `M${x} ${y}h1v1h-1z`
    }
  }
  return d
}

/** The open ocean past your islands: darker, with more and longer crests. */
export const DEEP_SEA_TILE = { width: 64, height: 32 }
let deep: Bitmap | undefined
export function deepSeaTile(): Bitmap {
  if (deep) return deep
  const { width, height } = DEEP_SEA_TILE
  deep = createBitmap(width, height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      put(deep, x, y, (x + y * 2) % 5 === 0 && hash(x >> 2, y, 71) > 0.8 ? "#1f4552" : "#183a46")
  for (const [x, y, length] of [
    [4, 3, 8],
    [30, 7, 6],
    [48, 12, 9],
    [14, 16, 7],
    [40, 21, 8],
    [2, 26, 6],
    [56, 29, 5],
  ] as const) {
    for (let i = 0; i < length; i++)
      put(deep, (x + i) % width, y, i === 0 || i === length - 1 ? "#2c5a68" : "#4b7f8c")
    put(deep, (x + 1) % width, y - 1, "#2c5a68")
    put(deep, (x + length - 2) % width, y + 1, "#2c5a68")
  }
  return deep
}
