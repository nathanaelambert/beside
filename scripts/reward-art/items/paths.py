"""Paths: lamps, posts and stones that line a walk. Each reads as a finished piece alone."""

from __future__ import annotations

import math

from items import item
from items.flora import ground, leaf, tuft
from items.flowers import rose
from items.parts import moss
from toolkit import Sprite, hash01

CX = 48


def footing(s: Sprite, w: float, ramp: str = "stone", h: float = 5.0) -> None:
    g = ground(s)
    s.ellipsoid(CX, g - h / 2, w / 2, h / 2, ramp, (1, 2, 3, 4), grain=0.1)


def glow(cx: float, cy: float, rx: float, ry: float):
    def shader(x: int, y: int):
        d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
        return ("ember", 4 if d < 0.2 else 3 if d < 0.6 else 2)
    return shader


# -- stepping-stone trio ---------------------------------------------------------------

def flagstone(s: Sprite, x: float, y: float, rx: float, ry: float, seed: int) -> None:
    """A flat warm flagstone: a thin lit slab with a chipped rim."""
    pts = []
    for k in range(9):
        a = k * 2 * math.pi / 9
        r = 1 + (hash01(k, 1, seed) - 0.5) * 0.22
        pts.append((x + math.cos(a) * rx * r, y + math.sin(a) * ry * r))
    edge = [(px, py + 3) for px, py in pts]
    s.poly(edge, lambda px, py: ("limestone", 1))
    s.poly(pts, lambda px, py: ("limestone", 4 if (px - x) * 0.6 + (py - y) * 1.4 < 0 else 3))
    s.ellipse(x - rx * 0.35, y - ry * 0.3, rx * 0.35, ry * 0.25, lambda px, py: ("limestone", 5), clip=True)
    s.line(x - rx * 0.2, y + ry * 0.1, x + rx * 0.4, y - ry * 0.1, ("limestone", 2), 1.0, clip=True)


@item("stepping-stones", seed=3)
def stepping_stones(s: Sprite) -> None:
    g = ground(s)
    # Moss tucked between and around the stones.
    for x, y, r in ((CX - 8, g - 14, 5), (CX + 10, g - 10, 5), (CX - 22, g - 5, 4), (CX + 26, g - 20, 3)):
        s.ellipse(x, y, r + 2, r * 0.6, lambda px, py: ("stem", 2 + (px + py) % 2))
    flagstone(s, CX + 18, g - 24, 10, 5.2, 1)
    flagstone(s, CX - 4, g - 18, 12, 6.0, 2)
    flagstone(s, CX - 14, g - 7, 11, 5.4, 3)
    tuft(s, CX + 8, g - 4, 4, 6, 5, seed=4)
    tuft(s, CX + 30, g - 14, 3, 5, 4, seed=6)


# -- iron lamppost ---------------------------------------------------------------------

@item("iron-lamppost", seed=5)
def iron_lamppost(s: Sprite) -> None:
    g = ground(s)
    footing(s, 22)
    # Stepped iron base, fluted post and a scrolled collar.
    s.box(CX - 7, g - 10, CX + 7, g - 3, 2, "iron", (1, 2, 3), side=3)
    s.cylinder(CX - 4, CX + 4, g - 16, g - 10, "iron", (1, 2, 3, 4))
    s.cylinder(CX - 2.5, CX + 2.5, 26, g - 16, "iron", (1, 2, 3, 4))
    s.line(CX - 1, 30, CX - 1, g - 18, ("iron", 4), 0.9)
    s.box(CX - 5, 24, CX + 5, 27, 1, "iron", (1, 2, 3), side=2)
    for side in (-1, 1):
        s.line(CX + side * 2, 32, CX + side * 7, 27, ("iron", 2), 1.2)
        s.put(int(CX + side * 7), 26, ("iron", 3), detail=2)
    # Lantern: glass box with glowing flame, bars, and a peaked cap.
    s.poly([(CX - 6, 24), (CX + 6, 24), (CX + 9, 9), (CX - 9, 9)], lambda x, y: ("iron", 1))
    s.poly([(CX - 5, 22), (CX + 5, 22), (CX + 7.5, 10), (CX - 7.5, 10)], glow(CX - 1, 15, 7, 8), detail=4)
    s.skip_outline(CX - 8, 9, CX + 8, 23)
    s.line(CX, 10, CX, 22, ("iron", 1), 1.0, detail=2)
    s.poly([(CX - 11, 9), (CX + 11, 9), (CX + 3, 2), (CX - 3, 2)],
           lambda x, y: ("iron", 3 if x < CX else 1))
    s.rect(CX - 11, 8, CX + 11, 10, lambda x, y: ("iron", 2))
    s.ellipsoid(CX, 1.5, 2.2, 2.2, "brass", (2, 3, 4), grain=0)
    moss(s, [(CX - 9, g - 3, 2), (CX + 9, g - 2, 1)])


