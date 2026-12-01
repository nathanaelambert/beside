import type { PixelArt } from "@beside/rewards"
import { rewardItems } from "@beside/rewards"

import { JETTY, jetty } from "./archipelagoProps"
import { bayCottageArt } from "./bayCottageArt"
import { hash, type Bitmap } from "./bitmap"
import { cottageLayers } from "./cottageDepth"
import {
  cottageArtStage,
  cottageStage,
  cottageStyles,
  isCottageItem,
  type CottageDepthLayers,
} from "./cottageGrowthArt"
import { flowerFamilyArt } from "./flowerFamilyArt"
import type { FoliageKind } from "./foliageWind"
import { jettyTimberGrade } from "./harborArt"
import {
  bulletinBoardSprite,
  deliveryCrateSprite,
  fixtureArtAsset,
  fixtureContactShadow,
  lighthouseAsset,
  lighthouseSprite,
  mailboxSprite,
  type CrateKind,
  type FixtureKind,
} from "./islandFixturesArt"
import { isRaised, paintBlock } from "./paint"
import { readingBenchTexture } from "./picnicArt"
import { plantArtStage } from "./plantGrowth"
import {
  depthOf,
  isoToScreen,
  mapFrame,
  meadowToIso,
  screenToIso,
  type MapFrame,
} from "./projection"
import type { Sprite } from "./props"
import { upgradedRewardArt } from "./rewardArt"
import { meadowTileMap, tileAt, tileMapFromRows, type TileMap } from "./tilemap"
import { treeFamilyArt, type TreeFamilyId } from "./treeFamilyArt"
import { worldArtAssets } from "./worldArtAssets"
import { detailedCatalogArt, type TreeArtStage } from "./worldDetailArt"
import { AVATAR_HEIGHT, AVATAR_WIDTH, type Avatar } from "../pixel-world/avatars"

export const catalogue = new Map(rewardItems.map((item) => [item.id, item]))

export type HitTarget =
  | { type: "avatar"; id: string }
  | { type: "item"; id: string; itemId: string }
  | { type: "fixture"; id: FixtureKind }

export type DrawableSource =
  | { type: "bitmap"; bitmap: Bitmap }
  | { type: "art"; art: PixelArt }
  | { type: "avatar"; avatar: Avatar }

export interface Drawable {
  key: string
  source: DrawableSource
  /** Optional visual-only replacement, fitted to the source's existing sprite bounds. */
  artAsset?: number
  /** Alternate 3× texture frame for gentle ambient pulse animations (e.g. lighthouse beacon). */
  altArtAsset?: number
  /** Alternate bitmap frame fallback for gentle ambient pulse animations. */
  altBitmap?: Bitmap
  /** Shows a floating bobbing pixel-art "!" indicator above the sprite when true. */
  alertBadge?: boolean
  /** RGB finish for a loaded texture; the authored bitmap is the unfiltered fallback. */
  artColorMatrix?: number[]
  artRows?: readonly number[]
  treeArt?: { id: TreeFamilyId; stage: TreeArtStage }
  /** Visual-only idle motion; the saved anchor and hit target are unchanged. */
  foliage?: FoliageKind
  /** Key of the placed item this extra visual layer belongs to (rear walls, upgrade accents). */
  owner?: string
  /** Painter's order; larger draws later (nearer). */
  depth: number
  /** Top-left in map-frame pixels. */
  x: number
  y: number
  width: number
  height: number
  /** Ground contact point (for shadows and hit padding). */
  baseX: number
  baseY: number
  /** Width of the soft ground shadow, if any. */
  shadow?: number
  /** Pixel-snapped contact shadow in the sprite's local coordinates (visual only). */
  contactShadow?: string
  /** Topmost opaque row, for the selection pointer. */
  top: number
  opacity?: number
  /** Monotonic client deadline, derived from the garden server snapshot. */
  buildDeadline?: number
  /** A first planting's earlier stages, shown until `youngAt` and then until `buildDeadline`. */
  growth?: { youngAt: number; sprout: Drawable; young: Drawable }
  hit?: HitTarget
}

/** World position of a scene object, in tile units, with optional elevation. */
interface Placed {
  u: number
  v: number
  lift: number
}

function liftAt(map: TileMap, u: number, v: number) {
  return Math.max(0, tileAt(map, Math.floor(u), Math.floor(v))?.lift ?? 0)
}

// --- Cached bitmaps --------------------------------------------------------------------------

