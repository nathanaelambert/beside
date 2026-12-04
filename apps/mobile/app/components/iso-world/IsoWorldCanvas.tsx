import { memo, useEffect, useMemo, useRef, useState } from "react"
import { PixelRatio, Platform, StyleSheet, View } from "react-native"
import {
  Canvas,
  ColorMatrix,
  Group,
  Image,
  ImageShader,
  Path,
  Rect,
  useImage,
  type SkImage,
} from "@shopify/react-native-skia"
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler"
import {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedReaction,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"

import {
  archipelagoBounds,
  hitTestIslands,
  islandPoint,
  seaProps,
  signScale,
  zoomStops,
  type IslandLayer,
  type SeaProp,
} from "./archipelago"
import { buoy, seaRock } from "./archipelagoProps"
import {
  AvatarEditControl,
  LawnWalkPopup,
  WorldActionPopup,
  WorldFixtureTrigger,
  type PopupRect,
  type WorldPopupAction,
} from "./AvatarEditPopup"
import type { Bitmap } from "./bitmap"
import { paintIsland } from "./coastPaint"
import { FoliageSprite } from "./FoliageSprite"
import { greetingHopMs, greetingLift, greetingProgress, islandHelloArt } from "./islandArrivalArt"
import { fixtureAlertBadgeArt, fixtureAlertBadgeAsset, type FixtureKind } from "./islandFixturesArt"
import { recolor } from "./islandPalettes"
import { lawnCellAt, type LawnCell } from "./lawnWalk"
import { matureTreeAssets, treeFamilyAsset } from "./matureTreeAssets"
import { overlayHit, zoneOverlay } from "./mistArt"
import { paintGround, SEA_TILE, seaTile, waterGlints } from "./paint"
import { pondGlintColor } from "./pondArt"
import { isoToScreen, type MapFrame } from "./projection"
import {
  isConstructionVisible,
  pocketWatchArt,
  watchHeight,
  watchWidth,
  type BuildViewport,
} from "./rewardClockArt"
import { activeDrawable, fixtureKey, hitTest, type Drawable, type HitTarget } from "./scene"
import { artImage, bitmapImage, sampling } from "./skia"
import { paintSurfaceFinish } from "./surfaceFinish"
import { tileAt, type TileMap } from "./tilemap"
import { TourSpotlight, tourMaskPath, tourWorldAnchor, type TourGuide } from "./TourSpotlight"
import type { TreeFamilyId } from "./treeFamilyArt"
import type { IslandArrival } from "./useHomebaseLive"
import { useRewardCountdown } from "./useRewardCountdown"
import { voyagePoint, type VoyagePath } from "./voyage"
import { Boat } from "./VoyageBoat"
import { detailedSpriteBitmap } from "./worldDetailArt"
import { ZoneMarkers, ZoneUnderlay, type ZoneReveal } from "./ZoneLayer"
import type { Avatar } from "../pixel-world/avatars"

// Kept out of JSX: the i18n test reads quoted tx props as translation keys.
const repeat = "repeat" as const

const grounds = new WeakMap<TileMap, Bitmap>()
function baseGround(map: TileMap, frame: MapFrame) {
  let ground = grounds.get(map)
  if (!ground)
    grounds.set(
      map,
      (ground = map.layout ? paintIsland(map, frame).ground : paintGround(map, frame)),
    )
  return ground
}
function groundFor(map: TileMap, frame: MapFrame, palette = 0) {
  return recolor(baseGround(map, frame), palette)
}

/** Paint (and colour) an island before it is shown, e.g. behind the passage mist. */
export function prewarmIsland(island: Pick<IslandLayer, "map" | "frame" | "palette" | "zones">) {
  const ground = groundFor(island.map, island.frame, island.palette)
  bitmapImage(ground)
  for (const { zoneId, status } of island.zones ?? [])
    if (status !== "unlocked")
      zoneOverlay(island.frame, zoneId, baseGround(island.map, island.frame))
}

function Foam({ map, frame, tick }: { map: TileMap; frame: MapFrame; tick: SharedValue<number> }) {
  const { foam } = paintIsland(map, frame)
  // Two pre-baked frames breathe in and out along the whole shoreline.
  const out = useDerivedValue(() => (Math.floor(tick.value / 6) % 2 === 1 ? 1 : 0))
  const back = useDerivedValue(() => 1 - out.value)
  return (
    <>
      {foam.map((layer, index) => (
        <Image
          key={index}
          image={bitmapImage(layer.bitmap)}
          x={layer.x}
          y={layer.y}
          width={layer.bitmap.width}
          height={layer.bitmap.height}
          sampling={sampling}
          opacity={index ? out : back}
        />
      ))}
    </>
  )
}

const surfaceFinishes = new WeakMap<Bitmap, NonNullable<ReturnType<typeof paintSurfaceFinish>>>()
function finishFor(map: TileMap, frame: MapFrame, ground: Bitmap) {
  if (!map.surfaceFinish) return
  let finish = surfaceFinishes.get(ground)
  if (!finish) {
    finish = paintSurfaceFinish(map, frame, groundFor(map, frame), ground)
    if (finish) surfaceFinishes.set(ground, finish)
  }
  return finish
}

/** Rocks sit still; buoys bob between two frames, out of step with each other. */
function SeaPropNode({
  prop,
  tick,
  detailed,
}: {
  prop: SeaProp
  tick: SharedValue<number>
  detailed: boolean
}) {
  const frames =
    prop.kind === "buoy" ? [buoy(0, detailed), buoy(1, detailed)] : [seaRock(prop.seed, detailed)]
  const phase = Math.floor(prop.seed * 8)
  const up = useDerivedValue(() => (Math.floor((tick.value + phase) / 6) % 2 === 1 ? 1 : 0))
  const down = useDerivedValue(() => 1 - up.value)
  return (
    <>
      {frames.map((sprite, index) => (
        <Image
          key={index}
          image={bitmapImage(
            detailed && prop.kind === "buoy"
              ? detailedSpriteBitmap(sprite.bitmap, "buoy")
              : sprite.bitmap,
          )}
          x={prop.x - sprite.anchorX}
          y={prop.y - sprite.anchorY}
          width={sprite.bitmap.width}
          height={sprite.bitmap.height}
          sampling={sampling}
          opacity={frames.length === 1 ? 1 : index ? up : down}
        />
      ))}
    </>
  )
}

// A pixel-stepped ellipse, flattened 3:1 to sit on the iso ground plane.
const shadowPaths = new Map<number, string>()
function shadowPath(width: number) {
  let d = shadowPaths.get(width)
  if (!d) {
    const rx = width / 2
    const ry = Math.max(1.5, width / 6)
    d = ""
    for (let y = 0; y < Math.ceil(ry * 2); y++) {
      const dy = (y + 0.5 - ry) / ry
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy)))
      if (half > 0) d += `M${-half} ${y - Math.floor(ry)}h${half * 2}v1h${-half * 2}z`
    }
    shadowPaths.set(width, d)
  }
  return d
}

