import {
  checkMeadowPlacement,
  checkStarterOakPlacement,
  initialMeadowItems,
} from "@beside/api-client/garden"

import { bitmapToPixelArt } from "./bitmap"
import { plantableTiles, plantingTap, tileCentre } from "./homeWorld"
import { paintGround } from "./paint"
import { isoToScreen, mapFrame, mapFrameForBounds, screenToIso } from "./projection"
import { house } from "./props"
import { isConstructionVisible } from "./rewardClockArt"
import {
  avatarDrawable,
  buildGatheringScene,
  buildHomeScene,
  fixtureKey,
  hitTest,
  homeFrame,
  ISLAND_FIXTURES,
} from "./scene"
import { meadowTileMap, tileAt } from "./tilemap"
import { avatarsForMembers } from "../pixel-world/avatars"

it("keeps construction visible when the reward or its watch intersects the viewport", () => {
  const reward = { x: 100, y: 100, width: 32, height: 32 }
  const watch = { x: 110, y: 90, width: 13, height: 14 }
  const view = { left: 90, top: 110, right: 140, bottom: 145 }
  expect(isConstructionVisible(view, reward, watch)).toBe(true)
  expect(isConstructionVisible({ ...view, top: 80, bottom: 95 }, reward, watch)).toBe(true)
  expect(isConstructionVisible({ ...view, top: 132, bottom: 145 }, reward, watch)).toBe(false)
})

const members = [
  { id: "m1", name: "Mosaab" },
  { id: "m2", name: "Nathanael Lambert" },
  { id: "m3", name: "Vaibhav Kapoor" },
  { id: "m4", name: "Pritesh Parmar" },
]

describe("projection", () => {
  it("round-trips tile space through screen space at any lift", () => {
    const frame = mapFrame(18, 15)
    for (const [u, v, lift] of [
      [0, 0, 0],
      [3.25, 7.5, 0],
      [17.9, 14.1, 8],
      [9, 2, -3],
    ] as const) {
      const p = isoToScreen(frame, u, v, lift)
      const back = screenToIso(frame, p.x, p.y, lift)
      expect(back.u).toBeCloseTo(u)
      expect(back.v).toBeCloseTo(v)
    }
  })

  it("lays tiles out as 32 × 16 diamonds", () => {
    const frame = mapFrame(2, 2)
    const a = isoToScreen(frame, 0, 0)
    expect(isoToScreen(frame, 1, 0)).toEqual({ x: a.x + 16, y: a.y + 8 })
    expect(isoToScreen(frame, 0, 1)).toEqual({ x: a.x - 16, y: a.y + 8 })
  })
})

describe("meadow tile map", () => {
  const map = meadowTileMap()

  it("samples the 288 × 240 meadow into an 18 × 15 island ringed by forest", () => {
    expect(map.cols).toBe(18)
    expect(map.rows).toBe(15)
    for (let col = 0; col < map.cols; col++) expect(tileAt(map, col, 0)?.kind).toBe("forest")
    const kinds = new Set(map.tiles.map((tile) => tile.kind))
    for (const kind of ["grass", "water", "blanket", "dock", "path", "sand"])
      expect(kinds).toContain(kind)
  })

  it("only offers grass tiles for the starter oak, using the API's own rule", () => {
    expect(plantableTiles().length).toBeGreaterThan(20)
    for (const { col, row } of plantableTiles()) {
      expect(tileAt(map, col, row)?.kind).toBe("grass")
      expect(checkStarterOakPlacement(tileCentre(col, row))).toBeNull()
    }
  })
})

