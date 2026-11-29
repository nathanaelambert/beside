// The lighting shader, compiled. Its source and what it does: see litSource.ts.

import { Skia } from "@shopify/react-native-skia"

import { litSource } from "./litSource"

export { MAX_LIGHTS } from "./litSource"

const effect = Skia.RuntimeEffect.Make(litSource)
if (!effect) throw new Error("The island's lighting shader didn't compile.")
export const litEffect = effect
