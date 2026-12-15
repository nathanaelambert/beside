// Pixel art for the island's interactive landmarks ("island = interface"): the lighthouse that
// stands for the whole Home Base, the village notice board, the friends' mailbox, and the
// delivery crates that hold new oaks and rewards. Same rules as props.ts: procedural, warm
// top-left light, crisp 1px outline, no anti-aliasing. Every sprite has a fixed size per
// variant, so animation frames and counts never move the anchor.

import type { PixelArt } from "@beside/rewards"

import { createBitmap, hash, noise, outline, put, type Bitmap } from "./bitmap"
import { harborLamp, harborTimber } from "./harborArt"
import { fillPolygon, roofColors, type Point, type Sprite } from "./props"

const OUTLINE = "#3b2a2e"

/** Highlight → deep shadow. */
const plaster = ["#f8f0dc", "#efe3c8", "#e4d5b6", "#d9c9a8", "#bba98a"] as const
const clay = [
  roofColors.clay[4],
  roofColors.clay[3],
  roofColors.clay[2],
  roofColors.clay[1],
  roofColors.clay[0],
] as const
/** Cylinder light band → clay tone, so stripes and the cupola stay a saturated terracotta. */
const clayBand = [1, 1, 2, 3, 4] as const
const stone = ["#dbd4b7", "#b5b49a", "#8b9480", "#66746b", "#4d5b58"] as const
const moss = ["#a3bf6e", "#7d9c4f", "#62823f", "#4f6b36"] as const
const iron = { light: "#6e5a4c", mid: "#5a4a40", dark: harborLamp.metal, deep: "#2e2628" }
const brass = { light: "#efd06e", mid: "#db9d46", dark: "#945125" }
const ink = "#7d6450"
const tack = { red: "#c8573a", brass: brass.light }
const teal = { light: "#8cc4bd", lit: "#5aa0a3", mid: "#3f8088", shade: "#2f6670" }
const ribbon = { light: "#ec9aa6", mid: "#c4677b", seal: "#f6d77a" }
const parchment = { light: "#f6ecd4", mid: "#efe3c8", shade: "#d9c9a8" }
const oakLeaves = ["#39543a", "#546e3d", "#78934a", "#a1b959", "#d4d98a"] as const
const soil = { dark: "#3a2820", mid: "#584032", light: "#7f5337" }

export type FixtureKind = "lighthouse" | "bulletin" | "mailbox" | "crate"
export type CrateKind = "oak" | "reward"

const cache = new Map<string, Sprite>()

function cached(key: string, draw: () => Sprite): Sprite {
  let sprite = cache.get(key)
  if (!sprite) {
    sprite = draw()
    cache.set(key, sprite)
  }
  return sprite
}

/** A three-pixel grass tuft rooted at (x, y), lit from the left. */
function tuft(bitmap: Bitmap, x: number, y: number, tall = false) {
  put(bitmap, x - 1, y, moss[2])
  put(bitmap, x, y, moss[1])
  put(bitmap, x + 1, y, moss[3])
  put(bitmap, x, y - 1, moss[0])
  put(bitmap, x - 1, y - 1, moss[1])
  if (tall) put(bitmap, x + 1, y - 2, moss[0])
}

/** Light bands across a cylinder: 0 highlight … 4 deep shade, with the sun on the left. */
function cylinderBand(nx: number) {
  if (nx < -0.85) return 1
  if (nx < -0.45) return 0
  if (nx < -0.05) return 1
  if (nx < 0.4) return 2
  if (nx < 0.75) return 3
  return 4
}

// --- Lighthouse ------------------------------------------------------------------------------

const LIGHTHOUSE = { W: 32, H: 56, cx: 16, capY: 44, plinthR: 11.5, plinthH: 4 }

/**
 * The Home Base lighthouse: an octagonal mossy plinth, a tapered plaster tower with two clay
 * stripes and a south-west door, an iron gallery, a glowing lantern room and a clay cupola.
 * `beaconFrame` 1 brightens the flame and adds pale-gold glints, for a slow cozy pulse.
 * Anchor = ground centre of the plinth.
 */
export function lighthouseSprite(beaconFrame: 0 | 1 = 0): Sprite {
  return cached(`lighthouse-${beaconFrame}`, () => drawLighthouse(beaconFrame))
}

