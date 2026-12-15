import { hash, noise } from "./bitmap"

const { abs, floor, max, min, round } = Math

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
    ? 0.49 + (broad - 0.5) * 0.6 + (local - 0.5) * 0.3
    : 0.48 + (broad - 0.5) * 0.42 + (local - 0.5) * 0.38
  const last = tones.length - 1
  const level = patch * tones.length
  const transition = abs(level - round(level)) < 0.12
  // Break a few one-pixel edges between tones without producing new colors:
  // seasonal islands still swap this exact grass ramp.
  const soften = quiet && transition && hash(x >> 1, y >> 1, 119) > 0.68
  const bed = min(last, floor(level + (soften ? 0.12 : 0)))
  if (rim) return tones[min(last, bed + 1)]!
  if (quiet) {
    const accent = lawnAccentColor(x, y)
    if (accent) return accent
  }

  // Stagger and jitter these little groups in ground coordinates, across tile seams.
  const row = floor(y / 8)
  const staggered = x + (row % 2) * 6
  const col = floor(staggered / 13)
  const seed = hash(col, row, 112)
  const tuftThreshold = quiet ? (transition ? 0.61 : 0.76) : forest ? 0.29 : 0.44
  if (seed < tuftThreshold) return tones[bed]!
  const dx = staggered - col * 13 - 1 - floor(hash(col, row, 113) * 7)
  const dy = y - row * 8 - 1 - floor(hash(col, row, 114) * 3)
  const stroke = blades[floor(seed * blades.length)]?.[dy]?.[dx]
  if (stroke === "+") {
    const highlight = !quiet && !forest && seed > 0.7 ? 2 : 1
    return tones[min(last, bed + highlight)]!
  }
  if (stroke === "x" && (!quiet || transition)) return tones[max(0, bed - 1)]!
  return tones[bed]!
}

/** Clover and wildflowers in the home lawn: sparse organic clumps, never a regular grid. */
export const lawnAccents = {
  clover: "#5c7a3a",
  cloverLight: "#9bb95f",
  daisy: "#f3eedc",
  daisyEye: "#e2b84a",
  buttercup: "#e8cf5a",
} as const

function lawnAccentColor(x: number, y: number): string | undefined {
  // Clover drifts: three-leaf sprigs (a lit leaf over a dark heel) inside broad patches.
  const drift = noise(x * 0.9, y * 1.4, 17, 161)
  if (drift > 0.66) {
    const row = floor(y / 3)
    const col = floor((x + (row % 2) * 2) / 4)
    const seed = hash(col, row, 162)
    if (seed < (drift - 0.66) * 4.2) {
      const dx = x + (row % 2) * 2 - col * 4 - 1
      const dy = y - row * 3
      if (dy === 0 && dx === 1) return lawnAccents.cloverLight
      if (dy === 1 && (dx === 0 || dx === 2))
        return seed < 0.08 ? lawnAccents.cloverLight : lawnAccents.clover
      if (dy === 1 && dx === 1) return lawnAccents.clover
    }
  }
  // Wildflower tufts, Poisson-spaced: at most one per 13 × 9 cell, kept off the cell edges.
  const row = floor(y / 9)
  const col = floor((x + (row % 2) * 6) / 13)
  const seed = hash(col, row, 163)
  if (seed > 0.86) {
    const fx = col * 13 - (row % 2) * 6 + 3 + floor(hash(col, row, 164) * 7)
    const fy = row * 9 + 2 + floor(hash(col, row, 165) * 5)
    const daisy = seed > 0.93
    if (x === fx && y === fy) return daisy ? lawnAccents.daisyEye : lawnAccents.buttercup
    if (daisy && abs(x - fx) + abs(y - fy) === 1 && y <= fy) return lawnAccents.daisy
    if (x === fx && y === fy + 1) return lawnAccents.clover
  }
  return undefined
}

// --- Organic island grounds ----------------------------------------------------------------
// Every regional ramp is a fixed list of exact colours, so seasonal islands can swap them and
// zone seams can be Bayer-dithered between neighbours without inventing in-between RGB.

/** Rich mossy woodland floor under the rim trees: moss beds, leaf litter, fern sprigs, roots. */
export const woodlandRamp = ["#3a5233", "#425c37", "#4b663b", "#56713f", "#62804a"] as const
export const woodlandAccents = { litter: "#6e6a3e", fern: "#7c9a4f", root: "#33472f" } as const

/** Marram dunes above Driftwood Cove: sun-bleached olive blades over warm sand. */
export const duneRamp = ["#7f8b4c", "#8f9a57", "#a0a862", "#b2b56f", "#c6c483"] as const
/** Lush moss on Mossback Rise; the terraces catch more sun the higher they climb. */
export const mossRamp = ["#4c7140", "#577d45", "#64894b", "#709752", "#80a55c", "#93b468"] as const
/** Granite heath on Gull Point: wiry olive-grey turf, heather and sea-pinks. */
export const heathRamp = ["#5f6c4a", "#6b7853", "#78845b", "#859063", "#949e6e"] as const
export const heathAccents = {
  /** Muted olive-mauve heather cushions: lit crown, body and shaded underside. */
  heather: "#7f6d70",
  heatherLight: "#9c898a",
  heatherShade: "#5e5a4b",
  seaPink: "#e59ab0",
  seaPinkLight: "#f4c6d1",
  lichen: "#b9b58a",
} as const