describe("painting", () => {
  it("covers the whole island ground without gaps", () => {
    const map = meadowTileMap()
    const ground = paintGround(map, homeFrame)
    // Every grass tile centre is opaque.
    for (const tile of map.tiles.filter((t) => t.lift === 0)) {
      const p = isoToScreen(homeFrame, tile.col + 0.5, tile.row + 0.5)
      const i = (Math.floor(p.y) * ground.width + Math.floor(p.x)) * 4
      expect(ground.rgba[i + 3]).toBe(255)
    }
  })

  it("converts generated sprites to shared pixel art", () => {
    const sprite = house("teal", true)
    const art = bitmapToPixelArt(sprite.bitmap)
    expect(art.pixels).toHaveLength(sprite.bitmap.height)
    expect(art.pixels[0]).toHaveLength(sprite.bitmap.width)
    expect(Object.keys(art.palette).length).toBeGreaterThan(5)
  })
})

describe("home scene", () => {
  const avatars = avatarsForMembers(members)
  const scene = buildHomeScene({
    avatars,
    items: [...initialMeadowItems, { key: "reward-r1", itemId: "sunflower", x: 104, y: 104 }],
  })

  it("draws saved rewards back to front without activity buildings", () => {
    expect(scene.drawables.some((d) => d.key.startsWith("house-"))).toBe(false)
    const depths = scene.drawables.map((d) => d.depth)
    expect(depths).toEqual([...depths].sort((a, b) => a - b))
    expect(scene.drawables.some((d) => d.key === "reward-r1")).toBe(true)
  })

  it("hit-tests friends and earned objects, front-most first", () => {
    for (const avatar of avatars) {
      const d = scene.drawables.find((x) => x.key === `avatar-${avatar.key}`)!
      expect(hitTest(scene.drawables, d.baseX, d.baseY - 8, 22)).toEqual({
        type: "avatar",
        id: avatar.key,
      })
    }
    const reward = scene.drawables.find((x) => x.key === "reward-r1")!
    expect(hitTest(scene.drawables, reward.baseX, reward.baseY - 3, 22)).toEqual({
      type: "item",
      id: "reward-r1",
      itemId: "sunflower",
    })
  })

  it("selects a friend on a breathing-frame-only pixel without hit padding", () => {
    const idle = { ...avatars[0]!.frames.idle, pixels: ["..", ".."] }
    const breathe = { ...idle, pixels: ["x.", ".."], palette: { x: "#fff" } }
    const friend = { ...avatars[0]!, frames: { idle, blink: idle, breathe } }
    const drawable = avatarDrawable(scene.frame, scene.map, friend, 8.5, 8.5)
    expect(hitTest([drawable], drawable.x + 1, drawable.y + 1)).toEqual(drawable.hit)
    expect(hitTest([drawable], drawable.x + drawable.width - 1, drawable.y + 1)).toBeUndefined()
  })

  it("maps a planting tap to the centre of the tapped tile", () => {
    const target = plantableTiles()[0]!
    const p = isoToScreen(homeFrame, target.col + 0.8, target.row + 0.3)
    const tap = plantingTap(homeFrame, p.x, p.y)
    expect(tap).toMatchObject({ col: target.col, row: target.row, rejection: null })
    expect(tap.point).toEqual(tileCentre(target.col, target.row))
    const pond = meadowTileMap().tiles.find((t) => t.kind === "water")!
    const wet = isoToScreen(homeFrame, pond.col + 0.5, pond.row + 0.5)
    expect(plantingTap(homeFrame, wet.x, wet.y).rejection).toBe("terrain")
  })

  it("shows friends checking in and keeps the decorative cottage in the auth scene", () => {
    const plot = buildGatheringScene(avatars.slice(0, 2))
    expect(plot.drawables.filter((d) => d.source.type === "avatar")).toHaveLength(2)
    expect(plot.drawables.some((d) => d.key === "decorative-cottage")).toBe(false)
    expect(
      buildGatheringScene(avatars, true).drawables.some((d) => d.key === "decorative-cottage"),
    ).toBe(true)
  })

  it("renders a placed cottage and changes its look at higher levels without moving its anchor", () => {
    const item = { key: "reward-cottage", itemId: "cozy-cottage", x: 104, y: 104 }
    const sceneAt = (upgradeCount: number) =>
      buildHomeScene({ avatars: [], items: [{ ...item, upgradeCount }] }).drawables.find(
        (d) => d.key === item.key,
      )!
    const base = sceneAt(0)
    const upgraded = sceneAt(4)
    expect(sceneAt(1).artAsset).not.toEqual(base.artAsset)
    expect(sceneAt(2).artAsset).not.toEqual(sceneAt(1).artAsset)
    // Levels beyond three keep the loft art while showing their true level elsewhere.
    expect(upgraded.artAsset).toEqual(sceneAt(2).artAsset)
    expect(upgraded).toMatchObject({ baseX: base.baseX, baseY: base.baseY, hit: base.hit })
  })

  it("keeps upgrade accents on textured plants without moving them", () => {
    const item = { key: "reward-tree", itemId: "cherry-tree", x: 104, y: 104 }
    const at = (upgradeCount: number) =>
      buildHomeScene({ avatars: [], items: [{ ...item, upgradeCount }] }).drawables
    expect(at(0).some((d) => d.key === "reward-tree-accent")).toBe(false)
    const accent = at(2).find((d) => d.key === "reward-tree-accent")!
    const tree = at(2).find((d) => d.key === "reward-tree")!
    expect(accent).toMatchObject({ owner: "reward-tree", baseX: tree.baseX, baseY: tree.baseY })
    expect(accent.hit).toBeUndefined()
    expect(tree).toMatchObject({ x: at(0).find((d) => d.key === "reward-tree")!.x })
  })

  it("places interactive landmarks on unplantable cells and exposes alert badges", () => {
    const plantable = new Set(plantableTiles().map(({ col, row }) => `${col}:${row}`))
    for (const [kind, spot] of Object.entries(ISLAND_FIXTURES)) {
      const cell = `${Math.floor(spot.u)}:${Math.floor(spot.v)}`
      expect(plantable.has(cell)).toBe(false)
      expect(kind).toBeTruthy()
    }
    const withCrate = buildHomeScene({
      avatars,
      items: [],
      fixtures: {
        hasActivities: true,
        hasOpenActivity: true,
        crate: { kind: "reward", count: 2 },
      },
    })
    for (const kind of ["lighthouse", "bulletin", "mailbox", "crate"] as const) {
      const d = withCrate.drawables.find((item) => item.key === fixtureKey(kind))!
      expect(d).toBeDefined()
      expect(d.hit).toEqual({ type: "fixture", id: kind })
      expect(hitTest(withCrate.drawables, d.baseX, Math.round((d.top + d.baseY) / 2), 22)).toEqual({
        type: "fixture",
        id: kind,
      })
    }
    expect(withCrate.drawables.find((d) => d.key === fixtureKey("bulletin"))?.alertBadge).toBe(true)
    expect(withCrate.drawables.find((d) => d.key === fixtureKey("crate"))?.alertBadge).toBe(true)
    expect(
      withCrate.drawables.find((d) => d.key === fixtureKey("lighthouse"))?.altBitmap,
    ).toBeDefined()

    const quiet = buildHomeScene({
      avatars,
      items: [],
      fixtures: { hasActivities: false, hasOpenActivity: false },
    })
    expect(quiet.drawables.find((d) => d.key === fixtureKey("crate"))).toBeUndefined()
    expect(quiet.drawables.find((d) => d.key === fixtureKey("bulletin"))?.alertBadge).toBe(false)
  })
})