function drawLighthouse(beaconFrame: 0 | 1): Sprite {
  const { W, H, cx, capY, plinthR, plinthH } = LIGHTHOUSE
  const bitmap = createBitmap(W, H)
  const bright = beaconFrame === 1

  // Plinth: three front faces of an octagon, then its mossy cap.
  const vertex = (k: number, y: number): Point => {
    const a = ((22.5 + 45 * k) * Math.PI) / 180
    return [cx + plinthR * Math.cos(a), y + plinthR * 0.5 * Math.sin(a)]
  }
  const faceTones = [
    [stone[2], stone[3], stone[4]],
    [stone[1], stone[2], stone[3]],
    [stone[0], stone[1], stone[2]],
  ] as const
  for (let k = 0; k < 3; k++) {
    const [ax, ay] = vertex(k, capY)
    const [bx, by] = vertex(k + 1, capY)
    const [edge, block, mortar] = faceTones[k]!
    for (let x = Math.floor(Math.min(ax, bx)); x < Math.ceil(Math.max(ax, bx)); x++) {
      const t = Math.max(0, Math.min(1, (x + 0.5 - ax) / (bx - ax)))
      const top = Math.round(ay + t * (by - ay))
      for (let dy = 0; dy <= plinthH; dy++) {
        const joint = (x + (dy > 2 ? 2 : 0)) % 5 === 0
        let color: string = dy === 0 ? edge : dy === 2 || joint ? mortar : block
        // Moss creeps down from the cap on the sunny faces.
        if (dy <= 1 && k > 0 && hash(x, dy, 17) > 0.72) color = dy === 0 ? moss[1] : moss[2]
        if (dy === plinthH) color = mortar
        put(bitmap, x, top + dy, color)
      }
    }
  }
  const cap = Array.from({ length: 8 }, (_, k) => vertex(k, capY))
  fillPolygon(bitmap, cap, (x, y) => {
    const n = noise(x, y, 3, 7)
    if (n > 0.66) return n > 0.8 ? moss[0] : moss[1]
    const front = y + 0.5 - capY
    const left = x + 0.5 - cx
    if (front > 3.5 && left < 2) return stone[0]
    return hash(x, y, 23) > 0.85 ? stone[2] : stone[1]
  })

  // Tower: a tapered cylinder standing on the cap.
  const galleryY = 19
  const rTop = 4.6
  const rBase = 7.2
  for (let y = galleryY; y <= capY + 4; y++) {
    const t = Math.max(0, Math.min(1, (y - galleryY) / (capY - galleryY)))
    const r = rTop + (rBase - rTop) * t
    for (let x = 0; x < W; x++) {
      const nx = (x + 0.5 - cx) / r
      if (Math.abs(nx) >= 1) continue
      const h = capY + r * 0.42 * Math.sqrt(1 - nx * nx) - (y + 0.5)
      if (h < 0) continue
      const band = cylinderBand(nx)
      let color: string = plaster[band]!
      if (h < 1.5) color = stone[Math.min(4, band + 1)]!
      else if ((h >= 9 && h < 12) || (h >= 17.5 && h < 20.5)) color = clay[clayBand[band]!]!
      // Arched timber door, turned a little to the south-west.
      const dn = (nx + 0.36) / 0.27
      if (Math.abs(dn) < 1 && h < 7.8 - 2.2 * dn * dn) {
        const frame = Math.abs(dn) > 0.6 || h > 6.4 - 2.2 * dn * dn
        color = frame ? soil.dark : x % 2 === 0 ? harborTimber.mid : harborTimber.shade
        if (!frame && dn > 0.15 && h > 3 && h < 4) color = brass.light
      }
      // Slit window between the stripes.
      if (Math.abs(nx - 0.14) < 0.09 && h >= 13.2 && h < 16) color = iron.deep
      if (Math.abs(nx - 0.14) < 0.09 && h >= 12.6 && h < 13.2) color = plaster[0]
      put(bitmap, x, y, color)
    }
  }
  // Stone step in front of the door.
  for (let x = 11; x <= 15; x++) {
    put(bitmap, x, 47, x === 15 ? stone[1] : stone[0])
    put(bitmap, x, 48, x === 15 ? stone[3] : stone[2])
  }
  tuft(bitmap, 5, capY + 6)
  tuft(bitmap, 10, capY + 9, true)
  tuft(bitmap, 26, capY + 7)
  tuft(bitmap, 21, capY + 10)

  // Corbels under the gallery.
  for (let x = cx - 6; x < cx + 6; x++) {
    put(bitmap, x, galleryY + 2, x % 2 === 0 ? iron.dark : stone[3])
    if (x % 2 === 0 && x > cx - 6 && x < cx + 5) put(bitmap, x, galleryY + 3, iron.dark)
  }
  // Gallery deck.
  const ellipse = (y0: number, rx: number, ry: number, color: (x: number) => string) => {
    for (let y = Math.floor(y0 - ry); y <= Math.ceil(y0 + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const ex = (x + 0.5 - cx) / rx
        const ey = (y + 0.5 - y0) / ry
        if (ex * ex + ey * ey <= 1) put(bitmap, x, y, color(x))
      }
  }
  ellipse(galleryY + 1.5, 8.2, 2.4, () => iron.dark)
  ellipse(galleryY + 0.5, 8.2, 2.4, (x) => (x < cx - 2 ? stone[1] : stone[2]))

  // Railing: the back half sits behind the lantern room.
  const railY = galleryY - 2
  const rail = (front: boolean) => {
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2
      if (Math.sin(a) > 0 !== front) continue
      const x = Math.floor(cx + 7.6 * Math.cos(a))
      put(bitmap, x, Math.floor(railY + 0.5 + 2.4 * Math.sin(a)), front ? iron.dark : iron.mid)
    }
  }
  rail(false)

  // Lantern room: iron frame, glazing and the flame.
  const lanternTop = 11
  for (let y = lanternTop; y < galleryY; y++)
    for (let x = cx - 4; x < cx + 4; x++) {
      const c = x - (cx - 4)
      let color: string
      if (y === lanternTop) color = c < 3 ? iron.light : iron.mid
      else if (y >= galleryY - 2) color = c < 3 ? iron.mid : iron.dark
      else if (c === 0 || c === 2 || c === 5 || c === 7) color = c < 3 ? iron.mid : iron.dark
      else {
        const center = c === 3 || c === 4
        color = bright ? (center ? "#ffd77f" : "#f6d77a") : center ? "#f4bb65" : harborLamp.amber
        if (y === galleryY - 3) color = bright ? harborLamp.amber : harborLamp.ember
      }
      put(bitmap, x, y, color)
    }
  // Flame core.
  const flameY = lanternTop + 2
  put(bitmap, cx - 1, flameY + 1, bright ? "#fff4cf" : harborLamp.flame)
  put(bitmap, cx, flameY + 1, bright ? harborLamp.flame : "#f7c775")
  put(bitmap, cx - 1, flameY + 2, bright ? harborLamp.flame : "#f7c775")
  put(bitmap, cx, flameY + 2, bright ? "#fff4cf" : harborLamp.flame)
  if (bright) {
    put(bitmap, cx - 1, flameY, "#fff3bc")
    put(bitmap, cx, flameY, "#ffe8a2")
    // Glints on the side panes.
    put(bitmap, cx - 3, lanternTop + 1, "#fff4cf")
    put(bitmap, cx + 2, lanternTop + 1, "#fff4cf")
  }
  rail(true)
  for (let x = cx - 7; x <= cx + 6; x += 2) {
    const ex = (x + 0.5 - cx) / 7.6
    const y0 = Math.floor(railY + 0.5 + 2.4 * Math.sqrt(Math.max(0, 1 - ex * ex)))
    for (let y = y0 + 1; y <= y0 + 2; y++) put(bitmap, x, y, iron.dark)
  }

  // Cupola: a clay cone with an eave lip, ribs and a brass finial.
  const apexY = 4
  const roofRx = 5.6
  for (let y = apexY; y <= lanternTop + 2; y++)
    for (let x = cx - 7; x <= cx + 7; x++) {
      const dx = x + 0.5 - cx
      const py = y + 0.5
      let width: number
      let lip = false
      if (py <= lanternTop) width = (roofRx * (py - apexY)) / (lanternTop - apexY)
      else {
        const ey = (py - lanternTop) / 1.8
        if (ey >= 1) continue
        width = roofRx * Math.sqrt(1 - ey * ey)
        lip = true
      }
      if (Math.abs(dx) > width) continue
      const nx = dx / Math.max(width, 0.5)
      const band = cylinderBand(nx)
      let color: string = clay[clayBand[band]!]!
      if (lip) color = clay[Math.min(4, clayBand[band]! + 1)]!
      else if (band === 0 && y < lanternTop - 1) color = clay[0]
      put(bitmap, x, y, color)
    }
  put(bitmap, cx - 1, apexY - 1, brass.light)
  put(bitmap, cx, apexY - 1, brass.mid)
  put(bitmap, cx - 1, apexY - 2, brass.light)
  put(bitmap, cx, apexY - 2, brass.dark)
  put(bitmap, cx - 1, apexY - 3, iron.dark)

  outline(bitmap, OUTLINE)
  if (bright) {
    // Loose sparkles drifting off the lantern, deliberately un-outlined.
    put(bitmap, cx - 8, lanternTop + 3, "#ffe8a2")
    put(bitmap, cx + 7, lanternTop + 2, "#ffe8a2")
    put(bitmap, cx + 9, lanternTop - 1, "#fff4cf")
  }
  return { bitmap, anchorX: cx, anchorY: capY + plinthH }
}

