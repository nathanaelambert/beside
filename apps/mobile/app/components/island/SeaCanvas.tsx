import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PixelRatio, Pressable, StyleSheet, View } from "react-native"
import { Canvas, Group, Image, ImageShader, Path, Rect } from "@shopify/react-native-skia"
import { Gesture, GestureDetector } from "react-native-gesture-handler"
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"

import { dashedDiamond, DEEP_SEA_TILE, deepSeaTile, plusFloat } from "./islandArt"
import type { Cell } from "./islandLayout"
import { cellFlags, HARBOUR, move, type Mode, type Position, type SeaGrid } from "./islandMotion"
import { isLighthouse } from "./islandScene"
import { islandTranslate, seaPoint, type SeaIsland } from "./seaWorld"
import { BOAT_SEAT, rowboat, rowboatFront, type Heading } from "../iso-world/archipelagoProps"
import type { Bitmap } from "../iso-world/bitmap"
import { AvatarFrames, DrawableNode, Glint, shadowPath } from "../iso-world/IsoWorldCanvas"
import { paintGround, SEA_TILE, seaTile, SLAB, waterGlints } from "../iso-world/paint"
import { HALF_H, HALF_W } from "../iso-world/projection"
import type { Drawable } from "../iso-world/scene"
import { bitmapImage, sampling } from "../iso-world/skia"
import type { TileMap } from "../iso-world/tilemap"
import { AVATAR_HEIGHT, AVATAR_WIDTH, type Avatar } from "../pixel-world/avatars"

const repeat = "repeat" as const

/** Which way the bow points for a screen direction. */
function headingFor(x: number, y: number): Heading {
  "worklet"
  if (y >= 0) return x >= 0 ? "se" : "sw"
  return x >= 0 ? "ne" : "nw"
}
const headings: Heading[] = ["se", "sw", "ne", "nw"]
/** The open sea sits below the islands' lawns, by the depth of their stone slab. */
const SEA_LIFT = -SLAB + 2
const HARBOUR_LIFT = -3

const grounds = new WeakMap<TileMap, Bitmap>()
function groundFor(island: SeaIsland) {
  const { map, frame } = island.scene
  let ground = grounds.get(map)
  if (!ground) grounds.set(map, (ground = paintGround(map, frame)))
  return ground
}

export interface SeaCanvasProps {
  width: number
  height: number
  /** Points per art pixel. */
  zoom: number
  islands: SeaIsland[]
  /** Every island's sprites, in global art pixels and painter's order. */
  drawables: Drawable[]
  grid: SeaGrid
  player: Avatar
  /** Global cell position of the player (feet, or the boat's waterline). */
  position: SharedValue<Position>
  /** Joystick direction, each axis in -1…1, screen space. */
  stick: SharedValue<{ x: number; y: number }>
  mode: Mode
  playerVisible: boolean
  /** A card covers the bottom of the screen: frame the player higher up. */
  raised?: boolean
  /** Past your islands, the water turns dark and choppy. */
  deepSea?: boolean
  /** Called on the JS thread when the player crosses into another cell. */
  onCellChange?: (u: number, v: number) => void
  /** Global sea cell offered for a new activity. */
  newCell?: Cell
  /**
   * Cells behind an island sit level with its lawn on screen (the slab only shows in front),
   * so the marker floats there; in front of the island it rides the open sea.
   */
  newCellInFront?: boolean
  onNew?: () => void
  /** A tap on the world, in global cells (used to signal islands from the boat). */
  onTapWorld?: (u: number, v: number) => void
  accessibilityLabel?: string
}

/** Fades a tall sprite while the player is behind it, so they never disappear. */
function OccludingNode({
  drawable,
  tick,
  position,
  playerVisible,
}: {
  drawable: Drawable
  tick: SharedValue<number>
  position: SharedValue<Position>
  playerVisible: boolean
}) {
  const opacity = useDerivedValue(() => {
    if (!playerVisible) return 1
    const { u, v } = position.value
    if (u + v >= drawable.depth) return 1
    const p = seaPoint(u, v)
    const overlaps =
      p.x + AVATAR_WIDTH / 2 > drawable.x &&
      p.x - AVATAR_WIDTH / 2 < drawable.x + drawable.width &&
      p.y > drawable.top &&
      p.y - AVATAR_HEIGHT < drawable.baseY
    return overlaps ? 0.42 : 1
  })
  return (
    <Group opacity={opacity}>
      <DrawableNode drawable={drawable} tick={tick} />
    </Group>
  )
}

