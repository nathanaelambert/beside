// Option A expansion zones on the canvas: bramble scrub and three-layer mist over every zone that
// is still locked or ready, ghostly landmark silhouettes, compass pins and zoomed-out plaques, and
// the stepped clearing wave when a trail is cleared. Every frame is a pre-baked bitmap switched by
// opacity, so Skia Web (CanvasKit) draws exactly what native does.

import { useMemo } from "react"
import { EXPANSION_ZONES, type ExpansionZoneId } from "@beside/api-client/garden"
import { Group, Image } from "@shopify/react-native-skia"
import { useDerivedValue, type SharedValue } from "react-native-reanimated"

import type { Bitmap } from "./bitmap"
import { recolor } from "./islandPalettes"
import {
  compassPin,
  discoveryBanner,
  MIST_FRAMES,
  REVEAL_STEPS,
  revealFrames,
  zoneOverlay,
  zonePlaque,
  type ZoneOverlay,
} from "./mistArt"
import { isoToScreen, type MapFrame } from "./projection"
import {
  islandLiftAt,
  zoneKey,
  zoneOvergrowthDrawables,
  type Drawable,
  type ZoneState,
} from "./scene"
import { bitmapImage, sampling } from "./skia"
import { landmarkSilhouette, trailheadBarrier } from "./wildsArt"

export interface ZoneReveal {
  zoneId: ExpansionZoneId
  key: string
}

const zoneById = new Map(EXPANSION_ZONES.map((zone) => [zone.id, zone]))

function BitmapImage({
  bitmap,
  x,
  y,
  opacity,
}: {
  bitmap: Bitmap
  x: number
  y: number
  opacity?: SharedValue<number> | number
}) {
  return (
    <Image
      image={bitmapImage(bitmap)}
      x={x}
      y={y}
      width={bitmap.width}
      height={bitmap.height}
      sampling={sampling}
      opacity={opacity}
    />
  )
}

function MistFrame({
  overlay,
  index,
  tick,
  palette,
}: {
  overlay: ZoneOverlay
  index: number
  tick: SharedValue<number>
  palette: number
}) {
  // A slow drift: one step every ~1.1s, ping-ponging through the baked frames.
  const opacity = useDerivedValue<number>(() =>
    Math.floor(tick.value / 9) % MIST_FRAMES === index ? 1 : 0,
  )
  // Cast shadows in the fog frames are veiled ground tones, so they take the island's palette.
  return (
    <BitmapImage
      bitmap={recolor(overlay.mist[index]!, palette)}
      x={overlay.x}
      y={overlay.y}
      opacity={opacity}
    />
  )
}

function LockedZone({
  frame,
  overlay,
  tick,
  palette,
}: {
  frame: MapFrame
  overlay: ZoneOverlay
  tick: SharedValue<number>
  palette: number
}) {
  const zone = zoneById.get(overlay.zone)!
  const silhouette = landmarkSilhouette(overlay.zone)
  const at = isoToScreen(
    frame,
    zone.landmark.u,
    zone.landmark.v,
    islandLiftAt(zone.landmark.u, zone.landmark.v),
  )
  // The zone's grounded thicket (logs, bushes, bramble arches) lies under its mist.
  const thicket = useMemo(() => zoneOvergrowthDrawables(frame, overlay.zone), [frame, overlay.zone])
  return (
    <>
      <BitmapImage bitmap={recolor(overlay.wilds, palette)} x={overlay.x} y={overlay.y} />
      <BitmapImage
        bitmap={silhouette.bitmap}
        x={Math.round(at.x - silhouette.anchorX)}
        y={Math.round(at.y - silhouette.anchorY)}
      />
      {thicket.map((drawable) =>
        drawable.source.type === "bitmap" ? (
          <BitmapImage
            key={drawable.key}
            bitmap={drawable.source.bitmap}
            x={drawable.x}
            y={drawable.y}
          />
        ) : null,
      )}
      {overlay.mist.map((_, index) => (
        <MistFrame key={index} overlay={overlay} index={index} tick={tick} palette={palette} />
      ))}
    </>
  )
}

function RevealStep({
  overlay,
  bitmap,
  index,
  progress,
}: {
  overlay: ZoneOverlay
  bitmap: Bitmap
  index: number
  progress: SharedValue<number>
}) {
  const opacity = useDerivedValue<number>(() =>
    Math.min(REVEAL_STEPS, Math.floor(progress.value * (REVEAL_STEPS + 1))) === index ? 1 : 0,
  )
  return <BitmapImage bitmap={bitmap} x={overlay.x} y={overlay.y} opacity={opacity} />
}

