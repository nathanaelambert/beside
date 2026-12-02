import type { IslandExpansionStatus } from "@beside/api-client"
import {
  EXPANSION_ZONES,
  ISLAND_MAX_COL,
  ISLAND_MAX_ROW,
  ISLAND_MIN_COL,
  ISLAND_MIN_ROW,
  type ExpansionZoneId,
} from "@beside/api-client/garden"
import type { PixelArt } from "@beside/rewards"
import { rewardItems } from "@beside/rewards"

import { JETTY, jetty } from "./archipelagoProps"
import { bayCottageArt } from "./bayCottageArt"
import { hash, noise, type Bitmap } from "./bitmap"
import { islandSurface } from "./coastPaint"
import { coastProps, coastPropSprite } from "./coastProps"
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
import { biomeFields, fieldAt } from "./islandBiomes"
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
  mapFrameForBounds,
  meadowToIso,
  screenToIso,
  type MapFrame,
} from "./projection"
import type { Sprite } from "./props"
import { upgradedRewardArt } from "./rewardArt"
import { rasterSignedDistance, sampleIndex, terrainRaster, zoneOfIndex } from "./terrainRaster"
import { islandTileMap, tileAt, tileMapFromRows, type TileMap } from "./tilemap"
import { treeFamilyArt, type TreeFamilyId } from "./treeFamilyArt"
import { landmarkSprite, overgrowthSprite, trailheadBarrier, type OvergrowthKind } from "./wildsArt"
import { worldArtAssets } from "./worldArtAssets"
import { detailedCatalogArt, type TreeArtStage } from "./worldDetailArt"
import { AVATAR_HEIGHT, AVATAR_WIDTH, type Avatar } from "../pixel-world/avatars"

export const catalogue = new Map(rewardItems.map((item) => [item.id, item]))

export type HitTarget =
  | { type: "avatar"; id: string }
  | { type: "item"; id: string; itemId: string }
  | { type: "fixture"; id: FixtureKind }
  | { type: "zone"; id: ExpansionZoneId }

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
  /** Overgrowth that clears with its zone's reveal. */
  zoneOvergrowth?: ExpansionZoneId
  /** A grounded prop on an expansion's land (driftwood, boulders, its landmark). */
  zoneProp?: ExpansionZoneId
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

const { floor, max } = Math

function liftAt(map: TileMap, u: number, v: number) {
  return max(0, tileAt(map, floor(u), floor(v))?.lift ?? 0)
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
  /** Option A expansion zones: locked and eligible zones keep their wilds, mist and barrier. */
  expansions?: readonly ZoneState[]
}