# -- paper-lantern pole ----------------------------------------------------------------

@item("paper-lantern-pole", seed=7)
def paper_lantern_pole(s: Sprite) -> None:
    g = ground(s)
    footing(s, 20)
    # A shepherd's-crook post of smooth timber.
    px = CX - 10
    s.cylinder(px - 3, px + 3, 18, g - 3, "wood", (1, 2, 3, 4))
    pts = [(px, 18)]
    for k in range(1, 9):
        a = math.pi - k * (math.pi * 0.62) / 8
        pts.append((px + 11 + math.cos(a) * 11, 18 - math.sin(a) * 11))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        s.line(x0, y0, x1, y1, ("wood", 3), 5.0)
        s.line(x0, y0 + 1.5, x1, y1 + 1.5, ("wood", 1), 1.4)
    hx, hy = pts[-1]
    s.line(hx, hy, hx + 1, hy + 9, ("iron", 2), 1.0)
    # The lantern: a ribbed paper globe glowing warm cream.
    lx, ly = hx + 1, hy + 21
    s.rect(lx - 4, ly - 13, lx + 5, ly - 10, lambda x, y: ("wood", 1))

    def paper(x: int, y: int):
        d = ((x + 0.5 - (lx - 2)) / 9) ** 2 + ((y + 0.5 - (ly - 2)) / 10) ** 2
        rib = (y - ly) % 4 == 0
        if rib:
            return ("paper", 0 if x > lx + 3 else 1)
        return ("ember", 4) if d < 0.18 else ("paper", 3 if d < 0.6 else 2 if x < lx + 4 else 1)

    s.ellipse(lx, ly, 8, 10, paper, detail=3)
    s.skip_outline(int(lx - 8), int(ly - 10), int(lx + 3), int(ly + 10))
    s.rect(lx - 4, ly + 9, lx + 5, ly + 12, lambda x, y: ("wood", 1))
    s.line(lx, ly + 12, lx, ly + 17, ("scarlet", 3), 1.2, detail=3)
    s.put(int(lx), int(ly + 17), ("scarlet", 2), detail=3)
    moss(s, [(px - 6, g - 3, 2), (px + 6, g - 2, 1)])


# -- string-light post -----------------------------------------------------------------

@item("string-light-post", seed=11)
def string_light_post(s: Sprite) -> None:
    g = ground(s)
    s.ellipsoid(CX - 8, g - 2.5, 10, 2.5, "stone", (1, 2, 3, 4), grain=0.1)
    # A timber post with a short bracket arm at its top, like a sign post.
    px = CX - 8
    s.box(px - 3, 20, px + 4, g - 3, 0, "wood", (1, 3, 4), side=3, texture="wood")
    s.box(px - 4, 16, px + 5, 20, 2, "wood", (1, 3, 4), side=2)
    s.box(px + 4, 21, CX + 20, 25, 2, "wood", (1, 2, 4), side=2, texture="wood")
    s.line(px + 4, 36, px + 11, 25, ("wood", 2), 2.0)
    # A scalloped festoon of fairy lights along the arm: three swags, a warm bulb in each.
    hooks = [px + 5, px + 13, px + 21, px + 28]
    for x0, x1 in zip(hooks, hooks[1:]):
        prev = (x0, 26)
        for k in range(1, 7):
            t = k / 6
            nxt = (x0 + (x1 - x0) * t, 26 + math.sin(t * math.pi) * 5)
            s.line(prev[0], prev[1], nxt[0], nxt[1], ("iron", 1), 1.0)
            prev = nxt
        bx, by = (x0 + x1) / 2, 31
        s.ellipse(bx, by + 3, 2.6, 3.2, glow(bx - 1, by + 2, 2.6, 3.2), detail=4)
        s.skip_outline(int(bx - 3), int(by), int(bx + 4), int(by + 7))
    for x in hooks:
        s.put(int(x), 26, ("iron", 2), detail=2)
    moss(s, [(px - 7, g - 3, 2), (px + 8, g - 2, 1)])
    tuft(s, px + 9, g - 1, 3, 5, 4, seed=3)


# -- birdhouse post --------------------------------------------------------------------