function SteppedFade({
  drawable,
  progress,
  until,
}: {
  drawable: Drawable
  progress: SharedValue<number>
  until: number
}) {
  // Four discrete opacity steps, then gone; the rope drops a pixel per step as it goes.
  const opacity = useDerivedValue(() => {
    const t = Math.min(1, progress.value / until)
    return t >= 1 ? 0 : 1 - Math.floor(t * 4) / 4
  })
  const transform = useDerivedValue(() => [
    { translateY: Math.floor(Math.min(1, progress.value / until) * 4) },
  ])
  if (drawable.source.type !== "bitmap") return null
  return (
    <Group opacity={opacity} transform={transform}>
      <BitmapImage bitmap={drawable.source.bitmap} x={drawable.x} y={drawable.y} />
    </Group>
  )
}

function RevealingZone({
  frame,
  overlay,
  progress,
  props,
}: {
  frame: MapFrame
  overlay: ZoneOverlay
  progress: SharedValue<number>
  /** The zone's grounded props (driftwood, boulders, its landmark), uncovered by the wave. */
  props: readonly Drawable[]
}) {
  const zone = zoneById.get(overlay.zone)!
  const origin = isoToScreen(frame, zone.trailhead.u, zone.trailhead.v)
  const frames = useMemo(
    () => revealFrames(overlay, isoToScreen(frame, zone.trailhead.u, zone.trailhead.v)),
    [overlay, frame, zone],
  )
  const thicket = useMemo(() => zoneOvergrowthDrawables(frame, overlay.zone), [frame, overlay.zone])
  const barrier = trailheadBarrier(
    overlay.zone,
    overlay.zone === "mossback-rise" ? { u: 1, v: 0 } : { u: 0, v: 1 },
    "eligible",
  )
  const barrierDrawable: Drawable = {
    key: `${zoneKey(overlay.zone)}-falling`,
    source: { type: "bitmap", bitmap: barrier.bitmap },
    depth: 0,
    x: Math.round(origin.x - barrier.anchorX),
    y: Math.round(origin.y - barrier.anchorY),
    width: barrier.bitmap.width,
    height: barrier.bitmap.height,
    baseX: Math.round(origin.x),
    baseY: Math.round(origin.y),
    top: 0,
  }
  return (
    <>
      {frames.map((step, index) => (
        <RevealStep
          key={`w${index}`}
          overlay={overlay}
          bitmap={step.wilds}
          index={index}
          progress={progress}
        />
      ))}
      {props.map((drawable) =>
        drawable.source.type === "bitmap" ? (
          <BitmapImage
            key={drawable.key}
            bitmap={drawable.source.bitmap}
            x={drawable.x}
            y={drawable.y}
          />
        ) : null,
      )}
      {thicket.map((drawable) => (
        <SteppedFade key={drawable.key} drawable={drawable} progress={progress} until={0.7} />
      ))}
      {frames.map((step, index) => (
        <RevealStep
          key={`m${index}`}
          overlay={overlay}
          bitmap={step.mist}
          index={index}
          progress={progress}
        />
      ))}
      <SteppedFade drawable={barrierDrawable} progress={progress} until={0.3} />
    </>
  )
}

/**
 * Scrub, thicket props, mist, silhouettes and the clearing wave, drawn over the ground and under
 * every other sprite: a locked zone's grounded props always sit beneath its mist. Only the
 * trailhead barrier (a scene sprite) and the pins and plaques (ZoneMarkers) stand above it.
 */
export function ZoneUnderlay({
  frame,
  ground,
  zones,
  drawables,
  tick,
  reveal,
  revealProgress,
  palette = 0,
}: {
  palette?: number
  frame: MapFrame
  ground: Bitmap
  zones: readonly ZoneState[]
  /** The island's sprites; a revealing zone's grounded props are drawn here, under its mist. */
  drawables: readonly Drawable[]
  tick: SharedValue<number>
  reveal?: ZoneReveal
  revealProgress: SharedValue<number>
}) {
  return (
    <>
      {zones.map(({ zoneId, status }) => {
        const overlay = zoneOverlay(frame, zoneId, ground)
        if (reveal?.zoneId === zoneId)
          return (
            <RevealingZone
              key={`${zoneId}-${reveal.key}`}
              frame={frame}
              overlay={overlay}
              progress={revealProgress}
              props={drawables.filter((d) => d.zoneProp === zoneId)}
            />
          )
        if (status === "unlocked") return null
        return (
          <LockedZone key={zoneId} frame={frame} overlay={overlay} tick={tick} palette={palette} />
        )
      })}
    </>
  )
}

