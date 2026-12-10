"""Reusable composite parts shared by several catalog items."""

from __future__ import annotations

import math
from typing import List, Sequence, Tuple

from toolkit import LIGHT, Sprite, band, clamp, hash01

GROUND = 90  # Exclusive bottom: the lowest painted device row is 89 (logical row 29).


def moss(s: Sprite, spots: Sequence[Tuple[int, int, int]], seed: int = 7) -> None:
    """Soft clumps of moss painted inside the silhouette (x, y, radius)."""
    for cx, cy, r in spots:
        for y in range(cy - r, cy + r + 1):
            for x in range(cx - r - 1, cx + r + 2):
                d = ((x - cx) / (r + 1)) ** 2 + ((y - cy) / max(1, r)) ** 2
                if d <= 1 and hash01(x // 2, y // 2, seed) > 0.25 + d * 0.5:
                    s.mark(x, y, ("stem", 3 if (x - cx) + (y - cy) < 0 else 2))


def pole(s: Sprite, x0: int, top: int, bottom: int, width: int = 6) -> None:
    """A turned wooden flagpole with a brass finial and a stone footing."""
    s.cylinder(x0, x0 + width, top, bottom, "wood", (1, 2, 3, 4))
    cx = x0 + width / 2.0
    # Brass finial and collar.
    s.rect(x0 - 1, top, x0 + width + 1, top + 2, lambda x, y: ("brass", 1))
    s.ellipsoid(cx, top - 4, 4.6, 4.6, "brass", (1, 2, 3, 4, 5), grain=0)
    s.put(int(cx) - 2, top - 6, ("brass", 6), detail=3)
    # Stone footing, then the wooden collar that sits in it.
    s.ellipsoid(cx, GROUND - 4.5, 11.5, 4.5, "stone", (1, 2, 3, 4))
    s.box(x0 - 2, bottom - 4, x0 + width + 2, bottom, 2, "wood", (1, 2, 3), side=2)


def wave_edges(x0: float, x1: float, top0: float, top1: float, bot0: float, bot1: float,
               amp: float, waves: float, step: float = 1.0):
    """Sample the top and bottom edges of a cloth tapering from hoist to fly."""
    tops: List[Tuple[float, float]] = []
    bottoms: List[Tuple[float, float]] = []
    n = int((x1 - x0) / step)
    for i in range(n + 1):
        x = x0 + i * step
        t = (x - x0) / (x1 - x0)
        # The hoist is fixed to the pole; the wave grows toward the fly.
        disp = amp * math.sin(t * waves * 2 * math.pi) * min(1.0, t * 2.2)
        tops.append((x, top0 + (top1 - top0) * t + disp))
        bottoms.append((x, bot0 + (bot1 - bot0) * t + disp))
    return tops, bottoms


def cloth_shader(ramp: str, tones: Sequence[int], x0: float, x1: float, top: float,
                 bottom: float, waves: float, seed: int = 3):
    """Folds lit from the upper left: slope toward the light is the lit side."""

    def shader(x: int, y: int):
        t = (x + 0.5 - x0) / (x1 - x0)
        slope = math.cos(t * waves * 2 * math.pi) * min(1.0, t * 2.2)
        v = (y + 0.5 - top) / max(1.0, bottom - top)
        d = slope * 0.75 - (v - 0.45) * 0.55 + 0.05
        d += (hash01(x // 3, y // 2, seed) - 0.5) * 0.06
        return (ramp, band(d, tones))

    return shader


def star_points(cx: float, cy: float, outer: float, inner: float, rotation: float = -90.0):
    pts = []
    for k in range(10):
        r = outer if k % 2 == 0 else inner
        a = math.radians(rotation + k * 36)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def bevelled_star(s: Sprite, cx: float, cy: float, outer: float, inner: float,
                  ramp: str, tones: Sequence[int], detail: int = 1) -> None:
    """A five-point star with a raised ridge on each arm, lit from the upper left."""
    pts = star_points(cx, cy, outer, inner)
    for k in range(0, 10, 2):
        tip = pts[k]
        for side in (-1, 1):
            inner_pt = pts[(k + side) % 10]
            tri = [(cx, cy), tip, inner_pt]
            mx = (tip[0] + inner_pt[0] + cx) / 3 - cx
            my = (tip[1] + inner_pt[1] + cy) / 3 - cy
            n = math.hypot(mx, my) or 1
            d = (mx / n) * LIGHT[0] + (my / n) * LIGHT[1]
            tone = band(clamp(d * 1.3, -1, 1), tones)
            s.poly(tri, lambda x, y, t=tone: (ramp, t), detail)
