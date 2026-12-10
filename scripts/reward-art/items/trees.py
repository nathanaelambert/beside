"""Trees: 40 x 40 mature crowns, with sprout and young frames in the 32 x 32 cell."""

from __future__ import annotations

import math

from items import item
from items.flora import (
    branch, canopy, fruit, ground, leaf, sapling, seedling, sparkle, trunk,
)
from toolkit import Sprite, band, hash01

CX = 60  # Mature frames are 120 device pixels wide.


def roots(s: Sprite, x: float, w: float, ramp: str = "wood") -> None:
    """A soft mossy ground patch where the trunk meets the lawn."""
    g = ground(s)
    s.ellipsoid(x, g - 2.5, w, 2.6, "stem", (1, 2, 3), grain=0.3)


def forked(s: Sprite, x: float, fork: float, limbs, w=(10, 14), tones=(1, 2, 3, 4), flare=7,
           lean=0.0) -> None:
    """A trunk that forks into visible limbs under the crown, like the meadow oak."""
    g = ground(s)
    trunk(s, x, fork - 4, g - 1, w[0], w[1], "wood", tones, lean=lean, flare=flare)
    for x1, y1, w0 in limbs:
        branch(s, x + (x1 - x) * 0.05, fork, x1, y1, w0, max(2.5, w0 * 0.45),
               tones=(tones[1], tones[3]) if x1 <= x else (tones[0], tones[2]))


def stages(s: Sprite, stage: str, ramp: str, sprout_tones=(1, 3, 4), crown=None, trunk_top=58,
           tones=(1, 2, 3, 4, 5), bark="wood", bark_tones=(1, 2, 3)) -> bool:
    """Shared sprout and young frames. Returns True when a stage was drawn."""
    if stage == "sprout":
        seedling(s, ramp, sprout_tones)
        return True
    if stage == "young":
        sapling(s, crown or [(40, 52, 11), (57, 50, 10), (48, 40, 11)], ramp, trunk_top, tones,
                bark, bark_tones)
        return True
    return False


# -- weeping willow ------------------------------------------------------------------

def willow_strands(s: Sprite, x0: int, x1: int, top_of, bottom_of, tones, step: int, seed: int,
                   skip=None) -> None:
    for i, x in enumerate(range(x0, x1, step)):
        if skip and skip(x):
            continue
        top = top_of(x)
        bottom = bottom_of(x) - hash01(i, 3, seed) * 10
        w = 5.0 + hash01(i, 5, seed) * 2.0
        sway = (hash01(i, 6, seed) - 0.5) * 3
        pts_l, pts_r = [], []
        n = 8
        for k in range(n + 1):
            t = k / n
            y = top + (bottom - top) * t
            cx = x + sway * t * t
            half = w / 2 * (1 - t * t * 0.8)
            pts_l.append((cx - half, y))
            pts_r.append((cx + half, y))
        lit = (x - CX) < 0
        def shader(px, py, x=x, top=top, bottom=bottom, lit=lit, sway=sway):
            t = (py - top) / max(1, bottom - top)
            # Leaf ticks in a herringbone down each frond.
            tick = (py + abs(px - int(x + sway * t * t)) * 2) % 6
            base = tones[2] if lit else tones[1]
            if tick < 2:
                base = tones[3] if lit else tones[2]
            elif tick == 5:
                base = tones[1] if lit else tones[0]
            if px - (x + sway * t * t) > 1.2:
                base = max(tones[0], base - 1)
            return ("stem", base)
        s.poly(pts_l + pts_r[::-1], shader)