function diamondPath(frame: MapFrame, col: number, row: number, lift: number, inset = 0.12) {
  const a = isoToScreen(frame, col + inset, row + inset, lift)
  const b = isoToScreen(frame, col + 1 - inset, row + inset, lift)
  const c = isoToScreen(frame, col + 1 - inset, row + 1 - inset, lift)
  const d = isoToScreen(frame, col + inset, row + 1 - inset, lift)
  return `M${a.x} ${a.y}L${b.x} ${b.y}L${c.x} ${c.y}L${d.x} ${d.y}Z`
}

// Bolder 9×5 pixel caret with crisp 2px-equivalent warm dark outline for unmistakable selection.
const pointerFill = "M-3 0h7v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z"
const pointerOutline =
  "M-4 -1h9v1h-9zM-4 0h1v1h-1zM4 0h1v1h-1zM-3 1h1v1h-1zM3 1h1v1h-1zM-2 2h1v1h-1zM2 2h1v1h-1zM-1 3h1v1h-1zM1 3h1v1h-1zM0 4h1v1h-1z"

function AvatarFrames({
  drawable,
  avatar,
  tick,
}: {
  drawable: Drawable
  avatar: Avatar
  tick: SharedValue<number>
}) {
  // Breathe for a beat every two seconds; blink now and then. Discrete frames, never tweened.
  const frame = useDerivedValue(() => {
    const t = tick.value + avatar.phase
    if (t % 23 === 0 || t % 41 === 0) return 1
    return Math.floor(t / 8) % 2 === 1 ? 2 : 0
  })
  const idle = useDerivedValue(() => (frame.value === 0 ? 1 : 0))
  const blink = useDerivedValue(() => (frame.value === 1 ? 1 : 0))
  const breathe = useDerivedValue(() => (frame.value === 2 ? 1 : 0))
  const props = {
    x: drawable.x,
    y: drawable.y,
    width: drawable.width,
    height: drawable.height,
    sampling,
  }
  return (
    <>
      <Image image={artImage(avatar.frames.idle)} opacity={idle} {...props} />
      <Image image={artImage(avatar.frames.blink)} opacity={blink} {...props} />
      <Image image={artImage(avatar.frames.breathe)} opacity={breathe} {...props} />
    </>
  )
}

function AvatarGreeting({
  drawable,
  avatar,
  startedAt,
}: {
  drawable: Drawable
  avatar: Avatar
  startedAt: number
}) {
  const reduced = useReducedMotion()
  const progress = useSharedValue(1)
  useEffect(() => {
    if (reduced) {
      progress.value = 1
      return
    }
    const initial = greetingProgress(startedAt)
    progress.value = initial
    progress.value = withTiming(1, {
      duration: greetingHopMs * (1 - initial),
      easing: Easing.linear,
    })
    return () => cancelAnimation(progress)
  }, [progress, reduced, startedAt])
  const hop = useDerivedValue(() => [{ translateY: -Math.round(greetingLift(progress.value, 6)) }])
  const balloonWidth = islandHelloArt.pixels[0]!.length
  const balloonHeight = islandHelloArt.pixels.length
  return (
    <Group transform={hop}>
      <Image
        image={artImage(avatar.frames.wave ?? avatar.frames.idle)}
        x={drawable.x}
        y={drawable.y}
        width={drawable.width}
        height={drawable.height}
        sampling={sampling}
      />
      <Image
        image={artImage(islandHelloArt)}
        x={Math.round(drawable.baseX - balloonWidth / 2)}
        y={Math.round(drawable.y - balloonHeight - 2)}
        width={balloonWidth}
        height={balloonHeight}
        sampling={sampling}
      />
    </Group>
  )
}

type SpriteNodeProps = {
  drawable: Drawable
  image: SkImage | null
  tick: SharedValue<number>
  animateFoliage: boolean
  colorMatrix?: number[]
}

function SpriteNode({ drawable, image, tick, animateFoliage, colorMatrix }: SpriteNodeProps) {
  const { x, y, width, height, foliage } = drawable
  return animateFoliage && foliage ? (
    <FoliageSprite drawable={drawable} kind={foliage} image={image} tick={tick} />
  ) : (
    <Image image={image} x={x} y={y} width={width} height={height} sampling={sampling}>
      {colorMatrix && <ColorMatrix matrix={colorMatrix} />}
    </Image>
  )
}

function PulsingAssetSprite({
  drawable,
  baseAsset,
  altAsset,
  fallbackBase,
  fallbackAlt,
  tick,
}: {
  drawable: Drawable
  baseAsset: number
  altAsset: number
  fallbackBase: SkImage | null
  fallbackAlt: SkImage | null
  tick: SharedValue<number>
}) {
  const baseImage = useImage(baseAsset)
  const altImage = useImage(altAsset)
  const pulse = useDerivedValue(() => (Math.floor(tick.value / 7) % 3 === 0 ? 1 : 0))
  const rest = useDerivedValue(() => 1 - pulse.value)
  const props = {
    x: drawable.x,
    y: drawable.y,
    width: drawable.width,
    height: drawable.height,
    sampling,
  }
  return (
    <>
      <Image image={baseImage ?? fallbackBase} opacity={rest} {...props} />
      <Image image={altImage ?? fallbackAlt} opacity={pulse} {...props} />
    </>
  )
}

