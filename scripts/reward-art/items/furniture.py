"""Furniture: places to sit together."""

from __future__ import annotations

import math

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


# -- Wave 2 ------------------------------------------------------------------------------

def _check(period_x: float, period_y: float, ramp: str = "scarlet", ox: float = 0, oy: float = 0):
    """Gingham woven from ``ramp`` and cream, with its own period along each axis."""

    def shader(x: int, y: int):
        hx = int((x + ox) // period_x) % 2 == 0
        hy = int((y + oy) // period_y) % 2 == 0
        if hx and hy:
            return (ramp, 2)
        if hx or hy:
            return (ramp, 4)
        return ("cream", 4)

    return shader


@item("picnic-table", seed=3)
def picnic_table(s: Sprite) -> None:
    from items.craft import beam, strut

    g = GROUND
    # A-frame legs at each end, splayed toward the ground.
    for x, side in ((20, -1), (76, 1)):
        strut(s, x, 50, x + side * 8, g - 1, 5, "wood", (1, 3))
        strut(s, x, 50, x - side * 6, g - 1, 5, "wood", (2, 3))
    # The front bench on its own legs.
    for x in (14, 80):
        s.box(x, 70, x + 4, g - 1, 0, "wood", (1, 2, 3), side=1)
    beam(s, 4, 92, 66, 5, lid=4)
    s.line(10, 66, 40, 66, ("wood", 2), 1, clip=True)
    s.line(56, 68, 84, 68, ("wood", 2), 1, clip=True)
    # The tabletop under a red-and-cream gingham cloth: checks foreshortened on top.
    s.box(8, 40, 88, 46, 10, "wood", (1, 3, 4), texture="wood")
    s.rect(6, 29, 90, 41, _check(7, 3.5, oy=1), detail=2)
    hem = [(6 + k * 3, 54 + (1.6 if k % 2 else 0)) for k in range(29)]
    s.poly([(6, 41), (90, 41)] + hem[::-1], _check(7, 6, oy=1), detail=2)
    # Folds: the drape darkens toward the shaded right end.
    for y in range(41, 57):
        for x in range(82, 91):
            m = s.get(x, y)
            if m is not None:
                s.put(x, y, (m[0], max(1, m[1] - 1)), 2)
    # A jug of daisies and a lattice pie.
    s.ellipsoid(66, 27, 5.5, 5.5, "copper", (2, 3, 4), grain=0, detail=3)
    s.rect(64, 19, 69, 23, lambda x, y: ("copper", 3), detail=3)
    for x, y in ((62, 14), (67, 12), (71, 16)):
        s.line(x, y, 66, 20, ("stem", 2), 1.0)
        s.ellipse(x, y, 2.4, 2.2, lambda px, py: ("cream", 5), detail=4)
        s.put(int(x), int(y), ("gold", 4), detail=5)
    s.ellipse(30, 33, 11, 3.6, lambda x, y: ("wood", 2), detail=3)
    s.ellipse(30, 32, 9, 2.8, lambda x, y: ("sand", 4 if (x + y) % 4 < 2 else 3), detail=3)


@item("porch-swing", size="40", seed=5)
def porch_swing(s: Sprite) -> None:
    from items.craft import beam, strut

    g = 114
    # Two A-frames and the top beam.
    for apex in (16, 104):
        strut(s, apex, 12, apex - 12, g - 1, 6, "wood", (1, 3))
        strut(s, apex, 12, apex + 12, g - 1, 6, "wood", (1, 3))
        s.rect(apex - 8, 72, apex + 9, 75, lambda x, y: ("wood", 2))
    beam(s, 6, 114, 11, 6, lid=3)
    # Chains down to the swing.
    for x0, x1 in ((34, 30), (86, 90)):
        for k in range(14):
            y = 18 + k * 3
            x = x0 + (x1 - x0) * k / 13
            s.rect(x - 0.5, y, x + 1.5, y + 2, lambda px, py, k=k: ("iron", 3 if k % 2 else 2))
    # The swing: slatted back, arms and a deep seat with two cushions.
    for k in range(9):
        x = 30 + k * 7
        s.box(x, 50, x + 5, 76, 0, "wood", (1, 3, 4), side=1, texture="wood")
    beam(s, 26, 94, 46, 5, lid=2)
    beam(s, 28, 92, 62, 3, tones=(1, 2, 3), lid=0)
    s.box(24, 76, 96, 82, 7, "wood", (1, 3, 4), texture="wood")
    for x in (24, 92):
        s.box(x, 60, x + 4, 82, 0, "wood", (1, 2, 3), side=1)
        s.box(x - 3, 60, x + 7, 63, 2, "wood", (1, 3, 4))
    for cx, ramp in ((44, "rose"), (76, "olive")):
        s.ellipsoid(cx, 70, 15, 6.5, ramp, (2, 3, 4, 5), grain=0, detail=2)
        s.put(cx, 70, (ramp, 1), detail=3)
    s.ellipsoid(32, 62, 6, 7, "gold", (2, 3, 4), grain=0, detail=2)


@item("hammock", size="40", seed=7)
def hammock(s: Sprite) -> None:
    from items.craft import post, rope

    g = 114
    for x in (6, 104):
        post(s, x, 22, g - 1, 10)
        s.ellipsoid(x + 5, g - 3, 9, 3, "stem", (1, 2, 3), grain=0.3)
    # The striped cloth bed, slung in a deep curve.
    x0, x1 = 26, 94

    def edges(x: float):
        t = (x - x0) / (x1 - x0)
        k = math.sin(math.pi * t)
        return 40 + 20 * k, 58 + 28 * k

    bands = (("navy", 3), ("cream", 4), ("gold", 4), ("cream", 4), ("scarlet", 3), ("cream", 4))

    def cloth(x: int, y: int):
        top, bot = edges(x + 0.5)
        v = (y + 0.5 - top) / max(1.0, bot - top)
        ramp, tone = bands[min(len(bands) - 1, int(v * len(bands)))]
        t = (x + 0.5 - x0) / (x1 - x0)
        # Lit on the near rim, shading into the hollow and toward the right.
        shade = (1 if v < 0.22 else 0) - (1 if v > 0.75 or t > 0.78 else 0)
        return (ramp, max(1, tone + shade))

    tops = [(x, edges(x)[0]) for x in range(x0, x1 + 1, 2)]
    bots = [(x, edges(x)[1]) for x in range(x0, x1 + 1, 2)]
    s.poly(tops + bots[::-1], cloth, detail=2)
    # Fringe along the lower edge.
    for x in range(x0 + 4, x1 - 3, 3):
        y = edges(x)[1]
        s.line(x, y, x - 0.5, y + 4, ("cream", 3), 1.0, detail=2)
    # Spreader bars and the ropes fanning to each post.
    for bx, px in ((x0, 16), (x1, 104)):
        s.rect(bx - 2, 37, bx + 2, 61, lambda x, y: ("wood", 3 if x < bx else 2))
        for y in (38, 49, 60):
            rope(s, [(bx, y), (px, 30)], ("cream", 2), 1.0)
    # A plump pillow at the head.
    s.ellipsoid(39, 53, 9, 5, "cream", (2, 3, 4, 5), grain=0, detail=3)
    s.line(33, 55, 45, 52, ("cream", 2), 1.0, clip=True)


def adirondack(s: Sprite, cx: float, ramp: str, tones=(1, 2, 3, 4), g: int = 114, lean: float = 0.0) -> None:
    """A wide-armed lounge chair: fan of back slats, flat arms, slanted seat."""
    from items.craft import post

    dark, mid, lit, top = tones
    # Back legs and the slanted seat.
    for k in range(-3, 4):
        x = cx + k * 5 + lean
        crown = 28 + (k * k) * 1.6
        s.rect(x - 2, crown, x + 2.5, 80, lambda px, py, k=k: (ramp, lit if k < 0 else mid if k < 2 else dark))
        s.ellipse(x + 0.25, crown, 2.25, 2.2, lambda px, py, k=k: (ramp, top if k < 0 else lit))
    s.rect(cx - 16 + lean, 50, cx + 17 + lean, 53, lambda x, y: (ramp, dark))
    s.box(cx - 17, 78, cx + 18, 84, 6, ramp, (dark, mid, lit))
    for x in (cx - 17, cx + 13):
        post(s, x, 84, g - 1, 4, ramp, (dark, mid, lit), cap=0, texture="")
    # Broad flat arms on their front posts.
    for x0, x1 in ((cx - 24, cx - 13), (cx + 14, cx + 25)):
        s.box(x0, 64, x1, 67, 4, ramp, (dark, lit, top))
        post(s, x0 + 2, 67, g - 1, 4, ramp, (dark, mid, lit), cap=0, texture="")


@item("adirondack-pair", size="40", seed=9)
def adirondack_pair(s: Sprite) -> None:
    g = 114
    adirondack(s, 30, "copper", lean=-1)
    adirondack(s, 90, "wood", lean=1)
    # A little side table with two glasses of lemonade.
    s.box(50, 84, 70, 88, 5, "wood", (1, 3, 4), texture="wood")
    for x in (52, 66):
        s.box(x, 88, x + 2, g - 1, 0, "wood", (1, 2, 3))
    for x in (55, 64):
        s.rect(x - 2, 73, x + 2, 82, lambda px, py, x=x: ("gold", 4) if py > 75 else ("glass", 5), detail=4)
        s.put(x - 1, 76, ("gold", 5), detail=5)
    s.line(56, 70, 55, 76, ("scarlet", 3), 1.0, detail=4)


@item("tea-table", seed=11)
def tea_table(s: Sprite) -> None:
    from items.craft import cup

    cx = 48
    g = GROUND
    # A turned pedestal on three scrolled iron feet.
    s.cylinder(cx - 4, cx + 4, 56, g - 6, "wood", (1, 2, 3, 4))
    s.ellipsoid(cx, g - 8, 7, 4, "wood", (1, 2, 3), grain=0)
    for x1 in (cx - 20, cx + 20, cx - 4):
        s.line(cx, g - 6, x1, g - 1, ("iron", 2), 3.0)
        s.ellipse(x1, g - 2, 2.5, 1.8, lambda x, y: ("iron", 3))
    # The round top: a lit oval with a thick front edge, and a lace runner.
    s.ellipse(cx, 52, 38, 8, lambda x, y: ("wood", 1))
    s.ellipse(cx, 49, 38, 8.5, lambda x, y: ("wood", 4 if x < cx - 12 else 3))
    s.ellipse(cx - 1, 48, 15, 3.6, lambda x, y: ("cream", 5 if (x + y) % 3 else 4), detail=2)
    s.ellipse(cx, 49, 34, 6.5, lambda x, y: None)
    for k in range(-9, 10):
        a = k / 9 * math.pi / 2
        s.mark(int(cx + math.sin(a) * 36), int(49 + math.cos(a) * 7.6), ("wood", 2), 2)
    # The teapot: a round rose-glazed belly, spout, handle and lid knob.
    tx, ty = cx - 1, 46
    s.ellipsoid(tx, ty - 8, 9.5, 8, "rose", (2, 3, 4, 5), grain=0, detail=3)
    s.rect(tx - 9, ty - 9, tx + 9, ty - 7, lambda x, y: ("cream", 5 if x < tx else 4), detail=3, clip=True)
    s.line(tx - 8, ty - 8, tx - 15, ty - 15, ("rose", 3), 2.6, detail=3)
    s.ellipse(tx + 10, ty - 9, 4, 4.5, lambda x, y: ("rose", 2), detail=3)
    from items.craft import erase_ellipse

    erase_ellipse(s, tx + 10.5, ty - 9, 1.8, 2.4)
    s.ellipse(tx, ty - 16, 5, 2, lambda x, y: ("rose", 4), detail=3)
    s.ellipse(tx, ty - 19, 1.8, 1.8, lambda x, y: ("cream", 5), detail=4)
    # Two cups on saucers, and a curl of steam (no dark rim on the steam).
    cup(s, cx - 24, 50, "cream", 6, 5)
    cup(s, cx + 25, 50, "cream", 6, 5)
    for k in range(5):
        s.put(int(tx - 16 + math.sin(k * 1.4) * 1.5), int(ty - 19 - k * 2), ("cream", 5), 2)
    s.skip_outline(int(tx - 19), int(ty - 30), int(tx - 12), int(ty - 17))


@item("bistro-parasol", size="40", seed=13)
def bistro_parasol(s: Sprite) -> None:
    g = 114
    cx = 60
    # The pole, a little round cafe table and two curly bistro chairs.
    s.cylinder(cx - 1.5, cx + 2, 12, g - 4, "wood", (1, 2, 3))
    s.ellipsoid(cx, g - 4, 9, 3.5, "iron", (1, 2, 3), grain=0)

    def bistro(x: float, facing: int) -> None:
        # Hooped back, round seat and four splayed legs, in sage-painted iron.
        bx = x - facing * 6
        from items.craft import erase_ellipse

        s.ellipse(bx, 74, 8, 12, lambda px, py: ("olive", 3 if px < bx else 2))
        erase_ellipse(s, bx, 73, 5.5, 9)
        # A curl of scrollwork inside the hoop.
        for k in range(10):
            a = k * 0.6
            r = 4 - k * 0.35
            s.put(int(bx + math.cos(a) * r), int(76 - 6 + math.sin(a) * r * 1.2), ("olive", 4), 2)
        s.line(bx - 6, 84, bx - 6, 90, ("olive", 2), 2)
        s.line(bx + 6, 84, bx + 6, 90, ("olive", 2), 2)
        s.ellipse(x, 90, 11, 3.8, lambda px, py: ("olive", 4 if px < x else 3))
        s.rect(x - 11, 90, x + 11, 92, lambda px, py: ("olive", 1))
        for dx in (-9, -3, 3, 9):
            s.line(x + dx * 0.8, 92, x + dx, g - 1, ("olive", 2), 2.0)

    bistro(26, -1)
    bistro(94, 1)
    s.cylinder(cx - 2, cx + 2, 84, g - 4, "iron", (1, 2, 3))
    s.ellipse(cx, 82, 18, 4.5, lambda x, y: ("iron", 1))
    s.ellipse(cx, 80, 18, 4.5, lambda x, y: ("cream", 5 if x < cx - 4 else 4))
    s.rect(cx - 12, 73, cx - 7, 79, lambda x, y: ("cream", 3), detail=4)
    s.rect(cx + 6, 70, cx + 10, 79, lambda x, y: ("glass", 4), detail=4)
    s.ellipse(cx + 8, 68, 2.5, 2.5, lambda x, y: ("scarlet", 3), detail=4)
    # The parasol: alternating scarlet and cream panels, scalloped valance.
    apex = (cx, 8)
    rim_y, rx = 36, 54

    def canopy(x: int, y: int):
        ang = math.atan2(x + 0.5 - apex[0], (y + 0.5 - apex[1]) * 1.6)
        panel = int((ang + math.pi) / (2 * math.pi) * 16)
        lit = (x + 0.5 - cx) / rx
        tone = 4 if lit < -0.35 else 3 if lit < 0.3 else 2
        ramp = "scarlet" if panel % 2 == 0 else "cream"
        return (ramp, tone + (1 if ramp == "cream" else 0))

    rim = [(cx - rx + k * 6, rim_y + (3 if k % 2 else 0)) for k in range(19)]
    s.poly([apex] + rim, canopy, detail=2)
    s.ellipsoid(cx, 6, 3, 3, "brass", (2, 3, 4), grain=0)


@item("rocking-chair", seed=15)
def rocking_chair(s: Sprite) -> None:
    from items.craft import strut

    g = GROUND
    # Two curved rockers, the far one a step darker.
    for off, tone in ((5, 1), (0, 3)):
        pts = [(x + off, g - 1 - off * 0.6 - ((x - 48) ** 2) / 260) for x in range(12, 86, 2)]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            s.line(x0, y0, x1, y1, ("wood", tone), 3.2)
    # Legs, seat and a tall spindle back leaning away.
    for x0, x1, t in ((26, 24, 3), (34, 33, 2), (64, 66, 3), (70, 73, 2)):
        strut(s, x0, 58, x1, g - 6, 3.5, "wood", (1, t))
    s.poly([(20, 56), (70, 52), (74, 58), (22, 62)], lambda x, y: ("wood", 4 if y < 57 else 3))
    s.poly([(22, 62), (74, 58), (74, 62), (22, 66)], lambda x, y: ("wood", 1))
    for k in range(5):
        x = 60 + k * 3.2
        strut(s, x, 54, x + 12, 16, 2.2, "wood", (2, 3))
    strut(s, 58, 56, 70, 12, 4, "wood", (1, 3))
    strut(s, 74, 54, 86, 12, 4, "wood", (1, 2))
    s.poly([(66, 8), (90, 6), (92, 14), (68, 16)], lambda x, y: ("wood", 4 if y < 11 else 3))
    # Arms with turned supports.
    strut(s, 18, 38, 66, 34, 4, "wood", (2, 4))
    strut(s, 22, 40, 24, 56, 3, "wood", (1, 3))
    # A folded plaid throw over the seat edge.

    def plaid(x: int, y: int):
        if (x - 2) % 9 < 2 or (y - 1) % 8 < 2:
            return ("navy", 2) if (x - 2) % 9 < 2 and (y - 1) % 8 < 2 else ("gold", 4)
        return ("scarlet", 3 if x < 44 else 2)

    s.poly([(30, 50), (58, 48), (60, 56), (58, 74), (34, 78), (32, 62)], plaid, detail=3)
    s.line(31, 51, 58, 49, ("scarlet", 4), 1.4, detail=3, clip=True)
    for x in range(36, 58, 3):
        s.line(x, 77 - (x - 34) * 0.16, x, 80 - (x - 34) * 0.16, ("scarlet", 3), 1.0, detail=3)


@item("log-stool-circle", seed=17)
def log_stool_circle(s: Sprite) -> None:
    g = GROUND
    # A mossy clearing.
    s.ellipsoid(48, g - 9, 44, 9, "stem", (1, 2, 3, 4), grain=0.4)
    for x, y in ((30, g - 12), (60, g - 8), (44, g - 4), (70, g - 14)):
        s.ellipse(x, y, 1.6, 1.4, lambda px, py: ("cream", 5), detail=3)
        s.put(x, y, ("gold", 4), detail=4)

    def stump(cx: float, base: float, w: float, h: float) -> None:
        top = base - h
        s.cylinder(cx - w / 2, cx + w / 2, top, base, "wood", (1, 2, 3), grain=0.4)
        for k in range(-2, 3):
            s.line(cx + k * w / 6, top + 3, cx + k * w / 6 + 0.5, base - 2, ("wood", 1), 1.0, clip=True)
        s.ellipse(cx, base, w / 2, w / 7, lambda x, y: ("wood", 1))
        # End grain: pale heartwood with growth rings and a bark rim.
        s.ellipse(cx, top, w / 2, w / 5, lambda x, y: ("wood", 2))

        def rings(x: int, y: int):
            d = math.hypot((x + 0.5 - cx) / (w / 2 - 1.5), (y + 0.5 - top) / (w / 5 - 1))
            if int(d * 4) % 2 and d > 0.25:
                return ("sand", 3)
            return ("sand", 5 if x < cx else 4)

        s.ellipse(cx, top, w / 2 - 1.5, w / 5 - 1, rings, detail=2)

    stump(48, g - 18, 22, 16)
    stump(20, g - 2, 24, 18)
    stump(76, g - 3, 24, 15)
    # A mushroom and a tin mug left on a stump.
    s.rect(60, 70, 63, 76, lambda x, y: ("cream", 4), detail=3)
    s.ellipse(61.5, 70, 4, 2.5, lambda x, y: ("scarlet", 3 if x < 61 else 2), detail=3)
    s.rect(14, 60, 20, 66, lambda x, y: ("navy", 3 if x < 17 else 2), detail=3)
    s.rect(20, 61, 22, 64, lambda x, y: ("navy", 2), detail=3)
    s.ellipse(17, 60, 3, 1, lambda x, y: ("navy", 4), detail=3)


@item("cushion-nook", seed=19)
def cushion_nook(s: Sprite) -> None:
    g = GROUND
    # A woven rug: terracotta field, cream border, little navy diamonds, fringe.
    def rug(x: int, y: int):
        u = (x + 0.5 - 48) / (46 - (g - 1 - y) * 0.25)
        v = (y + 0.5 - 66) / (g - 4 - 66)
        if abs(u) > 0.86 or v < 0.1 or v > 0.88:
            return ("cream", 4)
        if abs(u) > 0.78 or v < 0.18 or v > 0.8:
            return ("terracotta", 2)
        dx, dy = abs((u * 8) % 2 - 1), abs((v * 4) % 2 - 1)
        if dx + dy < 0.5:
            return ("navy", 3)
        return ("terracotta", 4 if (x + y) % 6 < 3 else 3)

    s.poly([(10, 66), (86, 66), (94, g - 4), (2, g - 4)], rug, detail=2)
    for x in range(4, 93, 3):
        s.line(x, g - 4, x, g - 1, ("cream", 3), 1.0, detail=2)

    def pillow(cx: float, cy: float, rx: float, ry: float, ramp: str, motif: str) -> None:
        s.ellipsoid(cx, cy, rx, ry, ramp, (1, 2, 3, 4, 5), grain=0, detail=2)
        # Corners pinched into tassels.
        for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            x, y = cx + sx * rx * 0.86, cy + sy * ry * 0.8
            s.ellipse(x, y, 2.2, 2.2, lambda px, py: (ramp, 3 if sx < 0 else 2), detail=2)
            s.put(int(x + sx * 2), int(y + sy * 2), ("gold", 4), detail=3)
        # Embroidery: a stitched ring, a flower or dots.
        if motif == "ring":
            s.ellipse(cx, cy, rx * 0.5, ry * 0.5, lambda px, py: ("cream", 5), detail=3, clip=True)
            s.ellipse(cx, cy, rx * 0.5 - 1.5, ry * 0.5 - 1.5, lambda px, py: (ramp, 3), detail=3, clip=True)
        elif motif == "flower":
            for a in range(0, 360, 60):
                r = math.radians(a)
                s.ellipse(cx + math.cos(r) * 3, cy + math.sin(r) * 2.4, 1.6, 1.4,
                          lambda px, py: ("cream", 5), detail=3, clip=True)
            s.put(int(cx), int(cy), ("gold", 4), detail=4)
        else:
            for k in range(-2, 3):
                s.put(int(cx + k * 3), int(cy + (k % 2) * 2), ("cream", 5), detail=4)
        s.put(int(cx), int(cy), (ramp, 1), detail=3)

    pillow(24, 56, 15, 12, "sky", "ring")
    pillow(70, 54, 16, 13, "gold", "flower")
    pillow(46, 70, 14, 9, "rose", "dots")
    pillow(82, 74, 9, 6, "spring", "dots")
    # A little brass lantern glowing in the corner.
    s.rect(4, 66, 15, 80, lambda x, y: ("brass", 2), detail=2)
    s.rect(6, 68, 13, 78, glow_shader(9, 73), detail=4)
    s.skip_outline(6, 68, 13, 78)
    s.poly([(3, 66), (16, 66), (9.5, 59)], lambda x, y: ("brass", 4 if x < 10 else 2))
    s.line(9.5, 59, 9.5, 55, ("brass", 3), 1.6)


def glow_shader(cx: float, cy: float):
    def shader(x: int, y: int):
        d = ((x + 0.5 - cx) / 4) ** 2 + ((y + 0.5 - cy) / 5) ** 2
        return ("ember", 4 if d < 0.3 else 3 if d < 0.8 else 2)

    return shader
