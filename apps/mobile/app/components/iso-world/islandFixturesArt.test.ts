import { isSet, type Bitmap } from "./bitmap"
import {
  bulletinBoardSprite,
  deliveryCrateSprite,
  fixtureAlertBadgeArt,
  fixtureShadowWidth,
  lighthouseSprite,
  mailboxSprite,
} from "./islandFixturesArt"
import type { Sprite } from "./props"

function opaqueBounds(bitmap: Bitmap) {
  let x0 = bitmap.width
  let y0 = bitmap.height
  let x1 = -1
  let y1 = -1
  let count = 0
  for (let y = 0; y < bitmap.height; y++)
    for (let x = 0; x < bitmap.width; x++)
      if (isSet(bitmap, x, y)) {
        count++
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
  return { x0, y0, x1, y1, count }
}

const alphaValues = (bitmap: Bitmap) => new Set(bitmap.rgba.filter((_, i) => i % 4 === 3))

const sprites: [string, () => Sprite, [number, number]][] = [
  ["lighthouse", () => lighthouseSprite(), [32, 56]],
  ["lit lighthouse", () => lighthouseSprite(1), [32, 56]],
  ["bulletin board", () => bulletinBoardSprite(), [30, 34]],
  ["empty bulletin board", () => bulletinBoardSprite(false), [30, 34]],
  ["mailbox", () => mailboxSprite(), [18, 25]],
  ["oak crate", () => deliveryCrateSprite("oak"), [24, 26]],
  ["reward crate", () => deliveryCrateSprite("reward"), [24, 26]],
  ["reward crates", () => deliveryCrateSprite("reward", 3), [24, 26]],
]

describe.each(sprites)("%s", (_, make, [width, height]) => {
  it("is crisp, roughly the briefed size, and filled with art", () => {
    const { bitmap } = make()
    expect(Math.abs(bitmap.width - width)).toBeLessThanOrEqual(4)
    expect(Math.abs(bitmap.height - height)).toBeLessThanOrEqual(4)
    expect(bitmap.rgba).toHaveLength(bitmap.width * bitmap.height * 4)
    expect([...alphaValues(bitmap)].every((a) => a === 0 || a === 255)).toBe(true)
    const bounds = opaqueBounds(bitmap)
    expect(bounds.count).toBeGreaterThan(bitmap.width * bitmap.height * 0.2)
    expect(bounds.x1 - bounds.x0).toBeGreaterThan(bitmap.width * 0.6)
    // Crates share one canvas so swapping kinds never moves them; a lidded crate sits low in it.
    expect(bounds.y1 - bounds.y0).toBeGreaterThan(bitmap.height * 0.55)
  })

  it("anchors on the ground near the bottom centre of its art", () => {
    const { bitmap, anchorX, anchorY } = make()
    const bounds = opaqueBounds(bitmap)
    expect(Number.isInteger(anchorX) && Number.isInteger(anchorY)).toBe(true)
    expect(anchorX).toBeGreaterThan(bounds.x0)
    expect(anchorX).toBeLessThan(bounds.x1)
    expect(Math.abs(anchorX - (bounds.x0 + bounds.x1) / 2)).toBeLessThanOrEqual(bitmap.width / 4)
    expect(anchorY).toBeLessThanOrEqual(bounds.y1)
    expect(anchorY).toBeGreaterThanOrEqual(bounds.y1 - 8)
    // Either on the art itself or between two grounded parts, like the notice board's posts.
    const row = Array.from({ length: bitmap.width }, (_, x) => isSet(bitmap, x, anchorY))
    expect(row.slice(0, anchorX + 1).some(Boolean)).toBe(true)
    expect(row.slice(anchorX).some(Boolean)).toBe(true)
  })

  it("is cached", () => {
    expect(make()).toBe(make())
  })
})

it("pulses the lighthouse beacon without moving the tower", () => {
  const dim = lighthouseSprite(0)
  const bright = lighthouseSprite(1)
  expect(lighthouseSprite()).toBe(dim)
  expect(bright).not.toBe(dim)
  expect(bright).toMatchObject({ anchorX: dim.anchorX, anchorY: dim.anchorY })
  expect(bright.bitmap).toMatchObject({ width: dim.bitmap.width, height: dim.bitmap.height })
  expect(bright.bitmap.rgba).not.toEqual(dim.bitmap.rgba)
  // Only the lantern room (and its glints) changes; the tower and plinth are identical.
  const row = dim.bitmap.width * 4
  const lowerHalf = row * Math.floor(dim.bitmap.height / 2)
  expect(bright.bitmap.rgba.subarray(lowerHalf)).toEqual(dim.bitmap.rgba.subarray(lowerHalf))
})

it("pins fewer notes on a quiet bulletin board", () => {
  const busy = bulletinBoardSprite(true)
  const quiet = bulletinBoardSprite(false)
  expect(bulletinBoardSprite()).toBe(busy)
  expect(quiet).toMatchObject({ anchorX: busy.anchorX, anchorY: busy.anchorY })
  expect(quiet.bitmap.rgba).not.toEqual(busy.bitmap.rgba)
})

it("draws distinct oak, reward and multi-parcel crates on one anchor", () => {
  const oak = deliveryCrateSprite("oak")
  const reward = deliveryCrateSprite("reward")
  const rewards = deliveryCrateSprite("reward", 2)
  const oaks = deliveryCrateSprite("oak", 2)
  const all = [oak, reward, rewards, oaks]
  expect(new Set(all).size).toBe(4)
  for (const a of all)
    for (const b of all) if (a !== b) expect(a.bitmap.rgba).not.toEqual(b.bitmap.rgba)
  for (const sprite of all)
    expect(sprite).toMatchObject({ anchorX: oak.anchorX, anchorY: oak.anchorY })
  // Any count above one shares the same art.
  expect(deliveryCrateSprite("reward", 5)).toBe(rewards)
  expect(deliveryCrateSprite("oak", 1)).toBe(oak)
  // The tucked parcel adds art beside the crate.
  expect(opaqueBounds(rewards.bitmap).count).toBeGreaterThan(opaqueBounds(reward.bitmap).count)
})

it("ships a well-formed alert badge", () => {
  const { format, palette, pixels } = fixtureAlertBadgeArt
  expect(format).toBe("pixel-art")
  expect(pixels).toHaveLength(12)
  expect(pixels.every((row) => row.length === 9)).toBe(true)
  const keys = new Set(pixels.join("").replace(/\./g, ""))
  expect([...keys].every((key) => /^#[0-9a-f]{6}$/.test(palette[key] ?? ""))).toBe(true)
  expect(palette.W).toBe("#fff4cf")
  expect(palette.O).toBe("#3b2a2e")
  // Symmetric silhouette, so it bobs straight above a fixture.
  for (const row of pixels) {
    const mask = row.replace(/[^.]/g, "#")
    expect(mask).toBe([...mask].reverse().join(""))
  }
})

it("sizes ground shadows per fixture", () => {
  expect(fixtureShadowWidth("lighthouse")).toBe(28)
  expect(fixtureShadowWidth("bulletin")).toBe(24)
  expect(fixtureShadowWidth("mailbox")).toBe(14)
  expect(fixtureShadowWidth("crate")).toBe(20)
})