/**
 * Two bridge tones per biome, shared by its ecotone with the woodland floor and the meadow, so
 * the transitions dither through real in-between greens instead of jumping between ramps.
 */
export const ecotoneBridge = {
  "core": ["#5a7540", "#66804a"],
  "driftwood-cove": ["#667a42", "#7b874b"],
  "mossback-rise": ["#4f6c3c", "#5e7c45"],
  "gull-point": ["#4e6440", "#5d6d48"],
} as const

/** Dark, stratified limestone on Mossback's terrace risers. */
export const riserStone = ["#3b4239", "#495045", "#575e51", "#676c5d", "#7a7d6a"] as const
/** The 1px dark crack between Worley rock plates, per rock. */
export const rockCrack = { limestone: "#6e6957", granite: "#4f554e", sandstone: "#7a6650" } as const
export const fernAccents = { frond: "#8db262", frondDark: "#5f8a45" } as const
export const gorseAccents = { bloom: "#e8bf45", bloomLight: "#f6dc7f" } as const

/** Beach sand from dry crest to the wet swash line. */
export const beachRamp = ["#cbb482", "#d8c497", "#e4d3ab", "#efe2c0"] as const
export const wetSandRamp = ["#a99d77", "#958f6f", "#7f816a"] as const
/** Pale, flat rock tops along the shore bands. */
export const limestoneTop = ["#a39a80", "#b8ae94", "#cbc2a8", "#dbd3ba"] as const
export const graniteTop = ["#767c73", "#8a9086", "#a0a497", "#b6b9aa"] as const
export const sandstoneTop = ["#ad9470", "#c0a77f", "#d0b98f", "#dfcaa2"] as const
/** Packed sand and gravel trails through the expansions. */
export const sandTrail = ["#b39a6d", "#c4ab7d", "#d3bc8f"] as const
export const gravelTrail = ["#8c8a78", "#a19e8b", "#b6b29d", "#7a7868"] as const

const bayer4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const
/** 4 × 4 ordered-dither threshold in [0, 1). */
export const bayer = (x: number, y: number) => (bayer4[(y & 3) * 4 + (x & 3)]! + 0.5) / 16

/** Woodland floor at ground level: dark moss beds broken by litter, fern sprigs and roots. */
export function woodlandFloorColor(x: number, y: number) {
  const broad = noise(x + y * 0.5, y, 14, 301)
  const fine = noise(x, y, 5, 302)
  const level = max(0, min(4, floor((broad * 0.7 + fine * 0.3) * 5.2 - 0.3)))
  const speck = hash(x, y, 303)
  if (speck > 0.985) return woodlandAccents.litter
  // Little fern sprigs: a lit stroke with a dark heel, staggered across tile seams.
  const row = floor(y / 6)
  const col = floor((x + (row % 2) * 4) / 9)
  const seed = hash(col, row, 304)
  if (seed > 0.62) {
    const dx = x + (row % 2) * 4 - col * 9 - 2 - floor(hash(col, row, 305) * 4)
    const dy = y - row * 6 - 1
    if (dy === 0 && (dx === 1 || dx === 3)) return woodlandAccents.fern
    if (dy === 1 && dx >= 1 && dx <= 3) return dx === 2 ? woodlandAccents.fern : woodlandRamp[3]
    if (dy === 2 && dx === 2) return woodlandAccents.root
  }
  if (speck < 0.02) return woodlandAccents.root
  return woodlandRamp[level]!
}

/** A ramp tone with stroked tufts, as on the meadow, for any regional grass. */
export function tuftedColor(
  tones: readonly string[],
  x: number,
  y: number,
  bias: number,
  seed: number,
  tuftRate = 0.5,
) {
  const broad = noise(x + y * 0.45, y, 30, seed)
  const local = noise(x, y, 7, seed + 1)
  const last = tones.length - 1
  const level = max(
    0,
    min(last, floor((0.5 + (broad - 0.5) * 0.5 + (local - 0.5) * 0.35 + bias) * tones.length)),
  )
  const row = floor(y / 7)
  const staggered = x + (row % 2) * 5
  const col = floor(staggered / 11)
  const tuft = hash(col, row, seed + 2)
  if (tuft > tuftRate) return tones[level]!
  const dx = staggered - col * 11 - 1 - floor(hash(col, row, seed + 3) * 6)
  const dy = y - row * 7 - 1 - floor(hash(col, row, seed + 4) * 2)
  const stroke = blades[floor(tuft * 2 * blades.length) % blades.length]?.[dy]?.[dx]
  if (stroke === "+") return tones[min(last, level + 1)]!
  if (stroke === "x") return tones[max(0, level - 1)]!
  return tones[level]!
}