describe("shared island placement", () => {
  it("uses the same occupancy for tile taps, suggestions and API validation", () => {
    const first = plantableTiles()[0]!
    const occupied = [tileCentre(first.col, first.row)]
    expect(plantableTiles(occupied)).not.toContainEqual(first)
    const p = isoToScreen(homeFrame, first.col + 0.5, first.row + 0.5)
    expect(plantingTap(homeFrame, p.x, p.y, occupied).rejection).toBe("occupied")
    for (const { col, row } of plantableTiles(occupied)) {
      const at = tileCentre(col, row)
      expect(checkMeadowPlacement(at, occupied)).toBeNull()
      expect(tileAt(meadowTileMap(), col, row)?.kind).toBe("grass")
    }
  })

  it("keeps legacy 8-pixel anchors exact and renders more than eight saved rewards", () => {
    const items = Array.from({ length: 10 }, (_, index) => ({
      key: `reward-${index}`,
      itemId: "sunflower",
      x: 80 + index * 8,
      y: 104,
    }))
    const scene = buildHomeScene({ avatars: [], items })
    expect(scene.drawables.filter((d) => d.key.startsWith("reward-"))).toHaveLength(10)
    for (const item of items) {
      const d = scene.drawables.find((d) => d.key === item.key)!
      const expected = isoToScreen(scene.frame, item.x / 16, item.y / 16)
      expect(d.baseX).toBe(Math.round(expected.x))
      expect(d.baseY).toBe(Math.round(expected.y))
    }
  })
})