function Walker({
  avatar,
  position,
  stick,
  tick,
}: {
  avatar: Avatar
  position: SharedValue<Position>
  stick: SharedValue<{ x: number; y: number }>
  tick: SharedValue<number>
}) {
  const facing = useSharedValue(1)
  useAnimatedReaction(
    () => stick.value.x,
    (x) => {
      if (Math.abs(x) > 0.2) facing.value = x < 0 ? -1 : 1
    },
  )
  const transform = useDerivedValue(() => {
    const p = seaPoint(position.value.u, position.value.v)
    const moving = stick.value.x !== 0 || stick.value.y !== 0
    // A one-pixel hop every other step while walking.
    const hop = moving && tick.value % 2 === 0 ? -1 : 0
    return [{ translateX: Math.round(p.x) }, { translateY: Math.round(p.y) + hop }]
  })
  const flip = useDerivedValue(() => [{ scaleX: facing.value }])
  const drawable = useMemo(() => standingAvatar(avatar), [avatar])
  return (
    <Group transform={transform}>
      <Path path={shadowPath(12)} color="rgba(28, 48, 30, 0.32)" antiAlias={false} />
      <Group transform={flip}>
        <AvatarFrames drawable={drawable} avatar={avatar} tick={tick} />
      </Group>
    </Group>
  )
}

function standingAvatar(avatar: Avatar): Drawable {
  return {
    key: "player",
    source: { type: "avatar", avatar },
    depth: 0,
    x: -AVATAR_WIDTH / 2,
    y: -AVATAR_HEIGHT + 1,
    width: AVATAR_WIDTH,
    height: AVATAR_HEIGHT,
    baseX: 0,
    baseY: 0,
    top: -AVATAR_HEIGHT + 1,
  }
}

function Hull({
  heading,
  active,
  stroke,
  front,
}: {
  heading: Heading
  active: SharedValue<Heading>
  stroke: SharedValue<number>
  front?: boolean
}) {
  const frames = [0, 1].map((frame) => (front ? rowboatFront : rowboat)(frame as 0 | 1, heading))
  const first = useDerivedValue<number>(() =>
    active.value === heading && stroke.value === 0 ? 1 : 0,
  )
  const second = useDerivedValue<number>(() =>
    active.value === heading && stroke.value === 1 ? 1 : 0,
  )
  return (
    <>
      {frames.map((boat, index) => (
        <Image
          key={index}
          image={bitmapImage(boat.bitmap)}
          x={-boat.anchorX}
          y={-boat.anchorY}
          width={boat.bitmap.width}
          height={boat.bitmap.height}
          sampling={sampling}
          opacity={index ? second : first}
        />
      ))}
    </>
  )
}

/** The player rowing: hull, then the rower, then the near gunwale and oar over them. */
function Rower({
  avatar,
  grid,
  position,
  stick,
  tick,
}: {
  avatar: Avatar
  grid: SeaGrid
  position: SharedValue<Position>
  stick: SharedValue<{ x: number; y: number }>
  tick: SharedValue<number>
}) {
  const heading = useSharedValue<Heading>("se")
  useAnimatedReaction(
    () => stick.value,
    ({ x, y }) => {
      if (x !== 0 || y !== 0) heading.value = headingFor(x, y)
    },
  )
  const stroke = useDerivedValue<number>(() =>
    (stick.value.x !== 0 || stick.value.y !== 0) && Math.floor(tick.value / 2) % 2 === 1 ? 1 : 0,
  )
  const transform = useDerivedValue(() => {
    const { u, v } = position.value
    const harbour = (cellFlags(grid, u, v) & HARBOUR) !== 0
    const p = seaPoint(u, v, harbour ? HARBOUR_LIFT : SEA_LIFT)
    const bob = Math.floor(tick.value / 4) % 2
    return [{ translateX: Math.round(p.x) }, { translateY: Math.round(p.y) + bob }]
  })
  const drawable = useMemo(
    () => ({
      ...standingAvatar(avatar),
      x: BOAT_SEAT.x - AVATAR_WIDTH / 2,
      y: BOAT_SEAT.y - AVATAR_HEIGHT + 1,
    }),
    [avatar],
  )
  return (
    <Group transform={transform}>
      {headings.map((h) => (
        <Hull key={h} heading={h} active={heading} stroke={stroke} />
      ))}
      <AvatarFrames drawable={drawable} avatar={avatar} tick={tick} />
      {headings.map((h) => (
        <Hull key={`front-${h}`} heading={h} active={heading} stroke={stroke} front />
      ))}
    </Group>
  )
}

