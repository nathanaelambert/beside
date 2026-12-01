import { readFileSync } from "node:fs"
import { join } from "node:path"

import { jetty } from "./archipelagoProps"
import { isSet, type Bitmap } from "./bitmap"
import {
  bulletinBoardSprite,
  deliveryCrateSprite,
  fixtureAlertBadgeArt,
  fixtureAlertBadgeAsset,
  fixtureArtAsset,
  fixtureContactShadow,
  fixtureShadowWidth,
  lighthouseAsset,
  lighthouseSprite,
  mailboxSprite,
  type FixtureKind,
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
  ["bulletin board", () => bulletinBoardSprite(), [32, 40]],
  ["empty bulletin board", () => bulletinBoardSprite(false), [32, 40]],
  ["mailbox", () => mailboxSprite(), [20, 26]],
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
  expect(pixels).toHaveLength(10)
  expect(pixels.every((row) => row.length === 9)).toBe(true)
  const keys = new Set(pixels.join("").replace(/\./g, ""))
  expect([...keys].every((key) => /^#[0-9a-f]{6}$/.test(palette[key] ?? ""))).toBe(true)
  // Terracotta body with a sunlit bevel and clay lip, under a cream "!".
  expect(palette.b).toBe("#c9583c")
  expect(palette.h).toBe("#e08264")
  expect(palette.d).toBe("#9e3c26")
  expect(palette.W).toBe("#fff9ed")
  expect(palette.O).toBe("#3b2a2e")
  // Symmetric silhouette with a pointed tab, so it bobs straight above a fixture.
  for (const row of pixels) {
    const mask = row.replace(/[^.]/g, "#")
    expect(mask).toBe([...mask].reverse().join(""))
  }
  expect(pixels.at(-1)).toBe("....O....")
})

it("sizes ground shadows per fixture", () => {
  expect(fixtureShadowWidth("lighthouse")).toBe(28)
  expect(fixtureShadowWidth("bulletin")).toBe(26)
  expect(fixtureShadowWidth("mailbox")).toBe(12)
  expect(fixtureShadowWidth("crate")).toBe(20)
})

const kinds: FixtureKind[] = ["lighthouse", "bulletin", "mailbox", "crate"]
const spriteFor: Record<FixtureKind, Sprite> = {
  lighthouse: lighthouseSprite(),
  bulletin: bulletinBoardSprite(),
  mailbox: mailboxSprite(),
  crate: deliveryCrateSprite("oak"),
}

describe.each(kinds)("%s contact shadow", (kind) => {
  const path = fixtureContactShadow(kind)
  const rows = [...path.matchAll(/M(-?\d+) (-?\d+)h(\d+)v1h-(\d+)z/g)].map(([, x, y, w, back]) => ({
    x: Number(x),
    y: Number(y),
    w: Number(w),
    back: Number(back),
  }))

  it("is a crisp run of one-pixel spans", () => {
    expect(fixtureContactShadow(kind)).toBe(path)
    expect(rows.length).toBeGreaterThan(2)
    expect(rows.map(({ x, y, w, back }) => `M${x} ${y}h${w}v1h-${back}z`).join("")).toBe(path)
    for (const { w, back } of rows) expect(w).toBe(back)
  })

  it("hugs the sprite's ground on the 2:1 iso grid", () => {
    const { bitmap, anchorX, anchorY } = spriteFor[kind]
    const top = Math.min(...rows.map(({ y }) => y))
    const bottom = Math.max(...rows.map(({ y }) => y))
    expect(top).toBeGreaterThanOrEqual(0)
    expect(bottom).toBeLessThan(bitmap.height + 2)
    expect(Math.abs(bottom - anchorY)).toBeLessThanOrEqual(9)
    // Iso footprints are about twice as wide as they are tall, and sit under the anchor.
    const left = Math.min(...rows.map(({ x }) => x))
    const right = Math.max(...rows.map(({ x, w }) => x + w))
    expect((right - left) / (bottom - top + 1)).toBeGreaterThan(1.5)
    expect(left).toBeLessThan(anchorX)
    expect(right).toBeGreaterThan(anchorX)
  })
})

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string) {
  const bytes = readFileSync(join(__dirname, "../../../assets/images/bay-art", file))
  expect(bytes.subarray(1, 4).toString()).toBe("PNG")
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

const textures: [string, Sprite][] = [
  ["fixtures/lighthouse-0.png", lighthouseSprite(0)],
  ["fixtures/lighthouse-1.png", lighthouseSprite(1)],
  ["fixtures/bulletin-notes.png", bulletinBoardSprite(true)],
  ["fixtures/bulletin-empty.png", bulletinBoardSprite(false)],
  ["fixtures/mailbox.png", mailboxSprite()],
  ["fixtures/crate-oak-1.png", deliveryCrateSprite("oak", 1)],
  ["fixtures/crate-oak-2.png", deliveryCrateSprite("oak", 2)],
  ["fixtures/crate-reward-1.png", deliveryCrateSprite("reward", 1)],
  ["fixtures/crate-reward-2.png", deliveryCrateSprite("reward", 2)],
  ["jetty-sw.png", jetty(true)],
]

it.each(textures)("ships %s at exactly 3x its procedural sprite", (file, { bitmap }) => {
  expect(pngSize(file)).toEqual({ width: bitmap.width * 3, height: bitmap.height * 3 })
})

it("ships the alert tag at exactly 3x its pixel art", () => {
  const { pixels } = fixtureAlertBadgeArt
  expect(pngSize("fixtures/alert-badge.png")).toEqual({
    width: pixels[0]!.length * 3,
    height: pixels.length * 3,
  })
  expect(fixtureAlertBadgeAsset).toBeDefined()
})

it("maps every landmark state to its own 3x texture", () => {
  const assets = [
    fixtureArtAsset("lighthouse"),
    fixtureArtAsset("lighthouse", { beaconFrame: 1 }),
    fixtureArtAsset("bulletin"),
    fixtureArtAsset("bulletin", { hasPinnedNotes: false }),
    fixtureArtAsset("mailbox"),
    fixtureArtAsset("crate", { crateKind: "oak" }),
    fixtureArtAsset("crate", { crateKind: "oak", count: 2 }),
    fixtureArtAsset("crate", { crateKind: "reward" }),
    fixtureArtAsset("crate", { crateKind: "reward", count: 3 }),
    fixtureAlertBadgeAsset,
  ]
  for (const asset of assets) expect(asset).toBeDefined()
  expect(new Set(assets.map((asset) => JSON.stringify(asset))).size).toBe(assets.length)
  expect(lighthouseAsset()).toBe(fixtureArtAsset("lighthouse"))
  expect(lighthouseAsset(1)).toBe(fixtureArtAsset("lighthouse", { beaconFrame: 1 }))
  expect(fixtureArtAsset("bulletin", { hasPinnedNotes: true })).toBe(fixtureArtAsset("bulletin"))
  expect(fixtureArtAsset("crate", { crateKind: "reward", count: 5 })).toBe(
    fixtureArtAsset("crate", { crateKind: "reward", count: 2 }),
  )
})