@item("weeping-willow", size="40", growth=True, seed=11)
def weeping_willow(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        g = ground(s)
        s.ellipsoid(48, g - 3, 12, 3, "wood", (0, 1, 2), grain=0.3)
        s.line(48, g - 2, 49, g - 22, ("wood", 2), 3.0)
        for side, dx, dy in ((-1, -14, 6), (1, 15, 4), (-1, -10, 14), (1, 11, 13)):
            leaf(s, 49, g - 21 + (dy > 10) * 4, 49 + dx, g - 21 + dy, 5.5, "stem",
                 (3, 4) if side < 0 else (1, 3), vein=1)
        leaf(s, 49, g - 22, 46, g - 32, 5.5, "stem", (3, 4))
        return
    if stage == "young":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 9, 2.5, "stem", (1, 2), grain=0.3)
        trunk(s, 48, 46, g - 1, 3.2, 4.6, "wood", (1, 2, 3), flare=2.5)
        canopy(s, [(40, 40, 10), (56, 40, 10), (48, 32, 11)], "stem", (1, 2, 3, 4), seed=5, leaf=2)
        willow_strands(s, 30, 68, lambda x: 40, lambda x: 76 if abs(x - 48) > 6 else 62,
                       (1, 2, 3, 4), 4, 9, skip=lambda x: abs(x - 48) < 5)
        return
    g = ground(s)
    roots(s, CX, 18)
    # The far curtain hangs behind the trunk in shade.
    willow_strands(s, 20, 102, lambda x: 46, lambda x: 104, (0, 1, 1, 2), 6, 4)
    # Gnarled trunk splitting into two leaning limbs.
    forked(s, CX, 78, [(38, 44, 8), (84, 42, 8), (62, 36, 6)], w=(11, 14))
    s.ellipse(CX + 2, 96, 2.2, 3, lambda x, y: ("wood", 0), detail=2)  # A knot hole.
    # The dome of fronds.
    canopy(s, [(30, 44, 17, 0.7), (90, 44, 17, 0.7), (44, 32, 19, 0.8), (76, 32, 19, 0.8),
               (60, 24, 19, 0.75)], "stem", (1, 2, 3, 4), seed=11, leaf=3.2, bumps=0.08)
    # Front curtain with a parting that frames the trunk.
    willow_strands(s, 10, 112, lambda x: 40 + abs(x - CX) * 0.12,
                   lambda x: 110 - abs(x - CX) * 0.12, (1, 2, 3, 4), 6, 11,
                   skip=lambda x: abs(x - CX) < 15)
    sparkle(s, [(40, 22), (55, 15), (28, 34), (68, 19)], ("stem", 4))


# -- red maple -----------------------------------------------------------------------

@item("red-maple", size="40", growth=True, seed=13)
def red_maple(s: Sprite, stage: str) -> None:
    if stages(s, stage, "maple", (2, 3, 4), crown=[(39, 50, 10), (57, 49, 10), (48, 38, 12)]):
        return
    g = ground(s)
    roots(s, CX, 15)
    forked(s, CX, 90, [(42, 68, 7), (78, 66, 7), (60, 56, 6)])
    # A tall oval crown, layered in tiers.
    crown = [
        (40, 68, 11), (80, 68, 11), (60, 72, 10),
        (34, 50, 13), (86, 50, 13), (60, 56, 13),
        (40, 32, 13), (80, 32, 13), (60, 38, 14),
        (48, 16, 11), (72, 16, 11), (60, 7, 8), (60, 22, 13),
    ]
    canopy(s, crown, "maple", (1, 2, 3, 4, 5), seed=13, leaf=3.4)
    # Amber leaf glints on the sunny side.
    sparkle(s, [(40, 22), (48, 10), (30, 42), (56, 4), (32, 58), (64, 30), (48, 48)], ("maple", 5))


# -- silver birch --------------------------------------------------------------------

def birch_trunk(s: Sprite, x: float, top: float, bottom: float, w0: float, w1: float, lean: float,
                seed: int) -> None:
    trunk(s, x, top, bottom, w0, w1, "birch", (1, 3, 4, 5), lean=lean, flare=2, streaks=False)
    # Dark horizontal lenticels and bands.
    for i, y in enumerate(range(int(top) + 4, int(bottom) - 4, 5)):
        t = (y - top) / (bottom - top)
        cx = x + lean * (1 - t) * (1 - t)
        half = (w0 + (w1 - w0) * t) / 2
        if hash01(i, 1, seed) < 0.7:
            length = 2 + int(hash01(i, 2, seed) * half * 1.2)
            start = cx - half + hash01(i, 3, seed) * half
            s.line(start, y, start + length, y, ("iron", 1), 1.2, detail=3, clip=True)


