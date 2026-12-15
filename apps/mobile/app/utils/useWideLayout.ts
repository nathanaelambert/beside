import { Platform, useWindowDimensions } from "react-native"

/** Narrowest browser window that gets the framed desktop layout. */
export const WIDE_LAYOUT_MIN_WIDTH = 768
/** Shorter windows (a phone held sideways) keep the full-bleed phone layout. */
export const WIDE_LAYOUT_MIN_HEIGHT = 560

/** Whether a window this size gets the framed desktop layout. Native always keeps the phone layout. */
export function isWideLayout(width: number, height: number, os: string = Platform.OS) {
  return os === "web" && width >= WIDE_LAYOUT_MIN_WIDTH && height >= WIDE_LAYOUT_MIN_HEIGHT
}

/**
 * Beside is designed for phones. In a desktop or tablet browser, page screens float as framed cards
 * over the island and bottom sheets lift off the window edge, instead of stretching edge to edge.
 */
export function useWideLayout() {
  const { width, height } = useWindowDimensions()
  return { wide: isWideLayout(width, height), width, height }
}
