// One frame of the lit world, as plain functions: the still scene prepared once on the JS
// thread, then per frame the buffers the lighting shader reads (colour, normals, heights,
// shadows), its uniforms, and the unlit overlay. The app runs these in a Reanimated worklet;
// scripts/water-preview runs the very same code in Node to render frames offline.

import {
  BlendMode,
  createPicture,
  FilterMode,
  MipmapMode,
  Skia,
  TileMode,
  type SkCanvas,
  type SkImage,
  type SkPicture,
  type SkRect,
  type SkRSXform,
} from "@shopify/react-native-skia"

import { fieldPixels, SEA_LEVEL, swellHeight, type SeaField } from "./sea"
import { worldPoint, type World } from "./world"
import { BOAT_SEAT, rowboat, rowboatFront, type Heading } from "../iso-world/archipelagoProps"
import { bitmapImage } from "../iso-world/skia"
import { AVATAR_HEIGHT, AVATAR_WIDTH } from "../pixel-world/avatars"
import { spriteSource } from "../tiles/atlas"
import type { Lighting } from "../tiles/lighting"
import { MAX_LIGHTS } from "../tiles/litSource"
import {
  drawCasterShadows,
  drawCliffShadows,
  type ShadowCaster,
  type ShadowLight,
  type SunShadow,
} from "../tiles/shadows"

const sampling = { filter: FilterMode.Nearest, mipmap: MipmapMode.None }
const PLAYER_CASTER = { radius: 0.17, height: 17 }
const BOAT_CASTER = { radius: 0.3, height: 8 }
/** Characters' normal (facing you, tipped up a little). */
const ACTOR_NORMAL = Float32Array.of(0.5, 0.68, 0.97, 1)
const headings: Heading[] = ["se", "sw", "ne", "nw"]
/** How high the "+" floats over the offered sea cell, in px. */
export const MARKER_LIFT = 14
/**
 * Bounds for pictures of the whole world. Without explicit bounds a recording covers (0, 0) to
 * (2 000 000, 2 000 000) and quietly drops anything at negative coordinates.
 */
export const WORLD_BOUNDS = { x: -1_000_000, y: -1_000_000, width: 2_000_000, height: 2_000_000 }

/** The shader's inputs, in the order it declares them. */
export const CHILDREN = ["albedo", "normals", "heights", "shadows", "field", "shelter"] as const

export interface Actor {
  id: string
  /** Global cell position of the feet (or the boat's waterline). */
  u: number
  v: number
  /** Height of the ground under the feet, px. */
  z: number
  /** 1 facing right, -1 facing left. */
  facing: number
  /** Rowing instead of walking. */
  boat: boolean
  heading: Heading
  /** Which way they look on screen: 0 right, then clockwise in eighths (2 down, 4 left). */
  look: number
  moving: boolean
  visible: boolean
}

export interface FrameAtlas {
  albedo: SkImage
  normal: SkImage
  height: SkImage
}

export interface BoatFrame {
  back: SkImage
  front: SkImage
  ax: number
  ay: number
  w: number
  h: number
}
export type BoatImages = Record<Heading, BoatFrame[]>

/** Boat frames (hull and near gunwale) for each heading and stroke. */
export function boatImages(): BoatImages {
  return Object.fromEntries(
    headings.map((h) => [
      h,
      [0, 1].map((frame) => {
        const back = rowboat(frame as 0 | 1, h)
        const front = rowboatFront(frame as 0 | 1, h)
        return {
          back: bitmapImage(back.bitmap)!,
          front: bitmapImage(front.bitmap)!,
          ax: back.anchorX,
          ay: back.anchorY,
          w: back.bitmap.width,
          h: back.bitmap.height,
        }
      }),
    ]),
  ) as BoatImages
}

export const tileSource = (tile: number) => {
  "worklet"
  const { x, y, width, height } = spriteSource(tile)
  return Skia.XYWHRect(x, y, width, height)
}

/** Height pass colour: R = height inside the sprite, G = its base height (+64), B = no glow. */
export const heightColor = (z: number, local = 1) => {
  "worklet"
  return Float32Array.of(local, Math.max(0, Math.min(255, z + 64)) / 255, 1, 1)
}

/**
 * The land map on the ground plane: one texel per cell, drawn so each texel's centre lands on
 * its cell's centre and filtered smoothly in between.
 */
