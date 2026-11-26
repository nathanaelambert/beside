import { StyleSheet, View } from "react-native"
import { Gesture, GestureDetector } from "react-native-gesture-handler"
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"

import { world } from "@/theme/world"

import { stickVector } from "./islandMotion"

const RING = 112
const KNOB = 48
const RADIUS = (RING - KNOB) / 2

/**
 * A thumb stick. Dragging writes a direction into `stick`; letting go (even after a brief
 * press) calls `onRelease`, which is how the player enters whatever they're standing on.
 */
export function Joystick({
  stick,
  onRelease,
  disabled,
}: {
  stick: SharedValue<{ x: number; y: number }>
  onRelease: () => void
  disabled?: boolean
}) {
  const knobX = useSharedValue(0)
  const knobY = useSharedValue(0)
  const pressed = useSharedValue(0)
  const pan = Gesture.Pan()
    .enabled(!disabled)
    .minDistance(0)
    .onBegin(() => {
      pressed.value = withTiming(1, { duration: 80 })
    })
    .onUpdate((e) => {
      const v = stickVector(e.translationX, e.translationY, RADIUS)
      knobX.value = v.knobX
      knobY.value = v.knobY
      stick.value = { x: v.x, y: v.y }
    })
    .onFinalize(() => {
      stick.value = { x: 0, y: 0 }
      knobX.value = withTiming(0, { duration: 90 })
      knobY.value = withTiming(0, { duration: 90 })
      pressed.value = withTiming(0, { duration: 120 })
      runOnJS(onRelease)()
    })
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knobX.value }, { translateY: knobY.value }],
  }))
  const ringStyle = useAnimatedStyle(() => ({ opacity: 0.72 + pressed.value * 0.2 }))
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        testID="island-joystick"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Joystick. Drag to walk, let go to go inside."
        style={[styles.ring, ringStyle, disabled && styles.disabled]}
      >
        <View style={styles.cross} pointerEvents="none" />
        <Animated.View style={[styles.knob, knobStyle]} pointerEvents="none" />
      </Animated.View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  cross: {
    borderColor: world.line,
    borderRadius: RING / 2,
    borderWidth: 1,
    height: RING - 28,
    position: "absolute",
    width: RING - 28,
  },
  disabled: { opacity: 0.3 },
  knob: {
    backgroundColor: world.forest,
    borderColor: world.onForest,
    borderRadius: KNOB / 2,
    borderWidth: 3,
    height: KNOB,
    width: KNOB,
  },
  ring: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.forest,
    borderRadius: RING / 2,
    borderWidth: 2,
    height: RING,
    justifyContent: "center",
    width: RING,
  },
})
