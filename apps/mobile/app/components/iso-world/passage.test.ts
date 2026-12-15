import { islandSignedDistance } from "@beside/api-client/garden"

import { MOORING, SEA_LIFT } from "./archipelagoProps"
import {
  arrivalOffset,
  boatVisible,
  cardOpacity,
  curtainEdge,
  departureOffset,
  fadeOpacity,
  HARBOR_FOCUS,
} from "./passage"
import { isoToScreen, screenToIso } from "./projection"
import { homeFrame } from "./scene"

const mooring = isoToScreen(homeFrame, MOORING.u, MOORING.v, SEA_LIFT)
const onSea = ({ x, y }: { x: number; y: number }) => {
  const p = screenToIso(homeFrame, mooring.x + x, mooring.y + y, SEA_LIFT)
  return islandSignedDistance(p.u, p.v)
}

it("frames the moored boat at the centre of the harbor view", () => {
  const focus = isoToScreen(homeFrame, HARBOR_FOCUS.u, HARBOR_FOCUS.v)
  expect(focus.x).toBeCloseTo(mooring.x)
  expect(focus.y).toBeCloseTo(mooring.y)
})

it.each([90, 195, 350, 700])(
  "rows off the left edge and back in past the bluff in open water (half width %i)",
  (half) => {
    expect(departureOffset(0, half)).toEqual({ x: 0, y: 0 })
    expect(departureOffset(1, half).x).toBeLessThan(-half)
    expect(arrivalOffset(0, half).x).toBeGreaterThan(half)
    expect(arrivalOffset(1, half)).toEqual({ x: 0, y: 0 })
    for (let i = 0; i <= 200; i++) {
      const t = i / 200
      // A boat's length of open water between the hull and any shore.
      if (t > 0.05) expect(onSea(departureOffset(t, half))).toBeLessThan(-0.6)
      if (t < 0.95) expect(onSea(arrivalOffset(t, half))).toBeLessThan(-0.6)
    }
  },
)

it("sweeps the mist in from the right, swaps under full cover, then clears off the left", () => {
  let previous = Infinity
  for (let i = 0; i <= 20; i++) {
    const edge = curtainEdge("departing", i / 20)
    expect(edge).toBeLessThanOrEqual(previous)
    previous = edge
  }
  expect(curtainEdge("departing", 0)).toBeGreaterThan(1)
  expect(curtainEdge("departing", 1)).toBeLessThan(0)
  expect(curtainEdge("arriving", 0)).toBeGreaterThan(1)
  expect(curtainEdge("arriving", 1)).toBeLessThan(0)
  // The destination card only shows while the curtain covers the middle of the screen.
  expect(cardOpacity("departing", 0.5)).toBe(0)
  expect(cardOpacity("departing", 0.95)).toBe(1)
  expect(cardOpacity("arriving", 0.1)).toBe(1)
  expect(cardOpacity("arriving", 0.6)).toBe(0)
  expect(boatVisible("departing", 0.1)).toBe(0)
  expect(boatVisible("arriving", 0.5)).toBe(1)
  // Reduced motion: a stepped fade in, then out.
  expect([0, 0.3, 0.6, 1].map((t) => fadeOpacity("departing", t))).toEqual([0, 0.25, 0.75, 1])
  expect(fadeOpacity("arriving", 1)).toBe(0)
})
