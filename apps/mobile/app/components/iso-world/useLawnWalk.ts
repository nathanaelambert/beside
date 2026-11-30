import { useCallback, useRef, useState } from "react"
import type { MeadowPoint } from "@beside/api-client/garden"
import { useFocusEffect } from "@react-navigation/native"
import { useReducedMotion } from "react-native-reanimated"

const speed = 110 // Meadow pixels per second.

export function useLawnWalk() {
  const [feet, setFeet] = useState<MeadowPoint>()
  const [walking, setWalking] = useState(false)
  const frame = useRef<number | undefined>(undefined)
  const reducedMotion = useReducedMotion()

  useFocusEffect(
    useCallback(
      () => () => {
        if (frame.current === undefined) return
        cancelAnimationFrame(frame.current)
        frame.current = undefined
        setWalking(false)
      },
      [],
    ),
  )

  function walk(route: readonly MeadowPoint[]) {
    const goal = route.at(-1)
    if (!goal || frame.current !== undefined) return
    if (reducedMotion) {
      setFeet(goal)
      return
    }

    const lengths = route
      .slice(1)
      .map((point, i) => Math.hypot(point.x - route[i]!.x, point.y - route[i]!.y))
    const started = performance.now()
    let segment = 0
    let distanceTravelled = 0
    setWalking(true)
    const advance = () => {
      const distance = ((performance.now() - started) * speed) / 1000
      while (segment < lengths.length && distance >= distanceTravelled + lengths[segment]!) {
        distanceTravelled += lengths[segment++]!
      }
      if (segment === lengths.length) {
        frame.current = undefined
        setFeet(goal)
        setWalking(false)
        return
      }
      const a = route[segment]!
      const b = route[segment + 1]!
      const t = (distance - distanceTravelled) / lengths[segment]!
      setFeet({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      frame.current = requestAnimationFrame(advance)
    }
    frame.current = requestAnimationFrame(advance)
  }

  return { feet, walking, walk }
}
