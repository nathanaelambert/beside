/** Dark binding, hem, stitch, dyed checks, mixed checks, and unbleached linen. */
export const picnicClothRamp = [
  "#8c5a4f",
  "#c6a282",
  "#d0b393",
  "#a46659",
  "#bf8773",
  "#c48b74",
  "#d6b894",
  "#d9b997",
] as const

/** Three checks per world tile, so the warp carries across even and odd tiles. */
export function wovenBlanketColor(u: number, v: number, edgeU: number, edgeV: number, hem: number) {
  const [binding, edge, stitch, dyed, mixed, , , linen] = picnicClothRamp
  const nearest = Math.min(edgeU, edgeV)
  if (nearest < hem) {
    if (nearest < hem * 0.47) return binding
    const along = edgeU < edgeV ? v : u
    // Two adjacent steps read as a short stitch, not a second continuous border.
    const step = Math.floor(along * 16) % 5
    return step === 2 || step === 3 ? stitch : edge
  }

  const dyedThreads = (Math.floor(u * 3) % 2) + (Math.floor(v * 3) % 2)
  // Keep the broad checks flat; the native finish adds the smaller weave.
  return dyedThreads === 2 ? dyed : dyedThreads === 1 ? mixed : linen
}

/** Short crossed strands, aligned to the cloth's isometric axes rather than the viewport. */
export function linenGrain(u: number, v: number, hem: boolean) {
  if (hem) return 0 // Give the existing inner stitches their own space.
  const across = Math.floor(v * 32)
  const band = Math.floor(across / 16) % 2
  const warp = (Math.floor(u * 32) + band * 7) % 18
  const weft = across % 16
  if (warp >= 3 && warp <= 8 && (weft === 5 || weft === 6)) return 12
  if (warp >= 4 && warp <= 8 && weft === 7) return -8
  if (band === 0 && (warp === 12 || warp === 13) && weft >= 10 && weft <= 13) return 8
  return 0
}
