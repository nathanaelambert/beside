import type { ViewStyle } from "react-native"

import { worldShape } from "@/theme/world"

/**
 * In a wide browser window, island bottom sheets lift off the window's bottom edge and become
 * fully outlined floating cards: a sheet glued to the bottom of a desktop window reads as cut off.
 */
export const wideSheet: ViewStyle = {
  borderBottomWidth: 2,
  borderRadius: worldShape.sheetRadius,
  boxShadow: "0 18px 44px rgba(23, 38, 28, 0.34), 0 4px 0 rgba(59, 42, 46, 0.18)",
  marginBottom: 28,
  maxHeight: "84%",
}