const blockCache = new WeakMap<TileMap, Map<number, ReturnType<typeof paintBlock>>>()
function blockFor(map: TileMap, frame: MapFrame, index: number) {
  let cache = blockCache.get(map)
  if (!cache) blockCache.set(map, (cache = new Map()))
  let block = cache.get(index)
  if (!block) cache.set(index, (block = paintBlock(map, frame, map.tiles[index]!)))
  return block
}
// --- Building blocks -------------------------------------------------------------------------

export function spriteDrawable(
  frame: MapFrame,
  key: string,
  sprite: Sprite,
  at: Placed,
  extra: Partial<Drawable> = {},
): Drawable {
  const base = isoToScreen(frame, at.u, at.v, at.lift)
  const x = Math.round(base.x - sprite.anchorX)
  const y = Math.round(base.y - sprite.anchorY)
  return {
    key,
    source: { type: "bitmap", bitmap: sprite.bitmap },
    depth: depthOf(at.u, at.v),
    x,
    y,
    width: sprite.bitmap.width,
    height: sprite.bitmap.height,
    baseX: Math.round(base.x),
    baseY: Math.round(base.y),
    top: y + topRow(sprite.bitmap),
    ...extra,
  }
}

function topRow(bitmap: Bitmap) {
  for (let y = 0; y < bitmap.height; y++)
    for (let x = 0; x < bitmap.width; x++) if (bitmap.rgba[(y * bitmap.width + x) * 4 + 3]) return y
  return 0
}

const artTops = new Map<PixelArt, number>()
function artTop(art: PixelArt) {
  let top = artTops.get(art)
  if (top === undefined) {
    top = Math.max(
      0,
      art.pixels.findIndex((row) => /[^.]/.test(row)),
    )
    artTops.set(art, top)
  }
  return top
}

export interface ItemOptions extends Partial<Drawable> {
  upgradeCount?: number
  /** Detailed trees and flowers only; anything else is drawn as it is. */
  growthStage?: TreeArtStage
}

// Every detailed cottage frame registers the front step at the same local coordinates.
// Use the step, not the changing silhouette's centre, to align the short ground contact.
const cottageStepShadow =
  "M18 62h12v1h-12zM20 63h14v1h-14zM22 64h16v1h-16zM23 65h16v1h-16zM23 66h14v1h-14zM25 67h10v1h-10zM27 68h5v1h-5z"

/** A placed cottage reward: the detailed stage for its level, around the same front step. */
function cottageDrawable(
  frame: MapFrame,
  map: TileMap,
  key: string,
  itemId: string,
  u: number,
  v: number,
  upgradeCount: number,
  extra: Partial<Drawable>,
) {
  const image = isCottageItem(itemId)
    ? cottageStage(itemId, upgradeCount, worldArtAssets.cottages)
    : undefined
  if (!image || !isCottageItem(itemId)) return undefined
  const stage = cottageArtStage(upgradeCount)
  // The finished procedural cottage holds the bounds until the texture has loaded.
  const fallback = bayCottageArt(cottageStyles[itemId], stage === 3 ? 3 : 2)
  const drawable = spriteDrawable(
    frame,
    key,
    fallback,
    { u, v, lift: liftAt(map, u, v) },
    {
      artAsset: image.asset,
      artRows: image.rows,
      contactShadow: cottageStepShadow,
      hit: { type: "item", id: key, itemId },
      ...extra,
    },
  )
  return {
    drawable: {
      ...drawable,
      top: drawable.y + Math.max(0, image.rows.findIndex(Boolean)),
    } satisfies Drawable,
    layers: image.depthLayers,
  }
}

const accentCanvas: PixelArt = {
  format: "pixel-art",
  palette: {},
  pixels: Array<string>(32).fill(".".repeat(32)),
}

/** The main drawable for a catalog item, without any extra visual layers. */
export function itemDrawable(
  frame: MapFrame,
  map: TileMap,
  key: string,
  itemId: string,
  u: number,
  v: number,
  options: ItemOptions = {},
): Drawable | undefined {
  return placedItem(frame, map, key, itemId, u, v, options)?.drawable
}

/** A catalog item plus the layers that travel with it (cottage rears, upgrade accents). */
export function itemDrawables(
  frame: MapFrame,
  map: TileMap,
  key: string,
  itemId: string,
  u: number,
  v: number,
  options: ItemOptions = {},
  facades: readonly Drawable[] = [],
): Drawable[] {
  const placed = placedItem(frame, map, key, itemId, u, v, options)
  if (!placed) return []
  return withLayers(placed, facades)
}