// --- Bulletin board --------------------------------------------------------------------------

/** Projects local art pixels to a sprite, on the world's true 2:1 iso grid. */
function isoAt(ox: number, oy: number): Project {
  return (u, v, h) => [ox + u - v, oy + (u + v) / 2 - h]
}

/** Paints the parallelogram o + s·e1 + t·e2 (s, t in 0…1), shading by (s, t). */
function fillQuad(
  bitmap: Bitmap,
  o: Point,
  a: Point,
  b: Point,
  color: (s: number, t: number) => string,
) {
  const e1: Point = [a[0] - o[0], a[1] - o[1]]
  const e2: Point = [b[0] - o[0], b[1] - o[1]]
  const det = e1[0] * e2[1] - e1[1] * e2[0]
  if (Math.abs(det) < 1e-9) return
  const clamp = (n: number) => Math.max(0, Math.min(1, n))
  fillPolygon(bitmap, [o, a, [a[0] + e2[0], a[1] + e2[1]], b], (x, y) => {
    const dx = x + 0.5 - o[0]
    const dy = y + 0.5 - o[1]
    return color(clamp((dx * e2[1] - dy * e2[0]) / det), clamp((e1[0] * dy - e1[1] * dx) / det))
  })
}

/** Shared bulletin-board layout (art px), matched by bay-art/fixtures/bulletin-*.png. */
const BOARD = {
  W: 32,
  H: 40,
  ax: 16,
  ay: 33,
  frame: { u0: -11, u1: 11, v0: -0.4, v1: 1.6, h0: 7, h1: 19 },
  roof: { u0: -12, u1: 12, ridgeV: 0.6, ridgeH: 24, eaveV: 3.2, eaveH: 20.5 },
  posts: [
    [-8.8, -7.2],
    [7.2, 8.8],
  ],
  corkV: 1.15,
} as const

/**
 * The village notice board for milestones, square to the iso grid: two timber posts on stone
 * footings, a framed cork board facing south-west (+v) with its right (+u) end in shade, and a
 * pitched clay gable roof. Anchor = ground between the posts.
 */
export function bulletinBoardSprite(hasPinnedNotes = true): Sprite {
  return cached(`bulletin-${hasPinnedNotes}`, () => drawBulletinBoard(hasPinnedNotes))
}