@item("birdhouse-post", seed=13)
def birdhouse_post(s: Sprite) -> None:
    g = ground(s)
    footing(s, 18)
    s.box(CX - 3, 40, CX + 4, g - 3, 0, "wood", (1, 2, 3), side=3, texture="wood")
    # A painted house: cream walls, a sky-blue front, red roof, round door and perch.
    s.box(CX - 13, 40, CX + 13, 44, 2, "wood", (1, 3, 4), side=3)
    s.rect(CX - 11, 20, CX + 11, 40, lambda x, y: ("sky", 3 if x < CX + 6 else 2))
    s.rect(CX + 6, 20, CX + 11, 40, lambda x, y: ("sky", 1))
    s.poly([(CX - 11, 20), (CX + 11, 20), (CX, 9)], lambda x, y: ("sky", 3 if x < CX + 3 else 2))
    for y in range(24, 40, 4):
        s.line(CX - 11, y, CX + 5, y, ("sky", 2), 1.0, clip=True)
    # Roof.
    s.poly([(CX - 15, 22), (CX - 1, 6), (CX + 1, 6), (CX - 9, 22)], lambda x, y: ("scarlet", 4))
    s.poly([(CX + 15, 22), (CX + 1, 6), (CX - 1, 6), (CX + 9, 22)], lambda x, y: ("scarlet", 2))
    s.line(CX - 14, 22, CX - 1, 7, ("scarlet", 5), 1.0)
    s.ellipse(CX - 1, 27, 3.6, 3.6, lambda x, y: ("navy", 0), detail=4)
    s.line(CX - 1, 33, CX - 1, 36, ("wood", 3), 1.4, detail=3)
    s.line(CX - 4, 35, CX + 2, 35, ("wood", 3), 1.4, detail=3)
    # A little bird on the roof ridge.
    s.ellipse(CX + 6, 8, 3.2, 2.4, lambda x, y: ("cream", 4 if x < CX + 6 else 3), detail=3)
    s.ellipse(CX + 3.5, 6, 1.8, 1.8, lambda x, y: ("cream", 4), detail=3)
    s.put(int(CX + 1.8), 6, ("ember", 2), detail=4)
    s.put(int(CX + 3), 5, ("iron", 0), detail=4)
    s.line(CX + 8, 8, CX + 11, 6, ("cream", 2), 1.2, detail=3)
    moss(s, [(CX - 7, g - 3, 2), (CX + 7, g - 2, 1)])


# -- milestone stone -------------------------------------------------------------------

@item("milestone-stone", seed=17)
def milestone_stone(s: Sprite) -> None:
    g = ground(s)
    s.ellipsoid(CX, g - 3, 22, 3, "stem", (1, 2, 3), grain=0.3)
    ramp = "limestone"
    # A squat, round-shouldered roadside marker: a drum with a domed crown.
    s.cylinder(CX - 15, CX + 15, 52, g - 3, ramp, (1, 2, 3, 4), grain=0.15)
    s.ellipse(CX, g - 3, 15, 4, lambda x, y: (ramp, 1 if x > CX + 4 else 2) if y > g - 3 else None)
    s.ellipsoid(CX, 52, 15, 11, ramp, (1, 2, 3, 4, 5), grain=0.1)
    s.rect(CX - 15, 52, CX + 15, 53, lambda x, y: (ramp, 2), clip=True)
    # A painted band and a carved arrow with a mile numeral beneath it.
    s.rect(CX - 15, 55, CX + 15, 58, lambda x, y: ("cream", 4 if x < CX + 6 else 2), detail=2, clip=True)
    s.line(CX - 8, 64, CX + 3, 64, (ramp, 0), 1.8, detail=4)
    s.poly([(CX + 2, 60), (CX + 7, 64), (CX + 2, 68)], lambda x, y: (ramp, 0), detail=4)
    for x in (CX - 6, CX - 3):
        s.line(x, 72, x, 77, (ramp, 1), 1.4, detail=4)
    s.line(CX + 1, 72, CX + 4, 77, (ramp, 1), 1.4, detail=4)
    s.line(CX + 4, 72, CX + 1, 77, (ramp, 1), 1.4, detail=4)
    moss(s, [(CX - 11, g - 6, 3), (CX + 10, g - 5, 2), (CX - 8, 46, 2), (CX + 6, 44, 1)])
    tuft(s, CX + 17, g - 1, 4, 7, 5, seed=2)
    tuft(s, CX - 18, g - 1, 3, 6, 4, seed=5)


# -- rose trellis ----------------------------------------------------------------------

