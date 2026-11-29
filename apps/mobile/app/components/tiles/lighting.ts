// How the island is lit at each time of day: where the sun is and its colour, the sky's light
// (all the shade gets), a colour grade over everything, how long and dark sun shadows fall, and
// where sunlight sparkling on the water seems to come from. The shader and the shadow casting
// both read these.

export type Vec3 = [number, number, number]

export interface Lighting {
  /** Toward the sun, in real units (x across, y toward you, z up). Unit length. */
  sunDir: Vec3
  sunColor: Vec3
  /** Sky light: all that reaches the shade. */
  ambient: Vec3
  /** Colour grade: multiplied into the darkest tones, and into the brightest. */
  gradeLow: Vec3
  gradeHigh: Vec3
  /** Longest sun shadow, in tiles. */
  shadowReach: number
  /** How dark sun shadows are where they start and where they end (0…1). */
  shadowStart: number
  shadowEnd: number
  /** How much of the sun a shadow takes away (0…1). */
  shadowDepth: number
  /** Where the sparkle on the water seems to come from (unit), and how tight the sparkles are. */
  glintDir: Vec3
  glintSharpness: number
  glintColor: Vec3
  /** The sky the water mirrors, multiplied into its colour. */
  waterTint: Vec3
  /** How dark the islands' shadows on the water are where they end (0…1). */
  cliffShadowEnd: number
}

const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}

/**
 * Noon: high on the front left, like the light painted into the tile pack. Shadows fall back
 * and to the right. The real sun is in front of the camera, where water can't mirror it to us,
 * so the sparkle comes from up and behind the water instead.
 */
export const DAY: Lighting = {
  sunDir: unit([-0.55, 0.32, 0.77]),
  sunColor: [0.78, 0.66, 0.5],
  ambient: [0.36, 0.4, 0.54],
  gradeLow: [1, 1, 1],
  gradeHigh: [1, 1, 1],
  shadowReach: 4.5,
  shadowStart: 0.9,
  shadowEnd: 0.15,
  shadowDepth: 0.8,
  glintDir: unit([-0.243, -0.803, 0.544]),
  glintSharpness: 1200,
  glintColor: [0.922, 0.929, 0.914],
  waterTint: [1, 1, 1],
  cliffShadowEnd: 0.15,
}

/**
 * Dusk: a very low sun behind the island, a little to the right. Long, dark shadows stretch
 * toward you; everything the sun touches turns orange, and the shade turns pink. The water
 * mirrors the low sun as a scatter of gold.
 */
export const DUSK: Lighting = {
  sunDir: unit([0.42, -0.9, 0.12]),
  sunColor: [1.2, 0.6, 0.26],
  ambient: [0.5, 0.33, 0.43],
  gradeLow: [1.06, 0.78, 0.95],
  gradeHigh: [1.08, 0.88, 0.66],
  shadowReach: 7,
  shadowStart: 1,
  shadowEnd: 0.6,
  shadowDepth: 0.95,
  // The sparkle comes from a little above the low sun, so the whole sea catches some gold.
  glintDir: unit([0.3, -0.86, 0.42]),
  glintSharpness: 700,
  glintColor: [1, 0.78, 0.42],
  waterTint: [1.45, 1.08, 1.12],
  cliffShadowEnd: 0.2,
}

/** Night: hardly any sun, a dim blue sky. Only lamps throw light (and glint on the water). */
export const NIGHT: Lighting = {
  ...DAY,
  sunColor: [0.06, 0.05, 0.04],
  ambient: [0.128, 0.161, 0.29],
  glintColor: [0, 0, 0],
}

const mixNumber = (a: number, b: number, t: number) => {
  "worklet"
  return a + (b - a) * t
}

const mixVec = (a: Vec3, b: Vec3, t: number): Vec3 => {
  "worklet"
  return [mixNumber(a[0], b[0], t), mixNumber(a[1], b[1], t), mixNumber(a[2], b[2], t)]
}

const mixDir = (a: Vec3, b: Vec3, t: number): Vec3 => {
  "worklet"
  const v = mixVec(a, b, t)
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** Part way from one lighting to another, for fading between times of day. */
export function blendLighting(a: Lighting, b: Lighting, t: number): Lighting {
  "worklet"
  if (t >= 1) return b
  if (t <= 0) return a
  return {
    sunDir: mixDir(a.sunDir, b.sunDir, t),
    sunColor: mixVec(a.sunColor, b.sunColor, t),
    ambient: mixVec(a.ambient, b.ambient, t),
    gradeLow: mixVec(a.gradeLow, b.gradeLow, t),
    gradeHigh: mixVec(a.gradeHigh, b.gradeHigh, t),
    shadowReach: mixNumber(a.shadowReach, b.shadowReach, t),
    shadowStart: mixNumber(a.shadowStart, b.shadowStart, t),
    shadowEnd: mixNumber(a.shadowEnd, b.shadowEnd, t),
    shadowDepth: mixNumber(a.shadowDepth, b.shadowDepth, t),
    glintDir: mixDir(a.glintDir, b.glintDir, t),
    glintSharpness: mixNumber(a.glintSharpness, b.glintSharpness, t),
    glintColor: mixVec(a.glintColor, b.glintColor, t),
    waterTint: mixVec(a.waterTint, b.waterTint, t),
    cliffShadowEnd: mixNumber(a.cliffShadowEnd, b.cliffShadowEnd, t),
  }
}