function drawBulletinBoard(hasPinnedNotes: boolean): Sprite {
  const { W, H, ax, ay, frame: F, roof: R, posts, corkV } = BOARD
  const bitmap = createBitmap(W, H)
  const P = isoAt(ax, ay)
  const origin: Point = [ax, ay]

  for (const [a, b] of posts) {
    drawBox(bitmap, origin, [a - 0.9, b + 0.9, -1.5, 1.5, 0, 1.5], {
      left: (_, h) => (h > 1 ? stone[0] : stone[1]),
      right: () => stone[3],
      top: (s) => (s < 0.5 ? stone[0] : moss[1]),
    })
  }
  for (const [a, b] of posts) {
    drawBox(bitmap, origin, [a, b, -0.8, 0.8, 1.5, R.eaveH - 0.5], {
      left: (s) => (s < 0.5 ? harborTimber.pale : harborTimber.light),
      right: () => harborTimber.shade,
      top: () => harborTimber.light,
    })
  }

  // Frame box: the shaded +u end, then the sunlit face around a recessed cork panel.
  drawBox(bitmap, origin, [F.u0, F.u1, F.v0, F.v1, F.h0, F.h1], {
    left: (s, h) => {
      const u = s * (F.u1 - F.u0)
      const inner = Math.min(u, F.u1 - F.u0 - u, h, F.h1 - F.h0 - h)
      if (inner < 0.6) return h > F.h1 - F.h0 - 1 ? harborTimber.mid : harborTimber.edge
      return inner < 1.5 ? harborTimber.pale : harborTimber.shade
    },
    right: (s) => (s > 0.85 ? harborTimber.dark : harborTimber.shade),
    top: () => harborTimber.mid,
  })
  const cu0 = F.u0 + 2
  const cu1 = F.u1 - 2
  const ch0 = F.h0 + 2
  const ch1 = F.h1 - 2
  fillQuad(bitmap, P(cu0, corkV, ch0), P(cu1, corkV, ch0), P(cu0, corkV, ch1), (s, t) => {
    if (s < 0.04 || t > 0.86) return "#8e5f38"
    return hash(Math.floor(s * 40), Math.floor(t * 20), 41) > 0.8 ? "#a87645" : "#c2905a"
  })

  // Notes: [u0, u1, bottom, top, paper, shade, tack, ink rows].
  type Note = readonly [number, number, number, number, string, string, string, number]
  const notes: readonly Note[] = hasPinnedNotes
    ? [
        [-8.6, -3.4, 11.6, 16.3, parchment.light, parchment.shade, tack.brass, 2],
        [-2.6, 1.6, 12.1, 16.6, "#b9cf98", "#93ad76", tack.red, 1],
        [2.8, 8.2, 11.4, 15.9, "#f6df8e", "#ddbf68", tack.red, 2],
        [-1.2, 3.6, 9.1, 12.0, "#f2b9b0", "#d8968f", tack.brass, 1],
      ]
    : [[-2.8, 2.8, 10.3, 15.6, parchment.light, parchment.shade, tack.red, 0]]
  for (const [u0, u1, bottom, top, paper, edge, pin, rows] of notes) {
    fillQuad(bitmap, P(u0, corkV, bottom), P(u1, corkV, bottom), P(u0, corkV, top), (s, t) => {
      if (s > 0.86 || t < 0.14) return edge
      for (let r = 0; r < rows; r++)
        if (Math.abs(t - (0.62 - r * 0.24)) < 0.1 && s > 0.15) return ink
      return paper
    })
    const [tx, ty] = P((u0 + u1) / 2, corkV, top - 0.5)
    put(bitmap, Math.round(tx), Math.round(ty), pin)
  }
  if (!hasPinnedNotes) {
    const [hx, hy] = P(0, corkV, 13.4)
    put(bitmap, Math.round(hx) - 1, Math.round(hy), ribbon.mid)
    put(bitmap, Math.round(hx) + 1, Math.round(hy) + 1, ribbon.mid)
    put(bitmap, Math.round(hx), Math.round(hy) + 1, ribbon.light)
  }

  // Pitched clay roof: three tile rows on the sunny slope, a shaded gable at +u, an eave lip.
  const gu = R.u1 - 0.6
  fillPolygon(
    bitmap,
    [
      P(gu, -1.2, R.eaveH + 0.4),
      P(gu, R.ridgeV, R.ridgeH - 0.3),
      P(gu, R.eaveV - 0.8, R.eaveH + 0.4),
    ],
    () => harborTimber.shade,
  )
  fillQuad(
    bitmap,
    P(R.u0, R.ridgeV, R.ridgeH),
    P(R.u1, R.ridgeV, R.ridgeH),
    P(R.u0, R.eaveV, R.eaveH),
    (s, t) => {
      const row = Math.min(2, Math.floor(t * 3))
      const within = t * 3 - row
      const column = (s * 10 + (row % 2) * 0.5) % 1
      if (within > 0.72) return clay[3]
      if (column < 0.14) return clay[2]
      return row === 0 && within < 0.3 ? clay[0] : clay[1]
    },
  )
  for (let u = R.u0; u <= R.u1; u += 0.5) {
    const [ex, ey] = P(u, R.eaveV, R.eaveH)
    put(bitmap, Math.round(ex), Math.round(ey), clay[3])
    const [rx, ry] = P(u, R.ridgeV, R.ridgeH + 0.5)
    put(bitmap, Math.round(rx), Math.round(ry), clay[2])
  }

  // A clay pot of flowers at the left post, and grass round the feet.
  const [px, py] = P(-10.3, 1.9, 0)
  const potX = Math.round(px)
  const potY = Math.round(py)
  for (let dy = 0; dy < 3; dy++) {
    put(bitmap, potX - 1, potY - dy, clay[1])
    put(bitmap, potX, potY - dy, clay[2])
    put(bitmap, potX + 1, potY - dy, clay[3])
  }
  put(bitmap, potX - 1, potY - 3, ribbon.light)
  put(bitmap, potX + 1, potY - 4, "#f6df8e")
  put(bitmap, potX, potY - 3, moss[2])
  for (const [u, v, tall] of [
    [-6.3, 2.0, false],
    [-3.2, 3.0, true],
    [10.4, 1.8, false],
    [5.6, 2.2, false],
  ] as const) {
    const [x, y] = P(u, v, 0)
    tuft(bitmap, Math.round(x), Math.round(y), tall)
  }
  outline(bitmap, OUTLINE)
  return { bitmap, anchorX: ax, anchorY: ay }
}