@item("rose-trellis", seed=19)
def rose_trellis(s: Sprite) -> None:
    g = ground(s)
    s.ellipsoid(CX, g - 3, 22, 3, "stem", (1, 2, 3), grain=0.3)
    # Two posts with a fan-arched lattice panel between them.
    for x in (CX - 18, CX + 15):
        s.box(x, 16, x + 4, g - 2, 0, "wood", (1, 3, 4), side=1)
    top = lambda x: 16 - 8 * math.cos((x - CX + 1.5) / 17 * math.pi / 2)  # noqa: E731
    for x in range(CX - 15, CX + 16):
        s.put(x, int(top(x)), ("wood", 4))
        s.put(x, int(top(x)) + 1, ("wood", 2))
    for k in range(-6, 7):
        x0 = CX + k * 5
        for sign in (-1, 1):
            s.line(x0, 66, x0 + sign * 30, 66 - 30 * 1.0, ("wood", 3 if sign < 0 else 2), 1.2)
    # Trim the lattice to the panel.
    for y in range(0, 96):
        for x in range(0, 96):
            m = s.get(x, y)
            if m and m[0] == "wood" and m[1] in (2, 3) and (x < CX - 14 or x > CX + 14 or y < top(x) + 1 or y > 66):
                if not (CX - 18 <= x < CX - 14 or CX + 15 <= x < CX + 19):
                    s.put(x, y, None)
    s.box(CX - 18, 64, CX + 19, 67, 1, "wood", (1, 2, 4))
    # Climbing roses: canes and leaves winding up from the ground.
    for sx, pts in ((CX - 14, [(CX - 14, g - 2), (CX - 10, 60), (CX - 14, 44), (CX - 6, 30), (CX - 2, 18)]),
                    (CX + 12, [(CX + 12, g - 2), (CX + 8, 58), (CX + 12, 42), (CX + 4, 28), (CX + 6, 14)])):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            s.line(x0, y0, x1, y1, ("stem", 2), 1.4)
        for k, (x, y) in enumerate(pts[1:]):
            side = -1 if k % 2 else 1
            leaf(s, x, y, x + side * 6, y - 3, 3.6, "oak", (2, 4) if side < 0 else (1, 3))
            leaf(s, x, y + 2, x - side * 5, y + 5, 3.2, "oak", (2, 3))
    for x, y in ((CX - 10, 58), (CX - 13, 42), (CX - 5, 28), (CX + 9, 56), (CX + 11, 40), (CX + 3, 26),
                 (CX - 1, 16), (CX + 6, 12), (CX - 2, 46)):
        rose(s, x, y, 3.6)


# -- stone urn -------------------------------------------------------------------------

@item("stone-urn", seed=23)
def stone_urn(s: Sprite) -> None:
    g = ground(s)
    ramp = "limestone"
    # Square plinth, turned foot, then the bowl with a rolled lip.
    s.box(CX - 11, g - 9, CX + 11, g - 1, 3, ramp, (1, 3, 4), side=4, texture="stone")
    s.cylinder(CX - 5, CX + 5, g - 20, g - 12, ramp, (1, 2, 3, 4))
    s.ellipse(CX, g - 20, 8, 2.5, lambda x, y: (ramp, 3 if x < CX + 3 else 1))

    def bowl(x: int, y: int):
        nx = (x + 0.5 - CX) / 17
        return (ramp, 4 if nx < -0.4 else 3 if nx < 0.2 else 2 if nx < 0.6 else 1)

    s.poly([(CX - 17, 40), (CX + 17, 40), (CX + 13, 58), (CX + 6, 66), (CX - 6, 66), (CX - 13, 58)], bowl)
    for k in range(-3, 4):
        s.line(CX + k * 4, 50, CX + k * 3, 62, (ramp, 2 if k > 0 else 3), 1.0, clip=True)
    s.rect(CX - 15, 46, CX + 15, 47, lambda x, y: (ramp, 1), clip=True)
    s.ellipse(CX, 40, 19, 4.5, lambda x, y: (ramp, 5 if x < CX - 6 else 4 if x < CX + 8 else 2))
    s.ellipse(CX, 39.5, 15, 3, lambda x, y: ("wood", 1))
    # Overflowing greenery: a mound, trailing vines over the lip, a few cream blooms.
    from items.flora import canopy

    canopy(s, [(CX - 9, 33, 8), (CX + 9, 33, 8), (CX, 26, 10)], "spring", (1, 2, 3, 4), seed=23, leaf=2.2,
           bounds=(CX - 18, 16, CX + 18, 40))
    for x0, side in ((CX - 16, -1), (CX + 15, 1), (CX - 8, -1)):
        prev = (x0, 39)
        for k in range(1, 7):
            nxt = (x0 + side * (1.5 + k * 0.6), 39 + k * 4)
            s.line(prev[0], prev[1], nxt[0], nxt[1], ("spring", 2), 1.2)
            leaf(s, nxt[0], nxt[1], nxt[0] + side * 4, nxt[1] + 1, 3.2, "spring", (2, 4) if side < 0 else (1, 3))
            prev = nxt
    for x, y in ((CX - 6, 22), (CX + 7, 26), (CX - 12, 30), (CX + 2, 18)):
        s.ellipse(x, y, 1.8, 1.6, lambda px, py: ("cream", 5 if px < x else 4), detail=3)
        s.put(int(x), int(y), ("gold", 4), detail=4)
