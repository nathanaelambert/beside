// The screen-edge sea passage between home bases. Every island shares meadow-v1, so the harbor
// framing (mooring at the centre of the screen) is identical before and after the swap: the boat
// rows off the left edge, a pixel sea-mist curtain sweeps across, the destination island is
// swapped in behind full mist, and the boat rows in from the right past the lighthouse bluff.
// Pure functions of a 0..1 progress, so they run as worklets and are easy to test.

import { MOORING, SEA_LIFT } from "./archipelagoProps"
import type { ScreenPoint } from "./projection"

export const DEPART_MS = 2700
export const ARRIVE_MS = 2900
/** Reduced motion: a crisp stepped mist fade each way. */
export const FADE_MS = 300

/** A ground-plane focus that puts the moored boat (on the sea, 14px down) at the screen centre. */
export const HARBOR_FOCUS = {
  u: MOORING.u - SEA_LIFT / 16,
  v: MOORING.v - SEA_LIFT / 16,
}

export type PassagePhase = "loading" | "departing" | "arriving"

const ease = (t: number) => {
  "worklet"
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

/** The boat's offset from the mooring in art pixels while leaving. */
export function departureOffset(t: number, halfWidth: number): ScreenPoint {
  "worklet"
  // Board (0-0.22), then row straight for the left edge, accelerating gently.
  const row = Math.max(0, (t - 0.22) / 0.56)
  const s = row * row * (1.6 - 0.6 * row)
  // `+ 0` keeps a docked boat at +0 rather than -0.
  return { x: Math.round(-s * (halfWidth + 44)) + 0, y: Math.round(-s * 5) + 0 }
}

/** Arrival curve: from beyond the right edge, south of Gull Point and the bluff, to the mooring. */
export function arrivalOffset(t: number, halfWidth: number): ScreenPoint {
  "worklet"
  const s = ease((t - 0.08) / 0.78)
  const startX = halfWidth + 44
  // Quadratic Bezier: start (far right, low) → control (just right, low) → mooring.
  const a = { x: startX, y: 98 }
  const c = { x: 72, y: 106 }
  const x = (1 - s) * (1 - s) * a.x + 2 * (1 - s) * s * c.x
  const y = (1 - s) * (1 - s) * a.y + 2 * (1 - s) * s * c.y
  return { x: Math.round(x) + 0, y: Math.round(y) + 0 }
}

/**
 * Where the curtain's soft edge sits, as a fraction of the viewport width. While departing the
 * mist covers everything right of the edge; while arriving it covers everything left of it.
 */
export function curtainEdge(phase: PassagePhase, t: number) {
  "worklet"
  if (phase === "departing") return 1.08 - ease((t - 0.46) / 0.54) * 1.4
  if (phase === "arriving") return 1.08 - ease(t / 0.52) * 1.4
  return 1.08
}

/** Opacity of the "TO <NAME>" card: only while the mist covers the middle of the screen. */
export function cardOpacity(phase: PassagePhase, t: number) {
  "worklet"
  if (phase === "departing") return t > 0.82 ? 1 : 0
  if (phase === "arriving") return t < 0.22 ? 1 : 0
  return 0
}

/** Reduced motion: whole-screen mist in four steps. */
export function fadeOpacity(phase: PassagePhase, t: number) {
  "worklet"
  const step = Math.min(4, Math.floor(t * 5)) / 4
  return phase === "departing" ? step : phase === "arriving" ? 1 - step : 0
}

/** Boat visibility: hidden while the curtain fully covers it, and once docked. */
export function boatVisible(phase: PassagePhase, t: number) {
  "worklet"
  if (phase === "departing") return t >= 0.2 && t < 0.86 ? 1 : 0
  if (phase === "arriving") return t >= 0.06 && t < 0.94 ? 1 : 0
  return 0
}

/** The rower drops into the boat with a two-step hop (art px above the seat). */
export function boardingHop(phase: PassagePhase, t: number) {
  "worklet"
  if (phase === "departing") return t < 0.24 ? 6 : t < 0.28 ? 3 : 0
  if (phase === "arriving") return t > 0.9 ? -4 : 0
  return 0
}