// --- Mailbox ---------------------------------------------------------------------------------

/** Shared mailbox layout (art px), matched by bay-art/fixtures/mailbox.png. */
const MAILBOX = { W: 20, H: 26, ax: 9, ay: 21, base: 11, wall: 15, r: 3, u: 3, v: 3.5 } as const

/**
 * A slate-teal village mailbox for inviting friends, its barrel running along the iso v axis:
 * a domed lid, a cream letter peeking from the sunny +v door, a raised clay flag on the shaded
 * flank, and a timber post with a brace on a flat stone pad. Anchor = foot of the post.
 */
export function mailboxSprite(): Sprite {
  return cached("mailbox", drawMailbox)
}

function drawMailbox(): Sprite {
  const { W, H, ax, ay, base, wall, r, u: hu, v: hv } = MAILBOX
  const bitmap = createBitmap(W, H)
  const origin: Point = [ax, ay]
  const P = isoAt(ax, ay)

  drawBox(bitmap, origin, [-2.6, 2.6, -2.6, 2.6, 0, 0.9], {
    left: () => stone[1],
    right: () => stone[3],
    top: (s, t) => (s + t < 0.8 ? stone[0] : stone[1]),
  })
  drawBox(bitmap, origin, [-0.8, 0.8, -0.8, 0.8, 0.9, base], {
    left: (s, h) =>
      s < 0.5 ? harborTimber.pale : Math.round(h) % 4 === 1 ? harborTimber.mid : harborTimber.light,
    right: () => harborTimber.shade,
    top: () => harborTimber.light,
  })
  for (let i = 0; i < 3; i++) {
    const [bx, by] = P(0, 1 + i * 0.8, 6 + i * 1.6)
    put(bitmap, Math.round(bx), Math.round(by), harborTimber.light)
    put(bitmap, Math.round(bx), Math.round(by) + 1, harborTimber.shade)
  }

  // Long side (facing +u, in shade).
  drawBox(bitmap, origin, [-hu, hu, -hv, hv, base, wall], {
    left: () => teal.lit,
    right: (_, h) => (h < 0.9 ? roofColors.teal[0] : teal.shade),
    top: () => teal.mid,
  })
  // Domed lid, in strips from the far side round to the sunny crown and shaded flank.
  const steps = 8
  for (let i = steps; i > 0; i--) {
    const a0 = ((i - 1) / steps) * Math.PI
    const a1 = (i / steps) * Math.PI
    const mid = (a0 + a1) / 2
    const arc = (a: number, v: number) => P(r * Math.cos(a), v, wall + r * Math.sin(a))
    const color = mid < Math.PI / 4 ? teal.mid : mid < Math.PI / 2 ? teal.lit : teal.light
    fillPolygon(bitmap, [arc(a0, -hv), arc(a1, -hv), arc(a1, hv), arc(a0, hv)], () => color)
  }
  // Front door (facing +v, in sun), with a rim.
  const door: Point[] = [P(-hu, hv, base), P(hu, hv, base)]
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI
    door.push(P(r * Math.cos(a), hv, wall + r * Math.sin(a)))
  }
  fillPolygon(bitmap, door, (x, y) => {
    const u = x + 0.5 - ax + hv
    const h = ay + (u + hv) / 2 - (y + 0.5)
    const rim = Math.hypot(u, Math.max(0, h - wall))
    if (h > wall && rim > r - 0.9) return teal.light
    if (u > hu - 0.9 || h < base + 0.9) return teal.mid
    return teal.lit
  })
  // Dark slot, a letter peeking out towards the viewer, and the brass latch.
  const [sx, sy] = P(-1.6, hv, 16.4)
  const slotX = Math.round(sx)
  const slotY = Math.round(sy)
  for (let i = 0; i < 4; i++) put(bitmap, slotX + i, slotY + 1 + (i >> 1), roofColors.teal[0])
  const envelope = ["aab.", "abcb", "bbcc"]
  const paper: Record<string, string> = { a: parchment.light, b: parchment.mid, c: parchment.shade }
  envelope.forEach((row, dy) =>
    [...row].forEach((key, dx) => {
      const color = paper[key]
      if (color) put(bitmap, slotX + dx, slotY - 2 + dy + (dx >> 1), color)
    }),
  )
  put(bitmap, slotX + 1, slotY, ribbon.mid)
  const [lx, ly] = P(2, hv, base + 1.6)
  put(bitmap, Math.round(lx), Math.round(ly), brass.light)

  // Raised flag on the shaded flank: pole, then a clay pennant pointing back.
  const [fx, fy] = P(hu + 0.35, -0.6, 12)
  const poleX = Math.round(fx)
  const flagTop = Math.round(fy) - 8
  for (let y = flagTop; y <= Math.round(fy); y++) put(bitmap, poleX, y, iron.dark)
  for (let i = 1; i <= 2; i++) {
    put(bitmap, poleX + i, flagTop - (i >> 1), clay[1])
    put(bitmap, poleX + i, flagTop + 1 - (i >> 1), clay[2])
  }
  put(bitmap, poleX, flagTop - 1, brass.light)

  for (const [u, v, tall] of [
    [-2.4, 2.9, false],
    [2.9, 1.2, true],
  ] as const) {
    const [x, y] = P(u, v, 0)
    tuft(bitmap, Math.round(x), Math.round(y), tall)
  }
  outline(bitmap, OUTLINE)
  return { bitmap, anchorX: ax, anchorY: ay }
}

// --- Delivery crate --------------------------------------------------------------------------

