// The sea and its islands, lit. Every frame this records the scene's buffers in world art
// pixels (colour, normals, heights, shadows; see frame.ts) and one shader turns them into the
// picture: lamps and the sun on normal-mapped tiles, cone shadows, and the water with its
// swell, rolling waves and crashing foam. See tiles/litShader.ts and sea.ts.

import { useCallback, useEffect, useMemo, useRef } from "react"
import { PixelRatio, Pressable, StyleSheet, View } from "react-native"
import {
  Canvas,
  createPicture,
  FilterMode,
  MipmapMode,
  Picture,
  Skia,
  useImage,
  type SkImage,
  type SkPicture,
} from "@shopify/react-native-skia"
import { Gesture, GestureDetector } from "react-native-gesture-handler"
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
  type FrameInfo,
  type SharedValue,
} from "react-native-reanimated"

import {
  boatImages,
  CHILDREN,
  drawOverlay,
  fieldPicture,
  frameBuffers,
  frameUniforms,
  MARKER_LIFT,
  prepareScene,
  viewFor,
  type Actor,
  type SeaState,
} from "./frame"
import { cellHeight, move, type SeaGrid } from "./islandMotion"
import { MAX_WAVES, shelterPixels, spawnWave, waveSettled, waveUniforms, type Wave } from "./sea"
import { worldPoint, type World } from "./world"
import type { Heading } from "../iso-world/archipelagoProps"
import { AVATAR_HEIGHT } from "../pixel-world/avatars"
import { blendLighting, DAY, type Lighting } from "../tiles/lighting"
import { litEffect } from "../tiles/litShader"

export { MARKER_LIFT, type Actor } from "./frame"

const sheets = {
  albedo: require("@assets/isometric/albedo/spritesheet.png"),
  normal: require("@assets/isometric/normal/spritesheet.png"),
  height: require("@assets/isometric/height/spritesheet.png"),
}

export interface LitWorldProps {
  width: number
  height: number
  /** Points per art pixel. */
  zoom: number
  world: World
  actors: SharedValue<Actor[]>
  /** Index of the character the joystick moves (and the camera follows). */
  active: SharedValue<number>
  /** Each actor's sprite, by id. */
  images: Record<string, SkImage | null>
  stick: SharedValue<{ x: number; y: number }>
  /** A card covers the bottom of the screen: frame the player higher up. */
  raised?: boolean
  /** Past your islands, the water turns dark and choppy. */
  deepSea?: boolean
  /** How it's lit: the time of day. Colours fade from one to the next. */
  lighting?: Lighting
  /** Sea cell offered for a new tile (global cell). */
  newCell?: { c: number; r: number }
  onNew?: () => void
  /** Highlighted cell (global) and its top height in px. */
  selected?: { c: number; r: number; z: number }
  /** Called on the JS thread when the active character crosses into another cell. */
  onCellChange?: (u: number, v: number, look: number) => void
  /** A tap, in world art pixels. */
  onTap?: (x: number, y: number) => void
  accessibilityLabel?: string
}

export function LitWorld(props: LitWorldProps) {
  const albedo = useImage(sheets.albedo)
  const normal = useImage(sheets.normal)
  const height = useImage(sheets.height)
  if (!albedo || !normal || !height) return <View style={styles.fill} />
  return <LitCanvas {...props} atlas={{ albedo, normal, height }} />
}