export function fieldPicture(field: SeaField, pixels = fieldPixels(field)) {
  const image = Skia.Image.MakeImage(
    { width: field.cols, height: field.rows, colorType: 4, alphaType: 1 },
    Skia.Data.fromBytes(pixels),
    field.cols * 4,
  )
  return createPicture((canvas) => {
    if (!image) return
    canvas.translate((field.c0 - field.r0) * 16, (field.c0 + field.r0) * 8)
    canvas.scale(16 * Math.SQRT2, 8 * Math.SQRT2)
    canvas.rotate(45, 0, 0)
    const all = Skia.XYWHRect(0, 0, field.cols, field.rows)
    canvas.drawImageRectOptions(image, all, all, FilterMode.Linear, MipmapMode.None, null)
  }, WORLD_BOUNDS)
}

export interface FrameScene {
  depths: number[]
  srcs: SkRect[]
  xforms: SkRSXform[]
  heightColors: Float32Array[]
  fades: {
    depth: number
    src: SkRect
    x: number
    y: number
    h: number
    heightColor: Float32Array
  }[]
  /**
   * Every shadow that never moves, rasterized once: the islands' shadows on the water, the
   * props' and the lighthouse's, already wiped off whatever stands up. Drawing their paths
   * again every frame costs too much once the sun is low and shadows grow long.
   */
  stillShadows: { image: SkImage | null; x: number; y: number }
  /** Whatever stands up, in black: shadows never fall on it. */
  shadowErase: SkPicture
  lamps: ShadowLight[]
  lightPos: number[]
  lightCol: number[]
  lightCount: number
  field: SkPicture
}

/** Draw pictures into one image covering the world's sprites, with room for long shadows. */
function rasterize(pictures: SkPicture[], world: World, sun: SunShadow) {
  if (!world.sprites.length) return { image: null, x: 0, y: 0 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const s of world.sprites) {
    minX = Math.min(minX, s.x)
    minY = Math.min(minY, s.y)
    maxX = Math.max(maxX, s.x + 32)
    maxY = Math.max(maxY, s.y + s.h)
  }
  // Shadows reach this far beyond what casts them (the sun's side to side, half that up and down).
  const margin = Math.ceil(sun.shadowReach * 22.63) + 8
  const x = Math.floor(minX - margin)
  const y = Math.floor(minY - margin / 2)
  const width = Math.min(4096, Math.ceil(maxX + margin - x))
  const height = Math.min(4096, Math.ceil(maxY + margin / 2 + 16 - y))
  const surface = Skia.Surface.Make(width, height)
  if (!surface) return { image: null, x, y }
  const canvas = surface.getCanvas()
  canvas.drawColor(Float32Array.of(0, 0, 0, 1))
  canvas.translate(-x, -y)
  for (const picture of pictures) canvas.drawPicture(picture)
  surface.flush()
  return { image: surface.makeImageSnapshot(), x, y }
}