type Project = (u: number, v: number, h: number) => Point
interface BoxFaces {
  /** Face at v = v1, facing down-left into the sun. `s` runs along u from 0 to 1. */
  left: (s: number, h: number) => string
  /** Face at u = u1, facing down-right in shade. `s` runs along v from 0 to 1. */
  right: (s: number, h: number) => string
  /** Lid at h = h1. `s`, `t` run along u and v from 0 to 1. */
  top: (s: number, t: number) => string
}

/** An axis-aligned iso box, painted face by face in local coordinates. */
function drawBox(
  bitmap: Bitmap,
  [ox, oy]: Point,
  [u0, u1, v0, v1, h0, h1]: readonly [number, number, number, number, number, number],
  faces: BoxFaces,
) {
  const P: Project = (u, v, h) => [ox + u - v, oy + (u + v) / 2 - h]
  fillPolygon(bitmap, [P(u0, v1, h0), P(u1, v1, h0), P(u1, v1, h1), P(u0, v1, h1)], (x, y) => {
    const u = x + 0.5 - ox + v1
    return faces.left((u - u0) / (u1 - u0), oy + (u + v1) / 2 - (y + 0.5) - h0)
  })
  fillPolygon(bitmap, [P(u1, v0, h0), P(u1, v1, h0), P(u1, v1, h1), P(u1, v0, h1)], (x, y) => {
    const v = u1 - (x + 0.5 - ox)
    return faces.right((v - v0) / (v1 - v0), oy + (u1 + v) / 2 - (y + 0.5) - h0)
  })
  fillPolygon(bitmap, [P(u0, v0, h1), P(u1, v0, h1), P(u1, v1, h1), P(u0, v1, h1)], (x, y) => {
    const dx = x + 0.5 - ox
    const sum = 2 * (y + 0.5 - oy + h1)
    return faces.top(((dx + sum) / 2 - u0) / (u1 - u0), ((sum - dx) / 2 - v0) / (v1 - v0))
  })
}

const CRATE = { W: 26, H: 27, ox: 11, oy: 18, size: 8, height: 7 }

/**
 * A delivery waiting on the lawn. "oak" is a slatted nursery box holding a young oak, ready to
 * plant; "reward" is a ribbon-tied keepsake crate. A count above one tucks a second, smaller
 * package beside it. Anchor = ground centre of the crate.
 */
export function deliveryCrateSprite(kind: CrateKind, count = 1): Sprite {
  const more = count > 1
  return cached(`crate-${kind}-${more}`, () => drawCrate(kind, more))
}

function slat(sunny: boolean) {
  return (s: number, h: number) => {
    const ramp = sunny
      ? [harborTimber.edge, harborTimber.pale, harborTimber.light, harborTimber.mid]
      : [harborTimber.light, harborTimber.mid, harborTimber.shade, harborTimber.dark]
    if (s < 0.12 || s > 0.88) return ramp[2]!
    if (h > CRATE.height - 1) return ramp[0]!
    if (Math.abs(h - CRATE.height / 2) < 0.5) return ramp[3]!
    return ramp[1]!
  }
}