function LitCanvas({
  width,
  height,
  zoom,
  world,
  actors,
  active,
  images,
  stick,
  raised = false,
  deepSea = false,
  lighting = DAY,
  newCell,
  onNew,
  selected,
  onCellChange,
  onTap,
  accessibilityLabel,
  atlas,
}: LitWorldProps & {
  atlas: { albedo: SkImage; normal: SkImage; height: SkImage }
}) {
  const ratio = PixelRatio.get()
  const boats = useMemo(() => boatImages(), [])

  // --- The still part of the scene, prepared once per change on the JS thread -------------
  const scene = useMemo(() => prepareScene(world, atlas, lighting), [world, atlas, lighting])

  // --- Movement ---------------------------------------------------------------------------
  // The frame loop is registered once, so it reads everything that changes from shared values.
  const grid = useSharedValue<SeaGrid>(world.grid)
  useEffect(() => {
    grid.value = world.grid
  }, [world.grid, grid])
  const clock = useSharedValue(0)
  const stroke = useSharedValue(0)
  // One stable callback: re-registering it on every render trips Reanimated's frame registry.
  const step = useCallback(
    (info: FrameInfo) => {
      "worklet"
      const seconds = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000)
      clock.value = clock.value + seconds
      const list = actors.value
      const index = active.value
      const actor = list[index]
      if (!actor) return
      const { x, y } = stick.value
      const moving = (x !== 0 || y !== 0) && actor.visible
      let next = actor
      if (moving) {
        const to = move(grid.value, actor, x, y, seconds, actor.boat ? "sail" : "walk")
        const heading: Heading = y >= 0 ? (x >= 0 ? "se" : "sw") : x >= 0 ? "ne" : "nw"
        next = {
          ...actor,
          u: to.u,
          v: to.v,
          facing: Math.abs(x) > 0.2 ? (x < 0 ? -1 : 1) : actor.facing,
          heading,
          look: ((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8,
          moving: true,
        }
        stroke.value = Math.floor(clock.value * 4) % 2
      } else if (actor.moving) next = { ...actor, moving: false }
      // Feet follow the ground up and down steps quickly but not instantly.
      const ground = actor.boat ? next.z : cellHeight(grid.value, next.u, next.v)
      if (Math.abs(ground - next.z) > 0.01)
        next = { ...next, z: next.z + (ground - next.z) * Math.min(1, seconds * 18) }
      if (next !== actor) {
        const copy = list.slice()
        copy[index] = next
        actors.value = copy
      }
    },
    [actors, active, clock, grid, stick, stroke],
  )
  useFrameCallback(step)

  const cellChange = useRef(onCellChange)
  cellChange.current = onCellChange
  const reportCell = useCallback(
    (u: number, v: number, look: number) => cellChange.current?.(u, v, look),
    [],
  )
  useAnimatedReaction(
    () => {
      const actor = actors.value[active.value]
      return actor
        ? { col: Math.floor(actor.u), row: Math.floor(actor.v), i: active.value, look: actor.look }
        : null
    },
    (now, before) => {
      if (!now) return
      if (
        now.col !== before?.col ||
        now.row !== before?.row ||
        now.i !== before?.i ||
        now.look !== before?.look
      )
        runOnJS(reportCell)(now.col, now.row, now.look)
    },
  )

  // --- Camera -----------------------------------------------------------------------------
  const anchor = useSharedValue(raised ? 0.2 : 0.55)
  useEffect(() => {
    anchor.value = withTiming(raised ? 0.2 : 0.55, { duration: 260 })
  }, [raised, anchor])
  // Fading between times of day: colours blend, shadows move at once.
  const lightFrom = useSharedValue(lighting)
  const lightTo = useSharedValue(lighting)
  const fade = useSharedValue(1)
  useEffect(() => {
    if (lightTo.value === lighting) return
    lightFrom.value = blendLighting(lightFrom.value, lightTo.value, fade.value)
    lightTo.value = lighting
    fade.value = 0
    fade.value = withTiming(1, { duration: 900 })
  }, [lighting, lightFrom, lightTo, fade])
  const deep = useSharedValue(deepSea ? 1 : 0)
  useEffect(() => {
    deep.value = withTiming(deepSea ? 1 : 0, { duration: 1200 })
  }, [deepSea, deep])
  const camera = useDerivedValue(() => {
    const actor = actors.value[active.value]
    const p = actor ? worldPoint(actor.u, actor.v, actor.z + AVATAR_HEIGHT / 2) : { x: 0, y: 0 }
    // Whole device pixels, so art pixels never shimmer.
    const step = 1 / (zoom * ratio)
    return { x: Math.round(p.x / step) * step, y: Math.round(p.y / step) * step }
  })

  const imageList = useSharedValue(images)
  useEffect(() => {
    imageList.value = images
  }, [images, imageList])
  const overlay = useSharedValue({ newCell, selected })
  useEffect(() => {
    overlay.value = { newCell, selected }
  }, [newCell, selected, overlay])
  const still = useSharedValue(scene)
  useEffect(() => {
    still.value = scene
  }, [scene, still])

  // --- The sea: waves roll in from off screen, a few at a time -----------------------------
  const blank = useMemo(() => createPicture(() => {}), [])
  const sea = useSharedValue<SeaState>({ ...waveUniforms([]), shelter: blank })
  const waves = useRef<(Wave | undefined)[]>(Array.from({ length: MAX_WAVES }, () => undefined))
  const nextWave = useRef(1.5)
  const publishSea = useCallback(() => {
    const slots = waves.current
    sea.value = {
      ...waveUniforms(slots),
      shelter: slots.some(Boolean)
        ? fieldPicture(world.field, shelterPixels(world.field, slots))
        : blank,
    }
  }, [world.field, sea, blank])
  useEffect(() => {
    publishSea()
    const id = setInterval(() => {
      const now = clock.value
      const slots = waves.current
      let changed = false
      slots.forEach((wave, i) => {
        if (wave && waveSettled(wave, world.field, now)) {
          slots[i] = undefined
          changed = true
        }
      })
      const actor = actors.value[active.value]
      const free = slots.findIndex((wave) => !wave)
      if (actor && free >= 0 && now >= nextWave.current) {
        // Start just outside the view, whichever way the wave comes from.
        const across = width / zoom / 2 / 22.6 + 1
        const down = ((height / zoom) * 0.6) / 11.3 + 1
        slots[free] = spawnWave({ u: actor.u, v: actor.v }, now, Math.random, { across, down })
        nextWave.current = now + 1.5 + Math.random() * 3
        changed = true
      }
      if (changed) publishSea()
    }, 400)
    return () => clearInterval(id)
  }, [publishSea, clock, actors, active, width, height, zoom, world.field])

  // --- One frame ----------------------------------------------------------------------------
  const picture = useDerivedValue<SkPicture>(() => {
    const cam = camera.value
    const view = viewFor(cam, width, height, zoom, anchor.value)
    const input = {
      scene: still.value,
      atlas,
      boats,
      images: imageList.value,
      actors: actors.value,
      activeIndex: active.value,
      time: clock.value,
      stroke: stroke.value,
      view,
      ui: overlay.value,
      deep: deep.value,
      lighting: blendLighting(lightFrom.value, lightTo.value, fade.value),
      sun: lightTo.value,
      sea: sea.value,
    }
    const buffers = frameBuffers(input)
    const builder = Skia.RuntimeShaderBuilder(litEffect)
    for (const [name, value] of frameUniforms(input)) builder.setUniform(name, value)
    const inputPicture = (pic: SkPicture) => Skia.ImageFilter.MakePicture(pic, buffers.viewRect)
    const lit = Skia.Paint()
    lit.setImageFilter(
      Skia.ImageFilter.MakeRuntimeShaderWithChildren(
        builder,
        24,
        [...CHILDREN],
        [
          inputPicture(buffers.albedo),
          inputPicture(buffers.normal),
          inputPicture(buffers.height),
          inputPicture(buffers.shadow),
          inputPicture(buffers.field),
          inputPicture(buffers.shelter),
        ],
      ),
    )

    // Light the frame at one pixel per art pixel, then scale it up crisp.
    const surface = Skia.Surface.MakeOffscreen(view.width, view.height)
    let frame: ReturnType<NonNullable<typeof surface>["makeImageSnapshot"]> | undefined
    if (surface) {
      const offscreen = surface.getCanvas()
      offscreen.translate(-view.x, -view.y)
      offscreen.saveLayer(lit, buffers.viewRect)
      offscreen.restore()
      surface.flush()
      frame = surface.makeImageSnapshot()
    }

    return createPicture(
      (canvas) => {
        canvas.translate(width / 2, height * anchor.value)
        canvas.scale(zoom, zoom)
        canvas.translate(-cam.x, -cam.y)
        if (frame)
          canvas.drawImageRectOptions(
            frame,
            Skia.XYWHRect(0, 0, view.width, view.height),
            buffers.viewRect,
            FilterMode.Nearest,
            MipmapMode.None,
            null,
          )
        drawOverlay(canvas, input)
      },
      { width, height },
    )
  })

  const tap = Gesture.Tap()
    .enabled(!!onTap)
    .maxDistance(10)
    .onEnd((e, success) => {
      if (!success || !onTap) return
      const cam = camera.value
      runOnJS(onTap)((e.x - width / 2) / zoom + cam.x, (e.y - height * anchor.value) / zoom + cam.y)
    })

  // A real button over the offered sea cell, for touch and screen readers.
  const newAt = newCell ? worldPoint(newCell.c + 0.5, newCell.r + 0.5, MARKER_LIFT) : undefined
  const newStyle = useAnimatedStyle(() => {
    if (!newAt) return {}
    const cam = camera.value
    return {
      transform: [
        { translateX: width / 2 + (newAt.x - cam.x) * zoom - 8 * zoom },
        { translateY: height * anchor.value + (newAt.y - cam.y) * zoom - 8 * zoom },
      ],
    }
  })

  return (
    <View style={styles.fill}>
      <GestureDetector gesture={tap}>
        <Canvas style={styles.fill} accessibilityLabel={accessibilityLabel}>
          <Picture picture={picture} />
        </Canvas>
      </GestureDetector>
      {newAt && onNew && (
        <Animated.View
          style={[styles.newTarget, { width: 16 * zoom, height: 16 * zoom }, newStyle]}
        >
          <Pressable
            testID="island-new-tile"
            accessibilityRole="button"
            accessibilityLabel="Add a tile on this sea cell"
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