/** The still part of the scene, prepared once per change on the JS thread. */
export function prepareScene(world: World, atlas: FrameAtlas, sun: SunShadow): FrameScene {
  const main = world.sprites.filter((s) => !s.fade)
  const fades = world.sprites.filter((s) => s.fade)
  const lamps: ShadowLight[] = world.lights.map((l) => ({
    u: l.u,
    v: l.v,
    z: l.z,
    radius: l.radius,
  }))
  const casters: ShadowCaster[] = world.sprites.flatMap((s) => (s.caster ? [s.caster] : []))
  const paint = Skia.Paint()
  paint.setAntiAlias(false)
  const shadowCones = createPicture((canvas) => {
    for (const caster of casters) drawCasterShadows(canvas, paint, caster, lamps, sun)
  }, WORLD_BOUNDS)
  // The islands' shadows fall on the water only: everything of the islands above the water
  // wipes them off again (tops level with each other never shade each other).
  const above = world.sprites.filter((s) => s.ground && s.z >= 0)
  const wipe = Float32Array.of(0, 0, 0, 1)
  const wipePaint = Skia.Paint()
  const cliffShadows = createPicture((canvas) => {
    drawCliffShadows(canvas, paint, world.cliffs, sun, SEA_LEVEL)
    if (!above.length) return
    canvas.drawAtlas(
      atlas.albedo,
      above.map((s) => tileSource(s.tile)),
      above.map((s) => Skia.RSXform(1, 0, s.x, s.y)),
      wipePaint,
      BlendMode.Modulate,
      above.map(() => wipe),
      sampling,
    )
  }, WORLD_BOUNDS)
  // Things standing up keep their own colour: only the ground takes shadows.
  const standing = world.sprites.filter((s) => !s.ground)
  const black = Float32Array.of(0, 0, 0, 1)
  const blackPaint = Skia.Paint()
  const shadowErase = createPicture((canvas) => {
    if (!standing.length) return
    canvas.drawAtlas(
      atlas.albedo,
      standing.map((s) => tileSource(s.tile)),
      standing.map((s) => Skia.RSXform(1, 0, s.x, s.y)),
      blackPaint,
      BlendMode.Modulate,
      standing.map(() => black),
      sampling,
    )
  }, WORLD_BOUNDS)
  // Lights, flattened for the shader.
  const lightPos: number[] = []
  const lightCol: number[] = []
  const shown = world.lights.slice(0, MAX_LIGHTS)
  for (let i = 0; i < MAX_LIGHTS; i++) {
    const l = shown[i]
    if (!l) {
      lightPos.push(0, 0, 0, 1)
      lightCol.push(0, 0, 0, 0)
      continue
    }
    const p = worldPoint(l.u, l.v)
    lightPos.push(p.x, p.y, l.z, l.radius * 22.63)
    lightCol.push(l.color[0] * l.intensity, l.color[1] * l.intensity, l.color[2] * l.intensity, 0)
  }
  return {
    depths: main.map((s) => s.depth),
    srcs: main.map((s) => tileSource(s.tile)),
    xforms: main.map((s) => Skia.RSXform(1, 0, s.x, s.y)),
    heightColors: main.map((s) => heightColor(s.z)),
    fades: fades.map((s) => ({
      depth: s.depth,
      src: tileSource(s.tile),
      x: s.x,
      y: s.y,
      h: s.h,
      heightColor: heightColor(s.z),
    })),
    stillShadows: rasterize([cliffShadows, shadowCones, shadowErase], world, sun),
    shadowErase,
    lamps,
    lightPos,
    lightCol,
    lightCount: shown.length,
    field: fieldPicture(world.field),
  }
}

export interface SeaState {
  waveA: number[]
  waveB: number[]
  waveC: number[]
  /** How sheltered each spot is from each wave (see sea.shelterPixels). */
  shelter: SkPicture
}

export interface FrameInput {
  scene: FrameScene
  atlas: FrameAtlas
  boats: BoatImages
  /** Each actor's sprite, by id. */
  images: Record<string, SkImage | null>
  actors: Actor[]
  activeIndex: number
  time: number
  /** Oar stroke frame, 0 or 1. */
  stroke: number
  /** The part of the world in view, in whole art pixels. */
  view: { x: number; y: number; width: number; height: number }
  ui: { newCell?: { c: number; r: number }; selected?: { c: number; r: number; z: number } }
  deep: number
  /** How it's lit right now (fading between times of day). */
  lighting: Lighting
  /** Where sun shadows fall: the time of day it's fading to. */
  sun: SunShadow
  sea: SeaState
}

/** The visible part of the world for a camera, padded and snapped to whole art pixels. */
export function viewFor(
  cam: { x: number; y: number },
  width: number,
  height: number,
  zoom: number,
  anchor: number,
) {
  "worklet"
  return {
    x: Math.floor(cam.x - width / 2 / zoom) - 8,
    y: Math.floor(cam.y - (height * anchor) / zoom) - 8,
    width: Math.ceil(width / zoom) + 17,
    height: Math.ceil(height / zoom) + 17,
  }
}

/** Where a boat's waterline is: on the swell. */
export function boatZ(actor: Actor, time: number, deep: number) {
  "worklet"
  return SEA_LEVEL + swellHeight(actor.u, actor.v, time, deep)
}

