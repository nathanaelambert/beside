"""Statues: carved landmarks on stone plinths."""

from __future__ import annotations

from items import item
from items.parts import GROUND, bevelled_star, moss
from toolkit import Sprite, hash01


def plinth(s: Sprite, x0: int, x1: int, step_inset: int = 6, ramp: str = "stone") -> int:
    """Two-step plinth. Returns the y of the upper block's lid."""
    s.box(x0, GROUND - 8, x1, GROUND, 4, ramp, (1, 2, 3), side=5, texture="stone")
    top = GROUND - 8 - 4
    s.box(x0 + step_inset, top - 10, x1 - step_inset, top, 5, ramp, (1, 3, 4), side=6, texture="stone")
    # A carved groove under the upper lid and a chamfer highlight on its edge.
    s.rect(x0 + step_inset, top - 9, x1 - step_inset - 6, top - 8, lambda x, y: (ramp, 2))
    s.rect(x0 + step_inset, top - 15, x1 - step_inset, top - 14, lambda x, y: (ramp, 5))
    return top - 15


# A crisp 1x face: two amber eyes with inward pupils, a two-tone beak, pale discs.
OWL_FACE = [
    (12, 10, ("stone", 1)), (13, 10, ("stone", 1)), (18, 10, ("stone", 1)), (19, 10, ("stone", 1)),
    (14, 10, ("stone", 4)), (15, 10, ("stone", 4)), (16, 10, ("stone", 3)), (17, 10, ("stone", 3)),
    (12, 11, ("brass", 5)), (13, 11, ("brass", 4)), (18, 11, ("brass", 4)), (19, 11, ("brass", 3)),
    (14, 11, ("stone", 5)), (15, 11, ("stone", 4)), (16, 11, ("stone", 3)), (17, 11, ("stone", 3)),
    (12, 12, ("brass", 4)), (13, 12, ("iron", 0)), (18, 12, ("iron", 0)), (19, 12, ("brass", 3)),
    (14, 12, ("stone", 4)), (15, 12, ("brass", 4)), (16, 12, ("brass", 3)), (17, 12, ("stone", 3)),
    (12, 13, ("stone", 4)), (13, 13, ("stone", 4)), (14, 13, ("stone", 4)), (15, 13, ("brass", 3)),
    (16, 13, ("brass", 2)), (17, 13, ("stone", 3)), (18, 13, ("stone", 3)), (19, 13, ("stone", 2)),
    (20, 13, ("stone", 2)), (15, 14, ("brass", 2)), (16, 14, ("stone", 3)),
]


@item("owl-statue", fix1x=OWL_FACE)
def owl(s: Sprite) -> None:
    lid = plinth(s, 16, 80)
    # Feet curl over the lid of the plinth.
    for fx in (40, 52):
        s.ellipsoid(fx + 2, lid + 2, 5, 3, "stone", (1, 2, 3))
    # Body, then the head blends into it like a carved egg.
    s.ellipsoid(48, 52, 21, 20, "stone", (1, 2, 3, 4), grain=0.1)
    s.ellipsoid(48, 34, 19.5, 14, "stone", (1, 2, 3, 4, 5), grain=0.1)
    # Ear tufts.
    s.poly([(29, 30), (30, 14), (41, 24)], lambda x, y: ("stone", 4 if x < 34 else 3))
    s.poly([(67, 30), (66, 14), (55, 24)], lambda x, y: ("stone", 2 if x > 62 else 3))
    # Wings: a darker carved plane on each side of the body.
    s.ellipsoid(31, 56, 8, 15, "stone", (1, 2, 3), clip=True)
    s.ellipsoid(65, 56, 8, 15, "stone", (0, 1, 2), clip=True)
    for y in range(46, 70, 6):
        s.line(26, y, 33, y + 4, ("stone", 1), 1.2, clip=True)
        s.line(63, y + 4, 70, y, ("stone", 0), 1.2, clip=True)
    # Pale chest with three rows of feather scallops.
    s.ellipsoid(48, 58, 11.5, 12, "stone", (3, 4, 5), clip=True)
    for row, y in enumerate((52, 58, 64)):
        for x in range(40 + (row % 2) * 3, 56, 6):
            s.line(x, y, x + 2, y + 2, ("stone", 2), 1.1, detail=2, clip=True)
            s.line(x + 2, y + 2, x + 4, y, ("stone", 2), 1.1, detail=2, clip=True)
    # Facial discs, brows and eyes.
    s.ellipsoid(40, 35, 8.5, 8, "stone", (3, 4, 5), grain=0)
    s.ellipsoid(56, 35, 8.5, 8, "stone", (2, 3, 4), grain=0)
    s.line(31, 27, 46, 33, ("stone", 1), 1.6, detail=2)
    s.line(65, 27, 50, 33, ("stone", 1), 1.6, detail=2)
    for ex in (41, 55):
        s.ellipse(ex, 36, 5.6, 5.6, lambda x, y: ("stone", 1), detail=2)
        s.ellipsoid(ex, 36, 4.6, 4.6, "brass", (2, 3, 4, 5), grain=0, detail=4)
        s.ellipse(ex + 0.5, 36.5, 2.2, 2.4, lambda x, y: ("iron", 0), detail=5)
        s.put(ex - 2, 33, ("brass", 6), detail=3)
        s.put(ex - 1, 33, ("brass", 6), detail=3)
    # Beak.
    s.poly([(44.5, 41), (51.5, 41), (48, 48)], lambda x, y: ("brass", 3 if x < 48 else 2), detail=3)
    s.put(46, 42, ("brass", 5), detail=3)
    moss(s, [(20, GROUND - 10, 3), (74, GROUND - 3, 2), (26, lid + 4, 2)])


