// Offline renders of the island's water, for judging how it looks and moves without a device.
// Runs the app's own frame code (components/island/frame.ts) and shader through CanvasKit.

import fs from "fs"
import path from "path"

import type { Actor, FrameInput } from "@/components/island/frame"
import type { Wave } from "@/components/island/sea"

// CanvasKit checks arguments with instanceof, so it must live in the same realm as the code
// calling it: load it here (not in the test environment) before requiring anything that uses
// Skia, then require the app's modules inside the test.
/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */
beforeAll(async () => {
  // Expo's TextDecoder polyfill can't do UTF-16, which CanvasKit wants; Node's can.
  ;(global as any).TextDecoder = require("util").TextDecoder
  const CanvasKitInit = require("canvaskit-wasm/bin/full/canvaskit")
  ;(global as any).CanvasKit = await CanvasKitInit({})
})

const OUT = process.env.PREVIEW_OUT ?? "/tmp/water-preview"
const ASSETS = path.join(__dirname, "../../assets/isometric")
const SCALE = 3

let Skia: any

function load(file: string) {
  const data = Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS, file))))
  return Skia.Image.MakeImageFromEncoded(data)!
}

function save(image: any, file: string) {
  fs.writeFileSync(path.join(OUT, file), Buffer.from(image.encodeToBytes()))
}