type PlacedItem = { drawable: Drawable; layers?: CottageDepthLayers; accent?: Drawable }

function withLayers({ drawable, layers, accent }: PlacedItem, facades: readonly Drawable[]) {
  // Extra layers fade and wait with their item while it is being built.
  const companion = { owner: drawable.key, buildDeadline: drawable.buildDeadline }
  const parts = cottageLayers(drawable, layers, facades).map((part) =>
    part.key === drawable.key ? part : { ...part, ...companion, opacity: drawable.opacity },
  )
  return accent ? [...parts, { ...accent, ...companion }] : parts
}

function placedItem(
  frame: MapFrame,
  map: TileMap,
  key: string,
  itemId: string,
  u: number,
  v: number,
  { upgradeCount = 0, growthStage, ...extra }: ItemOptions = {},
): PlacedItem | undefined {
  const item = catalogue.get(itemId)
  if (!item) return undefined
  const detailed = map.art === "detailed"
  if (detailed) {
    const cottage = cottageDrawable(frame, map, key, itemId, u, v, upgradeCount, extra)
    if (cottage) return cottage
  }
  const stage = detailed ? growthStage : undefined
  const source = (detailed && detailedCatalogArt(itemId, stage)) || item.artifact
  const tree = detailed ? treeFamilyArt(itemId, stage) : undefined
  const flower = detailed ? flowerFamilyArt(itemId, stage) : undefined
  const bench = detailed && itemId === "reading-bench" ? readingBenchTexture : undefined
  const textured = !!tree || !!flower || bench !== undefined
  // Textures cannot take the pixel accents; they get their own overlay below.
  const art = textured ? source : upgradedRewardArt(source, upgradeCount)
  const rows = tree?.rows ?? flower?.rows
  // Square native plant frames can grow above the catalog cell; their bottom
  // registration still uses the same world point and one row below it.
  const size = rows?.length ?? 32
  const lift = liftAt(map, u, v)
  const base = isoToScreen(frame, u, v, lift)
  const x = Math.round(base.x - size / 2)
  const y = Math.round(base.y - size + 1)
  const foliage: FoliageKind | undefined =
    detailed && extra.opacity === undefined
      ? item.category === "Trees"
        ? "tree"
        : item.category === "Flowers"
          ? "flower"
          : undefined
      : undefined
  const drawable: Drawable = {
    key,
    source: { type: "art", art },
    foliage,
    artAsset: flower?.asset ?? bench,
    treeArt: tree && { id: tree.id, stage: tree.stage },
    artRows: rows,
    depth: depthOf(u, v),
    x,
    y,
    width: size,
    height: size,
    baseX: Math.round(base.x),
    baseY: Math.round(base.y),
    shadow: 18,
    top: y + (rows ? rows.findIndex(Boolean) : artTop(art)),
    hit: { type: "item", id: key, itemId },
    ...extra,
  }
  const accentArt = textured && upgradeCount ? upgradedRewardArt(accentCanvas, upgradeCount) : null
  const accent: Drawable | undefined = accentArt
    ? {
        key: `${key}-accent`,
        owner: key,
        source: { type: "art", art: accentArt },
        depth: drawable.depth + 0.001,
        x: Math.round(base.x - 16),
        y: Math.round(base.y - 31),
        width: 32,
        height: 32,
        baseX: drawable.baseX,
        baseY: drawable.baseY,
        top: drawable.top,
        opacity: drawable.opacity,
      }
    : undefined
  return { drawable, accent }
}

export function avatarDrawable(
  frame: MapFrame,
  map: TileMap,
  avatar: Avatar,
  u: number,
  v: number,
) {
  const lift = liftAt(map, u, v)
  const base = isoToScreen(frame, u, v, lift)
  const x = Math.round(base.x - AVATAR_WIDTH / 2)
  const y = Math.round(base.y - AVATAR_HEIGHT + 1)
  return {
    key: `avatar-${avatar.key}`,
    source: { type: "avatar", avatar },
    depth: depthOf(u, v),
    x,
    y,
    width: AVATAR_WIDTH,
    height: AVATAR_HEIGHT,
    baseX: Math.round(base.x),
    baseY: Math.round(base.y),
    shadow: 12,
    top: y,
    hit: { type: "avatar", id: avatar.key },
  } satisfies Drawable
}

