import jsQR from "jsqr"

import { inviteQrArt, inviteUrl } from "./inviteQr"

it.each([
  [undefined, "https://beside-mobile.vercel.app"],
  [
    "https://beside-mobile-git-showcase-example-team.vercel.app",
    "https://beside-mobile-git-showcase-example-team.vercel.app",
  ],
  ["http://localhost:8081", "http://localhost:8081"],
])("encodes an exact, scannable byte-mode invite URL for %s", (origin, expectedOrigin) => {
  const url = inviteUrl("forest/island+1?☀", origin)
  const expectedUrl = `${expectedOrigin}/join/forest%2Fisland%2B1%3F%E2%98%80`
  expect(url).toBe(expectedUrl)

  const { pixels } = inviteQrArt(url)
  const quietZone = 4
  for (const [y, row] of pixels.entries()) {
    expect(row).toHaveLength(pixels.length)
    expect(row.slice(0, quietZone)).toBe("....")
    expect(row.slice(-quietZone)).toBe("....")
    if (y < quietZone || y >= pixels.length - quietZone) expect(row).toMatch(/^\.+$/)
  }

  // Rasterize the same modules drawn by PixelArtSprite for an independent scanner.
  const scale = 5
  const size = pixels.length * scale
  const rgba = new Uint8ClampedArray(size * size * 4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (pixels[Math.floor(y / scale)][Math.floor(x / scale)] === "x") {
        const offset = (y * size + x) * 4
        rgba.fill(0, offset, offset + 3)
      }
    }
  }
  const decoded = jsQR(rgba, size, size, { inversionAttempts: "dontInvert" })
  expect(decoded?.data).toBe(expectedUrl)
  expect(decoded?.chunks.map((chunk) => chunk.type)).toEqual(["byte"])
})