/** A dashed foam outline on the offered sea cell and a little floating plus. */
function NewMarker({ cell, lift, tick }: { cell: Cell; lift: number; tick: SharedValue<number> }) {
  const corners = [
    seaPoint(cell.c + 0.1, cell.r + 0.1, lift),
    seaPoint(cell.c + 0.9, cell.r + 0.1, lift),
    seaPoint(cell.c + 0.9, cell.r + 0.9, lift),
    seaPoint(cell.c + 0.1, cell.r + 0.9, lift),
  ]
  const path = dashedDiamond(corners)
  const centre = seaPoint(cell.c + 0.5, cell.r + 0.5, lift)
  const float = plusFloat()
  const foam = useDerivedValue(() => (Math.floor(tick.value / 4) % 2 === 0 ? 0.9 : 0.55))
  const bob = useDerivedValue(() => [
    { translateX: Math.round(centre.x) - float.anchorX },
    { translateY: Math.round(centre.y) - float.anchorY - (Math.floor(tick.value / 4) % 2) },
  ])
  return (
    <>
      <Path path={path} color="#e9f6ec" opacity={foam} antiAlias={false} />
      <Group transform={bob}>
        <Image
          image={bitmapImage(float.bitmap)}
          x={0}
          y={0}
          width={float.bitmap.width}
          height={float.bitmap.height}
          sampling={sampling}
        />
      </Group>
    </>
  )
}

const IslandGround = memo(function IslandGround({
  island,
  tick,
}: {
  island: SeaIsland
  tick: SharedValue<number>
}) {
  const t = islandTranslate(island)
  const { map, frame } = island.scene
  const glints = useMemo(() => waterGlints(map, frame), [map, frame])
  return (
    <Group transform={[{ translateX: t.x }, { translateY: t.y }]}>
      <Image
        image={bitmapImage(groundFor(island))}
        x={0}
        y={0}
        width={frame.width}
        height={frame.height}
        sampling={sampling}
      />
      {glints.map(({ x, y, phase }) => (
        <Glint key={`${x}-${y}`} x={x} y={y} phase={phase} tick={tick} />
      ))}
    </Group>
  )
})