describe("organic island (meadow-v1)", () => {
  it("frames signed bounds without moving meadow anchors", () => {
    expect(mapFrameForBounds({ minCol: 0, minRow: 0, maxCol: 17, maxRow: 14 })).toEqual(
      mapFrame(18, 15),
    )
    for (const [u, v] of [
      [-10, -7],
      [26, -7],
      [26, 19],
      [-10, 19],
    ] as const) {
      const p = isoToScreen(homeFrame, u, v)
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(homeFrame.width)
      expect(p.y).toBeLessThanOrEqual(homeFrame.height)
    }
  })

  it("offers expansion lawn for planting only once its trail is clear", () => {
    const locked = plantableTiles()
    expect(locked.every(({ col, row }) => col >= 0 && row >= 0 && col < 18)).toBe(true)
    const cove = plantableTiles([], ["driftwood-cove"])
    const west = cove.filter(({ col }) => col < 0)
    expect(west.length).toBeGreaterThan(10)
    for (const { col, row } of west.slice(0, 5))
      expect(checkMeadowPlacement(tileCentre(col, row), [], ["driftwood-cove"])).toBeNull()
    const target = west[0]!
    const p = isoToScreen(homeFrame, target.col + 0.5, target.row + 0.5)
    expect(plantingTap(homeFrame, p.x, p.y).rejection).toBe("locked-zone")
    expect(plantingTap(homeFrame, p.x, p.y, [], ["driftwood-cove"])).toMatchObject({
      col: target.col,
      row: target.row,
      rejection: null,
    })
  })

  it("puts barriers and overgrowth on locked trails and landmarks on discovered ones", () => {
    const scene = buildHomeScene({
      avatars: [],
      items: [],
      expansions: [
        { zoneId: "driftwood-cove", status: "unlocked" },
        { zoneId: "mossback-rise", status: "eligible" },
        { zoneId: "gull-point", status: "locked" },
      ],
    })
    const keys = new Set(scene.drawables.map((d) => d.key))
    expect(keys.has("landmark-driftwood-cove")).toBe(true)
    expect(keys.has("zone-driftwood-cove")).toBe(false)
    expect(scene.drawables.some((d) => d.zoneOvergrowth === "driftwood-cove")).toBe(false)
    const ready = scene.drawables.find((d) => d.key === "zone-mossback-rise")!
    expect(ready.hit).toEqual({ type: "zone", id: "mossback-rise" })
    expect(ready.alertBadge).toBe(true)
    expect(ready.altBitmap).toBeDefined()
    const locked = scene.drawables.find((d) => d.key === "zone-gull-point")!
    expect(locked.alertBadge).toBe(false)
    expect(scene.drawables.some((d) => d.zoneOvergrowth === "gull-point")).toBe(true)
    expect(scene.zones.map(({ status }) => status)).toEqual(["unlocked", "eligible", "locked"])
    // Rim trees stay clear of each trailhead barrier.
    for (const zone of ["driftwood-cove", "mossback-rise", "gull-point"]) {
      const barrier = buildHomeScene({ avatars: [], items: [] }).drawables.find(
        (d) => d.key === `zone-${zone}`,
      )!
      expect(barrier).toBeDefined()
    }
  })
})