/** Raised tiles and wild trees on the forest rim. */
export function terrainDrawables(map: TileMap, frame: MapFrame, variantSeed = 0): Drawable[] {
  const result: Drawable[] = []
  const salt = Math.floor(variantSeed * 1000000)
  map.tiles.forEach((tile, index) => {
    if (!isRaised(tile)) return
    const block = blockFor(map, frame, index)
    result.push({
      key: `block-${tile.col}-${tile.row}`,
      source: { type: "bitmap", bitmap: block.bitmap },
      // Behind anything standing on this tile, in front of anything on the tiles behind it.
      depth: tile.col + tile.row + 0.5,
      x: block.x,
      y: block.y,
      width: block.bitmap.width,
      height: block.bitmap.height,
      baseX: block.x + block.bitmap.width / 2,
      baseY: block.y,
      top: block.y,
    })
    const front = tile.row === map.rows - 1 || tile.col === map.cols - 1
    const roll = variantSeed ? hash(tile.col, tile.row, salt) : tile.seed
    if (tile.kind !== "forest" || front || roll >= 0.78) return
    const jitterU = (hash(tile.col, tile.row, 51 + salt) - 0.5) * 0.3
    const jitterV = (hash(tile.col, tile.row, 52 + salt) - 0.5) * 0.3
    const itemId = hash(tile.col, tile.row, 53 + salt) > 0.45 ? "pine-tree" : "oak-tree"
    const tree = itemDrawable(
      frame,
      map,
      `prop-${tile.col}-${tile.row}`,
      itemId,
      tile.col + 0.5 + jitterU,
      tile.row + 0.5 + jitterV,
      { hit: undefined },
    )
    if (tree) result.push(tree)
  })
  return result
}

export function sortDrawables(drawables: Drawable[]) {
  return [...drawables].sort((a, b) => a.depth - b.depth || a.baseX - b.baseX)
}

export function opaqueAt(d: Drawable, x: number, y: number) {
  const px = Math.floor(x - d.x)
  const py = Math.floor(y - d.y)
  if (px < 0 || py < 0 || px >= d.width || py >= d.height) return false
  if (d.artRows) {
    const span = d.artRows[py] ?? 0
    return px >= span >> 7 && px < (span & 127)
  }
  const { source } = d
  if (source.type === "bitmap")
    return source.bitmap.rgba[(py * source.bitmap.width + px) * 4 + 3] !== 0
  // Detailed portraits draw more native texels into the same world rectangle.
  const coversPixel = (art: PixelArt) => {
    const row = art.pixels[Math.floor((py * art.pixels.length) / d.height)]
    return !!row && (row[Math.floor((px * row.length) / d.width)] ?? ".") !== "."
  }
  if (source.type === "art") return coversPixel(source.art)
  const { idle, blink, breathe } = source.avatar.frames
  return coversPixel(idle) || coversPixel(blink) || coversPixel(breathe)
}

/**
 * Front-most hit target under a map-frame point. A tap on visible pixels always wins, so a
 * reward's transparent corners never steal a friend standing beside it. Otherwise small
 * sprites get padded boxes of at least `minSize` art pixels (44pt) when a size is supplied.
 */
export function hitTest(
  drawables: Drawable[],
  x: number,
  y: number,
  minSize?: number,
  now = performance.now(),
) {
  // A growing plant is hit where its sprout or young frame is actually drawn.
  const candidates = drawables
    .filter((d) => d.hit)
    .map((d) => activeDrawable(d, now))
    .sort((a, b) => b.depth - a.depth)
  const exact = candidates.find((d) => opaqueAt(d, x, y))
  if (exact || minSize === undefined) return exact?.hit
  // Padded boxes, nearest anchor first, for anything smaller than a fingertip.
  return candidates
    .filter((d) => {
      const padX = Math.max(0, (minSize - d.width) / 2)
      const top = Math.min(d.top, d.baseY - minSize)
      return x >= d.x - padX && x <= d.x + d.width + padX && y >= top && y <= d.baseY + 3
    })
    .sort((a, b) => Math.abs(a.baseX - x) - Math.abs(b.baseX - x))[0]?.hit
}

/**
 * The frame on screen at a monotonic client time: a growing first planting shows its sprout or
 * young stage until its build deadline. Selection and hit bounds follow the same frame.
 */
export function activeDrawable(drawable: Drawable, now: number): Drawable {
  const { growth, buildDeadline } = drawable
  if (!growth) return drawable
  const stage = plantArtStage({ youngAt: growth.youngAt, buildDeadline }, now)
  return stage === "mature" ? drawable : growth[stage]
}

/** Placed cottages, whose facades a neighbouring cottage's rear wall must sort behind. */
export const isCottageFacade = (drawable: Drawable) =>
  drawable.hit?.type === "item" && isCottageItem(drawable.hit.itemId)

