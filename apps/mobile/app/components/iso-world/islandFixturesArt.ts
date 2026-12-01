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

/**
 * The village notice board for milestones: two timber posts, a framed cork board raked
 * gently towards the viewer, and a little clay shingle roof. Anchor = ground between the posts.
 */
export function bulletinBoardSprite(hasPinnedNotes = true): Sprite {
  return cached(`bulletin-${hasPinnedNotes}`, () => drawBulletinBoard(hasPinnedNotes))
}

function drawBulletinBoard(hasPinnedNotes: boolean): Sprite {
  const W = 28
  const H = 34
  const bitmap = createBitmap(W, H)
  const ox = 2
  const oy = 1
  // Draw on a flat local grid; every five columns step one pixel down for a gentle rake.
  const drop = (lx: number) => Math.floor((lx + 2) / 5)
  const at = (lx: number, ly: number, color: string) =>
    put(bitmap, ox + lx, oy + ly + drop(lx), color)
  const ground = 26

  // Posts and their stone footings.
  for (const [left, right] of [
    [1, 2],
    [21, 22],
  ] as const) {
    for (let ly = 18; ly <= ground; ly++) {
      at(left, ly, ly % 4 === 0 ? harborTimber.pale : harborTimber.light)
      at(right, ly, harborTimber.shade)
    }
    at(left - 1, ground, stone[1])
    at(left - 1, ground - 1, stone[0])
    at(right + 1, ground, stone[3])
    at(right + 1, ground - 1, stone[2])
  }

  // Frame box, with its depth showing down the right-hand side.
  for (let ly = 6; ly <= 19; ly++)
    for (let lx = 1; lx <= 23; lx++) {
      let color: string
      if (lx === 23) color = harborTimber.dark
      else if (ly === 6) color = harborTimber.dark
      else if (ly === 7) color = harborTimber.mid
      else if (ly === 18) color = harborTimber.edge
      else if (ly === 19) color = harborTimber.shade
      else if (lx === 1) color = harborTimber.pale
      else if (lx === 2) color = harborTimber.mid
      else if (lx === 21) color = harborTimber.mid
      else if (lx === 22) color = harborTimber.shade
      else if (ly === 8 || lx === 3) color = "#9c6b40"
      else {
        const grain = hash(lx, ly, 41)
        color = grain > 0.86 ? "#d6a86f" : grain < 0.12 ? "#a87645" : "#c2905a"
      }
      at(lx, ly, color)
    }
  // Corner pegs.
  at(2, 7, harborTimber.dark)
  at(21, 7, harborTimber.dark)
  at(2, 18, harborTimber.shade)
  at(21, 18, harborTimber.shade)

  // Clay shingle roof, hipped at both ends, with a sunlit eave lip.
  for (let ly = 0; ly <= 5; ly++) {
    const from = ly === 5 ? -1 : 3 - ly
    const to = ly === 5 ? 24 : 20 + ly
    for (let lx = from; lx <= to; lx++) {
      let color: string
      if (ly === 0) color = lx % 3 === 0 ? clay[3] : clay[2]
      else if (ly === 5) color = lx >= to - 1 ? clay[2] : clay[0]
      else if (lx >= to - 1) color = clay[3]
      else if (lx === from) color = clay[0]
      else if ((lx + (ly % 2) * 2) % 4 === 0) color = clay[3]
      else color = ly % 2 === 1 ? clay[1] : clay[2]
      at(lx, ly, color)
    }
  }

  // Notes: [left, top, width, height, paper, shade, tack, ink rows].
  type Note = readonly [number, number, number, number, string, string, string, readonly number[]]
  const notes: readonly Note[] = hasPinnedNotes
    ? [
        [4, 9, 5, 5, "#f3e6c4", "#dccaa0", tack.red, [11, 12]],
        [10, 8, 4, 5, "#b9cf98", "#93ad76", tack.brass, [10, 11]],
        [15, 9, 5, 4, "#f6df8e", "#ddbf68", tack.red, [11]],
        [8, 14, 5, 4, "#f2b9b0", "#d8968f", tack.brass, [16]],
      ]
    : [[9, 10, 6, 5, "#f3e6c4", "#dccaa0", tack.red, []]]
  for (const [left, top, width, height, paper, shade, pin, lines] of notes) {
    for (let ly = top; ly < top + height; ly++)
      for (let lx = left; lx < left + width; lx++)
        at(lx, ly, ly === top + height - 1 || lx === left + width - 1 ? shade : paper)
    // Cast shadow on the cork, down and to the right.
    for (let lx = left + 1; lx <= left + width; lx++) at(lx, top + height, "#8e5f38")
    for (let ly = top + 1; ly < top + height; ly++) at(left + width, ly, "#8e5f38")
    for (const ly of lines)
      for (let lx = left + 1; lx < left + width - 1 - (ly % 2); lx++) at(lx, ly, ink)
    at(left + Math.floor(width / 2), top, pin)
  }
  if (!hasPinnedNotes) {
    // A tiny heart on the welcome note.
    at(11, 12, ribbon.mid)
    at(13, 12, ribbon.mid)
    at(11, 13, ribbon.mid)
    at(12, 13, ribbon.mid)
    at(13, 13, ribbon.mid)
    at(12, 12, ribbon.light)
  }

  tuft(bitmap, ox + 4, oy + ground + drop(4), true)
  tuft(bitmap, ox + 24, oy + ground + drop(24))
  outline(bitmap, OUTLINE)
  return { bitmap, anchorX: ox + 12, anchorY: oy + ground + drop(12) }
}