@item("star-statue")
def star(s: Sprite) -> None:
    s.box(22, GROUND - 8, 74, GROUND, 4, "stone", (1, 2, 4), side=5, texture="stone")
    # Column with a base collar and a capital.
    s.cylinder(40, 56, 58, GROUND - 12, "stone", (1, 2, 3, 4), grain=0.12)
    s.box(36, GROUND - 16, 60, GROUND - 12, 2, "stone", (1, 3, 4), side=3)
    s.box(34, 54, 62, 60, 4, "stone", (1, 3, 4), side=4)
    for y in range(64, GROUND - 17, 5):
        s.line(43, y, 44, y + 2, ("stone", 2), 1, clip=True)
    # A short brass stem carries the star.
    s.cylinder(45, 51, 44, 50, "brass", (1, 2, 3))
    bevelled_star(s, 48, 30, 23, 10, "brass", (1, 2, 3, 4, 5))
    # Ridge highlights and a polished glint on the lit arm.
    s.line(48, 30, 48, 9, ("brass", 5), 1.0, clip=True)
    s.line(48, 30, 27, 23, ("brass", 5), 1.0, clip=True)
    s.ellipse(41, 24, 2.2, 1.6, lambda x, y: ("brass", 6), detail=2, clip=True)
    moss(s, [(26, GROUND - 4, 2), (70, GROUND - 8, 2)])


@item("stone-lantern")
def lantern(s: Sprite) -> None:
    ramp = "limestone"
    s.box(24, GROUND - 7, 72, GROUND, 4, ramp, (1, 2, 4), side=5, texture="stone")
    s.cylinder(39, 57, 64, GROUND - 11, ramp, (1, 2, 3, 4), grain=0.12)
    s.box(28, 60, 68, 66, 4, ramp, (1, 3, 4), side=5, texture="stone")
    # Firebox: carved frame with a glowing window.
    s.box(32, 39, 64, 56, 0, ramp, (1, 3, 4), side=5, texture="stone")
    s.rect(32, 56, 64, 58, lambda x, y: (ramp, 1))

    def glow(x: int, y: int):
        d = ((x + 0.5 - 46) / 9.0) ** 2 + ((y + 0.5 - 47) / 7.0) ** 2
        return ("ember", 4 if d < 0.18 else 3 if d < 0.55 else 2 if d < 1.0 else 1)

    s.rect(38, 42, 57, 54, glow, detail=4)
    s.rect(47, 42, 49, 54, lambda x, y: (ramp, 2), detail=2)  # Mullion.
    s.rect(38, 41, 57, 42, lambda x, y: (ramp, 0), detail=2)
    s.rect(37, 42, 38, 54, lambda x, y: (ramp, 4), detail=2)
    # Roof with upturned eaves.
    s.rect(16, 36, 80, 39, lambda x, y: (ramp, 1))
    roof = [(39, 25), (57, 25), (80, 34), (86, 31), (85, 36), (11, 36), (10, 31), (16, 34)]
    s.poly(roof, lambda x, y: (ramp, (5 if x < 34 else 4) if x < 50 else (3 if x < 66 else 2)))
    for x0, x1 in ((44, 26), (52, 70)):
        s.line(x0, 27, x1, 35, (ramp, 2 if x1 > 48 else 3), 1.0, clip=True)
    s.rect(39, 24, 57, 26, lambda x, y: (ramp, 5))
    # Jewel finial.
    s.rect(45, 20, 51, 25, lambda x, y: (ramp, 2 if x > 48 else 3))
    s.ellipsoid(48, 16, 5, 5.5, ramp, (2, 3, 4, 5), grain=0)
    s.poly([(45.5, 13), (50.5, 13), (48, 7)], lambda x, y: (ramp, 4 if x < 48 else 3))
    # Warm light spilling on the platform below the window.
    for x in range(40, 56):
        if hash01(x, 3, 5) > 0.35:
            s.mark(x, 59, ("ember", 1))
    moss(s, [(14, 33, 2), (28, GROUND - 4, 3), (66, GROUND - 9, 2), (40, 66, 2)])