@item("silver-birch", size="40", growth=True, seed=17)
def silver_birch(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        seedling(s, "spring", (2, 4, 5), stem_mat=("birch", 3), pointed=True)
        return
    if stage == "young":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 8, 2.5, "stem", (1, 2), grain=0.3)
        birch_trunk(s, 48, 30, g - 1, 3.2, 4.4, 0, 3)
        canopy(s, [(41, 36, 8), (55, 30, 8), (47, 22, 8), (56, 44, 6)], "spring", (1, 2, 3, 4), seed=7,
               leaf=2.6, bumps=0.2)
        sparkle(s, [(44, 19), (40, 32)], ("gold", 4))
        return
    g = ground(s)
    roots(s, CX, 14)
    # Two slender trunks leaning apart, the second one behind.
    branch(s, 67, 50, 84, 34, 3, 2, ramp="birch", tones=(2, 3))
    birch_trunk(s, 66, 18, g - 1, 3.5, 6.5, 10, 5)
    birch_trunk(s, 55, 12, g - 1, 4.5, 8.5, -8, 3)
    branch(s, 51, 46, 32, 30, 3, 2, ramp="birch", tones=(3, 4))
    # Airy crown: small separate clusters with sky between them.
    # An airy oval crown, lighter at the edges, with small loose sprays.
    canopy(s, [(34, 40, 12), (48, 24, 13), (68, 16, 12), (84, 30, 12), (44, 52, 10), (74, 48, 11),
               (58, 36, 14)], "spring", (1, 2, 3, 4), seed=17, leaf=3.0, bumps=0.08)
    canopy(s, [(24, 54, 6), (94, 50, 6), (28, 28, 6), (88, 16, 5), (60, 60, 5)], "spring",
           (2, 3, 4), seed=21, leaf=2.4, bumps=0.1, backing=0)
    sparkle(s, [(38, 14), (56, 8), (28, 26), (74, 18), (46, 30), (32, 44)], ("gold", 4))
    sparkle(s, [(86, 34), (64, 36), (80, 52)], ("gold", 3))


# -- apple tree ----------------------------------------------------------------------

APPLES = [(30, 44), (46, 28), (72, 34), (88, 50), (58, 50), (38, 60), (80, 62), (64, 18), (22, 56), (98, 42)]