function drawCrate(kind: CrateKind, more: boolean): Sprite {
  const { W, H, ox, oy, size, height } = CRATE
  const bitmap = createBitmap(W, H)
  const origin: Point = [ox, oy]
  const P: Project = (u, v, h) => [ox + u - v, oy + (u + v) / 2 - h]
  const box = [0, size, 0, size, 0, height] as const

  if (kind === "oak") {
    drawBox(bitmap, origin, box, {
      left: slat(true),
      right: slat(false),
      top: (s, t) => {
        if (s < 0.12 || s > 0.88 || t < 0.12 || t > 0.88)
          return s < 0.12 || t < 0.12 ? harborTimber.mid : harborTimber.edge
        if (s < 0.25 || t < 0.25) return soil.dark
        return hash(Math.floor(s * 9), Math.floor(t * 9), 5) > 0.75 ? soil.light : soil.mid
      },
    })
    // Sapling trunk and a layered, sunlit crown.
    const [tx, ty] = P(size / 2, size / 2, height - 1)
    const trunkX = Math.round(tx)
    const trunkY = Math.round(ty)
    for (let y = trunkY - 6; y <= trunkY; y++) {
      put(bitmap, trunkX - 1, y, "#7f5337")
      put(bitmap, trunkX, y, "#584032")
    }
    put(bitmap, trunkX + 1, trunkY - 4, "#584032")
    put(bitmap, trunkX + 2, trunkY - 5, "#7f5337")
    const blobs = [
      [-3.5, -8, 3.6],
      [3, -8.5, 3.4],
      [-0.5, -12, 4.2],
      [0.5, -7, 3],
    ] as const
    for (let y = trunkY - 18; y <= trunkY - 3; y++)
      for (let x = trunkX - 8; x <= trunkX + 8; x++) {
        let best = -1
        for (const [bx, by, r] of blobs) {
          const nx = (x + 0.5 - trunkX - bx) / r
          const ny = (y + 0.5 - trunkY - by) / r
          const d = Math.hypot(nx, ny)
          if (d >= 1) continue
          const lit = -nx * 0.5 - ny * 0.8 + Math.sqrt(1 - d * d) * 0.5
          best = Math.max(
            best,
            lit > 0.95 ? 4 : lit > 0.65 ? 3 : lit > 0.3 ? 2 : lit > -0.1 ? 1 : 0,
          )
        }
        if (best >= 0) put(bitmap, x, y, oakLeaves[best]!)
      }
    // A few leaf tips catching the sun.
    put(bitmap, trunkX - 2, trunkY - 15, oakLeaves[4])
    put(bitmap, trunkX - 6, trunkY - 10, oakLeaves[3])
    put(bitmap, trunkX + 2, trunkY - 11, oakLeaves[4])
  } else {
    drawBox(bitmap, origin, box, {
      left: (s, h) => (Math.abs(s - 0.5) < 0.07 ? ribbon.mid : slat(true)(s, h)),
      right: (s, h) => (Math.abs(s - 0.5) < 0.07 ? "#9a4f60" : slat(false)(s, h)),
      top: (s, t) => {
        if (Math.abs(s - 0.5) < 0.07 || Math.abs(t - 0.5) < 0.07) return ribbon.light
        if (s < 0.1 || t < 0.1) return harborTimber.edge
        if (s > 0.9 || t > 0.9) return harborTimber.light
        return Math.abs(t - 0.25) < 0.04 || Math.abs(t - 0.75) < 0.04
          ? harborTimber.light
          : harborTimber.pale
      },
    })
    // Bow and wax seal on the lid.
    const [bx, by] = P(size / 2, size / 2, height)
    const bow = [".LL.LL.", "LrrGrrL", ".rr.rr.", "..r.r.."]
    const bowColors: Record<string, string> = { L: ribbon.light, r: ribbon.mid, G: ribbon.seal }
    bow.forEach((row, dy) =>
      [...row].forEach((key, dx) => {
        const color = bowColors[key]
        if (color) put(bitmap, Math.round(bx) - 3 + dx, Math.round(by) - 2 + dy, color)
      }),
    )
    // Parchment tag hanging on the ribbon.
    const [gx, gy] = P(size / 2 + 1.2, size, height - 2.5)
    put(bitmap, Math.round(gx), Math.round(gy), parchment.light)
    put(bitmap, Math.round(gx) + 1, Math.round(gy), parchment.mid)
    put(bitmap, Math.round(gx), Math.round(gy) + 1, parchment.mid)
    put(bitmap, Math.round(gx) + 1, Math.round(gy) + 1, parchment.shade)
  }

  if (more) {
    const at: Point = P(size + 0.6, 0.5, 0)
    if (kind === "reward") {
      drawBox(bitmap, at, [0, 5, 0, 4.5, 0, 4] as const, {
        left: (s) => (Math.abs(s - 0.5) < 0.14 ? ribbon.mid : parchment.mid),
        right: (s) => (Math.abs(s - 0.5) < 0.14 ? "#9a4f60" : parchment.shade),
        top: (s, t) =>
          Math.abs(s - 0.5) < 0.14 || Math.abs(t - 0.5) < 0.14 ? ribbon.light : parchment.light,
      })
      const [sx, sy] = [at[0] + 0.25, at[1] + 2.4 - 4]
      put(bitmap, Math.round(sx), Math.round(sy), ribbon.seal)
    } else {
      // A little clay pot with a sprout, for a second oak on its way.
      drawBox(bitmap, at, [0, 4.5, 0, 4.5, 0, 4] as const, {
        left: (_, h) => (h > 3 ? clay[0] : h > 2.4 ? clay[2] : clay[1]),
        right: (_, h) => (h > 3 ? clay[2] : clay[3]),
        top: (s, t) => (s < 0.2 || t < 0.2 || s > 0.8 || t > 0.8 ? clay[1] : soil.mid),
      })
      const sx = Math.round(at[0] + 0.25)
      const sy = Math.round(at[1] + 2.25 - 4)
      put(bitmap, sx, sy - 1, oakLeaves[1])
      put(bitmap, sx, sy - 2, oakLeaves[2])
      put(bitmap, sx - 1, sy - 3, oakLeaves[3])
      put(bitmap, sx + 1, sy - 3, oakLeaves[2])
      put(bitmap, sx - 2, sy - 3, oakLeaves[4])
    }
  }

  outline(bitmap, OUTLINE)
  const [ax, ay] = P(size / 2, size / 2, 0)
  return { bitmap, anchorX: Math.round(ax), anchorY: Math.round(ay) }
}

// --- Alert badge -----------------------------------------------------------------------------

/**
 * A terracotta storybook tag with a bold cream "!" and a pointed tab, bobbing above a fixture
 * that needs you. Clay on dark outline so it pops over both the lawn and the sandstone cliff.
 */
export const fixtureAlertBadgeArt: PixelArt = {
  format: "pixel-art",
  palette: {
    O: OUTLINE,
    b: "#c9583c",
    h: "#e08264",
    d: "#9e3c26",
    W: "#fff9ed",
  },
  pixels: [
    ".OOOOOOO.",
    "OhhhhhhhO",
    "ObbbWbbbO",
    "ObbbWbbbO",
    "ObbbWbbbO",
    "ObbbdbbbO",
    "ObbbWbbbO",
    "OdddddddO",
    ".OOOdOOO.",
    "....O....",
  ],
}

const shadowWidths: Record<FixtureKind, number> = {
  lighthouse: 28,
  bulletin: 26,
  mailbox: 12,
  crate: 20,
}

/** Width in art pixels of the soft ground shadow under each fixture. */
export function fixtureShadowWidth(kind: FixtureKind): number {
  return shadowWidths[kind]
}

// --- Contact shadows -------------------------------------------------------------------------