// --- Mailbox ---------------------------------------------------------------------------------

/**
 * A teal mailbox for inviting friends, its length running along the iso v axis: a domed lid,
 * a cream envelope poking out of the front slot and a raised clay flag. Anchor = foot of the post.
 */
export function mailboxSprite(): Sprite {
  return cached("mailbox", drawMailbox)
}

function drawMailbox(): Sprite {
  const W = 18
  const H = 25
  const bitmap = createBitmap(W, H)
  const ox = 8
  const oy = 19
  const P = (u: number, v: number, h: number): Point => [ox + u - v, oy + (u + v) / 2 - h]
  const width = 6
  const length = 7
  const base = 11
  const rise = 4

  // Post, with a diagonal bracket under the front of the box.
  const [px, py] = P(3, 4, 0)
  const postX = Math.round(px)
  for (let y = Math.round(py) - base - 3; y <= Math.round(py); y++) {
    put(bitmap, postX - 1, y, harborTimber.pale)
    put(bitmap, postX, y, y % 4 === 1 ? harborTimber.mid : harborTimber.light)
    put(bitmap, postX + 1, y, harborTimber.shade)
  }
  for (let i = 0; i < 3; i++) {
    put(bitmap, postX - 2 - i, Math.round(py) - 6 - i, harborTimber.light)
    put(bitmap, postX - 2 - i, Math.round(py) - 5 - i, harborTimber.shade)
  }

  // Long side (facing +u, in shade).
  fillPolygon(
    bitmap,
    [
      P(width, 0, base),
      P(width, length, base),
      P(width, length, base + rise),
      P(width, 0, base + rise),
    ],
    (x, y) => {
      const v = width - (x + 0.5 - ox)
      const h = oy + (width + v) / 2 - (y + 0.5)
      return h < base + 0.9 ? roofColors.teal[0] : teal.shade
    },
  )
  // Domed lid, in strips from the sunny crown round to the shaded flank.
  const steps = 6
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI
    const a1 = ((i + 1) / steps) * Math.PI
    const mid = (a0 + a1) / 2
    if (Math.cos(mid) + Math.sin(mid) <= 0) continue
    const r = width / 2
    const arc = (a: number, v: number) => P(r + r * Math.cos(a), v, base + rise + r * Math.sin(a))
    const color = mid < Math.PI / 4 ? teal.mid : mid < Math.PI / 2 ? teal.lit : teal.light
    fillPolygon(bitmap, [arc(a0, 0), arc(a1, 0), arc(a1, length), arc(a0, length)], () => color)
  }
  // Front door (facing +v, in sun), with a rim, slot and latch.
  const door: Point[] = [P(0, length, base), P(width, length, base)]
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI
    door.push(
      P(width / 2 + (width / 2) * Math.cos(a), length, base + rise + (width / 2) * Math.sin(a)),
    )
  }
  fillPolygon(bitmap, door, (x, y) => {
    const u = x + 0.5 - ox + length
    const h = oy + (u + length) / 2 - (y + 0.5)
    const r = Math.hypot(u - width / 2, Math.max(0, h - base - rise))
    if (h > base + rise && r > width / 2 - 0.9) return teal.light
    if (u > width - 0.9 || h < base + 0.9) return teal.mid
    return teal.lit
  })
  // Dark slot, an envelope sliding out of it towards the viewer, and the brass latch.
  const [sx, sy] = P(1.2, length, base + 4)
  const slotX = Math.round(sx)
  const slotY = Math.round(sy)
  for (let i = 0; i < 4; i++) put(bitmap, slotX + i, slotY - 1 + (i >> 1), roofColors.teal[0])
  const envelope = ["aab.", "abcb", "bbcc", ".bcc"]
  const paper: Record<string, string> = { a: parchment.light, b: parchment.mid, c: parchment.shade }
  envelope.forEach((row, dy) =>
    [...row].forEach((key, dx) => {
      const color = paper[key]
      if (color) put(bitmap, slotX - 1 + dx, slotY + dy, color)
    }),
  )
  put(bitmap, slotX + 1, slotY + 2, ribbon.mid)
  const [lx, ly] = P(4.6, length, base + 1.4)
  put(bitmap, Math.round(lx), Math.round(ly), brass.light)

  // Raised flag on the shaded flank: pole, then a clay pennant pointing back.
  const [fx, fy] = P(width + 0.4, 2, base + 1)
  const poleX = Math.round(fx)
  const flagTop = Math.round(fy) - 11
  for (let y = flagTop; y <= Math.round(fy); y++) put(bitmap, poleX, y, iron.dark)
  for (let i = 1; i <= 3; i++) {
    const lift = i >> 1
    put(bitmap, poleX + i, flagTop - lift, clay[1])
    put(bitmap, poleX + i, flagTop + 1 - lift, clay[2])
    put(bitmap, poleX + i, flagTop + 2 - lift, i === 3 ? clay[3] : clay[2])
    put(bitmap, poleX + i, flagTop + 3 - lift, clay[3])
  }
  put(bitmap, poleX, flagTop - 1, brass.light)

  tuft(bitmap, postX - 2, Math.round(py))
  tuft(bitmap, postX + 2, Math.round(py), true)
  outline(bitmap, OUTLINE)
  return { bitmap, anchorX: postX, anchorY: Math.round(py) }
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

/** A small clay "!" speech badge that bobs above any fixture needing attention. */
export const fixtureAlertBadgeArt: PixelArt = {
  format: "pixel-art",
  palette: {
    O: OUTLINE,
    c: "#c8573a",
    d: "#a8432a",
    h: "#f0a06a",
    W: "#fff4cf",
  },
  pixels: [
    "..OOOOO..",
    ".OhhhhcO.",
    "OhcWWWcdO",
    "OhcWWWcdO",
    "OcccWccdO",
    "OcccWccdO",
    "OcccccddO",
    "OcccWccdO",
    ".OdddddO.",
    "..OOdOO..",
    "...OdO...",
    "....O....",
  ],
}

const shadowWidths: Record<FixtureKind, number> = {
  lighthouse: 28,
  bulletin: 24,
  mailbox: 14,
  crate: 20,
}

/** Width in art pixels of the soft ground shadow under each fixture. */
export function fixtureShadowWidth(kind: FixtureKind): number {
  return shadowWidths[kind]
}