/** Tall marram blades: long vertical strokes leaning with the wind, over sand. */
export function duneGrassColor(x: number, y: number, sandiness: number) {
  const sand = beachRamp[min(3, 1 + floor(noise(x, y, 9, 311) * 2.6))]!
  const clump = noise(x * 0.8, y * 1.4, 10, 312)
  const dense = clump - sandiness * 0.55
  // Each blade is a 1px stroke, 3-5px tall, leaning one pixel to the east as it rises.
  const lane = x + floor(y / 3)
  const blade = hash(lane, floor(y / 4), 313)
  if (dense > 0.42 || (dense > 0.18 && blade > 0.45)) {
    const tone = blade > 0.82 ? 4 : blade > 0.55 ? 3 : blade > 0.25 ? 2 : 1
    if ((y & 3) === 3 && blade < 0.5) return duneRamp[0]
    return duneRamp[min(4, tone + (dense > 0.6 ? 0 : -1))]!
  }
  if (dense > 0.02 && hash(x, y, 314) > 0.7) return duneRamp[2]
  return sand
}

/** Sand from the dune foot to the swash: shore-parallel ripples and a dark wet band. */
export function beachSandColor(x: number, y: number, distance: number, along: number) {
  if (distance < 0.1) return wetSandRamp[distance < 0.05 ? 2 : 1]!
  if (distance < 0.22) return hash(x, y, 321) > 0.6 ? wetSandRamp[0] : wetSandRamp[1]
  const ripple = (distance * 9 + noise(along * 3, distance, 2, 322) * 1.6) % 1
  if (ripple < 0.12 && hash(x >> 1, y, 323) > 0.25) return beachRamp[0]
  if (ripple > 0.88) return beachRamp[3]
  const shell = hash(x, y, 324)
  if (shell > 0.993) return "#f6efe0"
  return beachRamp[noise(x, y, 6, 325) > 0.55 ? 2 : 1]!
}

/** Moss grass on Mossback Rise, brighter on each sunlit terrace. */
export function mossGrassColor(x: number, y: number, height: number) {
  const fern = hash(x >> 1, y, 331)
  const color = tuftedColor(
    mossRamp,
    x,
    y,
    height >= 16 ? 0.16 : height >= 8 ? 0.08 : -0.06,
    332,
    0.55,
  )
  if (fern > 0.992) return fernAccents.frond
  return color
}

/** Heath on Gull Point: wiry turf, cushioned heather in broad drifts, sea-pinks and lichen. */
export function heathColor(x: number, y: number) {
  // A broad 12-16px mask groups the heather; inside it, 3-5px cushions scattered on a loose
  // jittered grid that overlap into irregular clusters.
  const drift = noise(x * 0.85 + y * 0.25, y * 1.3, 16, 341) * 0.8 + noise(x, y, 5, 353) * 0.2
  if (drift > 0.57) {
    const density = 0.55 + (drift - 0.57) * 5
    let best = -Infinity
    let color: string | undefined
    const row0 = floor(y / 4)
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const row = row0 + dr
        const col = floor(x / 6) + dc
        if (hash(col, row, 345) > density) continue
        const cx = col * 6 + 3 + (hash(col, row, 346) - 0.5) * 4.5
        const cy = row * 4 + 2 + (hash(col, row, 351) - 0.5) * 2.4
        const rx = 1.7 + hash(col, row, 347) * 1.4
        const ry = 1.15 + hash(col, row, 348) * 0.7
        const nx = (x + 0.5 - cx) / rx
        const ny = (y + 0.5 - cy) / ry
        // A lumpy rim, so no two cushions share an outline.
        const d = nx * nx + ny * ny + (hash(x, y, 352) - 0.5) * 0.35
        // Nearer (lower) cushions overlap the ones behind.
        if (d < 1 && cy > best) {
          best = cy
          color =
            ny > 0.45
              ? heathAccents.heatherShade
              : nx + ny < -0.5
                ? heathAccents.heatherLight
                : heathAccents.heather
        } else if (d >= 1 && ny > 0.7 && ny < 1.8 && abs(nx) < 0.85 && best === -Infinity)
          color = heathRamp[0]
      }
    if (color) return color
  }
  // Sea-pinks, Poisson-spaced: one candidate per staggered 9 × 6 cell, kept off its edges.
  const prow = floor(y / 6)
  const pshift = (prow % 2) * 4
  const pcol = floor((x + pshift) / 9)
  if (hash(pcol, prow, 342) > 0.74) {
    const px = pcol * 9 - pshift + 2 + floor(hash(pcol, prow, 349) * 5)
    const py = prow * 6 + 1 + floor(hash(pcol, prow, 350) * 3)
    if (x === px && y === py) return heathAccents.seaPinkLight
    if ((x === px || x === px + 1) && y === py + 1) return heathAccents.seaPink
    if (x === px && y === py + 2) return heathRamp[0]
  }
  if (hash(x, y, 344) < 0.004) return heathAccents.lichen
  return tuftedColor(heathRamp, x, y, 0, 343, 0.48)
}