/** The colour, normal, height and shadow buffers for one frame. */
export function frameBuffers(input: FrameInput) {
  "worklet"
  const { scene: s, atlas, boats, images, actors: list, activeIndex, time, view, ui } = input
  const viewRect = Skia.XYWHRect(view.x, view.y, view.width, view.height)

  // Characters, the "+" and see-through sprites go between the still sprites, by depth.
  const me = list[activeIndex]
  type Dynamic = {
    depth: number
    actor?: Actor
    fade?: number
    alpha?: number
    marker?: boolean
  }
  const dynamic: Dynamic[] = []
  // The offered sea cell sits in the scene, so land in front of it hides its outline.
  if (ui.newCell) dynamic.push({ depth: ui.newCell.c + ui.newCell.r + 0.5, marker: true })
  for (const actor of list) if (actor.visible) dynamic.push({ depth: actor.u + actor.v, actor })
  for (let i = 0; i < s.fades.length; i++) {
    const f = s.fades[i]!
    let alpha = 1
    if (me && me.visible && me.u + me.v < f.depth + 0.9) {
      const p = worldPoint(me.u, me.v, me.z)
      const overlaps =
        p.x + AVATAR_WIDTH / 2 > f.x &&
        p.x - AVATAR_WIDTH / 2 < f.x + 32 &&
        p.y > f.y &&
        p.y - AVATAR_HEIGHT < f.y + f.h
      if (overlaps) alpha = 0.42
    }
    dynamic.push({ depth: f.depth + 0.0001 * i, fade: i, alpha })
  }
  dynamic.sort((a, b) => a.depth - b.depth)

  const split = (depth: number) => {
    let lo = 0
    let hi = s.depths.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (s.depths[mid]! <= depth) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  const paint = Skia.Paint()
  paint.setAntiAlias(false)

  type Pass = "albedo" | "normal" | "height" | "erase"
  const atlasFor = (pass: Pass) =>
    pass === "normal" ? atlas.normal : pass === "height" ? atlas.height : atlas.albedo

  const run = (canvas: SkCanvas, pass: Pass, from: number, to: number) => {
    if (to <= from) return
    canvas.drawAtlas(
      atlasFor(pass),
      s.srcs.slice(from, to),
      s.xforms.slice(from, to),
      paint,
      BlendMode.Modulate,
      pass === "height" ? s.heightColors.slice(from, to) : undefined,
      sampling,
    )
  }

  const tinted = (color: Float32Array) => {
    const p = Skia.Paint()
    p.setColorFilter(Skia.ColorFilter.MakeBlend(color, BlendMode.SrcIn))
    return p
  }

  const drawActor = (canvas: SkCanvas, pass: Pass, actor: Actor) => {
    const image = images[actor.id]
    if (!image) return
    const boat = actor.boat ? boats[actor.heading]![actor.moving ? input.stroke : 0]! : undefined
    const z = boat ? boatZ(actor, time, input.deep) : actor.z
    const feet = worldPoint(actor.u, actor.v, z)
    const fx = Math.round(feet.x)
    const fy = Math.round(feet.y)
    // Heights rise from the lowest pixel up: a hull's keel sits under the water.
    const bottom = boat ? fy - boat.ay + boat.h : fy + 1
    const base = boat ? z - (bottom - fy) : z
    const imagePaint =
      pass === "normal"
        ? tinted(ACTOR_NORMAL)
        : pass === "height" || pass === "erase"
          ? tinted(Float32Array.of(0, 0, 0, 1))
          : paint
    const left = boat ? fx - boat.ax : fx - AVATAR_WIDTH / 2
    const top = Math.min(boat ? fy - boat.ay : fy, fy + (boat ? BOAT_SEAT.y : 0) - AVATAR_HEIGHT)
    const bounds = Skia.XYWHRect(
      left - 2,
      top - 2,
      (boat ? boat.w : AVATAR_WIDTH) + 4,
      bottom - top + 4,
    )
    if (pass === "height") canvas.saveLayer(undefined, bounds)
    if (boat)
      canvas.drawImageRectOptions(
        boat.back,
        Skia.XYWHRect(0, 0, boat.w, boat.h),
        Skia.XYWHRect(fx - boat.ax, fy - boat.ay, boat.w, boat.h),
        FilterMode.Nearest,
        MipmapMode.None,
        imagePaint,
      )
    const seatX = boat ? fx + BOAT_SEAT.x : fx
    const seatY = boat ? fy + BOAT_SEAT.y : fy
    canvas.save()
    canvas.translate(seatX, 0)
    canvas.scale(actor.facing, 1)
    canvas.drawImageRectOptions(
      image,
      Skia.XYWHRect(0, 0, AVATAR_WIDTH, AVATAR_HEIGHT),
      Skia.XYWHRect(-AVATAR_WIDTH / 2, seatY - AVATAR_HEIGHT + 1, AVATAR_WIDTH, AVATAR_HEIGHT),
      FilterMode.Nearest,
      MipmapMode.None,
      imagePaint,
    )
    canvas.restore()
    if (boat)
      canvas.drawImageRectOptions(
        boat.front,
        Skia.XYWHRect(0, 0, boat.w, boat.h),
        Skia.XYWHRect(fx - boat.ax, fy - boat.ay, boat.w, boat.h),
        FilterMode.Nearest,
        MipmapMode.None,
        imagePaint,
      )
    if (pass === "height") {
      // Paint the heights over the silhouette: 0 at the bottom, rising a pixel per pixel.
      const gradient = Skia.Paint()
      gradient.setBlendMode(BlendMode.SrcIn)
      gradient.setShader(
        Skia.Shader.MakeLinearGradient(
          { x: 0, y: bottom },
          { x: 0, y: bottom - 64 },
          [heightColor(base, 0), heightColor(base, 1)],
          null,
          TileMode.Clamp,
        ),
      )
      canvas.drawRect(bounds, gradient)
      canvas.restore()
    }
  }

  const drawFade = (canvas: SkCanvas, pass: Pass, index: number, alpha: number) => {
    const f = s.fades[index]!
    const color =
      pass === "height" ? f.heightColor : Float32Array.of(1, 1, 1, pass === "albedo" ? alpha : 1)
    canvas.drawAtlas(
      atlasFor(pass),
      [f.src],
      [Skia.RSXform(1, 0, f.x, f.y)],
      paint,
      BlendMode.Modulate,
      [color],
      sampling,
    )
  }

  /**
   * A dashed outline on the water and a "+" floating above it, high enough to show over the
   * land in front. It glows (height pass B = 0) so it reads at night and the water leaves it be.
   */
  const drawMarker = (canvas: SkCanvas, pass: Pass) => {
    const cell = ui.newCell
    if (!cell || pass === "erase") return
    const pulse = Math.floor(time * 2) % 2
    const color =
      pass === "albedo"
        ? Float32Array.of(0.93, 0.98, 0.95, 1)
        : pass === "normal"
          ? Float32Array.of(0.5, 0.93, 0.75, 1)
          : Float32Array.of(0, (SEA_LEVEL + 64) / 255, 0, 1)
    const outline = Skia.Paint()
    outline.setAntiAlias(false)
    outline.setStyle(1)
    outline.setStrokeWidth(1)
    outline.setColor(color)
    outline.setPathEffect(Skia.PathEffect.MakeDash([3, 2], time * 4))
    const path = Skia.Path.Make()
    const corners = [
      [0.1, 0.1],
      [0.9, 0.1],
      [0.9, 0.9],
      [0.1, 0.9],
    ]
    corners.forEach(([du, dv], i) => {
      const p = worldPoint(cell.c + du!, cell.r + dv!, SEA_LEVEL)
      if (i === 0) path.moveTo(p.x, p.y)
      else path.lineTo(p.x, p.y)
    })
    path.close()
    canvas.drawPath(path, outline)
    const centre = worldPoint(cell.c + 0.5, cell.r + 0.5, MARKER_LIFT + pulse)
    const x = Math.round(centre.x)
    const y = Math.round(centre.y)
    const fill = Skia.Paint()
    fill.setAntiAlias(false)
    if (pass === "albedo") {
      // A dark rim so the plus reads over sand and foam alike.
      fill.setColor(Float32Array.of(0.12, 0.22, 0.3, 1))
      canvas.drawRect(Skia.XYWHRect(x - 4, y - 2, 9, 4), fill)
      canvas.drawRect(Skia.XYWHRect(x - 2, y - 4, 4, 9), fill)
    }
    fill.setColor(color)
    canvas.drawRect(Skia.XYWHRect(x - 3, y - 1, 7, 2), fill)
    canvas.drawRect(Skia.XYWHRect(x - 1, y - 3, 2, 7), fill)
  }

  const scenePass = (pass: Pass) =>
    createPicture((canvas) => {
      let from = 0
      for (const d of dynamic) {
        const to = split(d.depth)
        run(canvas, pass, from, to)
        from = Math.max(from, to)
        if (d.actor) drawActor(canvas, pass, d.actor)
        else if (d.fade !== undefined) drawFade(canvas, pass, d.fade, d.alpha ?? 1)
        else if (d.marker) drawMarker(canvas, pass)
      }
      run(canvas, pass, from, s.depths.length)
    }, viewRect)

  const shadow = createPicture((canvas) => {
    canvas.drawColor(Float32Array.of(0, 0, 0, 1))
    const still = s.stillShadows
    if (still.image) canvas.drawImage(still.image, still.x, still.y)
    const shadowPaint = Skia.Paint()
    shadowPaint.setAntiAlias(false)
    for (const actor of list) {
      if (!actor.visible) continue
      const size = actor.boat ? BOAT_CASTER : PLAYER_CASTER
      const z = actor.boat ? boatZ(actor, time, input.deep) : actor.z
      drawCasterShadows(
        canvas,
        shadowPaint,
        { u: actor.u, v: actor.v, z, radius: size.radius, height: size.height },
        s.lamps,
        input.sun,
      )
    }
    canvas.drawPicture(s.shadowErase)
    for (const actor of list) if (actor.visible) drawActor(canvas, "erase", actor)
  }, viewRect)

  return {
    viewRect,
    albedo: scenePass("albedo"),
    normal: scenePass("normal"),
    height: scenePass("height"),
    shadow,
    field: s.field,
    shelter: input.sea.shelter,
  }
}

/** The shader's uniforms, by name, in the order it declares them. */
export function frameUniforms(input: FrameInput): [string, number[]][] {
  "worklet"
  const s = input.scene
  const L = input.lighting
  return [
    ["time", [input.time]],
    ["deep", [input.deep]],
    ["ambient", [L.ambient[0], L.ambient[1], L.ambient[2]]],
    ["sunDir", [L.sunDir[0], L.sunDir[1], L.sunDir[2]]],
    ["sunColor", [L.sunColor[0], L.sunColor[1], L.sunColor[2]]],
    ["lightCount", [s.lightCount]],
    ["lightPos", s.lightPos],
    ["lightCol", s.lightCol],
    ["waveA", input.sea.waveA],
    ["waveB", input.sea.waveB],
    ["waveC", input.sea.waveC],
    ["gradeLow", [L.gradeLow[0], L.gradeLow[1], L.gradeLow[2]]],
    ["gradeHigh", [L.gradeHigh[0], L.gradeHigh[1], L.gradeHigh[2]]],
    ["glintFrom", [L.glintDir[0], L.glintDir[1], L.glintDir[2], L.glintSharpness]],
    ["glintColor", [L.glintColor[0], L.glintColor[1], L.glintColor[2]]],
    ["shadowDepth", [L.shadowDepth]],
    ["waterTint", [L.waterTint[0], L.waterTint[1], L.waterTint[2]]],
  ]
}

/** On top, unlit: the selected cell and who you're steering. */
export function drawOverlay(canvas: SkCanvas, input: FrameInput) {
  "worklet"
  const { ui, actors: list, activeIndex, time } = input
  const me = list[activeIndex]
  const line = Skia.Paint()
  line.setAntiAlias(false)
  line.setStyle(1)
  line.setStrokeWidth(1)
  if (ui.selected) {
    const { c, r, z } = ui.selected
    const inset = 0.04
    const path = Skia.Path.Make()
    const a = worldPoint(c + inset, r + inset, z)
    const b = worldPoint(c + 1 - inset, r + inset, z)
    const e = worldPoint(c + 1 - inset, r + 1 - inset, z)
    const f = worldPoint(c + inset, r + 1 - inset, z)
    path.moveTo(a.x, a.y)
    path.lineTo(b.x, b.y)
    path.lineTo(e.x, e.y)
    path.lineTo(f.x, f.y)
    path.close()
    line.setColor(Float32Array.of(1, 0.9, 0.45, 1))
    canvas.drawPath(path, line)
  }
  if (me && me.visible && list.length > 1) {
    const z = me.boat ? boatZ(me, time, input.deep) : me.z
    const head = worldPoint(me.u, me.v, z + AVATAR_HEIGHT + 4 + (Math.floor(time * 2) % 2))
    const arrow = Skia.Path.Make()
    arrow.moveTo(Math.round(head.x) - 3, Math.round(head.y) - 3)
    arrow.lineTo(Math.round(head.x) + 3, Math.round(head.y) - 3)
    arrow.lineTo(Math.round(head.x), Math.round(head.y))
    arrow.close()
    const fill = Skia.Paint()
    fill.setColor(Float32Array.of(1, 0.9, 0.45, 1))
    canvas.drawPath(arrow, fill)
  }
}