// --- The home base island --------------------------------------------------------------------

export type HomeGardenItem = {
  key: string
  itemId: string
  x: number
  y: number
  upgradeCount?: number
  /** Monotonic client deadline of the reward's construction window. */
  buildDeadline?: number
  /** Monotonic client time a growing first planting turns from sprout to young. */
  growthYoungAt?: number
}

export interface HomeFixtureState {
  hasActivities?: boolean
  hasOpenActivity?: boolean
  crate?: { kind: CrateKind; count: number }
}

export interface HomeSceneInput {
  variantSeed?: number
  avatars: Avatar[]
  /** Decorations in meadow pixels (bottom-centre anchors). */
  items: HomeGardenItem[]
  /** State of interactive island landmarks (lighthouse, bulletin board, mailbox, dock crate). */
  fixtures?: HomeFixtureState
}

/**
 * Built-in landmark anchors in tile coordinates. Land fixtures sit on unplantable meadow cells
 * so saved oaks and rewards never collide with them, while the delivery crate sits right on the
 * south-west harbor jetty deck over the sea. All four are visible around the picnic without panning.
 */
export const ISLAND_FIXTURES: Record<FixtureKind, { u: number; v: number }> = {
  bulletin: { u: 9.3, v: 6.6 },
  crate: { u: JETTY.u - 0.24, v: JETTY.v + 0.95 },
  mailbox: { u: 7.6, v: 11.6 },
  lighthouse: { u: 13.7, v: 13.85 },
}

export const fixtureBlockedCells = [
  { col: Math.floor(ISLAND_FIXTURES.bulletin.u), row: Math.floor(ISLAND_FIXTURES.bulletin.v) },
  { col: Math.floor(ISLAND_FIXTURES.mailbox.u), row: Math.floor(ISLAND_FIXTURES.mailbox.v) },
  { col: Math.floor(ISLAND_FIXTURES.lighthouse.u), row: Math.floor(ISLAND_FIXTURES.lighthouse.v) },
] as const

export const fixtureKey = (kind: FixtureKind) => `fixture-${kind}`

function fixtureDrawables(
  frame: MapFrame,
  map: TileMap,
  fixtures: HomeFixtureState = {},
): Drawable[] {
  const hasPinnedNotes = fixtures.hasActivities !== false
  const jettyDrawable = spriteDrawable(
    frame,
    "jetty",
    jetty(true),
    { ...JETTY, lift: 0 },
    { artAsset: worldArtAssets.jetty, artColorMatrix: jettyTimberGrade },
  )
  const result: Drawable[] = [
    jettyDrawable,
    spriteDrawable(
      frame,
      fixtureKey("lighthouse"),
      lighthouseSprite(0),
      {
        ...ISLAND_FIXTURES.lighthouse,
        lift: liftAt(map, ISLAND_FIXTURES.lighthouse.u, ISLAND_FIXTURES.lighthouse.v),
      },
      {
        artAsset: lighthouseAsset(0),
        altArtAsset: lighthouseAsset(1),
        altBitmap: lighthouseSprite(1).bitmap,
        contactShadow: fixtureContactShadow("lighthouse"),
        hit: { type: "fixture", id: "lighthouse" },
      },
    ),
    spriteDrawable(
      frame,
      fixtureKey("bulletin"),
      bulletinBoardSprite(hasPinnedNotes),
      {
        ...ISLAND_FIXTURES.bulletin,
        lift: liftAt(map, ISLAND_FIXTURES.bulletin.u, ISLAND_FIXTURES.bulletin.v),
      },
      {
        artAsset: fixtureArtAsset("bulletin", { hasPinnedNotes }),
        contactShadow: fixtureContactShadow("bulletin"),
        alertBadge: !!fixtures.hasOpenActivity,
        hit: { type: "fixture", id: "bulletin" },
      },
    ),
    spriteDrawable(
      frame,
      fixtureKey("mailbox"),
      mailboxSprite(),
      {
        ...ISLAND_FIXTURES.mailbox,
        lift: liftAt(map, ISLAND_FIXTURES.mailbox.u, ISLAND_FIXTURES.mailbox.v),
      },
      {
        artAsset: fixtureArtAsset("mailbox"),
        contactShadow: fixtureContactShadow("mailbox"),
        hit: { type: "fixture", id: "mailbox" },
      },
    ),
  ]
  if (fixtures.crate) {
    result.push(
      spriteDrawable(
        frame,
        fixtureKey("crate"),
        deliveryCrateSprite(fixtures.crate.kind, fixtures.crate.count),
        { ...ISLAND_FIXTURES.crate, lift: 0 },
        {
          artAsset: fixtureArtAsset("crate", {
            crateKind: fixtures.crate.kind,
            count: fixtures.crate.count,
          }),
          contactShadow: fixtureContactShadow("crate"),
          depth: jettyDrawable.depth + 0.9,
          alertBadge: true,
          hit: { type: "fixture", id: "crate" },
        },
      ),
    )
  }
  return result
}

