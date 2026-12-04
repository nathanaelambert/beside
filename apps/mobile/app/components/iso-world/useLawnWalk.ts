import { useCallback, useLayoutEffect, useRef, useState } from "react"
import type { MeadowPoint } from "@beside/api-client/garden"
import { useFocusEffect } from "@react-navigation/native"
import { useReducedMotion } from "react-native-reanimated"

import { canFollowWalk, meadowCell, type LawnAccess, type LawnWalk } from "./lawnWalk"

const speed = 110 // Meadow pixels per second.

function remainingRouteOpen(access: LawnAccess | undefined, walk: LawnWalk, from: number) {
  return (
    !!access &&
    walk.route.slice(from).every((point) => canFollowWalk(access, walk, point, walk.returningHome))
  )
}

export function useLawnWalk(access: LawnAccess | undefined, active: boolean) {
  const [feet, setFeet] = useState<MeadowPoint>()
  const [activeWalk, setActiveWalk] = useState<LawnWalk>()
  const frame = useRef<number | undefined>(undefined)
  const nextWaypoint = useRef(1)
  const latest = useRef({ access, active })
  const reducedMotion = useReducedMotion()

  const stop = useCallback(() => {
    if (frame.current === undefined) return
    cancelAnimationFrame(frame.current)
    frame.current = undefined
    setActiveWalk(undefined)
  }, [])
  useFocusEffect(useCallback(() => stop, [stop]))

  const start = activeWalk?.route[0]
  const seat = access?.seat
  const leavingHome = !!start && !!seat && start.x === seat.x && start.y === seat.y
  const positionBlocked =
    !!feet &&
    !(
      access &&
      (activeWalk
        ? canFollowWalk(access, activeWalk, feet, leavingHome || activeWalk.returningHome)
        : access.canEnter(meadowCell(feet)))
    )
  const atDefaultSeat = !feet
  useLayoutEffect(() => {
    latest.current = { access, active }
    if (positionBlocked) {
      stop()
      setFeet(undefined)
      return
    }
    if (!activeWalk) return
    const { route, returningHome } = activeWalk
    const routeSeat = returningHome ? route.at(-1) : atDefaultSeat ? route[0] : undefined
    const seatMoved =
      routeSeat && (access?.seat?.x !== routeSeat.x || access?.seat?.y !== routeSeat.y)
    // Cells already behind the avatar cannot affect the remaining walk.
    if (!active || seatMoved || !remainingRouteOpen(access, activeWalk, nextWaypoint.current))
      stop()
  }, [access, active, activeWalk, atDefaultSeat, positionBlocked, stop])

  function walk(target: LawnWalk, onArrival?: () => void) {
    const { route, returningHome } = target
    const goal = route.at(-1)!
    if (
      frame.current !== undefined ||
      !latest.current.active ||
      !remainingRouteOpen(latest.current.access, target, 1)
    )
      return
    const finish = () => {
      setFeet(returningHome ? undefined : goal)
      onArrival?.()
    }
    if (reducedMotion) {
      finish()
      return
    }

    const lengths = route
      .slice(1)
      .map((point, i) => Math.hypot(point.x - route[i]!.x, point.y - route[i]!.y))
    const started = performance.now()
    let segment = 0
    let distanceTravelled = 0
    nextWaypoint.current = 1
    setActiveWalk(target)
    const advance = () => {
      if (frame.current === undefined) return
      const { access, active } = latest.current
      // A delayed frame can skip several waypoints. Validate them before advancing or finishing.
      if (!active || !remainingRouteOpen(access, target, segment + 1)) {
        stop()
        return
      }
      const distance = ((performance.now() - started) * speed) / 1000
      while (segment < lengths.length && distance >= distanceTravelled + lengths[segment]!) {
        distanceTravelled += lengths[segment++]!
      }
      if (segment === lengths.length) {
        frame.current = undefined
        finish()
        setActiveWalk(undefined)
        return
      }
      nextWaypoint.current = segment + 1
      const a = route[segment]!
      const b = route[segment + 1]!
      const t = (distance - distanceTravelled) / lengths[segment]!
      setFeet({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      frame.current = requestAnimationFrame(advance)
    }
    frame.current = requestAnimationFrame(advance)
  }

  return {
    feet: positionBlocked ? undefined : feet,
    walking: !!activeWalk,
    walk,
    stop,
  }
}
