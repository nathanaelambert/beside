import type { PixelArt } from "@beside/rewards"

import { world } from "@/theme/world"

export const greetingHopMs = 720

/** One quick hop, held final pose. Pixel positions are snapped by the caller. */
export function greetingLift(progress: number, height: number) {
  "worklet"
  return 4 * progress * (1 - progress) * height
}

export function greetingProgress(startedAt: number) {
  return Math.max(0, Math.min(1, (performance.now() - startedAt) / greetingHopMs))
}

// A compact letterpress balloon, rasterized with the same nearest-neighbor
// sampling as the world. The native announcement is separate from the artwork.
const hello = [
  "x.x......xx..xx......x",
  "x.x.......x...x......x",
  "xxx..xx...x...x..xx..x",
  "x.x.xxxx..x...x.x..x.x",
  "x.x.x.....x...x.x..x..",
  "x.x..xxx..xx..xx.xx..x",
]
export const islandHelloArt: PixelArt = {
  format: "pixel-art",
  palette: {
    o: world.outline,
    p: world.paper,
    x: world.ink,
  },
  pixels: [
    ".oooooooooooooooooooooooo.",
    "oppppppppppppppppppppppppo",
    ...hello.map((row) => `op${row.replaceAll(".", "p")}po`),
    "oppppppppppppppppppppppppo",
    ".ooooooooooppoooooooooooo.",
    "...........opo............",
    "...........oo.............",
  ],
}