/** One-pixel rows filling convex iso footprints, as an SVG path in sprite-local pixels. */
function footprintPath(polygons: readonly (readonly Point[])[]): string {
  const rows = new Map<number, [number, number][]>()
  for (const polygon of polygons) {
    const ys = polygon.map(([, y]) => y)
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const cy = y + 0.5
      const xs: number[] = []
      polygon.forEach(([ax, ay], i) => {
        const [bx, by] = polygon[(i + 1) % polygon.length]!
        if ((ay <= cy && cy < by) || (by <= cy && cy < ay))
          xs.push(ax + ((cy - ay) * (bx - ax)) / (by - ay))
      })
      if (xs.length < 2) continue
      const x0 = Math.round(Math.min(...xs))
      const x1 = Math.round(Math.max(...xs))
      if (x1 > x0) rows.set(y, [...(rows.get(y) ?? []), [x0, x1]])
    }
  }
  let d = ""
  for (const y of [...rows.keys()].sort((a, b) => a - b)) {
    // Merge overlapping spans so translucent rows never double up.
    const spans = rows.get(y)!.sort((a, b) => a[0] - b[0])
    const merged: [number, number][] = []
    for (const [a, b] of spans) {
      const last = merged[merged.length - 1]
      if (last && a <= last[1]) last[1] = Math.max(last[1], b)
      else merged.push([a, b])
    }
    for (const [a, b] of merged) d += `M${a} ${y}h${b - a}v1h${a - b}z`
  }
  return d
}

/** An iso rectangle on the ground, nudged down-right away from the top-left sun. */
function groundRect(P: Project, u0: number, u1: number, v0: number, v1: number): Point[] {
  return [P(u0 + 0.6, v0, 0), P(u1 + 0.6, v0, 0), P(u1 + 0.6, v1, 0), P(u0 + 0.6, v1, 0)]
}

const contactShadows: Record<FixtureKind, () => string> = {
  lighthouse: () => {
    const { cx, capY, plinthR, plinthH } = LIGHTHOUSE
    const r = plinthR + 0.8
    const octagon = Array.from({ length: 8 }, (_, k): Point => {
      const a = ((22.5 + 45 * k) * Math.PI) / 180
      return [cx + 1 + r * Math.cos(a), capY + plinthH + r * 0.5 * Math.sin(a)]
    })
    return footprintPath([octagon])
  },
  bulletin: () => {
    const P = isoAt(BOARD.ax, BOARD.ay)
    return footprintPath([
      ...BOARD.posts.map(([a, b]) => groundRect(P, a - 1.2, b + 1.2, -1.8, 1.8)),
      // The board's own shade, a thin band along the ground between the posts.
      groundRect(P, BOARD.posts[0][1], BOARD.posts[1][0], 0.6, 2.4),
    ])
  },
  mailbox: () => footprintPath([groundRect(isoAt(MAILBOX.ax, MAILBOX.ay), -3, 3, -3, 3)]),
  crate: () => {
    const { ox, oy, size } = CRATE
    return footprintPath([groundRect(isoAt(ox, oy), -0.4, size + 0.4, -0.4, size + 0.6)])
  },
}
const contactShadowCache = new Map<FixtureKind, string>()

/**
 * A crisp, pixel-stepped 2:1 iso contact shadow under each fixture, as an SVG path in the
 * sprite's local pixels (for `Drawable.contactShadow`). Footprints follow the plinth, footings,
 * pad or crate base, so landmarks sit on the grass and jetty planks instead of floating.
 */
export function fixtureContactShadow(kind: FixtureKind): string {
  let d = contactShadowCache.get(kind)
  if (d === undefined) {
    d = contactShadows[kind]()
    contactShadowCache.set(kind, d)
  }
  return d
}

// --- 3x illustrations ------------------------------------------------------------------------

/**
 * Hand-finished 3x textures, drawn over the procedural sprites above (which stay as the exact
 * same-size fallback and the pixel hit mask). Each PNG is exactly 3x its sprite's size.
 */
const fixtureAssets = {
  lighthouse: [
    require("@assets/images/bay-art/fixtures/lighthouse-0.png") as number,
    require("@assets/images/bay-art/fixtures/lighthouse-1.png") as number,
  ],
  bulletin: {
    notes: require("@assets/images/bay-art/fixtures/bulletin-notes.png") as number,
    empty: require("@assets/images/bay-art/fixtures/bulletin-empty.png") as number,
  },
  mailbox: require("@assets/images/bay-art/fixtures/mailbox.png") as number,
  crate: {
    oak: [
      require("@assets/images/bay-art/fixtures/crate-oak-1.png") as number,
      require("@assets/images/bay-art/fixtures/crate-oak-2.png") as number,
    ],
    reward: [
      require("@assets/images/bay-art/fixtures/crate-reward-1.png") as number,
      require("@assets/images/bay-art/fixtures/crate-reward-2.png") as number,
    ],
  },
  alertBadge: require("@assets/images/bay-art/fixtures/alert-badge.png") as number,
}

export interface FixtureArtVariant {
  /** Lighthouse beacon frame. */
  beaconFrame?: 0 | 1
  /** Bulletin board: notes pinned, or just the welcome note. */
  hasPinnedNotes?: boolean
  crateKind?: CrateKind
  /** Crate count; anything above one shows the tucked companion package. */
  count?: number
}

/** The 3x lighthouse texture for a beacon frame (`lighthouseSprite(frame)` is its fallback). */
export function lighthouseAsset(beaconFrame: 0 | 1 = 0): number {
  return fixtureAssets.lighthouse[beaconFrame]
}

/** The 3x alert tag texture (`fixtureAlertBadgeArt` is its fallback). */
export const fixtureAlertBadgeAsset = fixtureAssets.alertBadge

/** The 3x texture for a landmark in a given state, fitted over the same-size procedural sprite. */
export function fixtureArtAsset(kind: FixtureKind, variant: FixtureArtVariant = {}): number {
  switch (kind) {
    case "lighthouse":
      return lighthouseAsset(variant.beaconFrame ?? 0)
    case "bulletin":
      return variant.hasPinnedNotes === false
        ? fixtureAssets.bulletin.empty
        : fixtureAssets.bulletin.notes
    case "mailbox":
      return fixtureAssets.mailbox
    case "crate":
      return fixtureAssets.crate[variant.crateKind ?? "oak"][(variant.count ?? 1) > 1 ? 1 : 0]
  }
}