export function SeaCanvas({
  width,
  height,
  zoom,
  islands,
  drawables,
  grid,
  player,
  position,
  stick,
  mode,
  playerVisible,
  raised = false,
  deepSea = false,
  onCellChange,
  newCell,
  newCellInFront = false,
  onNew,
  onTapWorld,
  accessibilityLabel,
}: SeaCanvasProps) {
  const markerLift = newCellInFront ? SEA_LIFT : 0
  const ratio = PixelRatio.get()
  const tick = useSharedValue(0)
  const reduceMotion = useReducedMotion()
  const depths = useMemo(() => drawables.map((d) => d.depth), [drawables])
  // How many sprites draw before the player. Only changes when the player crosses one.
  const [split, setSplit] = useState(() => {
    const { u, v } = position.value
    return depths.filter((d) => d <= u + v).length
  })

  useEffect(() => {
    if (reduceMotion) return
    const id = setInterval(() => {
      tick.value = tick.value + 1
    }, 125)
    return () => clearInterval(id)
  }, [reduceMotion, tick])

  // The frame loop is registered once, so it reads everything that changes from shared values.
  const motion = useSharedValue({ grid, mode, active: playerVisible })
  useEffect(() => {
    motion.value = { grid, mode, active: playerVisible }
  }, [grid, mode, playerVisible, motion])
  useFrameCallback((info) => {
    const { x, y } = stick.value
    const { grid: cells, mode: how, active } = motion.value
    if ((x === 0 && y === 0) || !active) return
    const seconds = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000)
    position.value = move(cells, position.value, x, y, seconds, how)
  })

  // Reactions keep their first closure too: depths and the callback go through stable values.
  const depthList = useSharedValue(depths)
  useEffect(() => {
    depthList.value = depths
    const { u, v } = position.value
    setSplit(depths.filter((d) => d <= u + v).length)
  }, [depths, depthList, position])
  const cellChange = useRef(onCellChange)
  cellChange.current = onCellChange
  const reportCell = useCallback((u: number, v: number) => cellChange.current?.(u, v), [])
  useAnimatedReaction(
    () => {
      const { u, v } = position.value
      let count = 0
      for (const depth of depthList.value) if (depth <= u + v) count++
      return { count, col: Math.floor(u), row: Math.floor(v) }
    },
    (now, before) => {
      if (now.count !== before?.count) runOnJS(setSplit)(now.count)
      if (now.col !== before?.col || now.row !== before?.row) runOnJS(reportCell)(now.col, now.row)
    },
  )

  const anchor = useSharedValue(raised ? 0.28 : 0.55)
  useEffect(() => {
    anchor.value = withTiming(raised ? 0.28 : 0.55, { duration: 260 })
  }, [raised, anchor])
  const camera = useDerivedValue(() => {
    const p = seaPoint(position.value.u, position.value.v)
    return {
      x: Math.round((width / 2 - p.x * zoom) * ratio) / ratio,
      y: Math.round((height * anchor.value - (p.y - AVATAR_HEIGHT / 2) * zoom) * ratio) / ratio,
    }
  })
  const transform = useDerivedValue(() => [
    { translateX: camera.value.x },
    { translateY: camera.value.y },
    { scale: zoom },
  ])

  // The sea follows the camera in whole pattern steps so it never ends; deep water drifts.
  const spanX = width / zoom + 256
  const spanY = height / zoom + 256
  const seaRect = useDerivedValue(() => {
    const p = seaPoint(position.value.u, position.value.v)
    const drift = deepSea ? (tick.value * 2) % DEEP_SEA_TILE.width : 0
    return {
      x: Math.floor((p.x - spanX) / 64) * 64 - drift,
      y: Math.floor((p.y - spanY) / 32) * 32,
      width: spanX * 2 + 128,
      height: spanY * 2 + 64,
    }
  })
  const seaImage = bitmapImage(deepSea ? deepSeaTile() : seaTile())

  const newAt = newCell ? seaPoint(newCell.c + 0.5, newCell.r + 0.5, markerLift) : undefined
  const newStyle = useAnimatedStyle(() =>
    newAt
      ? {
          transform: [
            { translateX: camera.value.x + newAt.x * zoom - (HALF_W * zoom) / 2 },
            { translateY: camera.value.y + newAt.y * zoom - HALF_H * zoom },
          ],
        }
      : {},
  )

  const tap = Gesture.Tap()
    .enabled(!!onTapWorld)
    .maxDistance(10)
    .onEnd((e, success) => {
      if (!success || !onTapWorld) return
      const gx = (e.x - camera.value.x) / zoom
      // Taps land on the island's lawn, a slab above the sea.
      const gy = (e.y - camera.value.y) / zoom
      const a = gx / HALF_W
      const b = gy / HALF_H
      runOnJS(onTapWorld)((a + b) / 2, (b - a) / 2)
    })

  const before = drawables.slice(0, split)
  const after = drawables.slice(split)
  const node = (drawable: Drawable) =>
    isLighthouse(drawable) ? (
      <OccludingNode
        key={drawable.key}
        drawable={drawable}
        tick={tick}
        position={position}
        playerVisible={playerVisible}
      />
    ) : (
      <DrawableNode key={drawable.key} drawable={drawable} tick={tick} />
    )
  const tile = deepSea ? DEEP_SEA_TILE : SEA_TILE
  return (
    <View style={styles.fill}>
      <GestureDetector gesture={tap}>
        <Canvas style={styles.fill} accessibilityLabel={accessibilityLabel}>
          <Group transform={transform} antiAlias={false}>
            <Rect rect={seaRect}>
              <ImageShader
                image={seaImage}
                tx={repeat}
                ty={repeat}
                rect={{ x: 0, y: 0, width: tile.width, height: tile.height }}
                sampling={sampling}
              />
            </Rect>
            {islands.map((island) => (
              <IslandGround key={island.id} island={island} tick={tick} />
            ))}
            {newCell && <NewMarker cell={newCell} lift={markerLift} tick={tick} />}
            {before.map(node)}
            {playerVisible &&
              (mode === "sail" ? (
                <Rower avatar={player} grid={grid} position={position} stick={stick} tick={tick} />
              ) : (
                <Walker avatar={player} position={position} stick={stick} tick={tick} />
              ))}
            {after.map(node)}
          </Group>
        </Canvas>
      </GestureDetector>
      {newAt && onNew && (
        <Animated.View
          style={[styles.newTarget, { width: HALF_W * zoom, height: HALF_H * zoom * 2 }, newStyle]}
        >
          <Pressable
            testID="island-new-activity"
            accessibilityRole="button"
            accessibilityLabel="New activity on this sea tile"
            onPress={onNew}
            style={styles.fill}
          />
        </Animated.View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  newTarget: { left: 0, position: "absolute", top: 0 },
})