function Pin({
  x,
  y,
  tick,
  visible,
}: {
  x: number
  y: number
  tick: SharedValue<number>
  visible: SharedValue<number>
}) {
  const pin = compassPin()
  const transform = useDerivedValue(() => [
    { translateX: Math.round(x - pin.width / 2) },
    // A calm two-pixel stepped bob.
    { translateY: Math.round(y - pin.height + (Math.floor(tick.value / 4) % 2) * 2) },
  ])
  return (
    <Group transform={transform} opacity={visible}>
      <BitmapImage bitmap={pin} x={0} y={0} />
    </Group>
  )
}

function Plaque({
  bitmap,
  x,
  y,
  zoom,
  scale,
  visible,
}: {
  bitmap: Bitmap
  x: number
  y: number
  zoom: SharedValue<number>
  scale: number
  visible: SharedValue<number>
}) {
  const transform = useDerivedValue(() => [
    { translateX: x },
    { translateY: y },
    { scale: scale / zoom.value },
  ])
  return (
    <Group transform={transform} opacity={visible}>
      <BitmapImage bitmap={bitmap} x={-Math.round(bitmap.width / 2)} y={-bitmap.height} />
    </Group>
  )
}

function Banner({
  bitmap,
  x,
  y,
  zoom,
  scale,
  progress,
}: {
  bitmap: Bitmap
  x: number
  y: number
  zoom: SharedValue<number>
  scale: number
  progress: SharedValue<number>
}) {
  const opacity = useDerivedValue(() => {
    const t = progress.value
    if (t < 0.38 || t >= 1) return 0
    return t > 0.9 ? 0.5 : 1
  })
  const transform = useDerivedValue(() => [
    { translateX: x },
    // Rises into place in three one-pixel steps.
    {
      translateY: y - Math.min(3, Math.floor((progress.value - 0.38) * 24)) * (scale / zoom.value),
    },
    { scale: scale / zoom.value },
  ])
  return (
    <Group transform={transform} opacity={opacity}>
      <BitmapImage bitmap={bitmap} x={-Math.round(bitmap.width / 2)} y={-bitmap.height} />
    </Group>
  )
}

/** Pins over locked trailheads (plaques when zoomed out), and the discovery banner. */
export function ZoneMarkers({
  frame,
  zones,
  drawables,
  tick,
  zoom,
  signScale,
  reveal,
  revealProgress,
}: {
  frame: MapFrame
  zones: readonly ZoneState[]
  drawables: readonly Drawable[]
  tick: SharedValue<number>
  zoom: SharedValue<number>
  signScale: number
  reveal?: ZoneReveal
  revealProgress: SharedValue<number>
}) {
  const near = useDerivedValue<number>(() => (zoom.value > 1.001 ? 1 : 0))
  const far = useDerivedValue<number>(() => 1 - near.value)
  return (
    <>
      {zones.map(({ zoneId, status }) => {
        if (status === "unlocked") return null
        const zone = zoneById.get(zoneId)!
        const barrier = drawables.find((d) => d.key === zoneKey(zoneId))
        const anchor = isoToScreen(frame, zone.trailhead.u, zone.trailhead.v)
        const top = barrier ? barrier.top : anchor.y - 20
        const plaqueAt = isoToScreen(frame, zoneFocusPoint[zoneId].u, zoneFocusPoint[zoneId].v)
        return (
          <Group key={zoneId}>
            {status === "locked" && (
              <Pin x={Math.round(anchor.x)} y={top - 3} tick={tick} visible={near} />
            )}
            <Plaque
              bitmap={zonePlaque(zone.name, status === "eligible")}
              x={Math.round(plaqueAt.x)}
              y={Math.round(plaqueAt.y)}
              zoom={zoom}
              scale={signScale}
              visible={far}
            />
          </Group>
        )
      })}
      {reveal && (
        <Banner
          key={reveal.key}
          bitmap={discoveryBanner(zoneById.get(reveal.zoneId)!.name)}
          x={Math.round(
            isoToScreen(frame, zoneFocusPoint[reveal.zoneId].u, zoneFocusPoint[reveal.zoneId].v).x,
          )}
          y={Math.round(
            isoToScreen(frame, zoneFocusPoint[reveal.zoneId].u, zoneFocusPoint[reveal.zoneId].v).y -
              20,
          )}
          zoom={zoom}
          scale={signScale}
          progress={revealProgress}
        />
      )}
    </>
  )
}

/** Plaques and banners sit over each zone's middle, a little inland of its landmark. */
const zoneFocusPoint: Record<ExpansionZoneId, { u: number; v: number }> = {
  "driftwood-cove": { u: -4, v: 7.2 },
  "mossback-rise": { u: 9.5, v: -3 },
  "gull-point": { u: 21, v: 5.6 },
}