// Same land cells/elevation and frame; opt into the detailed material treatment.
const detailedHomeMap: TileMap = {
  ...meadowTileMap(),
  art: "detailed",
  coast: "sandstone",
  coastFinish: "picnic-headland",
  surfaceFinish: "fine-grain",
}

export const homeFrame = (() => {
  const map = meadowTileMap()
  return mapFrame(map.cols, map.rows)
})()

/** Friends gather along the back of the blanket. */
export const homeAvatarY = (y: number) => 135 + (y - 147) / 2

export function buildHomeScene({ avatars, items, variantSeed = 0, fixtures }: HomeSceneInput) {
  const map = detailedHomeMap
  const frame = homeFrame
  const placed = items.flatMap((item) => {
    const { u, v } = meadowToIso(item.x, item.y)
    const options = { buildDeadline: item.buildDeadline, upgradeCount: item.upgradeCount }
    const result = placedItem(frame, map, item.key, item.itemId, u, v, options)
    if (!result) return []
    const { growthYoungAt: youngAt, buildDeadline } = item
    if (youngAt !== undefined && buildDeadline !== undefined && !item.upgradeCount) {
      const stage = (growthStage: TreeArtStage) =>
        itemDrawable(frame, map, item.key, item.itemId, u, v, { ...options, growthStage })!
      result.drawable = {
        ...result.drawable,
        growth: { youngAt, sprout: stage("sprout"), young: stage("young") },
      }
    }
    return [result]
  })
  // Rear walls step behind any earlier cottage facade they would otherwise overlap.
  const facades = placed.filter(({ layers }) => layers).map(({ drawable }) => drawable)
  const drawables: Drawable[] = [
    ...terrainDrawables(map, frame, variantSeed),
    ...fixtureDrawables(frame, map, fixtures),
    ...placed.flatMap((item) => withLayers(item, facades)),
    ...avatars.map((avatar) => {
      const { u, v } = meadowToIso(avatar.x, homeAvatarY(avatar.y))
      return avatarDrawable(frame, map, avatar, u, v)
    }),
  ]
  return { map, frame, drawables: sortDrawables(drawables) }
}

/** Map-frame pixel to meadow pixel, on the ground plane. */
export function frameToMeadow(frame: MapFrame, x: number, y: number) {
  const { u, v } = screenToIso(frame, x, y)
  return { x: u * 16, y: v * 16 }
}

// --- Small decorative scenes -----------------------------------------

const plotMap: TileMap = {
  ...tileMapFromRows(["ffggf", "fgggg", "ggpgg", "ggpgg"]),
  art: "detailed",
}
/** Where friends gather along the path. */
const PLOT_SPOTS: [number, number][] = [
  [2.35, 2.25],
  [1.55, 2.6],
  [3.2, 2.15],
  [2.5, 3.2],
  [1.5, 3.5],
  [3.5, 3.1],
  [0.7, 2.9],
  [4.2, 2.6],
]

export function buildGatheringScene(attendees: Avatar[], decorativeCottage = false) {
  const frame = mapFrame(plotMap.cols, plotMap.rows, {
    top: decorativeCottage ? 64 : 26,
    side: 8,
    bottom: 22,
  })
  const drawables: Drawable[] = [
    ...terrainDrawables(plotMap, frame),
    ...attendees.slice(0, PLOT_SPOTS.length).map((avatar, index) => {
      const [u, v] = PLOT_SPOTS[index]!
      return avatarDrawable(frame, plotMap, avatar, u, v)
    }),
  ]
  if (decorativeCottage) {
    // The finished Terracotta cottage, as a decoration rather than a selectable reward.
    drawables.push(
      ...itemDrawables(frame, plotMap, "decorative-cottage", "cozy-cottage", 1.5, 1.5, {
        upgradeCount: 2,
        hit: undefined,
      }),
    )
  }
  return { map: plotMap, frame, drawables: sortDrawables(drawables) }
}