export interface ZoneState {
  zoneId: ExpansionZoneId
  status: IslandExpansionStatus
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

// The organic meadow-v1 island: shared cells and elevations, detailed surfaces, raycast coast.
const detailedHomeMap: TileMap = {
  ...islandTileMap(),
  art: "detailed",
  surfaceFinish: "fine-grain",
}

/** The home island's frame: every tile from (-10, -7) to (25, 18), with open sea around. */
export const homeFrame: MapFrame = {
  ...mapFrameForBounds(
    {
      minCol: ISLAND_MIN_COL,
      minRow: ISLAND_MIN_ROW,
      maxCol: ISLAND_MAX_COL,
      maxRow: ISLAND_MAX_ROW,
    },
    { top: 40, side: 12, bottom: 28 },
  ),
  layout: "meadow-v1",
}

/** Builds the shared height field, surface and props once, ahead of the first scene. */
export function prewarmHomeIsland() {
  terrainRaster()
  islandSurface(homeFrame)
  coastProps()
}

/** The home island map (shared by every home base on meadow-v1). */
export const homeIslandMap = () => detailedHomeMap

/** Where the camera frames each expansion when its sheet opens. */
export const ZONE_FOCUS: Record<ExpansionZoneId, { u: number; v: number }> = {
  "driftwood-cove": { u: -4.2, v: 8.6 },
  "mossback-rise": { u: 9, v: -3.2 },
  "gull-point": { u: 21, v: 7.2 },
}

/** Direction each trailhead's rope spans: across its trail. */
const barrierAcross: Record<ExpansionZoneId, { u: number; v: number }> = {
  "driftwood-cove": { u: 0, v: 1 },
  "mossback-rise": { u: 1, v: 0 },
  "gull-point": { u: 0, v: 1 },
}

export const zoneKey = (zone: ExpansionZoneId) => `zone-${zone}`
export const landmarkKey = (zone: ExpansionZoneId) => `landmark-${zone}`

/** The island's ground elevation at a point, from the shared height field. */
export function islandLiftAt(u: number, v: number) {
  const r = terrainRaster()
  const index = sampleIndex(r, u, v)
  return index < 0 ? -14 : r.H[index]!
}

/** The core's four corners, and the direction that points out of the meadow at each. */
const coreCorners = [
  { col: 0, row: 0, du: -1, dv: -1 },
  { col: 17, row: 0, du: 1, dv: -1 },
  { col: 0, row: 14, du: -1, dv: 1 },
  { col: 17, row: 14, du: 1, dv: 1 },
] as const

/**
 * Natural outliers that break the woodland ring's silhouette at its corners: a tree pushed out to
 * the corner of each corner woods cell and one bush beside the north-east corner. Every trunk sits
 * on a woods cell, never on plantable lawn, a path or a walkable cell.
 */
export const RIM_OUTLIERS: readonly {
  col: number
  row: number
  u: number
  v: number
  kind: "pine-tree" | "oak-tree" | "bush"
}[] = [
  ...coreCorners.map(({ col, row, du, dv }, index) => ({
    col,
    row,
    u: col + 0.5 + du * 0.3,
    v: row + 0.5 + dv * 0.3,
    kind: index % 3 === 1 ? ("oak-tree" as const) : ("pine-tree" as const),
  })),
  { col: 16, row: 0, u: 16.55, v: 0.25, kind: "bush" },
]

export interface RimTreeSpot {
  key: string
  itemId: "pine-tree" | "oak-tree"
  u: number
  v: number
}

/**
 * Where the woodland canopy stands on the meadow's rim (and, once Mossback is discovered, at the
 * foot of its risers). Shared by the scene and the mini-map's tree crowns.
 */
export function rimTreeSpots(
  map: TileMap,
  variantSeed = 0,
  unlocked: ReadonlySet<ExpansionZoneId> = new Set(),
): RimTreeSpot[] {
  const result: RimTreeSpot[] = []
  const salt = floor(variantSeed * 1000000)
  const outlierCells = new Set(RIM_OUTLIERS.map(({ col, row }) => `${col}:${row}`))
  for (const tile of map.tiles) {
    const { col, row } = tile
    if (outlierCells.has(`${col}:${row}`)) continue
    const roll = variantSeed ? hash(col, row, salt) : tile.seed
    let chance = 0
    if (tile.kind === "forest") {
      // Asymmetric groves of 3-6 trees separated by open mossy glades, never an even row: a
      // broad grove field decides where the woods gather, and the sunlit clearing's own glades
      // stay open. Thin along the south rim so the coast opens up.
      const grove = noise(col + 0.5, row + 0.5, 2.6, 57) * 0.8 + hash(col, row, 58) * 0.2
      const glade = fieldAt(biomeFields(), biomeFields().lawn, col + 0.5, row + 0.5) > 0.3
      const south = row >= 13 ? (col <= 1 || col >= 16 ? 0.55 : 0.25) : 1
      chance = (grove > 0.47 ? 0.95 : grove > 0.4 ? 0.5 : 0.06) * south * (glade ? 0.25 : 1)
    } else if (tile.kind === "sand") {
      const zone =
        zoneOfIndex[terrainRaster().zone[sampleIndex(terrainRaster(), col + 0.5, row + 0.5)] ?? 0]
      const inland = rasterSignedDistance(terrainRaster(), col + 0.5, row + 0.5) > 1.1
      // Wild trees are part of what clearing Mossback's trail reveals.
      if (zone === "mossback-rise" && unlocked.has(zone) && inland && tile.lift >= 0) chance = 0.5
    }
    if (roll >= chance) continue
    // Keep each trailhead's barrier in the open.
    if (
      EXPANSION_ZONES.some(
        ({ trailhead }) =>
          Math.abs(trailhead.u - col - 0.5) < 1.6 && Math.abs(trailhead.v - row - 0.5) < 1.6,
      )
    )
      continue
    // Up to ±0.35 tile off the cell centre: the trunk always stays on its own woods cell.
    const jitterU = (hash(col, row, 51 + salt) - 0.5) * 0.7
    const jitterV = (hash(col, row, 52 + salt) - 0.5) * 0.7
    result.push({
      key: `prop-${col}-${row}`,
      itemId: tile.kind === "sand" || hash(col, row, 53 + salt) > 0.45 ? "pine-tree" : "oak-tree",
      u: col + 0.5 + jitterU,
      v: row + 0.5 + jitterV,
    })
  }
  for (const [index, { u, v, kind }] of RIM_OUTLIERS.entries())
    if (kind !== "bush") result.push({ key: `outlier-${index}`, itemId: kind, u, v })
  return result
}

/** Woodland canopy on the meadow's rim and wild trees at the foot of Mossback's risers. */
function rimTreeDrawables(
  map: TileMap,
  frame: MapFrame,
  variantSeed: number,
  unlocked: ReadonlySet<ExpansionZoneId>,
): Drawable[] {
  const result: Drawable[] = []
  for (const { key, itemId, u, v } of rimTreeSpots(map, variantSeed, unlocked)) {
    const tree = itemDrawable(frame, map, key, itemId, u, v, { hit: undefined })
    if (tree) result.push(tree)
  }
  RIM_OUTLIERS.forEach(({ u, v, kind }, index) => {
    if (kind !== "bush") return
    result.push(
      spriteDrawable(frame, `outlier-${index}`, overgrowthSprite("bush", 0.4, "gull-point"), {
        u,
        v,
        lift: 0,
      }),
    )
  })
  return result
}

/** Coastal props; those on an expansion's land wait for it to be discovered. */
function coastPropDrawables(frame: MapFrame, unlocked: ReadonlySet<ExpansionZoneId>): Drawable[] {
  return coastProps()
    .filter(({ zone }) => !zone || unlocked.has(zone))
    .map((prop) =>
      spriteDrawable(
        frame,
        prop.key,
        coastPropSprite(prop),
        {
          u: prop.u,
          v: prop.v,
          lift: prop.lift <= -14 ? -14 : max(-12, islandLiftAt(prop.u, prop.v)),
        },
        prop.zone ? { zoneProp: prop.zone } : {},
      ),
    )
}

const overgrowthPlan: Record<ExpansionZoneId, readonly [OvergrowthKind, number, number][]> = {
  "driftwood-cove": [
    ["gorse", -0.7, 1.9],
    ["bush", -1.1, 3.1],
    ["fern", -0.5, 4.2],
    ["gorse", -1.4, 5.3],
    ["arch", -1.55, 7.55],
    ["bush", -0.8, 9.4],
    ["log", -1.3, 10.6],
    ["gorse", -0.6, 11.8],
    ["fern", -1.2, 13],
  ],
  "mossback-rise": [
    ["fern", 0.6, -0.5],
    ["bush", 1.9, -0.8],
    ["fern", 3.2, -0.4],
    ["log", 4.3, -0.7],
    ["arch", 6.55, -1.45],
    ["bush", 8.6, -0.6],
    ["fern", 10, -0.4],
    ["bush", 11.6, -0.8],
    ["fern", 13.2, -0.5],
    ["bush", 14.8, -0.7],
    ["fern", 16.3, -0.4],
  ],
  "gull-point": [
    ["heather", 18.6, 1.1],
    ["bush", 19.1, 2.5],
    ["heather", 18.5, 3.9],
    ["arch", 19.45, 6.55],
    ["heather", 18.7, 8.8],
    ["log", 19.2, 10.1],
    ["heather", 18.6, 11.6],
  ],
}

/** The thicket crowding a zone's seam with the meadow, until its trail is cleared. */
export function zoneOvergrowthDrawables(frame: MapFrame, zone: ExpansionZoneId): Drawable[] {
  return overgrowthPlan[zone].flatMap(([kind, u, v], index) => {
    if (rasterSignedDistance(terrainRaster(), u, v) < 0.3) return []
    const sprite = overgrowthSprite(kind, hash(index, u * 10, 54), zone)
    return [
      spriteDrawable(
        frame,
        `overgrowth-${zone}-${index}`,
        sprite,
        { u, v, lift: max(0, islandLiftAt(u, v)) },
        { zoneOvergrowth: zone },
      ),
    ]
  })
}

function zoneDrawables(frame: MapFrame, zones: readonly ZoneState[]): Drawable[] {
  return zones.flatMap(({ zoneId, status }) => {
    const zone = EXPANSION_ZONES.find(({ id }) => id === zoneId)
    if (!zone) return []
    if (status === "unlocked") {
      const { u, v } = zone.landmark
      return [
        spriteDrawable(
          frame,
          landmarkKey(zoneId),
          landmarkSprite(zoneId),
          { u, v, lift: max(-12, islandLiftAt(u, v)) },
          { zoneProp: zoneId },
        ),
      ]
    }
    const eligible = status === "eligible"
    const across = barrierAcross[zoneId]
    const { u, v } = zone.trailhead
    const barrier = (frameIndex: 0 | 1) =>
      trailheadBarrier(zoneId, across, eligible ? "eligible" : "locked", frameIndex)
    return [
      spriteDrawable(
        frame,
        zoneKey(zoneId),
        barrier(0),
        { u, v, lift: max(0, islandLiftAt(u, v)) },
        {
          altBitmap: eligible ? barrier(1).bitmap : undefined,
          alertBadge: eligible,
          hit: { type: "zone", id: zoneId },
        },
      ),
      ...zoneOvergrowthDrawables(frame, zoneId),
    ]
  })
}

/** Every zone locked: what a brand-new home base looks like before its oak is planted. */
export const lockedZones: readonly ZoneState[] = EXPANSION_ZONES.map(({ id }) => ({
  zoneId: id,
  status: "locked",
}))

/** Friends gather along the back of the blanket. */
export const homeAvatarY = (y: number) => 135 + (y - 147) / 2

export function buildHomeScene({
  avatars,
  items,
  variantSeed = 0,
  fixtures,
  expansions = lockedZones,
}: HomeSceneInput) {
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
  const zones = EXPANSION_ZONES.map(
    ({ id }) =>
      expansions.find((zone) => zone.zoneId === id) ?? { zoneId: id, status: "locked" as const },
  )
  const unlocked = new Set(
    zones.filter(({ status }) => status === "unlocked").map(({ zoneId }) => zoneId),
  )
  const drawables: Drawable[] = [
    ...rimTreeDrawables(map, frame, variantSeed, unlocked),
    ...coastPropDrawables(frame, unlocked),
    ...zoneDrawables(frame, zones),
    ...fixtureDrawables(frame, map, fixtures),
    ...placed.flatMap((item) => withLayers(item, facades)),
    ...avatars.map((avatar) => {
      const { u, v } = meadowToIso(avatar.x, homeAvatarY(avatar.y))
      return avatarDrawable(frame, map, avatar, u, v)
    }),
  ]
  return { map, frame, zones, drawables: sortDrawables(drawables) }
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
