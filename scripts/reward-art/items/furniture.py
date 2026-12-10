"""Furniture: places to sit together."""

from __future__ import annotations

from items import item
from items.parts import GROUND, moss
from toolkit import Sprite


@item("reading-bench")
def reading_bench(s: Sprite) -> None:
    # Back posts, then the two rails they carry.
    for x in (16, 74):
        s.cylinder(x, x + 7, 22, 60, "wood", (1, 2, 3, 4))
        s.rect(x, 21, x + 7, 22, lambda px, py: ("wood", 4))
    s.box(9, 27, 87, 34, 3, "wood", (1, 3, 4), texture="wood")
    s.box(11, 40, 85, 46, 2, "wood", (1, 2, 3), texture="wood")
    # Grain on the rails.
    for x0, y, length in ((20, 30, 14), (50, 31, 18), (28, 43, 12), (60, 43, 10)):
        s.line(x0, y, x0 + length, y, ("wood", 2), 1, clip=True)
    # Legs under the seat, set back in shadow.
    for x in (14, 75):
        s.cylinder(x, x + 8, 66, GROUND - 6, "wood", (0, 1, 2, 3))
    # Seat: a thick slab with two planks on its lid.
    s.box(6, 60, 90, 69, 8, "wood", (1, 2, 4), texture="wood")
    s.rect(6, 55, 90, 56, lambda x, y: ("wood", 3))
    for x0, length in ((14, 16), (44, 10), (70, 12)):
        s.line(x0, 64, x0 + length, 64, ("wood", 1), 1, clip=True)
    s.rect(6, 52, 90, 53, lambda x, y: ("wood", 4))
    # Stone feet.
    for cx in (18, 79):
        s.ellipsoid(cx, GROUND - 5, 8.5, 5, "stone", (1, 2, 3, 4, 5))
    # A book left open-face down on the seat, bookmark hanging over the edge.
    s.box(56, 56, 76, 59, 6, "navy", (1, 2, 4), detail=3)
    s.rect(57, 56, 76, 59, lambda x, y: ("paper", 3 if y == 56 else 2), detail=3)
    s.rect(56, 49, 59, 59, lambda x, y: ("navy", 1), detail=3)
    s.rect(60, 51, 74, 52, lambda x, y: ("navy", 3), detail=3)
    s.line(71, 58, 71, 64, ("rose", 3), 1.2, detail=3)
    s.put(71, 64, ("rose", 2), detail=3)
    moss(s, [(12, GROUND - 3, 2), (85, GROUND - 4, 2)])