@item("apple-tree", size="40", growth=True, seed=19)
def apple_tree(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        seedling(s, "oak", (2, 3, 4))
        return
    if stage == "young":
        sapling(s, [(39, 50, 10), (57, 50, 10), (48, 39, 12)], "oak", 58, (1, 2, 3, 4, 5))
        fruit(s, 41, 47, "scarlet", 2.4, (1, 2, 3, 4))
        fruit(s, 56, 41, "scarlet", 2.4, (1, 2, 3, 4))
        return
    g = ground(s)
    roots(s, CX, 16)
    forked(s, CX, 92, [(36, 66, 8), (84, 66, 8), (60, 60, 6)], w=(11, 15))
    crown = [
        (22, 56, 14), (98, 56, 14), (42, 64, 13), (78, 64, 13),
        (34, 38, 17), (86, 38, 17), (60, 54, 15),
        (60, 24, 18), (60, 40, 17),
    ]
    canopy(s, crown, "oak", (1, 2, 3, 4, 5), seed=19, leaf=3.2)
    sparkle(s, [(30, 26), (46, 14), (22, 44), (56, 10)], ("oak", 5))
    for x, y in APPLES:
        fruit(s, x, y, "scarlet", 3.2, (1, 2, 3, 4))


# -- lemon tree ----------------------------------------------------------------------

def lemon(s: Sprite, x: float, y: float) -> None:
    s.ellipsoid(x, y, 3.6, 2.8, "gold", (2, 3, 4, 5), grain=0, detail=3)
    s.put(int(x - 2), int(y - 1), ("gold", 5), detail=4)


@item("lemon-tree", size="40", growth=True, seed=23)
def lemon_tree(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        seedling(s, "cypress", (2, 4, 5))
        return
    if stage == "young":
        sapling(s, [(40, 52, 9), (56, 52, 9), (48, 42, 11)], "cypress", 60, (2, 3, 4, 5))
        lemon(s, 44, 50)
        return
    g = ground(s)
    roots(s, CX, 13)
    # A terracotta-trimmed planting ring hints at a Mediterranean courtyard.
    forked(s, CX, 92, [(48, 72, 5), (72, 72, 5)], w=(7, 10), flare=5)
    # A compact, clipped ball of glossy leaves on a clear stem, like a courtyard citrus.
    crown = [
        (42, 62, 12), (78, 62, 12), (60, 68, 11),
        (38, 44, 14), (82, 44, 14), (60, 52, 14), (48, 30, 13), (72, 30, 13), (60, 40, 15),
    ]
    canopy(s, crown, "cypress", (2, 3, 4, 5), seed=23, leaf=2.6)
    sparkle(s, [(38, 34), (48, 22), (30, 46), (58, 20), (44, 38)], ("cypress", 5))
    for x, y in ((36, 46), (50, 32), (72, 38), (84, 54), (58, 58), (44, 64), (76, 66), (64, 24), (88, 40)):
        lemon(s, x, y)


# -- olive tree ----------------------------------------------------------------------

@item("olive-tree", size="40", growth=True, seed=29)
def olive_tree(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        seedling(s, "olive", (2, 4, 5), pointed=True)
        return
    if stage == "young":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 9, 2.5, "stem", (1, 2), grain=0.3)
        trunk(s, 47, 54, g - 1, 3.4, 5, "wood", (1, 2, 3), lean=4, flare=3)
        canopy(s, [(36, 50, 9, 0.75), (60, 48, 9, 0.75), (48, 40, 12, 0.7)], "olive", (1, 2, 3, 4, 5),
               seed=3, leaf=2.4)
        return
    g = ground(s)
    roots(s, CX, 18)
    # A twisted, split trunk with a sunlit hollow between its two leaders.
    trunk(s, 52, 62, g - 1, 7, 10, "wood", (1, 2, 3, 4), lean=-8, flare=7, seed=3)
    trunk(s, 70, 60, g - 1, 7, 10, "wood", (0, 1, 2, 3), lean=10, flare=5, seed=8)
    for y in range(66, g - 8, 6):
        s.line(46 + (y % 12) / 3, y, 52 + (y % 12) / 3, y + 3, ("wood", 1), 1.1, clip=True)
    branch(s, 46, 66, 24, 52, 5, 3)
    branch(s, 74, 64, 98, 50, 5, 3, tones=(1, 2))
    # A broad, layered crown of silvery leaves: wide flat tiers.
    crown = [
        (22, 50, 15, 0.62), (98, 50, 15, 0.62), (40, 58, 15, 0.6), (80, 58, 15, 0.6),
        (34, 34, 18, 0.62), (86, 34, 18, 0.62), (60, 46, 18, 0.6), (60, 24, 19, 0.62),
    ]
    canopy(s, crown, "olive", (1, 2, 3, 4, 5), seed=29, leaf=3.0)
    sparkle(s, [(28, 26), (46, 14), (20, 42), (62, 12), (40, 44), (74, 22)], ("olive", 5))
    # Dark olives.
    for x, y in ((36, 48), (68, 40), (86, 52), (52, 30)):
        fruit(s, x, y, "lilac", 1.8, (0, 1, 2), glint=3)


# -- italian cypress -----------------------------------------------------------------

def spire(s: Sprite, cx: float, top: float, bottom: float, half_width: float, seed: int,
          ramp: str = "cypress", tones=(1, 2, 3, 4, 5)) -> None:
    """A flame-shaped columnar crown, shaded in upward-sweeping leaf tufts."""
    h = bottom - top

    def width(py: float) -> float:
        t = (py - top) / h
        if t < 0:
            return 0
        # Pointed tip, widest at two thirds, tucked in at the bottom.
        return half_width * (math.sin(min(1.0, t * 1.25) * math.pi / 2) ** 1.4) * (1 - max(0, t - 0.86) * 2.2)

    def inside(px: float, py: float) -> bool:
        w = width(py)
        w += (hash01(int(px) // 3, int(py) // 4, seed) - 0.5) * 2.6
        return top <= py <= bottom and abs(px - cx) <= w

    def shader(x: int, y: int):
        w = max(1.0, width(y + 0.5))
        nx = (x + 0.5 - cx) / w
        # Tufts sweep upward: a staggered cell grid shaded on its own.
        cell_y = (y + (x // 4) * 2) // 6
        ty = ((y + (x // 4) * 2) % 6) / 6
        d = -nx * 0.75 + 0.15 - ty * 0.55 + 0.25
        d += (hash01(x // 4, cell_y, seed) - 0.5) * 0.5
        d -= (y - top) / h * 0.25
        return (ramp, band(d, tones))

    s.fill(inside, (cx - half_width - 3, top, cx + half_width + 3, bottom), shader)


@item("italian-cypress", size="40", growth=True, seed=31)
def italian_cypress(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 8, 2.5, "wood", (0, 1, 2), grain=0.3)
        spire(s, 48, g - 22, g - 3, 4.5, 5, tones=(1, 2, 3, 4))
        return
    if stage == "young":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 8, 2.5, "stem", (1, 2), grain=0.3)
        trunk(s, 48, g - 10, g - 1, 3, 4, "wood", (1, 2, 3), flare=2)
        spire(s, 48, 18, g - 7, 9.5, 7)
        return
    g = ground(s)
    roots(s, CX, 10)
    trunk(s, CX, g - 14, g - 1, 5, 6.5, "wood", (1, 2, 3, 4), flare=4)
    spire(s, CX, 2, g - 9, 16, 31)
    sparkle(s, [(50, 30), (48, 48), (52, 18), (47, 66), (54, 40)], ("cypress", 5))


# -- coconut palm --------------------------------------------------------------------

def frond(s: Sprite, x0: float, y0: float, angle: float, length: float, droop: float,
          lit: bool, seed: int, ramp: str = "palm") -> None:
    """A curved feather frond: a rib with leaflets combed toward the tip."""
    pts = []
    n = 14
    for k in range(n + 1):
        t = k / n
        a = math.radians(angle)
        x = x0 + math.cos(a) * length * t
        y = y0 + math.sin(a) * length * t + droop * t * t * length / 20
        pts.append((x, y, t))
    for (xa, ya, ta), (xb, yb, tb) in zip(pts, pts[1:]):
        seg = math.hypot(xb - xa, yb - ya) or 1
        nx, ny = -(yb - ya) / seg, (xb - xa) / seg
        if ny < 0:
            nx, ny = -nx, -ny
        leaflet = 7.5 * math.sin(math.pi * min(1.0, ta * 1.05 + 0.08))
        for side in (-1, 1):
            tip = (xa + nx * leaflet * side + (xb - xa) * 1.2, ya + ny * leaflet * side * 1.0 + 2.5)
            up = side < 0
            tone = (4 if up else 3) if lit else (3 if up else 1)
            s.poly([(xa, ya - 0.8), (xb, yb + 0.8), tip], lambda x, y, tone=tone: (ramp, tone))
    for (xa, ya, _), (xb, yb, _) in zip(pts, pts[1:]):
        s.line(xa, ya, xb, yb, (ramp, 5 if lit else 2), 1.2)


@item("coconut-palm", size="40", growth=True, seed=37)
def coconut_palm(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 9, 2.5, "sand", (1, 2, 3), grain=0.3)
        fruit(s, 46, g - 5, "wood", 4.0, (1, 2, 3), glint=4)
        frond(s, 48, g - 9, -125, 16, 3, True, 1)
        frond(s, 49, g - 9, -55, 16, 3, False, 2)
        return
    if stage == "young":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 9, 2.5, "sand", (1, 2, 3), grain=0.3)
        for i, y in enumerate(range(g - 3, 54, -3)):
            s.rect(45, y - 3, 51, y, lambda x, yy, i=i: ("wood", (3 if x < 48 else 2) - (i % 2)))
        for angle, lit in ((-160, True), (-120, True), (-60, False), (-20, False), (-90, True)):
            frond(s, 48, 54, angle, 24, 8, lit, 3)
        return
    g = ground(s)
    s.ellipsoid(CX + 4, g - 2.5, 16, 2.6, "sand", (1, 2, 3), grain=0.3)
    # Curved, ringed trunk.
    pts = []
    for k in range(25):
        t = k / 24
        x = CX - 6 + 26 * t * t - 6 * t
        y = g - 1 - (g - 36) * t
        pts.append((x, y))
    for k, (x, y) in enumerate(pts[:-1]):
        w = 6.5 - k * 0.09
        ring = k % 2 == 0
        for py in range(int(y - 4), int(y + 1)):
            for px in range(int(x - w), int(x + w) + 1):
                nx = (px + 0.5 - x) / w
                tone = 4 if nx < -0.35 else 3 if nx < 0.3 else 1
                if ring and py == int(y - 4):
                    tone = max(1, tone - 2)
                s.put(px, py, ("wood", tone))
    top_x, top_y = pts[-1]
    # Back fronds, coconuts, then front fronds.
    for angle, length, lit in ((-150, 40, False), (-30, 40, False), (-100, 34, False)):
        frond(s, top_x, top_y, angle, length, 9, lit, 3)
    for x, y in ((top_x - 4, top_y + 5), (top_x + 3, top_y + 6), (top_x - 1, top_y + 9)):
        fruit(s, x, y, "wood", 3.6, (1, 2, 3), glint=4)
    for angle, length, lit in ((-178, 46, True), (-128, 40, True), (2, 44, False), (-60, 38, False),
                               (150, 34, True), (35, 34, False)):
        frond(s, top_x, top_y, angle, length, 14, lit, 5)
    s.ellipse(top_x, top_y, 4, 3, lambda x, y: ("palm", 2))


# -- magnolia tree -------------------------------------------------------------------

def magnolia_bloom(s: Sprite, x: float, y: float, size: float = 1.0) -> None:
    """A creamy cup of three upright petals, blushing rose at the base."""
    w, h = 5.5 * size, 7 * size
    s.ellipse(x, y + 2 * size, w, h * 0.55, lambda px, py: ("blossom", 3 if py > y + 3 * size else 5),
              detail=3)
    # Outer petals.
    s.poly([(x - w, y + 1), (x - w * 0.8, y - h * 0.7), (x - 1, y + 2)],
           lambda px, py: ("cream", 4), detail=3)
    s.poly([(x + w, y + 1), (x + w * 0.8, y - h * 0.7), (x + 1, y + 2)],
           lambda px, py: ("cream", 2), detail=3)
    s.poly([(x - w * 0.5, y + 1), (x, y - h), (x + w * 0.5, y + 1)],
           lambda px, py: ("cream", 5 if px < x else 3), detail=3)
    s.put(int(x), int(y + 4 * size), ("blossom", 2), detail=4)


BLOOMS = [(14, 34), (28, 24), (42, 18), (58, 10), (76, 14), (92, 24), (106, 32), (24, 44), (46, 34),
          (70, 28), (90, 40), (36, 50), (84, 48)]


@item("magnolia-tree", size="40", growth=True, seed=41)
def magnolia_tree(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        seedling(s, "stem", (1, 3, 4))
        return
    if stage == "young":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 9, 2.5, "stem", (1, 2), grain=0.3)
        trunk(s, 48, 56, g - 1, 3, 4.2, "wood", (0, 1, 2), flare=2.5)
        branch(s, 48, 62, 36, 44, 2.6, 1.8, tones=(0, 1))
        branch(s, 48, 60, 60, 40, 2.6, 1.8, tones=(0, 1))
        canopy(s, [(40, 46, 7), (56, 44, 7), (48, 38, 7)], "stem", (1, 2, 3), seed=4, leaf=2)
        magnolia_bloom(s, 36, 42, 0.8)
        magnolia_bloom(s, 60, 38, 0.8)
        magnolia_bloom(s, 48, 32, 0.8)
        return
    g = ground(s)
    roots(s, CX, 14)
    # Sculptural grey-brown limbs in an open vase, bare below the blossoms.
    trunk(s, CX, 84, g - 1, 8, 10, "wood", (0, 1, 2, 3), flare=6)
    for x1, y1, w in ((16, 36, 5.5), (34, 24, 5), (56, 16, 5), (82, 20, 5), (104, 34, 5.5)):
        branch(s, CX, 90, x1, y1, w + 1.5, 2.5, tones=(0, 2) if x1 < CX else (0, 1))
    # Sparse fresh leaves at the limb tips, leaving the vase open in the middle.
    canopy(s, [(18, 38, 11), (102, 36, 11), (34, 26, 12), (86, 22, 12), (58, 16, 12), (40, 46, 8),
               (82, 42, 8)], "stem", (1, 2, 3, 4), seed=41, leaf=3.2, bumps=0.2)
    for i, (x, y) in enumerate(BLOOMS):
        magnolia_bloom(s, x, y, 1.0 if i % 3 else 1.15)


# -- golden ginkgo -------------------------------------------------------------------

@item("golden-ginkgo", size="40", growth=True, seed=43)
def golden_ginkgo(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 9, 2.5, "wood", (0, 1, 2), grain=0.3)
        s.line(48, g - 2, 48, g - 13, ("stem", 2), 2.0)
        for side in (-1, 1):
            cx = 48 + side * 6
            s.poly([(48, g - 12), (cx - 6, g - 22), (cx + 6, g - 22)],
                   lambda x, y, side=side: ("gold", 4 if side < 0 else 2))
            s.line(cx - 5, g - 22, cx + 5, g - 22, ("gold", 5 if side < 0 else 3), 1.0)
        return
    if stage == "young":
        sapling(s, [(42, 50, 9), (55, 48, 9), (48, 36, 11), (48, 24, 8)], "gold", 58, (1, 2, 3, 4, 5))
        return
    g = ground(s)
    roots(s, CX, 14)
    forked(s, CX, 92, [(48, 76, 6), (74, 76, 6), (60, 64, 6)], w=(8, 12), flare=6)
    # An upright, narrow egg-shaped crown of fan-leaf tiers.
    crown = [
        (46, 70, 10), (74, 70, 10), (60, 74, 9),
        (42, 54, 12), (78, 54, 12), (60, 60, 12),
        (44, 36, 12), (76, 36, 12), (60, 44, 13),
        (50, 20, 11), (70, 20, 11), (60, 8, 8), (60, 28, 12),
    ]
    canopy(s, crown, "gold", (1, 2, 3, 4, 5), seed=43, leaf=3.2, bias=-0.1)
    # Little fan leaves catching the light.
    for x, y in ((46, 26), (56, 8), (38, 46), (50, 40), (44, 64), (64, 28)):
        s.mark(x, y, ("gold", 5), detail=2)
        s.mark(x + 1, y, ("gold", 5), detail=2)
        s.mark(x - 1, y - 1, ("gold", 5), detail=2)
        s.mark(x + 2, y - 1, ("gold", 5), detail=2)


# -- jacaranda -----------------------------------------------------------------------

@item("jacaranda-tree", size="40", growth=True, seed=47)
def jacaranda_tree(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        seedling(s, "stem", (2, 3, 4), pointed=True)
        return
    if stage == "young":
        g = ground(s)
        s.ellipsoid(48, g - 2.5, 9, 2.5, "stem", (1, 2), grain=0.3)
        trunk(s, 48, 52, g - 1, 3, 4.4, "wood", (1, 2, 3), flare=2.5)
        branch(s, 48, 62, 36, 50, 2.5, 1.8)
        branch(s, 48, 60, 62, 48, 2.5, 1.8, tones=(1, 2))
        canopy(s, [(34, 46, 9, 0.7), (62, 44, 9, 0.7), (48, 40, 12, 0.65)], "jacaranda",
               (1, 2, 3, 4, 5), seed=6, leaf=2.4)
        return
    g = ground(s)
    # Fallen blossom carpets the lawn under the umbrella crown.
    for i in range(70):
        x = CX + (hash01(i, 1, 47) - 0.5) * 80
        y = g - 1 - hash01(i, 2, 47) * 5
        if ((x - CX) / 40) ** 2 + ((y - g + 3) / 3.2) ** 2 <= 1:
            s.rect(int(x), int(y), int(x) + 3, int(y) + 2,
                   lambda px, py, i=i: ("jacaranda", 4 if i % 3 else 3))
    trunk(s, CX, 84, g - 1, 9, 12, "wood", (1, 2, 3, 4), flare=6)
    for x1, y1 in ((20, 56), (40, 50), (80, 50), (100, 56)):
        branch(s, CX, 88, x1, y1, 6.5, 2.6, tones=(1, 3) if x1 < CX else (1, 2))
    # A wide, flat-topped cloud of violet blossom.
    crown = [
        (16, 52, 12, 0.7), (104, 52, 12, 0.7), (32, 56, 14, 0.62), (88, 56, 14, 0.62),
        (26, 38, 16, 0.66), (94, 38, 16, 0.66), (46, 32, 18, 0.62), (74, 32, 18, 0.62),
        (60, 46, 18, 0.5), (60, 22, 16, 0.6),
    ]
    canopy(s, crown, "jacaranda", (1, 2, 3, 4, 5), seed=47, leaf=3.0)
    sparkle(s, [(26, 28), (42, 20), (58, 12), (20, 42), (50, 28), (70, 18)], ("jacaranda", 5))
    # A hint of feathery green leaf under the blossoms.
    for x, y in ((40, 58), (78, 60), (58, 62), (96, 56)):
        s.mark(x, y, ("stem", 2), 2)
        s.mark(x + 1, y, ("stem", 2), 2)
