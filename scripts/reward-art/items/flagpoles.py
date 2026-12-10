"""Flagpoles: cloth on a turned pole, for firsts and kick-offs."""

from __future__ import annotations

from items import item
from items.parts import GROUND, bevelled_star, cloth_shader, pole, wave_edges
from toolkit import Sprite

POLE_X = 30
POLE_TOP = 14


# The rose emblem, redrawn on the 1x grid: cream petals around a deep heart.
ROSE_1X = [
    (13, 10, ("rose", 3)), (14, 8, ("rose", 4)), (15, 12, ("rose", 3)),
    (15, 9, ("paper", 3)), (16, 9, ("paper", 3)), (17, 9, ("rose", 4)),
    (15, 10, ("paper", 2)), (16, 10, ("rose", 1)), (17, 10, ("paper", 2)),
    (15, 11, ("stem", 3)), (16, 11, ("paper", 2)), (17, 11, ("rose", 3)),
]


@item("rose-pennant", fix1x=ROSE_1X)
def rose_pennant(s: Sprite) -> None:
    pole(s, POLE_X, POLE_TOP, GROUND - 4)
    x0, x1 = POLE_X + 6, 87
    tops, bottoms = wave_edges(x0, x1, 17, 31, 47, 33, amp=3.2, waves=0.9)
    s.poly(tops + bottoms[::-1], cloth_shader("rose", (1, 2, 3, 4, 5), x0, x1, 17, 47, 0.9))
    # Sleeve around the pole and a stitched hem.
    s.rect(x0, 17, x0 + 4, 47, lambda x, y: ("rose", 2 if x < x0 + 2 else 1))
    for y in range(19, 46, 4):
        s.put(x0 + 1, y, ("rose", 4), detail=2)
    # A little rose: cream petals spiralling around a deep center.
    cx, cy = 50, 31
    s.ellipse(cx, cy, 5.2, 4.8, lambda x, y: ("paper", 3 if x + y < cx + cy else 2), detail=3)
    s.line(cx - 2.5, cy - 1, cx + 1.5, cy - 2.5, ("rose", 2), 1, detail=4)
    s.line(cx + 2.5, cy - 1, cx + 1, cy + 2.5, ("rose", 2), 1, detail=4)
    s.line(cx - 2, cy + 2, cx - 3, cy - 0.5, ("rose", 3), 1, detail=3)
    s.put(cx, cy, ("rose", 1), detail=5)
    s.line(cx - 1, cy + 5, cx - 5, cy + 8, ("stem", 3), 1.3, detail=3)
    s.line(cx + 1, cy + 5, cx + 4, cy + 7, ("stem", 2), 1.3, detail=3)


@item("blue-banner")
def blue_banner(s: Sprite) -> None:
    pole(s, POLE_X, POLE_TOP, GROUND - 4)
    x0, x1 = POLE_X + 6, 87
    tops, bottoms = wave_edges(x0, x1, 16, 18, 46, 44, amp=2.6, waves=0.75)
    tail_top, tail_bottom = tops[-1], bottoms[-1]
    notch = (73.0, (tail_top[1] + tail_bottom[1]) / 2 + 1)
    s.poly(tops + [notch] + bottoms[::-1],
           cloth_shader("navy", (1, 2, 3, 4, 5), x0, x1, 16, 46, 0.75))
    s.rect(x0, 16, x0 + 4, 46, lambda x, y: ("navy", 1 if x >= x0 + 2 else 2))
    # Gold trim along the hoist and a five-point star emblem.
    s.rect(x0 + 4, 17, x0 + 5, 45, lambda x, y: ("brass", 3), detail=2, clip=True)
    bevelled_star(s, 52, 30.5, 7.2, 3.1, "brass", (2, 3, 4, 5), detail=4)
