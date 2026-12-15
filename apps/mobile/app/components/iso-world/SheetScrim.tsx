import { useRef } from "react"
import { Platform, Pressable, StyleSheet } from "react-native"

import { world } from "@/theme/world"

/**
 * Full-screen sheet backdrop that ignores trailing synthetic clicks on web.
 *
 * Canvas taps resolve synchronously during `pointerup` and mount the sheet before mobile browsers
 * dispatch compatibility `mousedown`/`mouseup`/`click` events at the tap point. Those ghost events
 * do not emit a new `pointerdown`, so arming dismissal on `pointerdown` keeps the opening tap from
 * closing the sheet immediately.
 */
export function SheetScrim({ onClose }: { onClose: () => void }) {
  const armed = useRef(false)
  const webPointer =
    Platform.OS === "web"
      ? {
          onPointerDown: () => {
            armed.current = true
          },
          onPointerCancel: () => {
            armed.current = false
          },
        }
      : undefined

  return (
    <Pressable
      accessible={false}
      style={styles.scrim}
      testID="sheet-scrim"
      {...webPointer}
      onPress={() => {
        if (Platform.OS === "web") {
          if (!armed.current) return
          armed.current = false
        }
        onClose()
      }}
    />
  )
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: world.scrim,
  },
})