function PulsingBitmapSprite({
  drawable,
  altBitmap,
  tick,
}: {
  drawable: Drawable
  altBitmap: Bitmap
  tick: SharedValue<number>
}) {
  const pulse = useDerivedValue(() => (Math.floor(tick.value / 7) % 3 === 0 ? 1 : 0))
  const rest = useDerivedValue(() => 1 - pulse.value)
  const props = {
    x: drawable.x,
    y: drawable.y,
    width: drawable.width,
    height: drawable.height,
    sampling,
  }
  return (
    <>
      <Image
        image={drawable.source.type === "bitmap" ? bitmapImage(drawable.source.bitmap) : null}
        opacity={rest}
        {...props}
      />
      <Image image={bitmapImage(altBitmap)} opacity={pulse} {...props} />
    </>
  )
}

function AssetSprite({ asset, image: fallback, ...props }: SpriteNodeProps & { asset: number }) {
  const image = useImage(asset)
  return (
    <SpriteNode
      {...props}
      image={image ?? fallback}
      colorMatrix={image ? props.drawable.artColorMatrix : undefined}
    />
  )
}

type MatureTrees = Record<TreeFamilyId, SkImage | null>

const DrawableNode = memo(function DrawableNode({
  drawable,
  tick,
  animateFoliage = false,
  matureTrees,
  selected = false,
  greetingStart,
}: {
  drawable: Drawable
  tick: SharedValue<number>
  animateFoliage?: boolean
  matureTrees?: MatureTrees
  selected?: boolean
  greetingStart?: number
}) {
  const { source, treeArt } = drawable
  const artAsset =
    treeArt && treeArt.stage !== "mature"
      ? treeFamilyAsset(treeArt.id, treeArt.stage)
      : drawable.artAsset
  const matureTreeImage = treeArt?.stage === "mature" ? matureTrees?.[treeArt.id] : undefined
  const image =
    matureTreeImage ??
    (source.type === "bitmap"
      ? bitmapImage(source.bitmap)
      : source.type === "art"
        ? artImage(source.art)
        : null)
  const sprite = { drawable, image, tick, animateFoliage }
  return (
    <Group opacity={drawable.opacity ?? 1}>
      {drawable.contactShadow && (
        <Group transform={[{ translateX: drawable.x }, { translateY: drawable.y }]}>
          <Path path={drawable.contactShadow} color="rgba(34, 46, 24, 0.44)" antiAlias={false} />
        </Group>
      )}
      {selected && source.type === "avatar" && (
        <Group transform={[{ translateX: drawable.baseX }, { translateY: drawable.baseY }]}>
          <Path
            path={shadowPath((drawable.shadow ?? 14) + 6)}
            color="rgba(59, 42, 46, 0.55)"
            antiAlias={false}
          />
          <Path
            path={shadowPath((drawable.shadow ?? 14) + 4)}
            color="rgba(255, 249, 237, 0.85)"
            antiAlias={false}
          />
        </Group>
      )}
      {!!drawable.shadow && (
        <Group transform={[{ translateX: drawable.baseX }, { translateY: drawable.baseY }]}>
          <Path
            path={shadowPath(drawable.shadow)}
            color="rgba(28, 48, 30, 0.32)"
            antiAlias={false}
          />
        </Group>
      )}
      {source.type === "avatar" ? (
        greetingStart === undefined ? (
          <AvatarFrames drawable={drawable} avatar={source.avatar} tick={tick} />
        ) : (
          <AvatarGreeting
            key={greetingStart}
            drawable={drawable}
            avatar={source.avatar}
            startedAt={greetingStart}
          />
        )
      ) : artAsset !== undefined && drawable.altArtAsset !== undefined ? (
        <PulsingAssetSprite
          drawable={drawable}
          baseAsset={artAsset}
          altAsset={drawable.altArtAsset}
          fallbackBase={image}
          fallbackAlt={drawable.altBitmap ? bitmapImage(drawable.altBitmap) : image}
          tick={tick}
        />
      ) : drawable.altBitmap ? (
        <PulsingBitmapSprite drawable={drawable} altBitmap={drawable.altBitmap} tick={tick} />
      ) : artAsset !== undefined ? (
        <AssetSprite asset={artAsset} {...sprite} />
      ) : (
        <SpriteNode {...sprite} />
      )}
    </Group>
  )
})

function Glint({
  x,
  y,
  phase,
  tick,
  color = "#e9f6ec",
}: {
  x: number
  y: number
  phase: number
  tick: SharedValue<number>
  color?: string
}) {
  const opacity = useDerivedValue(() => (Math.floor((tick.value + phase) / 3) % 4 === 0 ? 0.95 : 0))
  return <Rect x={x} y={y} width={3} height={1} color={color} opacity={opacity} />
}

const alertBadgeWidth = fixtureAlertBadgeArt.pixels[0]!.length
const alertBadgeHeight = fixtureAlertBadgeArt.pixels.length

function AlertBadge({ x, top, tick }: { x: number; top: number; tick: SharedValue<number> }) {
  const badgeImage = useImage(fixtureAlertBadgeAsset)
  const transform = useDerivedValue(() => [
    { translateX: Math.round(x - alertBadgeWidth / 2) },
    // Anchor snug above the roof/crate with a calm 2px stepped vertical bob (~625ms cycle).
    { translateY: Math.round(top - alertBadgeHeight + 2 + (Math.floor(tick.value / 5) % 2) * 2) },
  ])
  return (
    <Group transform={transform}>
      <Image
        image={badgeImage ?? artImage(fixtureAlertBadgeArt)}
        x={0}
        y={0}
        width={alertBadgeWidth}
        height={alertBadgeHeight}
        sampling={sampling}
      />
    </Group>
  )
}

function Marker({ x, top, tick }: { x: number; top: number; tick: SharedValue<number> }) {
  const transform = useDerivedValue(() => [
    { translateX: x },
    { translateY: top - 6 + (Math.floor(tick.value / 4) % 2) },
  ])
  return (
    <Group transform={transform}>
      <Path path={pointerOutline} color="#3b2a2e" antiAlias={false} />
      <Path path={pointerFill} color="#fff9ed" antiAlias={false} />
    </Group>
  )
}

/** Points at the frame on screen, so a selected sprout is not marked at its mature height. */
function SelectionMarker({
  drawable,
  tick,
  growing,
}: {
  drawable: Drawable
  tick: SharedValue<number>
  growing: boolean
}) {
  const watch = growing && drawable.growth ? drawable.buildDeadline : undefined
  // Steps with the same whole-second countdown as the plant itself; idle otherwise.
  const seconds = useRewardCountdown(watch, watch !== undefined)
  const shown = seconds > 0 ? activeDrawable(drawable, performance.now()) : drawable
  return <Marker x={shown.baseX} top={shown.top} tick={tick} />
}

