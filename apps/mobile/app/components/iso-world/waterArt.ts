import { createBitmap, hash, noise, put } from "./bitmap"

const tide = {
  deep: "#27535e",
  ocean: "#295661",
  swell: "#2d5963",
  pond: "#316e78",
  ripple: "#42828a",
  shelf: "#4e948f",
  breaker: "#82b5a7",
  foam: "#dce8d0",
} as const

/** Palette the shore spray without adding pixels to the existing foam mask. */
export function shoreFoamColor(x: number, y: number, drift: number) {
  const surge = noise(x, y, 10, 652)
  const crest = 1.1 + surge * 2.4
  if (drift > crest + 1.4) return tide.swell
  if (drift > crest + 0.5) return tide.ripple
  if (Math.abs(drift - crest) <= 0.85 && surge > 0.39)
    return surge > 0.59 ? tide.foam : tide.breaker
  return drift < 2 ? tide.shelf : tide.ripple
}

/** The near-bank tint follows the existing water cells, not a separate shore shape. */
export function pondWaterColor(x: number, y: number, bank: number) {
  const depth = bank + (noise(x, y, 7, 154) - 0.5) * 0.22
  const ripple = Math.floor(y + x * 0.16 + noise(x, y, 18, 71) * 3) % 8
  const group = hash(Math.floor(x / 6), Math.floor(y / 4), 95)
  if (depth < 0.048) return group > 0.68 ? tide.breaker : tide.shelf
  if (depth < 0.24) return ripple === 2 && group > 0.4 ? tide.breaker : tide.shelf
  if (ripple === 2 && group > 0.42) return tide.ripple
  return noise(x, y, 12, 27) > 0.47 ? tide.pond : tide.swell
}

/** Seamless, subdued currents offshore, where the foam is only an occasional glint. */
export function paintOpenWater(width: number, height: number) {
  const bitmap = createBitmap(width, height)
  const tau = Math.PI * 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width
      const v = (y + 0.5) / height
      const swell = Math.sin(tau * (3 * v + 0.15 * Math.sin(tau * u)))
      const crossing = Math.cos(tau * (5 * v - u))
      const surface = swell * 0.75 + crossing * 0.25
      put(bitmap, x, y, surface > 0.64 ? tide.swell : surface < -0.56 ? tide.deep : tide.ocean)
    }
  }
  for (const [x, y, length] of [
    [3, 4, 9],
    [31, 7, 11],
    [56, 12, 8],
    [14, 17, 9],
    [35, 22, 8],
    [1, 25, 6],
    [50, 29, 10],
  ] as const)
    for (let i = 0; i < length; i++) {
      if (i === length - 3) continue
      put(
        bitmap,
        (x + i) % width,
        (y + (i > length / 2 ? 1 : 0)) % height,
        i > 1 && i < length - 3 ? tide.ripple : tide.swell,
      )
    }
  return bitmap
}

// --- Organic shallows and shoreline foam -----------------------------------------------------

/** Shallow water per coast style, from the shore outward: sandy, ledge, crag and back coast. */
export const shallowRamps = {
  cove: ["#82c6b2", "#6cb6a6", "#56a199", "#448d8b", "#367a7d"],
  harbor: ["#5e9f97", "#4d8f8c", "#40807f", "#356f74", "#2f646b"],
  sandstone: ["#68a294", "#549189", "#45817f", "#387075", "#30646b"],
  crag: ["#4c8a86", "#3e7b7a", "#336d70", "#2d6168", "#2a5a63"],
  terrace: ["#56958e", "#468683", "#3a7778", "#326a70", "#2c5e67"],
} as const
export const shallowRipple = { cove: "#a3d6c2", other: "#6faaa0" } as const
/** Two offing tones that carry every shallow ramp down into the open sea's own blue-green. */
export const shallowOffing = ["#316c72", "#2d616a"] as const
export const kelp = ["#2e594b", "#3b6a52", "#4a7a58"] as const
export const foamTones = {
  crest: "#eef4e6",
  foam: "#dce8d0",
  wash: "#b5d6c6",
  breaker: "#8fc0b0",
} as const
