"""Plant parts: leafy canopies, trunks, fruit, blossoms, stems and growth stages.

Everything is painted in device pixels (3 per logical pixel), lit from the upper
left. Foliage is shaded in leaf-sized clusters rather than smooth gradients so
canopies read as clumps of leaves at both 3x and 1x.
"""

from __future__ import annotations

import math
from typing import Optional, Sequence, Tuple

from toolkit import LIGHT, Sprite, band, clamp, hash01

Clump = Tuple[float, float, float]  # (cx, cy, r) in device pixels; an optional 4th value squashes y.


def ground(s: Sprite) -> int:
    """Exclusive bottom device row: the base stands on logical row ``height - 3``."""
    return (s.height - 2) * 3


def canopy(s: Sprite, clumps: Sequence[Sequence[float]], ramp: str,
           tones: Sequence[int] = (1, 2, 3, 4, 5), seed: int = 3, leaf: float = 3.0,
           bumps: float = 0.13, rim: bool = True, bias: float = 0.0,
           bounds: Optional[Tuple[float, float, float, float]] = None,
           backing: float = 0.92) -> None:
    """Overlapping leaf clumps. Later clumps sit in front; each is lit on its own and by
    the crown as a whole, with a leafy scalloped edge and a dark rim where it overlaps."""
    xs = [c[0] for c in clumps]
    ys = [c[1] for c in clumps]
    if bounds is None:
        bounds = (min(c[0] - c[2] for c in clumps), min(c[1] - c[2] for c in clumps),
                  max(c[0] + c[2] for c in clumps), max(c[1] + c[2] for c in clumps))
    gx0, gy0, gx1, gy1 = bounds
    gcx, gcy = (gx0 + gx1) / 2, (gy0 + gy1) / 2
    grx, gry = max(1.0, (gx1 - gx0) / 2), max(1.0, (gy1 - gy0) / 2)
    del xs, ys
    if backing:
        # Deep shade inside the crown, so gaps between clumps read as depth, not holes.
        for c in clumps:
            s.ellipse(c[0], c[1] + c[2] * 0.15, c[2] * backing,
                      c[2] * (c[3] if len(c) > 3 else 1.0) * backing,
                      lambda x, y: (ramp, tones[1] if len(tones) > 3 else tones[0]))
    for k, c in enumerate(clumps):
        cx, cy, r = c[0], c[1], c[2]
        squash = c[3] if len(c) > 3 else 1.0
        phase = hash01(k, 7, seed) * 6.28
        lobes = 5 + int(hash01(k, 9, seed) * 3)

        def inside(px: float, py: float, cx=cx, cy=cy, r=r, squash=squash, phase=phase, lobes=lobes) -> bool:
            dx, dy = px - cx, (py - cy) / squash
            a = math.atan2(dy, dx)
            edge = r * (1 + bumps * math.sin(a * lobes + phase))
            # Leaf-sized nicks along the rim.
            edge += (hash01(int(px) // 3, int(py) // 3, seed + k) - 0.5) * leaf * 1.1
            return dx * dx + dy * dy <= edge * edge

        def shader(x: int, y: int, cx=cx, cy=cy, r=r, squash=squash, k=k):
            # Shade per leaf cluster (staggered 3 x 3 cells), not per pixel.
            qx = (x + (y // 3) % 2) // 3 * 3 + 1.5
            qy = y // 3 * 3 + 1.5
            nx = (qx - cx) / r
            ny = (qy - cy) / (r * squash)
            nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
            local = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
            gnx = (qx - gcx) / grx
            gny = (qy - gcy) / gry
            whole = -(gnx * 0.6 + gny * 0.75)
            d = local * 0.7 + whole * 0.45 - 0.2
            d += (hash01(int(qx) // 3, int(qy) // 3, seed * 7 + k) - 0.5) * 0.34
            dist = math.hypot(x + 0.5 - cx, (y + 0.5 - cy) / squash) / r
            # Each clump tucks into a shadowed rim along its lower edge.
            if rim and dist > 0.74 and (y + 0.5 - cy) > -r * 0.05 and (x + 0.5 - cx) > -r * 0.7:
                d -= 0.75 if dist > 0.86 else 0.4
            return (ramp, band(d, tones, bias))

        s.fill(inside, (cx - r * 1.3, cy - r * squash * 1.3, cx + r * 1.3, cy + r * squash * 1.3),
               shader)


def sparkle(s: Sprite, points: Sequence[Tuple[int, int]], mat, size: int = 2, detail: int = 2) -> None:
    """Small sunlit leaf glints inside the silhouette."""
    for x, y in points:
        for dy in range(size):
            for dx in range(size):
                s.mark(x + dx, y + dy, mat, detail)


def trunk(s: Sprite, x: float, top: float, bottom: float, w_top: float, w_bottom: float,
          ramp: str = "wood", tones: Sequence[int] = (1, 2, 3, 4), lean: float = 0.0,
          flare: float = 4.0, streaks: bool = True, seed: int = 5) -> None:
    """A tapered trunk lit from the left, with a root flare and bark streaks."""
    h = bottom - top

    def half(py: float) -> float:
        t = clamp((py - top) / h, 0, 1)
        w = w_top + (w_bottom - w_top) * t
        if py > bottom - 6:
            w += flare * ((py - (bottom - 6)) / 6) ** 2
        return w / 2

    def center(py: float) -> float:
        t = clamp((py - top) / h, 0, 1)
        return x + lean * (1 - t) * (1 - t)

    def inside(px: float, py: float) -> bool:
        return top <= py < bottom and abs(px - center(py)) <= half(py)

    def shader(px: int, py: int):
        c = center(py + 0.5)
        hw = max(0.5, half(py + 0.5))
        nx = clamp((px + 0.5 - c) / hw, -1, 1)
        d = nx * LIGHT[0] * 1.3 + 0.25
        if streaks:
            h1 = hash01(px // 2, (py + int(hash01(px // 2, 0, seed) * 7)) // 6, seed)
            d += -0.35 if h1 < 0.18 else 0.2 if h1 > 0.9 else 0
        return (ramp, band(d, tones))

    s.fill(inside, (x - w_bottom - flare - abs(lean), top, x + w_bottom + flare + abs(lean), bottom), shader)


def branch(s: Sprite, x0: float, y0: float, x1: float, y1: float, w0: float, w1: float,
           ramp: str = "wood", tones: Tuple[int, int] = (2, 3), clip: bool = False) -> None:
    """A tapered limb: lit upper edge, shaded underside."""
    n = max(2, int(math.hypot(x1 - x0, y1 - y0) / 1.5))
    for i in range(n + 1):
        t = i / n
        cx, cy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        w = w0 + (w1 - w0) * t
        r = w / 2
        for py in range(int(cy - r - 1), int(cy + r + 2)):
            for px in range(int(cx - r - 1), int(cx + r + 2)):
                if (px + 0.5 - cx) ** 2 + (py + 0.5 - cy) ** 2 <= r * r + 0.3:
                    lit = (py + 0.5 - cy) < -r * 0.15 or (px + 0.5 - cx) < -r * 0.4
                    if clip:
                        s.mark(px, py, (ramp, tones[1] if lit else tones[0]))
                    else:
                        s.put(px, py, (ramp, tones[1] if lit else tones[0]))


def fruit(s: Sprite, x: float, y: float, ramp: str, r: float = 2.6,
          tones: Sequence[int] = (1, 2, 3, 4), glint: Optional[int] = 5, detail: int = 3) -> None:
    """A round fruit or berry with a glint, kept crisp for the 1x derivation."""
    s.ellipsoid(x, y, r, r, ramp, tones, grain=0, detail=detail)
    if glint is not None:
        s.put(int(x - r * 0.4), int(y - r * 0.45), (ramp, glint), detail=detail + 1)


def leaf(s: Sprite, x0: float, y0: float, x1: float, y1: float, width: float, ramp: str = "stem",
         tones: Tuple[int, int] = (2, 4), vein: Optional[int] = None, detail: int = 1) -> None:
    """A pointed leaf from base (x0, y0) to tip (x1, y1); the upper half catches the light."""
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy) or 1
    ux, uy = dx / length, dy / length
    nx, ny = -uy, ux
    pts_a, pts_b = [], []
    steps = 10
    for i in range(steps + 1):
        t = i / steps
        w = width / 2 * math.sin(math.pi * min(1.0, t * 1.05)) ** 0.8
        px, py = x0 + dx * t, y0 + dy * t
        pts_a.append((px + nx * w, py + ny * w))
        pts_b.append((px - nx * w, py - ny * w))
    # The side whose normal points up/left is lit.
    lit_a = nx * LIGHT[0] + ny * LIGHT[1] > 0
    s.poly([(x0, y0)] + pts_a + [(x1, y1)], lambda x, y: (ramp, tones[1] if lit_a else tones[0]), detail)
    s.poly([(x0, y0)] + pts_b + [(x1, y1)], lambda x, y: (ramp, tones[0] if lit_a else tones[1]), detail)
    if vein is not None:
        s.line(x0 + dx * 0.1, y0 + dy * 0.1, x0 + dx * 0.8, y0 + dy * 0.8, (ramp, vein), 0.9, clip=True)


def stem(s: Sprite, points: Sequence[Tuple[float, float]], mat=("stem", 2), width: float = 1.6,
         detail: int = 1) -> None:
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        s.line(x0, y0, x1, y1, mat, width, detail)


def soil(s: Sprite, cx: float, w: float, ramp: str = "wood", tones: Sequence[int] = (0, 1, 2),
         h: float = 4.0) -> None:
    """A low mound of dark soil the plant stands in."""
    g = ground(s)
    s.ellipsoid(cx, g - h / 2 - 0.5, w / 2, h / 2 + 0.5, ramp, tones, grain=0.25)


def tuft(s: Sprite, cx: float, base: float, blades: int = 5, height: float = 9.0,
         spread: float = 8.0, ramp: str = "stem", seed: int = 3) -> None:
    """A small grass tuft of thin pointed blades."""
    for i in range(blades):
        t = (i / max(1, blades - 1)) - 0.5
        tip_x = cx + t * spread + (hash01(i, 1, seed) - 0.5) * 2
        tip_y = base - height * (0.6 + 0.4 * hash01(i, 2, seed))
        s.poly([(cx + t * 3 - 1.2, base), (cx + t * 3 + 1.2, base), (tip_x, tip_y)],
               lambda x, y, i=i: (ramp, 3 if i % 2 == 0 else 2))


# -- growth stages --------------------------------------------------------------------

def seedling(s: Sprite, ramp: str, tones: Tuple[int, int, int] = (1, 3, 4), stem_mat=("stem", 2),
             height: float = 22.0, spread: float = 20.0, pointed: bool = False,
             soil_ramp: Optional[str] = "wood") -> None:
    """Sprout: a short stem with two broad seed leaves, unmistakably not a small tree."""
    g = ground(s)
    cx = 48
    if soil_ramp:
        s.ellipsoid(cx, g - 3, 12, 3, soil_ramp, (0, 1, 2), grain=0.3)
    top = g - height
    s.line(cx, g - 2, cx, top + 4, stem_mat, 3.0)
    dark, mid, light = tones
    for side in (-1, 1):
        tip = (cx + side * spread, top - (2 if side < 0 else 5))
        leaf(s, cx + side, top + 5, tip[0], tip[1], 11 if not pointed else 7.5, ramp,
             (mid, light) if side < 0 else (dark, mid), vein=dark)


def sapling(s: Sprite, crown: Sequence[Sequence[float]], ramp: str, trunk_top: float,
            tones: Sequence[int] = (1, 2, 3, 4, 5), bark: str = "wood",
            bark_tones: Sequence[int] = (1, 2, 3), seed: int = 4) -> None:
    """Young: a slim trunk carrying a small crown in the species' own leaves."""
    g = ground(s)
    s.ellipsoid(48, g - 2.5, 8, 2.5, "stem", (1, 2), grain=0.3)
    trunk(s, 48, trunk_top, g - 1, 3.0, 4.2, bark, bark_tones, flare=2.5)
    canopy(s, crown, ramp, tones, seed=seed, leaf=2.4)


def bud_stem(s: Sprite, height: float, leaves: Sequence[Tuple[float, float, float, float]],
             cx: float = 48) -> float:
    """Young flower: a stem with a few leaves. Returns the y of the stem tip."""
    g = ground(s)
    s.ellipsoid(cx, g - 2, 8, 2, "stem", (0, 1, 2), grain=0.3)
    top = g - height
    s.line(cx, g - 1, cx, top, ("stem", 2), 2.0)
    for x0, y0, x1, y1 in leaves:
        leaf(s, x0, y0, x1, y1, 5.0, "stem", (2, 4) if x1 < x0 else (1, 3))
    return top


def leaf_tuft(s: Sprite, ramp: str = "stem", spread: float = 9, height: float = 13,
              count: int = 3, soil_ramp: Optional[str] = "wood", tones=(1, 2, 3, 4)) -> None:
    """Flower sprout: a few young pointed leaves from the soil."""
    g = ground(s)
    cx = 48
    if soil_ramp:
        s.ellipsoid(cx, g - 2.5, 9, 2.5, soil_ramp, (0, 1, 2), grain=0.3)
    for i in range(count):
        t = (i / max(1, count - 1)) - 0.5
        tip = (cx + t * spread * 2, g - height * (1.0 - abs(t) * 0.5))
        lit = tones[2:] if t <= 0 else tones[1:3]
        leaf(s, cx + t * 3, g - 2, tip[0], tip[1], 4.6, ramp, (lit[0], lit[1]))