function Guide({
  path,
  tick,
  strong,
}: {
  path: string
  tick: SharedValue<number>
  strong?: boolean
}) {
  const opacity = useDerivedValue(() =>
    strong ? 0.7 : Math.floor(tick.value / 5) % 2 === 0 ? 0.42 : 0.26,
  )
  return <Path path={path} color="#fff4cf" opacity={opacity} antiAlias={false} />
}

export interface CanvasVoyage {
  key: string
  path: VoyagePath
  avatar: Avatar
  destination: { x: number; y: number }
  arrivalZoom: number
}

type SceneProps =
  | {
      islands: IslandLayer[]
      map?: never
      frame?: never
      drawables?: never
      zones?: never
      palette?: never
    }
  | {
      islands?: never
      map: TileMap
      frame: MapFrame
      drawables: Drawable[]
      /** Expansion zones on the organic island, with their unlock state. */
      zones?: IslandLayer["zones"]
      /** Index into islandPalettes for this island's seasonal colours. */
      palette?: number
    }

export interface FixtureTrigger {
  id: FixtureKind
  label: string
  hint?: string
  onPress: () => void
}

export interface FixturePopup {
  fixtureId: FixtureKind
  testID: string
  dismissLabel: string
  actions: readonly WorldPopupAction[]
  onDismiss: () => void
}

export type IsoWorldCanvasProps = SceneProps & {
  width: number
  height: number
  /** Points per art pixel; always an integer number of device pixels. */
  zoom: number
  focus: { u: number; v: number }
  focusIslandKey?: string
  /** Temporarily frames a tapped landmark in the open sky above an active bottom sheet. */
  sheetTarget?: { u: number; v: number; topRatio?: number }
  resetCamera?: number
  selectedKey?: string
  editAvatarAction?: {
    memberId: string
    onToggle: () => void
    onPress: () => void
    extraActions?: readonly WorldPopupAction[]
  }
  tourGuide?: TourGuide
  fixtureTriggers?: readonly FixtureTrigger[]
  fixturePopup?: FixturePopup
  vacantPicnicSeat?: LawnCell
  walkAction?: { onPress: () => void; onDismiss: () => void }
  guideTiles?: { col: number; row: number }[]
  /** Opt-in detailed open-water artwork, boats and buoys. */
  detailedSea?: boolean
  previewTile?: { col: number; row: number }
  interactive?: boolean
  accessibilityLabel?: string
  showConstruction?: boolean
  memberArrival?: IslandArrival
  voyage?: CanvasVoyage
  onArrival?: () => void
  /** Clears a newly unlocked zone's scrub and mist in a stepped wave. */
  reveal?: ZoneReveal
  onRevealEnd?: () => void
  /** Glide (rather than cut) to a new focus, e.g. when docking after a passage. */
  glide?: boolean
  onTap?: (result: { islandKey?: string; hit?: HitTarget; x: number; y: number }) => void
  onPinch?: (direction: 1 | -1) => void
}

function IslandSign({
  sign,
  tick,
  visible,
  zoom,
  ratio,
}: {
  sign: Drawable
  tick: SharedValue<number>
  visible: SharedValue<number>
  zoom: SharedValue<number>
  ratio: number
}) {
  const fixedZoom = signScale(ratio)
  const transform = useDerivedValue(() => [
    { translateX: sign.baseX },
    { translateY: sign.baseY },
    { scale: fixedZoom / zoom.value },
  ])
  const local = useMemo(
    () => ({
      ...sign,
      x: sign.x - sign.baseX,
      y: sign.y - sign.baseY,
      baseX: 0,
      baseY: 0,
      top: sign.top - sign.baseY,
    }),
    [sign],
  )
  return (
    <Group opacity={visible} transform={transform}>
      <DrawableNode drawable={local} tick={tick} />
    </Group>
  )
}

type Viewport = SharedValue<BuildViewport>

function BuildingReward({
  drawable,
  tick,
  viewport,
  offset,
  ...node
}: {
  drawable: Drawable
  tick: SharedValue<number>
  viewport: Viewport
  offset: IslandLayer["offset"]
  animateFoliage: boolean
  matureTrees: MatureTrees
}) {
  const [visible, setVisible] = useState(false)
  const x = drawable.baseX - 6
  const y = Math.min(drawable.top, drawable.baseY - 24)
  const reward = {
    x: drawable.x + offset.x,
    y: drawable.y + offset.y,
    width: drawable.width,
    height: drawable.height,
  }
  const watch = { x: x + offset.x, y: y + offset.y, width: watchWidth, height: watchHeight }
  useAnimatedReaction(
    () => isConstructionVisible(viewport.value, reward, watch),
    (next, previous) => {
      if (next !== previous) runOnJS(setVisible)(next)
    },
  )
  const seconds = useRewardCountdown(drawable.buildDeadline, visible)
  // A first planting grows with the same countdown: no extra timer, and none once it is ready.
  const shown = seconds > 0 ? activeDrawable(drawable, performance.now()) : drawable
  return (
    <>
      <DrawableNode
        drawable={seconds > 0 ? { ...shown, opacity: 0.42 } : shown}
        tick={tick}
        {...node}
      />
      {seconds > 0 && !drawable.owner && (
        <Image
          image={artImage(pocketWatchArt(seconds))}
          x={x}
          y={y}
          width={watchWidth}
          height={watchHeight}
          sampling={sampling}
        />
      )}
    </>
  )
}

