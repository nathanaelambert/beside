import { EXPANSION_ZONES, type ExpansionZoneId } from "@beside/api-client/garden"

import type { Bitmap } from "./bitmap"
import { paintIsland } from "./coastPaint"
import { mistTones, revealFrames, zoneOverlay } from "./mistArt"
import { isoToScreen } from "./projection"
import { buildHomeScene, homeFrame, homeIslandMap } from "./scene"

const frame = homeFrame
const painted = paintIsland(homeIslandMap(), frame)
const ZONES = EXPANSION_ZONES.map(({ id }) => id) as ExpansionZoneId[]
const tones = new Set<string>(mistTones)

const hexAt = (bitmap: Bitmap, i: number) =>
  "#" +
  [bitmap.rgba[i * 4]!, bitmap.rgba[i * 4 + 1]!, bitmap.rgba[i * 4 + 2]!]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("")
const isMist = (bitmap: Bitmap, i: number) =>
  !!bitmap.rgba[i * 4 + 3] && tones.has(hexAt(bitmap, i))

it.each(ZONES)("blankets ~80%% of %s in rolling fog, with a few peeks", (zone) => {
  const o = zoneOverlay(frame, zone, painted.ground)
  let land = 0
  let fog = 0
  for (let i = 0; i < o.land.length; i++) {
    if (!o.land[i]) continue
    land++
    if (isMist(o.mist[0]!, i)) fog++
  }
  expect(fog / land).toBeGreaterThan(0.76)
  expect(fog / land).toBeLessThan(0.88)
})

it("shades the flat underside only along a bank's outer, south-facing rim", () => {
  for (const zone of ZONES) {
    const o = zoneOverlay(frame, zone, painted.ground)
    const bank = o.mist[0]!
    let underside = 0
    let inside = 0
    for (let y = 0; y < o.height - 3; y++)
      for (let x = 0; x < o.width; x++) {
        const i = y * o.width + x
        if (hexAt(bank, i) !== mistTones[3] || !bank.rgba[i * 4 + 3]) continue
        underside++
        // Two rows of unbroken fog body below would mean a seam drawn inside the bank.
        const below = i + o.width
        const twoBelow = i + 2 * o.width
        if (isMist(bank, below) && isMist(bank, twoBelow) && hexAt(bank, below) !== mistTones[3])
          inside++
      }
    expect(underside).toBeGreaterThan(50)
    // Only drifting wisps may cross a rim.
    expect(inside / underside).toBeLessThan(0.04)
  }
})

it("lets Mossback's standing stones peek through thin fog instead of a cut-out hole", () => {
  const zone = EXPANSION_ZONES.find(({ id }) => id === "mossback-rise")!
  const o = zoneOverlay(frame, zone.id, painted.ground)
  const mark = isoToScreen(frame, zone.landmark.u, zone.landmark.v, 16)
  let fog = 0
  let total = 0
  for (let y = Math.round(mark.y - 60); y < mark.y + 10; y++)
    for (let x = Math.round(mark.x - 40); x < mark.x + 40; x++) {
      const i = (y - o.y) * o.width + (x - o.x)
      if (x < o.x || y < o.y || x >= o.x + o.width || y >= o.y + o.height || !o.land[i]) continue
      total++
      if (isMist(o.mist[0]!, i)) fog++
    }
  expect(total).toBeGreaterThan(500)
  expect(fog / total).toBeGreaterThan(0.35)
  expect(fog / total).toBeLessThan(0.95)
})

it("dissolves the reveal front in organic noise, never an ordered checkerboard", () => {
  const zone = EXPANSION_ZONES.find(({ id }) => id === "driftwood-cove")!
  const o = zoneOverlay(frame, zone.id, painted.ground)
  const frames = revealFrames(o, isoToScreen(frame, zone.trailhead.u, zone.trailhead.v))
  for (const step of [2, 3, 4]) {
    const mist = frames[step]!.mist
    const set = (x: number, y: number) => !!mist.rgba[(y * o.width + x) * 4 + 3]
    let edges = 0
    let checker = 0
    for (let y = 0; y < o.height - 1; y++)
      for (let x = 0; x < o.width - 1; x++) {
        const a = set(x, y)
        const b = set(x + 1, y)
        const c = set(x, y + 1)
        const d = set(x + 1, y + 1)
        if (a === b && a === c && a === d) continue
        edges++
        if (a === d && b === c && a !== b) checker++
      }
    expect(edges).toBeGreaterThan(100)
    expect(checker / edges).toBeLessThan(0.08)
  }
})

it("tags each zone's grounded props so they can sit under its mist", () => {
  const scene = buildHomeScene({
    avatars: [],
    items: [],
    expansions: ZONES.map((zoneId) => ({ zoneId, status: "unlocked" as const })),
  })
  for (const zone of ZONES) {
    expect(scene.drawables.some((d) => d.key === `landmark-${zone}` && d.zoneProp === zone)).toBe(
      true,
    )
  }
  expect(
    scene.drawables.some((d) => d.zoneProp === "driftwood-cove" && d.key.includes("driftwood")),
  ).toBe(true)
  const locked = buildHomeScene({ avatars: [], items: [] })
  // Locked zones keep their thicket in the scene, flagged for the underlay.
  for (const zone of ZONES)
    expect(locked.drawables.some((d) => d.zoneOvergrowth === zone)).toBe(true)
})
