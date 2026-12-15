"""Wilds: ferns, mushrooms, kitchen-garden patches and stones that gather like a walk."""

from __future__ import annotations

import math
from typing import Sequence

from items import item
from items.flora import canopy, fruit, ground, leaf, leaf_tuft, seedling, stem, tuft
from items.flowers import base_soil, closed_bud, radial
from items.parts import moss
from items.trees import frond
from toolkit import Sprite, hash01

CX = 48


def moss_bed(s: Sprite, w: float, h: float = 4.0) -> None:
    g = ground(s)
    s.ellipsoid(CX, g - h / 2 - 0.5, w / 2, h / 2 + 0.5, "stem", (1, 2, 3), grain=0.35)


# -- woodland fern ---------------------------------------------------------------------

def fiddlehead(s: Sprite, x: float, base: float, h: float, curl: int = 1) -> None:
    stem(s, [(x, base), (x + curl * 1.5, base - h * 0.6), (x, base - h)], ("spring", 3), 1.8)
    s.ellipse(x - curl * 1.5, base - h - 1, 2.8, 2.6, lambda px, py: ("spring", 4 if px < x else 2), detail=3)
    s.put(int(x - curl * 1.5), int(base - h - 1), ("spring", 1), detail=3)


@item("fern", growth=True, seed=3)
def fern(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        moss_bed(s, 20)
        fiddlehead(s, CX - 4, g - 3, 6, 1)
        fiddlehead(s, CX + 5, g - 3, 8, -1)
        return
    if stage == "young":
        moss_bed(s, 24)
        for angle, length, lit in ((-150, 20, True), (-30, 20, False), (-105, 24, True), (-75, 23, False)):
            frond(s, CX, g - 4, angle, length, 4, lit, 3, ramp="spring")
        fiddlehead(s, CX + 2, g - 4, 9, -1)
        return
    moss_bed(s, 34)
    for angle, length, lit in ((-165, 30, False), (-15, 30, False), (-140, 32, True), (-40, 31, False),
                               (-115, 34, True), (-65, 33, False), (-92, 30, True)):
        frond(s, CX, g - 5, angle, length, 8, lit, 4, ramp="spring")
    fiddlehead(s, CX - 3, g - 4, 8, 1)


# -- toadstool ring --------------------------------------------------------------------

def toadstool(s: Sprite, x: float, base: float, cap_r: float, stalk_h: float, seed: int) -> None:
    """A cream stalk under a domed scarlet cap with cream spots and a pale gill rim."""
    sw = max(2.0, cap_r * 0.42)
    s.cylinder(x - sw, x + sw, base - stalk_h, base, "cream", (1, 2, 3, 4))
    s.ellipse(x, base - 1, sw + 1.2, 1.6, lambda px, py: ("cream", 2))
    top = base - stalk_h
    # A domed cap (upper half of a lit ellipsoid) over a pale gill rim.
    ry = cap_r * 0.78

    def cap(px: int, py: int):
        nx, ny = (px + 0.5 - x) / cap_r, (py + 0.5 - top) / ry
        nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
        d = nx * -0.56 + ny * -0.62 + nz * 0.55
        return ("scarlet", 4 if d > 0.62 else 3 if d > 0.25 else 2 if d > -0.1 else 1)

    s.fill(lambda px, py: ((px - x) / cap_r) ** 2 + ((py - top) / ry) ** 2 <= 1 and py <= top + 1,
           (x - cap_r, top - ry, x + cap_r, top + 1), cap, detail=2)
    s.ellipse(x, top + 1, cap_r * 0.9, max(1.2, cap_r * 0.2), lambda px, py: ("cream", 2 if px > x else 3),
              detail=2)
    # Spots.
    for k in range(max(2, int(cap_r / 2))):
        a = math.pi + 0.35 + k * (math.pi - 0.7) / max(1, int(cap_r / 2) - 1)
        rr = cap_r * (0.45 + 0.25 * hash01(k, 1, seed))
        px, py = x + math.cos(a) * rr, top + math.sin(a) * rr * 0.7
        s.mark(int(px), int(py), ("cream", 5), 3)
        s.mark(int(px) + 1, int(py), ("cream", 4), 3)
        if cap_r > 6:
            s.mark(int(px), int(py) + 1, ("cream", 4), 3)


@item("toadstool-ring", growth=True, seed=5)
def toadstool_ring(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        moss_bed(s, 22)
        toadstool(s, CX - 4, g - 2, 3.0, 3, 1)
        toadstool(s, CX + 5, g - 2, 2.4, 2, 2)
        return
    if stage == "young":
        moss_bed(s, 28)
        toadstool(s, CX - 5, g - 2, 5.5, 8, 1)
        toadstool(s, CX + 7, g - 2, 4.0, 5, 2)
        return
    moss_bed(s, 46, 6)
    toadstool(s, CX + 13, g - 4, 7.0, 10, 3)
    toadstool(s, CX - 6, g - 3, 10.0, 16, 1)
    toadstool(s, CX + 4, g - 2, 5.0, 6, 2)
    toadstool(s, CX - 18, g - 2, 4.5, 6, 4)
    moss(s, [(CX - 10, g - 3, 2), (CX + 18, g - 2, 2)])


# -- cattail reeds ---------------------------------------------------------------------

def blades(s: Sprite, n: int, h: float, spread: float, seed: int, ramp: str = "stem") -> None:
    g = ground(s)
    for k in range(n):
        t = (k / max(1, n - 1)) - 0.5
        lean = t * spread + (hash01(k, 1, seed) - 0.5) * 4
        hh = h * (0.7 + 0.3 * hash01(k, 2, seed))
        leaf(s, CX + t * 6, g - 2, CX + t * 6 + lean, g - hh, 3.4, ramp, (3, 4) if t <= 0 else (1, 3))


def cattail(s: Sprite, x: float, top: float, h: float, ripe: bool = True) -> None:
    g = ground(s)
    stem(s, [(x, g - 3), (x, top - 5)], ("stem", 3), 1.6)
    ramp, tones = ("wood", (1, 2, 3)) if ripe else ("stem", (2, 3, 4))
    s.cylinder(x - 2.4, x + 2.6, top, top + h, ramp, tones, detail=2)
    s.ellipse(x + 0.1, top, 2.5, 1.4, lambda px, py: (ramp, tones[1]), detail=2)
    s.ellipse(x + 0.1, top + h, 2.5, 1.4, lambda px, py: (ramp, tones[0]), detail=2)


@item("cattail-reeds", growth=True, seed=7)
def cattail_reeds(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        base_soil(s, 10)
        blades(s, 4, 16, 10, 2)
        return
    g = ground(s)
    if stage == "young":
        base_soil(s, 11)
        blades(s, 6, 34, 16, 3)
        cattail(s, CX + 2, g - 40, 8, ripe=False)
        return
    s.ellipsoid(CX, g - 2.5, 16, 2.5, "sky", (1, 2, 3), grain=0.2)  # A sliver of pond.
    blades(s, 9, 60, 30, 7)
    cattail(s, CX - 6, g - 72, 13)
    cattail(s, CX + 5, g - 62, 12)
    cattail(s, CX + 14, g - 48, 10)
    cattail(s, CX - 15, g - 44, 9, ripe=False)


# -- blueberry bush --------------------------------------------------------------------

BERRIES = ((34, 66), (40, 58), (56, 56), (62, 66), (48, 70), (30, 74), (66, 76), (44, 48), (54, 44),
           (38, 76), (58, 76))


@item("blueberry-bush", growth=True, seed=11)
def blueberry_bush(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        seedling(s, "oak", (2, 3, 4), height=16, spread=13, pointed=True)
        return
    if stage == "young":
        base_soil(s, 12)
        canopy(s, [(40, 76, 9), (56, 76, 9), (48, 68, 10)], "oak", (1, 2, 3, 4), seed=3, leaf=2.2)
        for x, y in ((42, 74), (54, 70)):
            fruit(s, x, y, "olive", 2.0, (2, 3, 4), glint=5)
        return
    base_soil(s, 16)
    canopy(s, [(30, 74, 12), (66, 74, 12), (48, 78, 11), (38, 60, 13), (58, 60, 13), (48, 48, 11)],
           "oak", (1, 2, 3, 4), seed=11, leaf=2.4, bounds=(16, 36, 80, 88))
    for x, y in BERRIES:
        fruit(s, x, y, "navy", 2.6, (1, 2, 3), glint=4)
        s.mark(int(x) + 1, int(y) - 2, ("sky", 4), 3)


# -- pumpkin patch ---------------------------------------------------------------------

def pumpkin(s: Sprite, x: float, base: float, r: float) -> None:
    """A ribbed harvest pumpkin with a curly stalk."""
    cy = base - r * 0.72
    s.ellipsoid(x, cy, r, r * 0.72, "ember", (0, 1, 2, 3), grain=0, detail=2)
    # Ribs: darker grooves that bow around the body.
    for k in (-2, -1, 1, 2):
        off = k * r * 0.36
        pts = [(x + off * math.cos(t * 0.9) * 1.0, cy + math.sin(t) * r * 0.66) for t in
               [i / 6 * math.pi - math.pi / 2 for i in range(7)]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            s.line(x0, y0, x1, y1, ("ember", 0 if k > 0 else 1), 1.0, detail=2, clip=True)
    s.ellipse(x - r * 0.45, cy - r * 0.35, r * 0.18, r * 0.12, lambda px, py: ("ember", 4), detail=3, clip=True)
    s.line(x, cy - r * 0.6, x + 1.5, cy - r * 0.95, ("wood", 2), 2.2, detail=3)
    s.line(x + 1.5, cy - r * 0.95, x + 4, cy - r * 0.9, ("stem", 3), 1.0)


@item("pumpkin-patch", growth=True, seed=13)
def pumpkin_patch(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        seedling(s, "spring", (2, 3, 4), height=8, spread=10)
        return

    def vine(points) -> None:
        stem(s, points, ("spring", 2), 1.6)

    def big_leaf(x: float, y: float, r: float) -> None:
        canopy(s, [(x, y, r, 0.75)], "spring", (1, 2, 3, 4), seed=int(x), leaf=2.0, bumps=0.22, backing=0)
        s.line(x, y, x + r * 0.6, y - r * 0.3, ("spring", 1), 0.9, clip=True)

    base_soil(s, 16 if stage == "mature" else 12)
    if stage == "young":
        vine([(CX - 16, g - 4), (CX - 6, g - 8), (CX + 6, g - 5), (CX + 14, g - 10)])
        for x, y, r in ((CX - 10, g - 13, 7), (CX + 8, g - 16, 7.5)):
            big_leaf(x, y, r)
        stem(s, [(CX + 14, g - 10), (CX + 16, g - 20)], ("spring", 2), 1.4)
        radial(s, CX + 16, g - 22, 4.5, 5, "gold", (3, 4, 5), ("ember", (2, 3)), petal_w=0.9)
        s.ellipsoid(CX - 2, g - 5, 3.5, 2.8, "spring", (2, 3, 4), grain=0, detail=3)
        return
    vine([(CX - 26, g - 6), (CX - 16, g - 12), (CX - 4, g - 8), (CX + 8, g - 12), (CX + 22, g - 6),
          (CX + 26, g - 12), (CX + 23, g - 15)])
    for x, y, r in ((CX - 20, g - 16, 7.5), (CX + 2, g - 24, 8.5), (CX + 22, g - 18, 7), (CX - 4, g - 12, 6)):
        big_leaf(x, y, r)
    pumpkin(s, CX - 12, g - 1, 11)
    pumpkin(s, CX + 13, g - 2, 8.5)


# -- lettuce row -----------------------------------------------------------------------

def butterhead(s: Sprite, x: float, base: float, r: float, seed: int) -> None:
    """Ruffled outer leaves cupping a pale, tight heart."""
    cy = base - r * 0.7
    s.ellipsoid(x, cy, r, r * 0.7, "spring", (1, 2, 3, 4), grain=0.2, detail=2)
    for k in range(7):
        a = math.pi + k * math.pi / 6
        px, py = x + math.cos(a) * r * 0.8, cy + math.sin(a) * r * 0.55
        s.line(x, cy + 1, px, py, ("spring", 2 if math.cos(a) > 0.2 else 3), 1.0, clip=True)
    s.ellipsoid(x - r * 0.1, cy - r * 0.15, r * 0.45, r * 0.38, "spring", (3, 4, 5), grain=0, detail=3)
    for k in range(int(r * 2.2)):
        a = k * 2 * math.pi / int(r * 2.2)
        px, py = x + math.cos(a) * r, cy + math.sin(a) * r * 0.7
        if hash01(k, 2, seed) > 0.4:
            s.mark(int(px), int(py), ("spring", 4 if px < x else 2), 1)


@item("lettuce-row", growth=True, seed=17)
def lettuce_row(s: Sprite, stage: str) -> None:
    g = ground(s)
    # A neat raised bed of dark, tilled soil.
    s.box(CX - 30, g - 6, CX + 31, g, 3, "wood", (0, 1, 2), side=3, texture="wood")
    for x in range(CX - 28, CX + 29, 5):
        s.line(x, g - 9, x + 3, g - 9, ("wood", 0), 1.0, clip=True)
    if stage == "sprout":
        for k, x in enumerate((CX - 18, CX, CX + 18)):
            for side in (-1, 1):
                leaf(s, x, g - 7, x + side * 5, g - 13 - k % 2, 3.6, "spring", (3, 5) if side < 0 else (2, 3))
        return
    if stage == "young":
        for k, x in enumerate((CX - 18, CX, CX + 18)):
            butterhead(s, x, g - 6, 6 + k % 2, k)
        return
    for k, x in enumerate((CX - 19, CX, CX + 19)):
        butterhead(s, x, g - 6, 9.5 - (k == 1) * 0.0 + (k % 2), k)


# -- strawberry patch ------------------------------------------------------------------

def trefoil(s: Sprite, x: float, y: float, r: float, seed: int) -> None:
    """A three-part toothed strawberry leaf."""
    for a, tone in ((-2.4, 4), (-1.57, 3), (-0.7, 2)):
        tip = (x + math.cos(a) * r * 1.5, y + math.sin(a) * r * 1.3)
        s.ellipse((x + tip[0]) / 2, (y + tip[1]) / 2, r * 0.6, r * 0.55, lambda px, py, t=tone: ("oak", t))
        s.line(x, y, tip[0], tip[1], ("oak", 1), 0.8, clip=True)


def strawberry(s: Sprite, x: float, y: float, size: float = 1.0) -> None:
    w, h = 3.4 * size, 4.6 * size
    s.poly([(x - w, y - h * 0.4), (x + w, y - h * 0.4), (x + w * 0.6, y + h * 0.4), (x, y + h * 0.8),
            (x - w * 0.6, y + h * 0.4)], lambda px, py: ("scarlet", 4 if px < x - 1 else 3 if px < x + 1 else 2),
           detail=3)
    for dx, dy in ((-1.5, 0), (1, -1), (0, 2), (1.8, 1.2)):
        s.mark(int(x + dx * size), int(y + dy * size), ("gold", 5), 3)
    s.poly([(x - w, y - h * 0.5), (x + w, y - h * 0.5), (x, y - h * 0.15)], lambda px, py: ("spring", 3), detail=3)


@item("strawberry-patch", growth=True, seed=19)
def strawberry_patch(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        base_soil(s, 11)
        trefoil(s, CX, g - 6, 4.0, 1)
        return
    base_soil(s, 14 if stage == "mature" else 12)
    leaves = ((CX - 14, g - 8, 5), (CX + 13, g - 8, 5), (CX - 4, g - 12, 6), (CX + 6, g - 14, 5.5),
              (CX - 20, g - 4, 4), (CX + 20, g - 4, 4)) if stage == "mature" else (
              (CX - 7, g - 8, 4.6), (CX + 7, g - 9, 4.6), (CX, g - 12, 5))
    for x, y, r in leaves:
        stem(s, [(CX, g - 2), (x, y)], ("oak", 2), 1.2)
        trefoil(s, x, y, r, int(x))
    if stage == "young":
        radial(s, CX - 9, g - 14, 3.4, 5, "cream", (3, 4, 5), ("gold", (3, 4)), petal_w=1.0)
        radial(s, CX + 10, g - 13, 3.4, 5, "cream", (3, 4, 5), ("gold", (3, 4)), petal_w=1.0)
        return
    for x, y in ((CX - 10, g - 20), (CX + 15, g - 18)):
        radial(s, x, y, 3.6, 5, "cream", (3, 4, 5), ("gold", (3, 4)), petal_w=1.0)
    for x, y, size in ((CX - 16, g - 7, 1.0), (CX + 2, g - 6, 1.15), (CX + 17, g - 8, 1.0), (CX - 4, g - 15, 0.9),
                       (CX + 10, g - 13, 0.85)):
        strawberry(s, x, y, size)


# -- boxwood ball ----------------------------------------------------------------------

def stone_rim(s: Sprite, w: float, h: float = 7.0) -> None:
    g = ground(s)
    s.ellipsoid(CX, g - h / 2, w / 2, h / 2, "stone", (1, 2, 3, 4), grain=0.1)
    # Flat cut stones around the rim.
    for k in range(-3, 4):
        x = CX + k * w / 7.5
        s.line(x, g - h + 1, x - 0.5, g - 1, ("stone", 1), 1.0, clip=True)
    s.ellipse(CX, g - h * 0.62, w / 2 - 3, h * 0.28, lambda x, y: ("wood", 1))


@item("boxwood-ball", growth=True, seed=23)
def boxwood_ball(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        stone_rim(s, 30)
        leaf(s, CX, g - 6, CX - 5, g - 14, 4.0, "pine", (3, 4))
        leaf(s, CX, g - 6, CX + 5, g - 15, 4.0, "pine", (2, 3))
        leaf(s, CX, g - 6, CX, g - 18, 4.0, "pine", (3, 4))
        return
    rim = 34 if stage == "young" else 44
    stone_rim(s, rim, 8)
    r = 10 if stage == "young" else 17
    cy = g - 7 - r * 0.9
    # Clipped evergreen: a dense dome of tiny leaf clusters, crisp edge.
    canopy(s, [(CX, cy, r, 0.95)], "pine", (1, 2, 3, 4, 5), seed=23, leaf=1.4, bumps=0.02, backing=0)
    for k in range(int(r * 3)):
        px = CX + (hash01(k, 1, 23) - 0.5) * r * 1.6
        py = cy + (hash01(k, 2, 23) - 0.5) * r * 1.6
        if (px - CX) + (py - cy) < -r * 0.2:
            s.mark(int(px), int(py), ("pine", 5), 1)


# -- pampas grass ----------------------------------------------------------------------

def plume(s: Sprite, x0: float, y0: float, x1: float, y1: float, w: float, seed: int) -> None:
    """A feathery cream plume, fuller near its top, lit on the left."""
    n = 16
    for k in range(n + 1):
        t = k / n
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * t
        r = w * math.sin(math.pi * (0.15 + t * 0.85)) * (0.55 + 0.45 * t)
        for py in range(int(y - r), int(y + r) + 1):
            for px in range(int(x - r), int(x + r) + 1):
                if (px - x) ** 2 + (py - y) ** 2 <= r * r and hash01(px // 2, py // 2, seed) > 0.06:
                    lit = (px - x) < 0
                    tone = 4 if lit and hash01(px, py, seed) > 0.45 else 3 if lit else 2
                    if hash01(px // 2, py // 3, seed + 1) < 0.18:
                        tone = 1
                    s.put(px, py, ("sand" if tone < 3 else "cream", tone + (1 if tone < 3 else 0)), 2)


@item("pampas-grass", growth=True, seed=29)
def pampas_grass(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        base_soil(s, 10)
        blades(s, 6, 14, 16, 1, ramp="olive")
        return
    if stage == "young":
        base_soil(s, 12)
        blades(s, 9, 28, 30, 2, ramp="olive")
        stem(s, [(CX + 1, g - 4), (CX + 3, g - 34)], ("sand", 3), 1.2)
        plume(s, CX + 3, g - 36, CX + 5, g - 46, 3.2, 3)
        return
    base_soil(s, 15)
    blades(s, 14, 34, 50, 7, ramp="olive")
    for x0, x1, y1, w in ((CX - 4, CX - 24, g - 64, 7.0), (CX + 1, CX + 3, g - 82, 7.5),
                          (CX + 4, CX + 25, g - 62, 7.0), (CX - 2, CX - 11, g - 76, 6.5)):
        top_y = y1
        stem(s, [(x0, g - 6), ((x0 + x1) / 2, (g + top_y) / 2 + 4), (x1, top_y + 26)], ("sand", 3), 1.4)
        plume(s, x1 + (x0 - x1) * 0.05, top_y + 28, x1 + (x1 - x0) * 0.12, top_y, w, int(x1))


# -- bamboo clump ----------------------------------------------------------------------

def cane(s: Sprite, x: float, top: float, w: float, seed: int, lean: float = 0.0) -> None:
    g = ground(s)
    s.cylinder(x - w / 2, x + w / 2, top, g - 2, "spring", (1, 2, 3, 4), detail=1)
    node = 11 + int(hash01(0, 1, seed) * 4)
    for y in range(int(g - 6), int(top) + 4, -node):
        s.rect(x - w / 2, y, x + w / 2, y + 1, lambda px, py: ("spring", 1), detail=2)
        s.rect(x - w / 2, y + 1, x + w / 2, y + 2, lambda px, py: ("spring", 5), detail=2)
        if hash01(y, 2, seed) > 0.55:
            side = 1 if hash01(y, 3, seed) > 0.5 else -1
            twig = (x + side * 8, y - 5)
            s.line(x + side * w / 2, y, twig[0], twig[1], ("spring", 3), 1.0)
            for k in range(3):
                leaf(s, twig[0], twig[1], twig[0] + side * (6 + k * 2), twig[1] + 1 + k * 3, 2.6, "spring",
                     (3, 5) if side < 0 else (2, 3))


@item("bamboo-clump", growth=True, seed=31)
def bamboo_clump(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        base_soil(s, 10)
        s.poly([(CX - 3, g - 2), (CX + 3, g - 2), (CX, g - 14)], lambda x, y: ("wood", 3 if x < CX else 2))
        s.poly([(CX + 6, g - 2), (CX + 10, g - 2), (CX + 8, g - 9)], lambda x, y: ("wood", 3 if x < CX + 8 else 2))
        leaf(s, CX, g - 12, CX - 6, g - 18, 3, "spring", (3, 4))
        return
    base_soil(s, 14 if stage == "mature" else 11)
    if stage == "young":
        cane(s, CX - 3, g - 40, 4.5, 3)
        cane(s, CX + 5, g - 30, 4.0, 5)
        return
    for x, top, w, seed in ((CX - 12, g - 66, 4.2, 1), (CX + 12, g - 72, 4.2, 4), (CX - 3, g - 84, 5.2, 2),
                            (CX + 5, g - 56, 4.6, 6), (CX - 18, g - 44, 3.8, 7)):
        cane(s, x, top, w, seed)
    for x, y, side in ((CX - 3, g - 84, -1), (CX + 12, g - 72, 1), (CX - 12, g - 66, -1)):
        for k in range(3):
            leaf(s, x, y + 2, x + side * (7 + k * 2), y + 4 + k * 3, 2.8, "spring", (3, 5) if side < 0 else (2, 3))


# -- stones ----------------------------------------------------------------------------

@item("mossy-boulder", seed=37)
def mossy_boulder(s: Sprite) -> None:
    g = ground(s)
    # Two weathered masses, the smaller one tucked in front.
    s.ellipsoid(CX + 2, g - 15, 26, 15, "stone", (1, 2, 3, 4, 5), grain=0.2)
    s.ellipsoid(CX - 14, g - 8, 13, 8, "stone", (1, 2, 3, 4), grain=0.2)
    # Facets and cracks.
    s.line(CX - 2, g - 28, CX + 6, g - 14, ("stone", 2), 1.0, clip=True)
    s.line(CX + 6, g - 14, CX + 4, g - 4, ("stone", 1), 1.0, clip=True)
    s.line(CX + 14, g - 24, CX + 22, g - 16, ("stone", 2), 1.0, clip=True)
    # A blanket of moss across the top, trailing down the lit side.
    for x in range(CX - 24, CX + 26):
        top = next((y for y in range(30, g) if s.get(x, y) is not None), None)
        if top is None:
            continue
        depth = 4 + int(hash01(x // 3, 1, 37) * 5) + (6 if x < CX else 0)
        for y in range(top, top + depth):
            if hash01(x // 2, y // 2, 37) > 0.2 + (y - top) / depth * 0.6:
                s.mark(x, y, ("stem", 4 if (y - top) < 2 and x < CX + 8 else 3 if x < CX + 10 else 2))
    # Lichen rosettes.
    for x, y in ((CX + 14, g - 10), (CX - 18, g - 6), (CX + 20, g - 20)):
        s.mark(x, y, ("gold", 4), 3)
        s.mark(x + 1, y, ("gold", 3), 3)
        s.mark(x, y + 1, ("gold", 3), 3)
    tuft(s, CX + 26, g - 1, 4, 7, 6, seed=2)
    tuft(s, CX - 26, g - 1, 3, 6, 5, seed=4)


def pebble(s: Sprite, x: float, base: float, rx: float, ry: float, ramp: str, tones: Sequence[int]) -> None:
    s.ellipsoid(x, base - ry, rx, ry, ramp, tones, grain=0)
    s.ellipse(x - rx * 0.35, base - ry * 1.45, rx * 0.3, ry * 0.18, lambda px, py: (ramp, tones[-1]), clip=True)


@item("river-pebbles", seed=41)
def river_pebbles(s: Sprite) -> None:
    g = ground(s)
    tuft(s, CX - 22, g - 3, 5, 9, 7, seed=3)
    tuft(s, CX + 20, g - 4, 4, 8, 6, seed=5)
    pebble(s, CX - 8, g - 3, 11, 6.5, "slate", (1, 2, 3, 4))
    pebble(s, CX + 10, g - 5, 9, 5.5, "cream", (1, 2, 3, 4))
    pebble(s, CX - 20, g - 1, 7, 4, "stone", (2, 3, 4, 5))
    pebble(s, CX + 2, g - 1, 8, 4.5, "stone", (1, 2, 3, 4))
    pebble(s, CX + 20, g - 1, 6, 3.6, "slate", (2, 3, 4, 5))
    pebble(s, CX - 2, g - 11, 5, 3.5, "cream", (2, 3, 4, 5))
    tuft(s, CX + 13, g - 1, 3, 6, 4, seed=8)
