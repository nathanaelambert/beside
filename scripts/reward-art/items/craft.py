"""Shared parts for the Wave 2 markers: timber posts and struts, woven and striped cloth,
little ceramics and glowing lamps. All in device pixels, lit from the upper left."""

from __future__ import annotations

import math
from typing import Sequence, Tuple

from items.flora import ground
from toolkit import Mat, Sprite, hash01


def post(s: Sprite, x0: float, top: float, bottom: float, w: float = 6, ramp: str = "wood",
         tones: Tuple[int, int, int] = (1, 3, 4), cap: float = 2, texture: str = "wood",
         detail: int = 1) -> None:
    """A square timber post: lit front, shaded right side and a lit end grain cap."""
    s.box(x0, top + cap, x0 + w, bottom, cap, ramp, tones, side=max(1, round(w / 3)), texture=texture,
          detail=detail)


def beam(s: Sprite, x0: float, x1: float, y: float, h: float = 5, ramp: str = "wood",
         tones: Tuple[int, int, int] = (1, 3, 4), lid: float = 2, texture: str = "wood",
         detail: int = 1) -> None:
    """A horizontal plank or rail: front face ``h`` tall with a lit lid above it."""
    s.box(x0, y, x1, y + h, lid, ramp, tones, texture=texture, detail=detail)


def strut(s: Sprite, x0: float, y0: float, x1: float, y1: float, w: float, ramp: str = "wood",
          tones: Tuple[int, int] = (2, 4), detail: int = 1) -> None:
    """A slanted round timber: shaded body with a lit stripe on its sunny edge."""
    s.line(x0, y0, x1, y1, (ramp, tones[0]), w, detail)
    dx, dy = x1 - x0, y1 - y0
    n = math.hypot(dx, dy) or 1
    # Offset toward the upper left (the lit side of the normal).
    nx, ny = -dy / n, dx / n
    if nx * -0.56 + ny * -0.62 < 0:
        nx, ny = -nx, -ny
    off = w * 0.22
    s.line(x0 + nx * off, y0 + ny * off, x1 + nx * off, y1 + ny * off, (ramp, tones[1]),
           max(1.0, w * 0.45), detail, clip=True)


def rope(s: Sprite, pts: Sequence[Tuple[float, float]], mat: Mat = ("wood", 2), width: float = 1.0,
         detail: int = 1) -> None:
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        s.line(x0, y0, x1, y1, mat, width, detail)


def sag(x0: float, y0: float, x1: float, y1: float, depth: float, n: int = 16):
    """Points along a hanging line (a parabola sagging ``depth`` below the chord)."""
    out = []
    for k in range(n + 1):
        t = k / n
        out.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + depth * 4 * t * (1 - t)))
    return out


def gingham(ramp: str = "scarlet", period: int = 6, dark: int = 2, mid: int = 4,
            ground_mat: Mat = ("cream", 4), ox: int = 0, oy: int = 0):
    """Woven check: where a stripe crosses another it is darkest."""

    def shader(x: int, y: int):
        hx = ((x + ox) // period) % 2 == 0
        hy = ((y + oy) // period) % 2 == 0
        if hx and hy:
            return (ramp, dark)
        if hx or hy:
            return (ramp, mid)
        return ground_mat

    return shader


def stripes(mats: Sequence[Mat], period: float, axis: str = "x", offset: float = 0.0,
            slope: float = 0.0):
    """Even bands of ``mats`` across x (vertical stripes) or y (horizontal stripes)."""

    def shader(x: int, y: int):
        v = (x if axis == "x" else y) + offset + (y if axis == "x" else x) * slope
        return mats[int(v // period) % len(mats)]

    return shader


def glow(cx: float, cy: float, rx: float, ry: float, core: int = 4):
    def shader(x: int, y: int):
        d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
        return ("ember", core if d < 0.22 else 3 if d < 0.65 else 2)

    return shader


def cup(s: Sprite, x: float, y: float, ramp: str = "cream", w: float = 5, h: float = 4,
        saucer: bool = True, detail: int = 4) -> None:
    """A little teacup standing with its foot at ``y``, handle on the right."""
    if saucer:
        s.ellipse(x, y, w * 0.9 + 1.5, 1.4, lambda px, py: (ramp, 3), detail=detail)
    s.rect(x - w / 2, y - h, x + w / 2, y, lambda px, py: (ramp, 4 if px < x else 2), detail=detail)
    s.rect(x - w / 2, y - h, x + w / 2, y - h + 1, lambda px, py: ("wood", 1), detail=detail)
    s.put(int(x + w / 2), int(y - h + 1), (ramp, 2), detail)
    s.put(int(x + w / 2) + 1, int(y - h + 2), (ramp, 2), detail)


def pot(s: Sprite, x: float, base: float, w: float, h: float, ramp: str = "terracotta",
        tones: Tuple[int, int, int] = (2, 3, 4), detail: int = 2) -> None:
    """A tapered flowerpot with a rolled rim."""
    dark, mid, lit = tones
    s.poly([(x - w / 2, base - h + 2), (x + w / 2, base - h + 2), (x + w * 0.36, base), (x - w * 0.36, base)],
           lambda px, py: (ramp, lit if px < x - w * 0.12 else mid if px < x + w * 0.2 else dark), detail)
    s.rect(x - w / 2 - 1, base - h, x + w / 2 + 1, base - h + 3,
           lambda px, py: (ramp, lit + 1 if px < x else mid), detail)


def book_spines(s: Sprite, x0: float, x1: float, y0: float, y1: float, seed: int = 3,
                colors: Sequence[Mat] = (("scarlet", 3), ("navy", 3), ("gold", 4), ("spring", 3),
                                         ("rose", 4), ("sky", 3), ("cream", 4)),
                detail: int = 3) -> None:
    """A shelf of upright book spines of varying width and height."""
    x = x0
    k = 0
    while x < x1:
        w = 2 + int(hash01(k, 1, seed) * 2.5)
        top = y0 + int(hash01(k, 2, seed) * (y1 - y0) * 0.3)
        mat = colors[int(hash01(k, 3, seed) * len(colors)) % len(colors)]
        xe = min(x1, x + w)
        s.rect(x, top, xe, y1, lambda px, py, m=mat, xs=x: (m[0], m[1] + (1 if px == xs else 0)), detail)
        s.rect(x, top + 2, xe, top + 3, lambda px, py, m=mat: (m[0], max(0, m[1] - 2)), detail, clip=True)
        x = xe + (1 if hash01(k, 4, seed) > 0.7 else 0)
        k += 1


def grass_base(s: Sprite, cx: float, w: float, h: float = 4.0) -> None:
    """A soft patch of meadow under a piece (rendered in stem greens)."""
    g = ground(s)
    s.ellipsoid(cx, g - h / 2 - 0.5, w / 2, h / 2 + 0.5, "stem", (1, 2, 3), grain=0.35)


def tufts(s: Sprite, spots: Sequence[Tuple[float, float]], seed: int = 3) -> None:
    from items.flora import tuft

    for k, (x, y) in enumerate(spots):
        tuft(s, x, y, 3 + k % 2, 5 + (k * 3) % 3, 4, seed=seed + k)


def erase_ellipse(s: Sprite, cx: float, cy: float, rx: float, ry: float) -> None:
    """Cut a hole (a handle's eye, a hoop's opening) back to transparency."""
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0:
                s.put(x, y, None)