test("water preview", () => {
  const skia = require("@shopify/react-native-skia")
  Skia = skia.Skia
  const { FilterMode, MipmapMode, TileMode } = skia
  const frame: typeof import("@/components/island/frame") = require("@/components/island/frame")
  const { boatImages, drawOverlay, fieldPicture, frameBuffers, frameUniforms } = frame
  const { prepareScene, viewFor } = frame
  const sea: typeof import("@/components/island/sea") = require("@/components/island/sea")
  const { shelterPixels, waveUniforms } = sea
  const terrains: typeof import("@/components/island/terrain") = require("@/components/island/terrain")
  const { cellKey, doorstep, generateTerrain } = terrains
  const worlds: typeof import("@/components/island/world") = require("@/components/island/world")
  const { buildWorld, worldPoint } = worlds
  const {
    artImage,
  }: typeof import("@/components/iso-world/skia") = require("@/components/iso-world/skia")
  const {
    avatars,
  }: typeof import("@/components/pixel-world/avatars") = require("@/components/pixel-world/avatars")
  const {
    litSource,
  }: typeof import("@/components/tiles/litSource") = require("@/components/tiles/litSource")
  fs.mkdirSync(OUT, { recursive: true })
  // Compile here first, so a mistake in the shader prints CanvasKit's error.
  const ck = (global as unknown as { CanvasKit: any }).CanvasKit
  const errors: string[] = []
  const effect = ck.RuntimeEffect.Make(litSource, (e: string) => errors.push(e))
  void effect
  if (!effect) {
    const lines = litSource.split("\n")
    const numbered = errors
      .join("\n")
      .replace(/(\d+): /g, (m, n) => `${n}: [${lines[Number(n) - 1]?.trim()}] `)
    throw new Error(`shader:\n${numbered}`)
  }
  // PREVIEW_PATCH="find=>replace" swaps a line of the shader, for experiments.
  let source = litSource
  for (const patch of (process.env.PREVIEW_PATCH ?? "").split("@@").filter(Boolean)) {
    const [find, replace] = patch.split("=>")
    if (!source.includes(find!)) throw new Error(`patch not found: ${find}`)
    source = source.replace(find!, replace!)
  }
  const litEffect = Skia.RuntimeEffect.Make(source)

  const seed = Number(process.env.PREVIEW_SEED ?? 3)
  const terrain = generateTerrain(seed)
  const island = { id: "home", kind: "mine" as const, terrain, offset: { c: 0, r: 0 }, light: true }
  const world = buildWorld([island])
  const atlas = {
    albedo: load("albedo/spritesheet.png"),
    normal: load("normal/spritesheet.png"),
    height: load("height/spritesheet.png"),
  }
  // PREVIEW_LIGHT=day|dusk|night picks the time of day.
  const lightings: typeof import("@/components/tiles/lighting") = require("@/components/tiles/lighting")
  const presets: Record<string, typeof lightings.DAY> = {
    day: lightings.DAY,
    dusk: lightings.DUSK,
    night: lightings.NIGHT,
  }
  const lighting = presets[String(process.env.PREVIEW_LIGHT ?? "day")]!
  const scene = prepareScene(world, atlas, lighting)
  const boats = boatImages()

  // Look at the front-most stretch of coast: the shore cell nearest the viewer.
  const land = Object.entries(terrain.columns as Record<string, { height: number }>)
    .filter(([, c]) => c.height > 0)
    .map(([key]) => key.split(",").map(Number) as [number, number])
  const front = land.reduce((best, cell) => (cell[0] + cell[1] > best[0] + best[1] ? cell : best))
  const focus = {
    u: process.env.PREVIEW_U ? Number(process.env.PREVIEW_U) : front[0] - 1,
    v: process.env.PREVIEW_V ? Number(process.env.PREVIEW_V) : front[1] - 1,
  }
  const door = doorstep(terrain)
  const actors: Actor[] = [
    {
      id: "walker",
      u: focus.u + 0.5,
      v: focus.v + 0.5,
      z: 8,
      facing: 1,
      boat: false,
      heading: "se",
      look: 1,
      moving: false,
      visible: !!terrain.columns[cellKey(Math.floor(focus.u), Math.floor(focus.v))],
    },
    {
      id: "sailor",
      u: front[0] + 3.5,
      v: front[1] + 0.5,
      z: 0,
      facing: -1,
      boat: true,
      heading: "sw",
      look: 4,
      moving: false,
      visible: true,
    },
  ]
  void door
  const images = {
    walker: artImage(avatars[0]!.frames.idle),
    sailor: artImage(avatars[1]!.frames.idle),
  }

  // Waves as "angle@arrival~half~offset" (degrees; seconds when the crest reaches the focus;
  // half the segment's length in cells, default 5; how far its middle is from the focus across
  // its direction, default 0), up to three, e.g. PREVIEW_WAVES="289@3;109@3.5~3~2".
  // Each has been growing for 6 s when it arrives.
  const spec: string = process.env.PREVIEW_WAVES ?? `${process.env.PREVIEW_ANGLE ?? 200}@3`
  const slots: (Wave | undefined)[] = [undefined, undefined, undefined]
  if (!process.env.PREVIEW_CALM)
    spec.split(";").forEach((entry, i) => {
      const [head, half = "5", offset = "0"] = entry.split("~")
      const [deg, at] = head!.split("@").map(Number) as [number, number]
      const angle = deg * (Math.PI / 180)
      const dir: [number, number] = [Math.cos(angle), Math.sin(angle)]
      const hit = (focus.u + 0.5) * dir[0] + (focus.v + 0.5) * dir[1]
      const across = -(focus.u + 0.5) * dir[1] + (focus.v + 0.5) * dir[0]
      const speed = 1.6
      slots[i] = {
        dir,
        s0: hit - speed * 9,
        t0: at - 9,
        speed,
        amp: 5,
        mid: across + Number(offset),
        half: Number(half),
        end: hit + 40,
      }
    })
  const seaState = {
    ...waveUniforms(slots),
    shelter: fieldPicture(world.field, shelterPixels(world.field, slots)),
  }

  // The phone's island view by default: 411 x 740 points.
  const width = Number(process.env.PREVIEW_W ?? 411)
  const height = Number(process.env.PREVIEW_H ?? 740)
  const zoom = Number(process.env.PREVIEW_ZOOM ?? 2)
  const cam = worldPoint(focus.u + 0.5, focus.v + 0.5, 18)
  const view = viewFor(cam, width, height, zoom, 0.55)

  const render = (time: number, day = 1) => {
    const input: FrameInput = {
      scene,
      atlas,
      boats,
      images,
      actors,
      activeIndex: 0,
      time,
      stroke: 0,
      view,
      ui: {},
      deep: Number(process.env.PREVIEW_DEEP ?? 0),
      lighting: day < 0.5 ? lightings.NIGHT : lighting,
      sun: lighting,
      sea: seaState,
    }
    const buffers = frameBuffers(input)
    const pics = [
      buffers.albedo,
      buffers.normal,
      buffers.height,
      buffers.shadow,
      buffers.field,
      buffers.shelter,
    ]
    const children = pics.map((pic) => {
      const surface = Skia.Surface.MakeOffscreen(view.width, view.height)!
      const canvas = surface.getCanvas()
      canvas.translate(-view.x, -view.y)
      canvas.drawPicture(pic)
      surface.flush()
      return surface
        .makeImageSnapshot()
        .makeShaderOptions(
          TileMode.Decal,
          TileMode.Decal,
          FilterMode.Nearest,
          MipmapMode.None,
          Skia.Matrix().translate(view.x, view.y),
        )
    })
    const flat = frameUniforms(input).flatMap(([, value]) => value)
    const lit = Skia.Paint()
    lit.setShader(litEffect.makeShaderWithChildren(flat, children))
    const frame = Skia.Surface.MakeOffscreen(view.width, view.height)!
    const fc = frame.getCanvas()
    fc.translate(-view.x, -view.y)
    fc.drawRect(Skia.XYWHRect(view.x, view.y, view.width, view.height), lit)
    frame.flush()
    const image = frame.makeImageSnapshot()
    const out = Skia.Surface.MakeOffscreen(view.width * SCALE, view.height * SCALE)!
    const oc = out.getCanvas()
    oc.scale(SCALE, SCALE)
    oc.drawImageRectOptions(
      image,
      Skia.XYWHRect(0, 0, view.width, view.height),
      Skia.XYWHRect(0, 0, view.width, view.height),
      FilterMode.Nearest,
      MipmapMode.None,
      null,
    )
    oc.translate(-view.x, -view.y)
    drawOverlay(oc, input)
    out.flush()
    return out.makeImageSnapshot()
  }

  const times: number[] = (process.env.PREVIEW_TIMES ?? "0,1,2,2.5,3,3.25,3.5,3.75,4,4.5,5,6")
    .split(",")
    .map(Number)
  times.forEach((t, i) => save(render(t), `frame-${String(i).padStart(2, "0")}.png`))
  save(render(Number(process.env.PREVIEW_NIGHT_AT ?? 3.3), 0.08), "night.png")
})
