import { useCallback, useEffect, useRef, useState } from "react"
import { Animated, Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native"
import { useReducedMotion } from "react-native-reanimated"

import { Text } from "@/components/Text"
import { world } from "@/theme/world"
import { loadString, saveString } from "@/utils/storage"

type Box = {
  left: number
  top: number
  right: number
  bottom: number
  height: number
  width: number
}
const spotlightShade = "rgba(23, 38, 28, 0.46)"
const glove = require("@assets/icons/tour-glove.png")

const storageKey = (id: string) => "intro-milestone-followup:" + id

export function useMilestoneHint(id: string | undefined) {
  const [skipped, setSkipped] = useState<string>()
  return {
    active: !!id && skipped !== id && loadString(storageKey(id)) !== "hidden",
    skip: () => {
      if (id) {
        saveString(storageKey(id), "hidden")
        setSkipped(id)
      }
    },
  }
}

/** Measure the *actual* control and overlay in the same window coordinate system. */
export function useMilestoneFocus(active: boolean) {
  const host = useRef<View>(null)
  const target = useRef<View>(null)
  const ticket = useRef(0)
  const invalidate = useCallback(() => {
    ++ticket.current
  }, [])
  const raf = useRef<number | undefined>(undefined)
  const { width, height, fontScale } = useWindowDimensions()
  const [box, setBox] = useState<Box>()
  const measure = useCallback(() => {
    if (!active || raf.current !== undefined) return
    const current = ++ticket.current
    raf.current = requestAnimationFrame(() => {
      raf.current = undefined
      const anchor = target.current,
        wrapper = host.current
      if (!wrapper || !anchor) return
      wrapper.measureInWindow((wx, wy, w, h) => {
        anchor.measureInWindow((x, y, tw, th) => {
          if (ticket.current !== current || target.current !== anchor || host.current !== wrapper)
            return
          const left = Math.max(0, x - wx - 3),
            top = Math.max(0, y - wy - 3)
          const right = Math.min(w, x - wx + tw + 3),
            bottom = Math.min(h, y - wy + th + 3)
          if (w <= 0 || h <= 0 || tw <= 0 || th <= 0 || right <= left || bottom <= top) {
            setBox(undefined)
            return
          }
          const next = { left, top, right, bottom, width: w, height: h }
          setBox((old) =>
            old &&
            old.left === left &&
            old.top === top &&
            old.right === right &&
            old.bottom === bottom &&
            old.width === w &&
            old.height === h
              ? old
              : next,
          )
        })
      })
    })
  }, [active])
  useEffect(() => {
    if (!active) {
      setBox(undefined)
      return
    }
    measure()
    // The board animates into position. Remeasure after that entrance has settled.
    const end = setTimeout(measure, 235)
    return () => {
      invalidate()
      clearTimeout(end)
      if (raf.current !== undefined) cancelAnimationFrame(raf.current)
      raf.current = undefined
    }
  }, [active, measure, width, height, fontScale, invalidate])
  return { host, target, measure, box }
}

export function MilestoneHintSkip({ onPress, testID }: { onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} style={styles.skip}>
      <Text tx="islandTour:skip" style={styles.skipText} />
    </Pressable>
  )
}

/** The entire spotlight, including the glove, is visual-only. Touch and focus reach the original button. */
export function MilestoneFocusOverlay({ box, testID }: { box?: Box; testID: string }) {
  const reduced = useReducedMotion()
  const pulse = useRef(new Animated.Value(0)).current
  useEffect(() => {
    pulse.setValue(0)
    if (reduced) return
    const step = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 520, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 580, useNativeDriver: true }),
      ]),
      { iterations: 2 },
    )
    step.start()
    return () => step.stop()
  }, [pulse, reduced])
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.overlay}
      testID={testID}
    >
      {box && (
        <>
          <View style={[styles.scrim, styles.topBand, { height: box.top }]} />
          <View style={[styles.scrim, styles.bottomBand, { top: box.bottom }]} />
          <View
            style={[
              styles.scrim,
              styles.leftBand,
              { top: box.top, width: box.left, height: box.bottom - box.top },
            ]}
          />
          <View
            style={[
              styles.scrim,
              styles.rightBand,
              { left: box.right, top: box.top, height: box.bottom - box.top },
            ]}
          />
          <Animated.View
            style={[
              styles.halo,
              {
                left: box.left,
                top: box.top,
                width: box.right - box.left,
                height: box.bottom - box.top,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
              },
            ]}
          />
          <Animated.View
            style={[
              styles.hand,
              {
                left: Math.max(box.left, box.right - 49),
                top: box.top + Math.min(22, (box.bottom - box.top) * 0.42),
                transform: [
                  { translateX: pulse.interpolate({ inputRange: [0, 1], outputRange: [3, -2] }) },
                ],
              },
            ]}
          >
            <Image accessible={false} source={glove} resizeMode="contain" style={styles.glove} />
          </Animated.View>
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  bottomBand: { bottom: 0, left: 0, right: 0 },
  glove: { height: 38, width: 48 },
  halo: { borderColor: world.paperEdge, borderRadius: 10, borderWidth: 3, position: "absolute" },
  hand: { position: "absolute" },
  leftBand: { left: 0 },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 12 },
  rightBand: { right: 0 },
  scrim: { backgroundColor: spotlightShade, position: "absolute" },
  skip: { alignSelf: "flex-end", justifyContent: "center", minHeight: 44, paddingHorizontal: 10 },
  skipText: { color: world.forest, fontSize: 14 },
  topBand: { left: 0, right: 0, top: 0 },
})
