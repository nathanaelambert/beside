// The screen-edge passage overlay. It lives above the island canvas (and survives the island
// swap behind the mist): the boat rows off the left edge, a dithered pixel sea-mist curtain sweeps
// in with "TO <NAME>", then clears off the left edge as the boat rows in from the right to the
// destination mooring. Tapping anywhere skips. Reduced motion is a crisp stepped mist fade.

import { useEffect, useState } from "react"
import { PixelRatio, Pressable, StyleSheet, View } from "react-native"
import { Canvas, Group, Image, ImageShader, Rect } from "@shopify/react-native-skia"
import {
  Easing,
  cancelAnimation,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"

import { translate } from "@/i18n/translate"

import { signScale } from "./archipelago"
import { headingFor, type Heading } from "./archipelagoProps"
import { CURTAIN, curtainEdgeTile, mistBodyTile, passageCard } from "./mistArt"
import {
  ARRIVE_MS,
  arrivalOffset,
  boardingHop,
  boatVisible,
  cardOpacity,
  curtainEdge,
  DEPART_MS,
  departureOffset,
  FADE_MS,
  fadeOpacity,
  type PassagePhase,
} from "./passage"
import { bitmapImage, sampling } from "./skia"
import { PassageBoat } from "./VoyageBoat"
import type { Avatar } from "../pixel-world/avatars"

// Kept out of JSX: the i18n test reads quoted tx props as translation keys.
const repeat = "repeat" as const
const clamp = "clamp" as const

export interface PassageView {
  key: string
  phase: PassagePhase
  destinationName: string
  avatar?: Avatar
}

export function SeaPassage({
  passage,
  zoom,
  reducedMotion,
  onSwap,
  onArrive,
  onSkip,
}: {
  passage: PassageView
  /** Points per art pixel, matching the island canvas during the passage. */
  zoom: number
  reducedMotion: boolean
  onSwap: () => void
  onArrive: () => void
  onSkip: () => void
}) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const progress = useSharedValue(0)
  const phase = passage.phase
  const moving = phase === "departing" || phase === "arriving"

  useEffect(() => {
    if (!moving) return
    const duration = reducedMotion ? FADE_MS : phase === "departing" ? DEPART_MS : ARRIVE_MS
    progress.value = 0
    progress.value = withTiming(1, { duration, easing: Easing.linear })
    const done = setTimeout(phase === "departing" ? onSwap : onArrive, duration)
    return () => {
      clearTimeout(done)
      cancelAnimation(progress)
    }
    // Phase changes drive the timeline; callbacks are stable for a passage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passage.key, phase, reducedMotion])

  const { width, height } = size
  const ratio = PixelRatio.get()
  const pix = Math.max(2, Math.round(zoom * ratio)) / ratio
  const half = width / 2 / zoom
  const offset = useDerivedValue(() =>
    phase === "arriving"
      ? arrivalOffset(progress.value, half)
      : departureOffset(progress.value, half),
  )
  const point = useDerivedValue(() => ({
    x: Math.round((width / 2 + offset.value.x * zoom) * ratio) / ratio,
    y: Math.round((height / 2 + offset.value.y * zoom) * ratio) / ratio,
  }))
  const heading = useDerivedValue<Heading>(() => {
    const t = progress.value
    const before =
      phase === "arriving"
        ? arrivalOffset(Math.max(0, t - 0.02), half)
        : departureOffset(Math.max(0, t - 0.02), half)
    const after =
      phase === "arriving"
        ? arrivalOffset(Math.min(1, t + 0.02), half)
        : departureOffset(Math.min(1, t + 0.02), half)
    const dx = after.x - before.x
    const dy = after.y - before.y
    if (dx === 0 && dy === 0) return phase === "arriving" ? "nw" : "sw"
    return headingFor(dx, dy)
  })
  const visible = useDerivedValue<number>(() =>
    reducedMotion ? 0 : boatVisible(phase, progress.value),
  )
  const hop = useDerivedValue<number>(() => boardingHop(phase, progress.value))

  const edgeX = useDerivedValue(() => Math.round(curtainEdge(phase, progress.value) * width))
  const edgeWidth = CURTAIN.edge * pix
  const edgeTransform = useDerivedValue(() => [
    { translateX: phase === "arriving" ? edgeX.value - edgeWidth : edgeX.value },
    { scale: pix },
  ])
  const bodyTransform = useDerivedValue(() => [
    {
      translateX:
        phase === "arriving" ? edgeX.value - edgeWidth - width * 2 : edgeX.value + edgeWidth,
    },
    { scale: pix },
  ])
  const curtainOpacity = useDerivedValue<number>(() => (reducedMotion ? 0 : 1))
  const fade = useDerivedValue<number>(() =>
    reducedMotion ? fadeOpacity(phase, progress.value) : 0,
  )
  const card = useDerivedValue<number>(() =>
    reducedMotion ? fadeOpacity(phase, progress.value) : cardOpacity(phase, progress.value),
  )
  const cardBitmap = passageCard(passage.destinationName)
  const cardScale = signScale(ratio) * 1.25
  const body = mistBodyTile()
  const edge = curtainEdgeTile(phase !== "arriving")
  const tall = Math.ceil(height / pix) + CURTAIN.tileH

  return (
    <View
      style={StyleSheet.absoluteFill}
      testID="sea-passage"
      onLayout={(event) => setSize(event.nativeEvent.layout)}
    >
      {width > 0 && moving && (
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Group antiAlias={false}>
            <PassageBoat
              point={point}
              heading={heading}
              stroke={progress}
              hop={hop}
              scale={zoom}
              avatar={passage.avatar}
              visible={visible}
            />
            <Group opacity={curtainOpacity}>
              <Group transform={bodyTransform}>
                <Rect x={0} y={0} width={(width * 2) / pix} height={tall}>
                  <ImageShader
                    image={bitmapImage(body)}
                    tx={repeat}
                    ty={repeat}
                    rect={{ x: 0, y: 0, width: CURTAIN.tileW, height: CURTAIN.tileH }}
                    sampling={sampling}
                  />
                </Rect>
              </Group>
              <Group transform={edgeTransform}>
                <Rect x={0} y={0} width={CURTAIN.edge} height={tall}>
                  <ImageShader
                    image={bitmapImage(edge)}
                    tx={clamp}
                    ty={repeat}
                    rect={{ x: 0, y: 0, width: CURTAIN.edge, height: CURTAIN.tileH }}
                    sampling={sampling}
                  />
                </Rect>
              </Group>
            </Group>
            <Group opacity={fade}>
              <Rect x={0} y={0} width={width / pix + 1} height={tall} transform={[{ scale: pix }]}>
                <ImageShader
                  image={bitmapImage(body)}
                  tx={repeat}
                  ty={repeat}
                  rect={{ x: 0, y: 0, width: CURTAIN.tileW, height: CURTAIN.tileH }}
                  sampling={sampling}
                />
              </Rect>
            </Group>
            <Group
              opacity={card}
              transform={[
                { translateX: Math.round(width / 2 - (cardBitmap.width * cardScale) / 2) },
                { translateY: Math.round(height * 0.42) },
                { scale: cardScale },
              ]}
            >
              <Image
                image={bitmapImage(cardBitmap)}
                x={0}
                y={0}
                width={cardBitmap.width}
                height={cardBitmap.height}
                sampling={sampling}
              />
            </Group>
          </Group>
        </Canvas>
      )}
      <Pressable
        testID="sea-passage-skip"
        accessibilityRole="button"
        accessibilityLabel={translate("island:sailing", { name: passage.destinationName })}
        style={StyleSheet.absoluteFill}
        onPress={onSkip}
      />
    </View>
  )
}
