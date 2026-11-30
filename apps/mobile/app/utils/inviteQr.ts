import type { PixelArt } from "@beside/rewards"
import { encode } from "uqr"

import inviteLinks from "../../invite-links.json"

export function inviteUrl(inviteCode: string, origin = `https://${inviteLinks.host}`) {
  return `${origin}/join/${encodeURIComponent(inviteCode)}`
}

export function inviteQrArt(url: string): PixelArt {
  const { data } = encode(url, { ecc: "M", border: 4 })
  return {
    format: "pixel-art",
    palette: { x: "#000" },
    // Leave light modules transparent so they share one continuous white surface.
    pixels: data.map((row) => row.map((dark) => (dark ? "x" : ".")).join("")),
  }
}