const IslandNodes = memo(function IslandNodes({
  island,
  tick,
  selectedKey,
  hideSelectionCaret = false,
  guideTiles,
  previewTile,
  signs,
  signZoom,
  ratio,
  focused,
  constructionViewport,
  memberArrival,
  animateFoliage,
  matureTrees,
  reveal,
  revealProgress,
}: {
  reveal?: ZoneReveal
  revealProgress: SharedValue<number>
  island: IslandLayer
  tick: SharedValue<number>
  selectedKey?: string
  hideSelectionCaret?: boolean
  guideTiles?: { col: number; row: number }[]
  previewTile?: { col: number; row: number }
  signs: SharedValue<number>
  signZoom: SharedValue<number>
  ratio: number
  focused: boolean
  constructionViewport?: Viewport
  memberArrival?: IslandArrival
  animateFoliage: boolean
  matureTrees: MatureTrees
}) {
  const { map, frame, drawables, offset } = island
  // The island you're on shows its sign with the "you are here" pennant.
  const sign = focused ? (island.signHere ?? island.sign) : island.sign
  const ground = groundFor(map, frame, island.palette)
  const finish = finishFor(map, frame, ground)
  const glints = useMemo(() => waterGlints(map, frame), [map, frame])
  const liftOf = (col: number, row: number) => Math.max(0, tileAt(map, col, row)?.lift ?? 0)
  const guidePath = useMemo(
    () =>
      (guideTiles ?? [])
        .map(({ col, row }) => diamondPath(frame, col, row, liftOf(col, row), 0.18))
        .join(""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [guideTiles, frame, map],
  )
  const previewPath = previewTile
    ? diamondPath(
        frame,
        previewTile.col,
        previewTile.row,
        liftOf(previewTile.col, previewTile.row),
        0.06,
      )
    : ""
  const selected = focused ? drawables.find((d) => d.key === selectedKey) : undefined
  // A locked zone's thicket, and a revealing zone's grounded props, are drawn by ZoneUnderlay
  // beneath that zone's mist.
  const revealing = focused ? reveal?.zoneId : undefined
  const sprites = useMemo(
    () =>
      map.layout && island.zones
        ? drawables.filter((d) => !d.zoneOvergrowth && !(revealing && d.zoneProp === revealing))
        : drawables,
    [map.layout, island.zones, drawables, revealing],
  )
  return (
    <Group transform={[{ translateX: offset.x }, { translateY: offset.y }]}>
      <Image
        image={bitmapImage(ground)}
        x={0}
        y={0}
        width={frame.width}
        height={frame.height}
        sampling={sampling}
      />
      {finish && (
        <Image
          image={bitmapImage(finish.bitmap)}
          x={finish.x}
          y={finish.y}
          width={finish.width}
          height={finish.height}
          sampling={sampling}
        />
      )}
      {map.layout && <Foam map={map} frame={frame} tick={tick} />}
      {map.layout && island.zones && (
        <ZoneUnderlay
          frame={frame}
          ground={baseGround(map, frame)}
          zones={island.zones}
          drawables={drawables}
          tick={tick}
          reveal={focused ? reveal : undefined}
          revealProgress={revealProgress}
          palette={island.palette}
        />
      )}
      {glints.map(({ x, y, phase }) => (
        <Glint
          key={`${x}-${y}`}
          x={x}
          y={y}
          phase={phase}
          tick={tick}
          color={map.surfaceFinish === "fine-grain" ? pondGlintColor : undefined}
        />
      ))}
      {!!guidePath && <Guide path={guidePath} tick={tick} />}
      {!!previewPath && <Guide path={previewPath} tick={tick} strong />}
      {sprites.map((drawable) =>
        constructionViewport &&
        drawable.buildDeadline !== undefined &&
        drawable.buildDeadline > performance.now() ? (
          <BuildingReward
            key={drawable.key}
            drawable={drawable}
            tick={tick}
            viewport={constructionViewport}
            offset={offset}
            animateFoliage={animateFoliage && focused}
            matureTrees={matureTrees}
          />
        ) : (
          <DrawableNode
            key={drawable.key}
            drawable={drawable}
            tick={tick}
            animateFoliage={animateFoliage && focused}
            matureTrees={matureTrees}
            selected={focused && drawable.key === selectedKey}
            greetingStart={
              focused && memberArrival && drawable.key === `avatar-${memberArrival.id}`
                ? memberArrival.startedAt
                : undefined
            }
          />
        ),
      )}
      {focused &&
        drawables.map((drawable) =>
          drawable.alertBadge && drawable.key !== selectedKey ? (
            <AlertBadge
              key={`alert-${drawable.key}`}
              x={drawable.baseX}
              top={drawable.top}
              tick={tick}
            />
          ) : null,
        )}
      {map.layout && island.zones && (
        <ZoneMarkers
          frame={frame}
          zones={island.zones}
          drawables={drawables}
          tick={tick}
          zoom={signZoom}
          signScale={signScale(ratio)}
          reveal={focused ? reveal : undefined}
          revealProgress={revealProgress}
        />
      )}
      {selected && !hideSelectionCaret && (
        <SelectionMarker drawable={selected} tick={tick} growing={!!constructionViewport} />
      )}
      {sign && <IslandSign sign={sign} tick={tick} visible={signs} zoom={signZoom} ratio={ratio} />}
    </Group>
  )
})

function clampAxis(value: number, viewport: number, min: number, max: number, zoom: number) {
  "worklet"
  const extent = (max - min) * zoom
  return viewport >= extent
    ? (viewport - extent) / 2 - min * zoom
    : Math.min(-min * zoom, Math.max(viewport - max * zoom, value))
}

export function IsoWorldCanvas({
  width,
  height,
  map,
  frame,
  drawables,
  islands: suppliedIslands,
  zones,
  palette,
  zoom,
  focus,
  focusIslandKey,
  sheetTarget,
  resetCamera = 0,
  selectedKey,
  editAvatarAction,
  tourGuide,
  fixtureTriggers,
  fixturePopup,
  vacantPicnicSeat,
  walkAction,
  guideTiles,
  detailedSea = false,
  previewTile,
  interactive = true,
  accessibilityLabel,
  showConstruction,
  memberArrival,
  onTap,
  onPinch,
  voyage,
  onArrival,
  reveal,
  onRevealEnd,
  glide = false,
}: IsoWorldCanvasProps) {
  const islands = useMemo(
    () =>
      suppliedIslands ?? [
        {
          key: "single",
          map: map!,
          frame: frame!,
          drawables: drawables!,
          offset: { x: 0, y: 0 },
          zones,
          palette,
        },
      ],
    [suppliedIslands, map, frame, drawables, zones, palette],
  )
  const ordered = useMemo(() => [...islands].sort((a, b) => a.offset.y - b.offset.y), [islands])
  // Share each mature texture per canvas, not a separate image for every copy in the forest.
  const hasTreeArt = islands.some((island) => island.map.art === "detailed")
  const matureOak = useImage(hasTreeArt ? matureTreeAssets["oak-tree"] : null)
  const maturePine = useImage(hasTreeArt ? matureTreeAssets["pine-tree"] : null)
  const hasMatureCherry = islands.some((island) =>
    island.drawables.some((d) => d.treeArt?.id === "cherry-tree" && d.treeArt.stage === "mature"),
  )
  const matureCherry = useImage(hasMatureCherry ? matureTreeAssets["cherry-tree"] : null)
  const matureTrees = useMemo(
    () => ({ "oak-tree": matureOak, "pine-tree": maturePine, "cherry-tree": matureCherry }),
    [matureOak, maturePine, matureCherry],
  )
  const focused = islands.find((island) => island.key === focusIslandKey) ?? islands[0]!
  const organic = islands.some((island) => !!island.map.layout)
  const bounds = useMemo(
    () => archipelagoBounds(islands, islands.length > 1 ? 88 : organic ? 72 : 0),
    [islands, organic],
  )
  const ratio = PixelRatio.get()
  // Close enough while sailing that the boat reads (about 25 pt long), yet wide enough to
  // see both shores of a channel. The organic island can zoom out to see all of itself.
  const stops = zoomStops(ratio, islands.length > 1 || organic)
  const sailing = stops.find((stop) => stop >= 2 / 3 - 0.001) ?? stops[0]!
  const props = useMemo(() => (islands.length > 1 ? seaProps(islands) : []), [islands])
  const cameraX = useSharedValue(0)
  const cameraY = useSharedValue(0)
  const startX = useSharedValue(0)
  const startY = useSharedValue(0)
  const tick = useSharedValue(0)
  const progress = useSharedValue(0)
  const departure = useSharedValue({ x: 0, y: 0, zoom })
  const reduceMotion = useReducedMotion()
  const lastZoom = useRef(zoom)
  const preSheetCamera = useRef<{ x: number; y: number } | null>(null)
  const destination = islandPoint(focused, focus.u, focus.v)
  const guideAnchor =
    interactive && !voyage && tourGuide
      ? tourWorldAnchor(focused, tourGuide.kind, previewTile)
      : undefined
  const focusX = guideAnchor?.x ?? destination.x
  const focusY = guideAnchor?.y ?? destination.y
  const guided = !!guideAnchor
  const minX = bounds.x
  const minY = bounds.y
  const maxX = bounds.x + bounds.width
  const maxY = bounds.y + bounds.height

  const revealProgress = useSharedValue(1)
  const framed = useRef(false)
  useEffect(() => {
    if (!reveal) return
    if (reduceMotion) {
      revealProgress.value = 1
      onRevealEnd?.()
      return
    }
    revealProgress.value = 0
    revealProgress.value = withTiming(1, { duration: 2800, easing: Easing.linear }, (finished) => {
      if (finished && onRevealEnd) runOnJS(onRevealEnd)()
    })
    return () => cancelAnimation(revealProgress)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal?.key])

  useEffect(() => {
    if (voyage) return
    preSheetCamera.current = null
    const destX = clampAxis(width / 2 - focusX * zoom, width, minX, maxX, zoom)
    const destY = clampAxis(
      height * (guided ? 0.39 : 0.5) - focusY * zoom,
      height,
      minY,
      maxY,
      zoom,
    )
    // The first frame is placed directly; later focus changes may glide.
    const firstFrame = !framed.current
    framed.current = true
    if (glide && !reduceMotion && !firstFrame) {
      cameraX.value = withTiming(destX, { duration: 700, easing: Easing.inOut(Easing.cubic) })
      cameraY.value = withTiming(destY, { duration: 700, easing: Easing.inOut(Easing.cubic) })
    } else {
      cameraX.value = destX
      cameraY.value = destY
    }
    lastZoom.current = zoom
    // Zoom is handled separately so manual zoom preserves the viewport's centre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetCamera, width, height, focusX, focusY, guided])

  const sheetTargetU = sheetTarget?.u
  const sheetTargetV = sheetTarget?.v
  const sheetTopRatio = sheetTarget?.topRatio ?? 0.31
  useEffect(() => {
    if (voyage) return
    if (sheetTargetU !== undefined && sheetTargetV !== undefined) {
      if (!preSheetCamera.current) {
        preSheetCamera.current = { x: cameraX.value, y: cameraY.value }
      }
      const target = islandPoint(focused, sheetTargetU, sheetTargetV)
      const destX = clampAxis(width / 2 - target.x * zoom, width, minX, maxX, zoom)
      const destY = clampAxis(height * sheetTopRatio - target.y * zoom, height, minY, maxY, zoom)
      if (reduceMotion) {
        cameraX.value = destX
        cameraY.value = destY
      } else {
        cameraX.value = withTiming(destX, { duration: 240, easing: Easing.out(Easing.cubic) })
        cameraY.value = withTiming(destY, { duration: 240, easing: Easing.out(Easing.cubic) })
      }
    } else if (preSheetCamera.current) {
      const saved = preSheetCamera.current
      preSheetCamera.current = null
      const destX = clampAxis(saved.x, width, minX, maxX, zoom)
      const destY = clampAxis(saved.y, height, minY, maxY, zoom)
      if (reduceMotion) {
        cameraX.value = destX
        cameraY.value = destY
      } else {
        cameraX.value = withTiming(destX, { duration: 220, easing: Easing.out(Easing.cubic) })
        cameraY.value = withTiming(destY, { duration: 220, easing: Easing.out(Easing.cubic) })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetTargetU, sheetTargetV, sheetTopRatio])

  useEffect(() => {
    const previous = lastZoom.current
    if (previous === zoom || voyage) return
    const cx = (width / 2 - cameraX.value) / previous
    const cy = (height / 2 - cameraY.value) / previous
    cameraX.value = clampAxis(width / 2 - cx * zoom, width, minX, maxX, zoom)
    cameraY.value = clampAxis(height / 2 - cy * zoom, height, minY, maxY, zoom)
    lastZoom.current = zoom
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom])

  useEffect(() => {
    if (!voyage) return
    departure.value = {
      x: (width / 2 - cameraX.value) / zoom,
      y: (height / 2 - cameraY.value) / zoom,
      zoom,
    }
    progress.value = 0
    progress.value = withTiming(1, { duration: 3000, easing: Easing.linear }, (finished) => {
      if (finished && onArrival) runOnJS(onArrival)()
    })
    return () => cancelAnimation(progress)
    // Keep a running voyage independent of viewport renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voyage?.key])

  useEffect(() => {
    if (reduceMotion) return
    const id = setInterval(() => {
      tick.value = tick.value + 1
    }, 125)
    return () => clearInterval(id)
  }, [reduceMotion, tick])

  const boatProgress = useDerivedValue(() =>
    Math.max(0, Math.min(1, (progress.value - 0.14) / 0.72)),
  )
  const camera = useDerivedValue(() => {
    if (!voyage) return { x: cameraX.value, y: cameraY.value, zoom }
    const t = progress.value
    const boat = voyagePoint(voyage.path, boatProgress.value)
    // Step zoom through integer device-pixel scales even while the camera follows the boat.
    const out = Math.min(1, t / 0.14)
    const into = Math.max(0, (t - 0.86) / 0.14)
    const easeOut = 1 - Math.pow(1 - out, 3)
    const easeIn = 1 - Math.pow(1 - into, 3)
    const wide = sailing
    const raw =
      t < 0.14
        ? departure.value.zoom + (wide - departure.value.zoom) * easeOut
        : wide + (voyage.arrivalZoom - wide) * easeIn
    // Whole device pixels per art pixel where the screen can; low-density screens go below one.
    const scale = raw * ratio >= 1 ? Math.round(raw * ratio) / ratio : raw
    const x =
      t < 0.14
        ? departure.value.x + (boat.x - departure.value.x) * easeOut
        : boat.x + (voyage.destination.x - boat.x) * easeIn
    const y =
      t < 0.14
        ? departure.value.y + (boat.y - departure.value.y) * easeOut
        : boat.y + (voyage.destination.y - boat.y) * easeIn
    return {
      x: clampAxis(width / 2 - x * scale, width, minX, maxX, scale),
      y: clampAxis(height / 2 - y * scale, height, minY, maxY, scale),
      zoom: scale,
    }
  })
  const transform = useDerivedValue(() => [
    { translateX: Math.round(camera.value.x * ratio) / ratio },
    { translateY: Math.round(camera.value.y * ratio) / ratio },
    { scale: camera.value.zoom },
  ])
  const signZoom = useDerivedValue(() => camera.value.zoom)
  const viewport = useDerivedValue(() => {
    const { x, y, zoom: scale } = camera.value
    return {
      left: -x / scale,
      top: -y / scale,
      right: (width - x) / scale,
      bottom: (height - y) / scale,
    }
  })
  const signs = useDerivedValue<number>(() => (camera.value.zoom <= 1 ? 1 : 0))
  const enabled = interactive && !voyage && !guided
  const avatarForEdit =
    enabled && editAvatarAction
      ? focused.drawables.find((drawable) => drawable.key === `avatar-${editAvatarAction.memberId}`)
      : undefined
  const popupFixture =
    enabled && fixturePopup
      ? focused.drawables.find((drawable) => drawable.key === fixtureKey(fixturePopup.fixtureId))
      : undefined
  const jettyDrawable = focused.drawables.find((drawable) => drawable.key === "jetty")
  const walkAnchor =
    enabled && walkAction && previewTile
      ? islandPoint(focused, previewTile.col + 0.5, previewTile.row + 0.5)
      : undefined
  const popupObstacles = useMemo(() => {
    const rects: Array<{ key: string; kind: "avatar" | "fixture" | "item"; rect: PopupRect }> = []
    for (const d of focused.drawables) {
      const kind =
        d.hit?.type === "avatar"
          ? "avatar"
          : d.hit?.type === "fixture" || d.key === "jetty"
            ? "fixture"
            : d.hit?.type === "item" || d.treeArt
              ? "item"
              : undefined
      if (!kind) continue
      rects.push({
        key: d.key,
        kind,
        rect: {
          left: focused.offset.x + d.x,
          top: focused.offset.y + d.top,
          right: focused.offset.x + d.x + d.width,
          bottom: focused.offset.y + Math.max(d.baseY, d.y + d.height),
          weight: kind === "item" ? 1 : 10,
        },
      })
    }
    return rects
  }, [focused])
  const avoidRectsFor = (excludeKey?: string, includeBulletin = true, includeItems = true) =>
    popupObstacles
      .filter(
        (item) =>
          item.key !== excludeKey &&
          (includeBulletin || item.key !== fixtureKey("bulletin")) &&
          (includeItems || item.kind !== "item"),
      )
      .map((item) => item.rect)
  const popupOpenOnSelected =
    (!!fixturePopup && selectedKey === fixtureKey(fixturePopup.fixtureId)) ||
    (!!avatarForEdit && selectedKey === avatarForEdit.key) ||
    !!sheetTarget
  const pan = Gesture.Pan()
    .minDistance(8)
    .enabled(enabled)
    .onStart(() => {
      startX.value = cameraX.value
      startY.value = cameraY.value
    })
    .onUpdate((e) => {
      cameraX.value = clampAxis(startX.value + e.translationX, width, minX, maxX, zoom)
      cameraY.value = clampAxis(startY.value + e.translationY, height, minY, maxY, zoom)
    })
  const handleTap = (x: number, y: number) => {
    const result = hitTestIslands(islands, { x, y }, 44 / zoom, zoom <= 1, signScale(ratio) / zoom)
    if (!result.hit && result.islandKey === focused.key && focused.map.layout && focused.zones) {
      // A tap anywhere in a locked or ready zone's mist opens its trail.
      const zone = focused.zones.find(
        ({ zoneId, status }) =>
          status !== "unlocked" &&
          overlayHit(
            zoneOverlay(focused.frame, zoneId, baseGround(focused.map, focused.frame)),
            result.x,
            result.y,
          ),
      )
      if (zone) {
        onTap?.({ ...result, hit: { type: "zone", id: zone.zoneId } })
        return
      }
    }
    if (vacantPicnicSeat && result.islandKey === focused.key && result.hit) {
      const cell = lawnCellAt(focused.frame, result)
      // On the vacated seat, a friend's visible sprite still wins over the blanket.
      if (cell && cell.col === vacantPicnicSeat.col && cell.row === vacantPicnicSeat.row) {
        onTap?.({ ...result, hit: hitTest(focused.drawables, result.x, result.y) })
        return
      }
    }
    onTap?.(result)
  }
  const tap = Gesture.Tap()
    .withTestId("iso-world-tap")
    .maxDistance(8)
    .enabled(enabled)
    .onEnd((e, success) => {
      if (success)
        runOnJS(handleTap)(
          (e.x - Math.round(cameraX.value * ratio) / ratio) / zoom,
          (e.y - Math.round(cameraY.value * ratio) / ratio) / zoom,
        )
    })
  const pinch = Gesture.Pinch()
    .enabled(enabled && !!onPinch)
    .onEnd((e) => {
      if (!onPinch) return
      if (e.scale > 1.2) runOnJS(onPinch)(1)
      else if (e.scale < 0.83) runOnJS(onPinch)(-1)
    })
  const canvasHostRef = useRef<View>(null)
  useEffect(() => {
    if (Platform.OS !== "web") return undefined
    const node = canvasHostRef.current as unknown as HTMLElement | null
    if (!node?.addEventListener) return undefined
    // Gesture.Tap resolves on pointerup before touch browsers fire trailing compatibility
    // mouse/click events. Cancelling touchend on the canvas stops ghost clicks from hitting
    // newly mounted sheets or popups.
    const preventGhostClick = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    node.addEventListener("touchend", preventGhostClick, { passive: false })
    return () => node.removeEventListener("touchend", preventGhostClick)
  }, [])

  const sea = bitmapImage(seaTile(detailedSea))
  // Cover even very wide viewports at the minimum device-pixel zoom.
  const seaMargin = Math.max(width, height) * ratio + 128
  return (
    <GestureHandlerRootView style={styles.fill}>
      <View ref={canvasHostRef} style={styles.fill}>
        <GestureDetector gesture={Gesture.Race(pinch, Gesture.Exclusive(pan, tap))}>
          <Canvas style={styles.fill} accessibilityLabel={guided ? undefined : accessibilityLabel}>
            <Group transform={transform} antiAlias={false}>
              <Rect
                x={minX - seaMargin}
                y={minY - seaMargin}
                width={bounds.width + seaMargin * 2}
                height={bounds.height + seaMargin * 2}
              >
                <ImageShader
                  image={sea}
                  tx={repeat}
                  ty={repeat}
                  rect={{ x: 0, y: 0, width: SEA_TILE.width, height: SEA_TILE.height }}
                  sampling={sampling}
                />
              </Rect>
              {props.map((prop) => (
                <SeaPropNode key={prop.key} prop={prop} tick={tick} detailed={detailedSea} />
              ))}
              {ordered.map((island) => (
                <IslandNodes
                  key={island.key}
                  island={island}
                  tick={tick}
                  focused={island.key === focused.key}
                  animateFoliage={!reduceMotion}
                  matureTrees={matureTrees}
                  selectedKey={selectedKey}
                  hideSelectionCaret={popupOpenOnSelected}
                  guideTiles={island.key === focused.key ? guideTiles : undefined}
                  previewTile={island.key === focused.key ? previewTile : undefined}
                  signs={signs}
                  signZoom={signZoom}
                  ratio={ratio}
                  constructionViewport={showConstruction ? viewport : undefined}
                  memberArrival={memberArrival}
                  reveal={reveal}
                  revealProgress={revealProgress}
                />
              ))}
              {voyage && (
                <Boat
                  path={voyage.path}
                  progress={boatProgress}
                  avatar={voyage.avatar}
                  detailed={detailedSea}
                />
              )}
              {guideAnchor && (
                <Path
                  path={tourMaskPath(
                    guideAnchor,
                    zoom,
                    (Math.max(width, height, bounds.width, bounds.height) * 4) / Math.min(zoom, 1),
                  )}
                  color="rgba(23, 38, 28, 0.48)"
                />
              )}
            </Group>
          </Canvas>
        </GestureDetector>
      </View>
      {enabled &&
        fixtureTriggers?.map((trigger) => {
          const drawable = focused.drawables.find((d) => d.key === fixtureKey(trigger.id))
          if (!drawable) return null
          return (
            <WorldFixtureTrigger
              key={trigger.id}
              viewport={{ width, height }}
              anchor={{
                x: focused.offset.x + drawable.baseX,
                top: focused.offset.y + drawable.top,
                bottom: focused.offset.y + drawable.baseY,
              }}
              camera={camera}
              ratio={ratio}
              testID={`fixture-trigger-${trigger.id}`}
              label={trigger.label}
              hint={trigger.hint}
              onPress={trigger.onPress}
            />
          )
        })}
      {editAvatarAction && avatarForEdit && (
        <AvatarEditControl
          viewport={{ width, height }}
          anchor={{
            x: focused.offset.x + avatarForEdit.baseX,
            top: focused.offset.y + avatarForEdit.y,
            bottom: focused.offset.y + avatarForEdit.y + avatarForEdit.height,
          }}
          avoidRects={avoidRectsFor(avatarForEdit.key, false)}
          camera={camera}
          ratio={ratio}
          expanded={selectedKey === avatarForEdit.key}
          extraActions={editAvatarAction.extraActions}
          onToggle={editAvatarAction.onToggle}
          onEdit={editAvatarAction.onPress}
        />
      )}
      {fixturePopup && popupFixture && (
        <WorldActionPopup
          viewport={{ width, height }}
          anchor={{
            x: focused.offset.x + popupFixture.baseX,
            top: focused.offset.y + popupFixture.top,
            bottom:
              focused.offset.y +
              (fixturePopup.fixtureId === "crate" && jettyDrawable
                ? Math.max(popupFixture.baseY, jettyDrawable.y + jettyDrawable.height)
                : popupFixture.baseY),
          }}
          avoidRects={avoidRectsFor(popupFixture.key)}
          camera={camera}
          ratio={ratio}
          testID={fixturePopup.testID}
          dismissLabel={fixturePopup.dismissLabel}
          actions={fixturePopup.actions}
          onDismiss={fixturePopup.onDismiss}
        />
      )}
      {walkAction && walkAnchor && (
        <LawnWalkPopup
          viewport={{ width, height }}
          anchor={{ x: walkAnchor.x, top: walkAnchor.y, bottom: walkAnchor.y }}
          avoidRects={avoidRectsFor(undefined, true, false)}
          camera={camera}
          ratio={ratio}
          onPress={walkAction.onPress}
          onDismiss={walkAction.onDismiss}
        />
      )}
      {guideAnchor && tourGuide && (
        <TourSpotlight
          key={tourGuide.kind}
          guide={tourGuide}
          anchor={guideAnchor}
          camera={camera}
          ratio={ratio}
          width={width}
          reduceMotion={reduceMotion}
        />
      )}
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
