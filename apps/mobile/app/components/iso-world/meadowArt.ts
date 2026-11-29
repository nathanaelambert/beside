import { hash, noise } from "./bitmap"

/** Low-contrast olive beds; the flowers and the sunlit tree crowns stay brightest. */
export const meadowRamps = {
  grass: ["#698343", "#738d47", "#7d984d", "#86a153", "#8faa58"],
  forest: ["#3e5836", "#48643a", "#506f3e", "#5d7943"],
} as const

const blades = [
  ["....+", "+..+.", ".+.+.", ".xxx."],
  ["..+..", "+.+..", ".++..", ".xxx."],
  ["...+.", "+..+.", ".++.+", ".xxx."],
] as const

/** Tufts are painted on the existing top face, not placed as objects. */
export function meadowSurfaceColor(
  x: number,
  y: number,
  forest: boolean,
  rim: boolean,
  quietLawn = false,
) {
  const tones: readonly string[] = forest ? meadowRamps.forest : meadowRamps.grass
  const quiet = quietLawn && !forest
  const broad = noise(x + y * 0.45, y, 38, 81)
  const local = noise(x, y, 8, 148)
  // Keep the woodland shading intact. The lawn has quieter, broader planes.
  const patch = quiet
    ? 0.49 + (broad - 0.5) * 0.47 + (local - 0.5) * 0.24
    : 0.48 + (broad - 0.5) * 0.42 + (local - 0.5) * 0.38
  const last = tones.length - 1
  const level = patch * tones.length
  const transition = Math.abs(level - Math.round(level)) < 0.12
  // Break a few one-pixel edges between tones without producing new colors:
  // seasonal islands still swap this exact grass ramp.
  const soften = quiet && transition && hash(x >> 1, y >> 1, 119) > 0.68
  const bed = Math.min(last, Math.floor(level + (soften ? 0.12 : 0)))
  if (rim) return tones[Math.min(last, bed + 1)]!

  // Stagger and jitter these little groups in ground coordinates, across tile seams.
  const row = Math.floor(y / 8)
  const staggered = x + (row % 2) * 6
  const col = Math.floor(staggered / 13)
  const seed = hash(col, row, 112)
  const tuftThreshold = quiet ? (transition ? 0.61 : 0.76) : forest ? 0.29 : 0.44
  if (seed < tuftThreshold) return tones[bed]!
  const dx = staggered - col * 13 - 1 - Math.floor(hash(col, row, 113) * 7)
  const dy = y - row * 8 - 1 - Math.floor(hash(col, row, 114) * 3)
  const stroke = blades[Math.floor(seed * blades.length)]?.[dy]?.[dx]
  if (stroke === "+") {
    const highlight = !quiet && !forest && seed > 0.7 ? 2 : 1
    return tones[Math.min(last, bed + highlight)]!
  }
  if (stroke === "x" && (!quiet || transition)) return tones[Math.max(0, bed - 1)]!
  return tones[bed]!
}
