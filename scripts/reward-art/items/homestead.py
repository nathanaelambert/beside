"""Homestead: everyday comforts of a lived-in garden, for settling into a routine together.

None of these borrow the island's interactive fixtures: no slate barrels on posts (the
mailbox), no pinned papers (the bulletin board), no lidded crates (deliveries)."""

from __future__ import annotations

import math

from items import item
from items.craft import beam, cup, erase_ellipse, glow, grass_base, post, rope, sag, strut, tufts
from items.flora import canopy, fruit, ground, leaf, tuft
from items.parts import moss
from toolkit import Sprite, hash01

CX = 48


def staves(s: Sprite, x0: float, x1: float, top: float, bottom: float, ramp: str = "wood",
           tones=(1, 2, 3, 4), bulge: float = 0.0, hoops=(), hoop_ramp: str = "iron", count: int = 7) -> None:
    """A coopered tub or barrel: vertical staves, an optional bulge and iron hoops."""
    cx, r = (x0 + x1) / 2, (x1 - x0) / 2

    def half(y: float) -> float:
        t = (y - top) / max(1.0, bottom - top)
        return r + bulge * math.sin(math.pi * t)

    def inside(x: float, y: float) -> bool:
        return top <= y < bottom and abs(x - cx) <= half(y)

    def shader(x: int, y: int):
        hw = half(y + 0.5)
        nx = max(-1.0, min(1.0, (x + 0.5 - cx) / hw))
        d = -nx * 0.95 + 0.3
        tone = tones[min(len(tones) - 1, int(max(0.0, min(0.999, (d + 1) / 2)) * len(tones)))]
        ang = math.asin(nx)
        if abs((ang / math.pi * count) % 1) < 0.12:
            tone = max(0, tone - 1)
        for hy in hoops:
            if abs(y + 0.5 - hy) < 1.6:
                return (hoop_ramp, max(1, min(4, tone)))
        return (ramp, tone)

    s.fill(inside, (cx - r - bulge - 1, top, cx + r + bulge + 1, bottom), shader)


def watering_can(s: Sprite, x: float, base: float, ramp: str = "brass", w: float = 14, h: float = 11,
                 facing: int = -1, detail: int = 2) -> None:
    """A round-bellied watering can, spout and rose toward ``facing``."""
    s.cylinder(x - w / 2, x + w / 2, base - h, base, ramp, (1, 2, 3, 4), detail=detail)
    s.ellipse(x, base - h, w / 2, 2, lambda px, py: (ramp, 4 if px < x else 2), detail=detail)
    tip = (x + facing * (w / 2 + 10), base - h - 6)
    s.line(x + facing * (w / 2 - 2), base - 3, tip[0], tip[1], (ramp, 2), 2.4, detail)
    s.ellipse(tip[0], tip[1], 2.2, 2.4, lambda px, py: (ramp, 4), detail=detail + 1)
    pts = [(x - facing * (w / 2 - 1), base - h + 1)]
    for k in range(1, 7):
        a = math.pi * k / 6
        pts.append((x - facing * (w / 2 - 1) + math.sin(a) * 3 * -facing, base - h + 1 - math.sin(a) * 5 + k * 0.6))
    rope(s, pts, (ramp, 2), 2.0, detail)
    s.line(x - w / 2 + 1, base - h - 4, x + w / 2 - 1, base - h - 4, (ramp, 3), 1.6, detail)


# -- clothesline -------------------------------------------------------------------------

@item("clothesline", size="40", seed=3)
def clothesline(s: Sprite) -> None:
    g = 114
    for x in (8, 104):
        grass_base(s, x + 4, 16)
        post(s, x, 18, g - 1, 7)
        s.box(x - 6, 22, x + 13, 25, 2, "wood", (1, 3, 4))
    line = sag(12, 26, 108, 26, 10, 24)
    rope(s, line, ("cream", 1), 1.0)

    def on_line(x: float) -> float:
        return 26 + 10 * 4 * ((x - 12) / 96) * (1 - (x - 12) / 96)

    # A white sheet hanging in soft folds.
    x0, x1 = 18, 48
    top = [(x, on_line(x)) for x in range(x0, x1 + 1, 2)]
    bottom = [(x, 78 + math.sin((x - x0) / 5) * 2.5) for x in range(x1, x0 - 1, -2)]

    def sheet(x: int, y: int):
        fold = math.sin((x + 0.5 - x0) / 5 + 1)
        return ("cream", 5 if fold > 0.3 else 4 if fold > -0.4 else 3)

    s.poly(top + bottom, sheet)
    # A sky-blue shirt: shoulders, sleeves and a button placket.
    sx = 64
    sy = on_line(sx)
    s.poly([(sx - 9, sy), (sx + 9, sy + 0.5), (sx + 16, sy + 12), (sx + 11, sy + 16), (sx + 9, sy + 10),
            (sx + 9, sy + 32), (sx - 9, sy + 32), (sx - 9, sy + 10), (sx - 11, sy + 16), (sx - 16, sy + 12)],
           lambda x, y: ("sky", 4 if x < sx - 3 else 3 if x < sx + 5 else 2), detail=2)
    s.line(sx, sy + 3, sx, sy + 31, ("sky", 1), 1.0, detail=3, clip=True)
    for k in range(4):
        s.put(sx + 1, int(sy + 7 + k * 6), ("cream", 5), detail=4)
    s.poly([(sx - 4, sy), (sx, sy + 5), (sx + 4, sy)], lambda x, y: ("cream", 5), detail=3)
    # A striped tea towel.
    tx = 88
    ty = on_line(tx)
    s.rect(tx - 8, ty, tx + 8, ty + 24,
           lambda x, y: ("rose", 3) if (y - int(ty)) % 8 < 3 else ("cream", 5 if x < tx else 4), detail=2)
    for x in range(int(tx - 7), int(tx + 8), 2):
        s.put(x, int(ty + 24), ("cream", 3), 2)
    # Clothes pegs.
    for x in (20, 46, sx - 7, sx + 7, tx - 6, tx + 6):
        y = on_line(x)
        s.rect(x - 1, y - 3, x + 1, y + 3, lambda px, py: ("wood", 4), detail=3)
    # A wicker laundry basket on the grass.
    bx = 34
    s.poly([(bx - 16, 94), (bx + 16, 94), (bx + 13, g - 1), (bx - 13, g - 1)],
           lambda x, y: ("sand", 3 if (x + (y // 3) * 2) % 4 < 2 else 2) if x < bx + 8 else ("sand", 1))
    s.ellipse(bx, 94, 16, 3, lambda x, y: ("sand", 4))
    s.ellipsoid(bx - 3, 91, 10, 4, "cream", (3, 4, 5), grain=0, detail=2)
    s.ellipsoid(bx + 7, 92, 6, 3, "rose", (2, 3, 4), grain=0, detail=2)


# -- washtub & board ---------------------------------------------------------------------

@item("washtub", seed=5)
def washtub(s: Sprite) -> None:
    g = ground(s)
    # The ribbed washboard leans against the tub's shaded side.
    board = [(64, 28), (82, 30), (90, g - 1), (72, g - 1)]
    s.poly(board, lambda x, y: ("wood", 3 if x < 70 else 2))

    def ribs(x: int, y: int):
        return ("iron", 4 if y % 3 == 0 else 2 if y % 3 == 1 else 3)

    s.poly([(67, 40), (81, 42), (86, 74), (72, 74)], ribs, detail=2)
    s.rect(66, 30, 82, 36, lambda x, y: ("wood", 4), clip=True)
    # The coopered tub with two iron hoops.
    staves(s, 10, 70, 50, g - 1, hoops=(58, 80), bulge=2, count=6)
    s.ellipse(40, 50, 30, 6.5, lambda x, y: ("wood", 1))
    # Soapy water and a heap of suds.
    s.ellipse(40, 51, 27, 5, lambda x, y: ("glass", 4 if x < 36 else 3), detail=2)
    for k, (x, y, r) in enumerate(((26, 46, 5), (34, 43, 6.5), (44, 45, 5.5), (53, 47, 4.5), (31, 49, 4),
                                   (40, 39, 4), (49, 41, 3.5))):
        s.ellipsoid(x, y, r, r * 0.9, "cream", (3, 4, 5), grain=0, detail=2)
    for x, y, r in ((20, 34, 3.5), (58, 32, 3), (46, 26, 2.6)):
        s.ellipse(x, y, r, r, lambda px, py: ("glass", 4), detail=3)
        s.ellipse(x + 0.4, y + 0.4, r - 1.2, r - 1.2, lambda px, py: ("glass", 5), detail=3)
        s.put(int(x - r * 0.5), int(y - r * 0.5), ("cream", 5), detail=4)
    # A bar of soap on the rim.
    s.box(54, 46, 62, 49, 2, "rose", (2, 3, 4), detail=3)


# -- firewood stack ----------------------------------------------------------------------

@item("firewood-stack", seed=7)
def firewood_stack(s: Sprite) -> None:
    g = ground(s)
    # Rack: two posts, a base rail and a little sloped shingle cap.
    for x in (8, 66):
        post(s, x, 24, g - 1, 5)
    beam(s, 6, 74, g - 7, 5, lid=1)
    # Split logs: end grain facing us, in staggered rows.
    for row in range(5):
        y = g - 13 - row * 10
        off = 6 if row % 2 else 0
        for k in range(5):
            x = 18 + off + k * 11
            if x > 66:
                continue
            seed = row * 7 + k
            r = 5.2 + hash01(seed, 1, 7) * 0.8
            split = hash01(seed, 2, 7) > 0.5

            def log(px: int, py: int, x=x, y=y, r=r):
                d = math.hypot(px + 0.5 - x, py + 0.5 - y) / r
                if d > 0.78:
                    return ("wood", 1 if px > x else 2)
                return ("sand", 2) if int(d * 5) % 2 and d > 0.2 else ("sand", 4 if px < x else 3)

            s.ellipse(x, y, r, r * (0.9 if split else 1.0), log)
    # Shingle cap.
    s.poly([(2, 26), (78, 18), (80, 24), (4, 32)],
           lambda x, y: ("terracotta", 4 if (x + int(y * 2)) % 9 > 1 else 2) if y < 28 - (x / 76) * 8 + 4
           else ("terracotta", 1))
    s.line(2, 25, 78, 17, ("terracotta", 5), 1.2)
    # A chopping block with an axe bitten in.
    s.cylinder(76, 92, 72, g - 1, "wood", (1, 2, 3))
    s.ellipse(84, 72, 8, 2.5, lambda x, y: ("sand", 4))
    s.line(83, 72, 92, 52, ("wood", 4), 2.4)
    s.poly([(78, 74), (84, 64), (90, 70), (86, 74)], lambda x, y: ("iron", 4 if x < 84 else 2), detail=3)


# -- timber sorting bay ------------------------------------------------------------------

@item("sorting-bay", size="40", seed=9)
def sorting_bay(s: Sprite) -> None:
    g = 114
    # Three open bays under a lean-to shingle roof: back boards, then what is in each.
    s.rect(10, 40, 110, g - 4, lambda x, y: ("wood", 2 if (x // 8) % 2 else 3))
    # Compost: a dark heap of soil and peelings with a sprout poking out.
    s.ellipsoid(25, g - 20, 16, 16, "wood", (0, 1), grain=0.5)
    for x, y, ramp in ((20, g - 30, "spring"), (31, g - 18, "gold"), (17, g - 14, "ember")):
        s.ellipse(x, y, 2.6, 1.8, lambda px, py, r=ramp: (r, 3), detail=2)
    for x, y in ((18, g - 28), (30, g - 24), (24, g - 33), (16, g - 20)):
        s.ellipse(x, y, 2.5, 1.8, lambda px, py: ("ember", 2), detail=2)
    s.line(27, g - 34, 27, g - 44, ("spring", 3), 1.8, detail=3)
    leaf(s, 27, g - 42, 20, g - 49, 6, "spring", (3, 5), detail=3)
    leaf(s, 27, g - 42, 34, g - 50, 6, "spring", (2, 4), detail=3)
    # Glass: jars and bottles.
    for x, h, ramp in ((48, 22, "glass"), (55, 30, "copper"), (62, 20, "glass"), (68, 26, "spring")):
        s.rect(x - 3.5, g - 8 - h, x + 3.5, g - 8, lambda px, py, r=ramp, x=x: (r, 4 if px < x - 1 else 3), detail=2)
        s.rect(x - 1.5, g - 14 - h, x + 1.5, g - 8 - h, lambda px, py, r=ramp: (r, 3), detail=2)
        s.put(int(x - 2), int(g - 4 - h), (ramp, 5), detail=3)
    # Paper: tied bundles.
    for k in range(4):
        y = g - 14 - k * 8
        s.box(80 + (k % 2) * 2, y, 104 + (k % 2) * 2, y + 6, 2, "sand", (2, 4, 5), detail=2)
        s.line(92 + (k % 2) * 2, y - 2, 92 + (k % 2) * 2, y + 6, ("wood", 2), 1.0, detail=2, clip=True)
    # Low front slats, dividers and corner posts.
    for y in (g - 26, g - 14):
        for x0, x1 in ((10, 40), (46, 74), (80, 108)):
            beam(s, x0, x1, y, 6, lid=1)
    for x in (6, 40, 74, 108):
        post(s, x, 34, g - 1, 6)
    # Painted bay tags: green, blue and gold.
    for x, ramp in ((25, "spring"), (60, "sky"), (94, "gold")):
        s.rect(x - 6, g - 24, x + 6, g - 17, lambda px, py, r=ramp: (r, 3 if px < x + 2 else 2), detail=3)
        s.rect(x - 4, g - 21, x + 4, g - 20, lambda px, py: ("cream", 5), detail=4)
    # Lean-to roof.
    s.poly([(0, 36), (120, 36), (116, 18), (4, 18)],
           lambda x, y: ("slate", (4 if (y // 4) % 2 == 0 else 3) - (1 if (x + (y // 4) * 4) % 10 == 0 else 0)))
    s.rect(0, 35, 120, 38, lambda x, y: ("slate", 1))
    s.line(4, 18, 116, 18, ("slate", 5), 1.4)
    # A green watering can beside it all.
    watering_can(s, 112, g - 1, "spring", 12, 10, facing=-1)


# -- rain barrel -------------------------------------------------------------------------

@item("rain-barrel", seed=11)
def rain_barrel(s: Sprite) -> None:
    g = ground(s)
    # Brick blocks under the barrel.
    for x in (22, 54):
        s.box(x, g - 9, x + 20, g - 1, 2, "terracotta", (1, 3, 4), side=3, texture="stone")
    staves(s, 22, 74, 22, g - 9, bulge=4, hoops=(30, 52, 72), count=7)
    s.ellipse(48, 22, 26, 6, lambda x, y: ("wood", 2))
    # Rippling blue water and a floating leaf.

    def water(x: int, y: int):
        d = math.hypot((x + 0.5 - 52) / 22, (y + 0.5 - 22) / 4.5)
        return ("sky", 5 if int(d * 4) % 2 == 0 and d < 0.8 else 4 if x < 44 else 3)

    s.ellipse(48, 22.5, 23, 4.5, water, detail=2)
    leaf(s, 36, 22, 42, 20, 3.2, "spring", (3, 4), detail=3)
    # Brass spigot with a drip.
    s.rect(44, 64, 54, 68, lambda x, y: ("brass", 3 if y < 66 else 2), detail=3)
    s.rect(52, 66, 56, 72, lambda x, y: ("brass", 2), detail=3)
    s.rect(46, 60, 50, 64, lambda x, y: ("brass", 4), detail=3)
    s.ellipse(54, 76, 1.4, 2, lambda x, y: ("sky", 4), detail=4)
    tufts(s, [(16, g - 1), (82, g - 1)])


# -- potting bench -----------------------------------------------------------------------

@item("potting-bench", seed=13)
def potting_bench(s: Sprite) -> None:
    from items.craft import pot

    g = ground(s)
    # Back board with a little shelf and hanging tools.
    for x in (8, 82):
        post(s, x, 12, g - 1, 6)
    s.rect(12, 16, 84, 46, lambda x, y: ("wood", 2 if (x // 9) % 2 else 1))
    beam(s, 10, 86, 14, 3, lid=2)
    beam(s, 12, 84, 28, 3, lid=3)
    for x, h, ramp in ((22, 8, "terracotta"), (32, 6, "terracotta"), (70, 9, "terracotta")):
        pot(s, x, 25, h + 2, h)
    s.line(52, 32, 52, 44, ("wood", 4), 1.6)
    s.poly([(49, 44), (55, 44), (54, 50), (50, 50)], lambda x, y: ("iron", 3), detail=3)
    for k in range(3):
        s.line(60 + k * 2, 34, 60 + k * 2, 44, ("iron", 3), 1.0, detail=2)
    s.rect(58, 32, 66, 35, lambda x, y: ("wood", 3), detail=2)
    # Worktop with soil, seedlings, a trowel; a lower shelf of stacked pots.
    s.box(4, 54, 92, 60, 7, "wood", (1, 3, 4), texture="wood")
    s.ellipsoid(24, 47, 12, 4, "wood", (0, 1, 2), grain=0.4)
    for x in (44, 58, 72):
        pot(s, x, 47, 11, 9)
        s.line(x, 37, x, 33, ("spring", 3), 1.2)
        leaf(s, x, 35, x - 4, 32, 3, "spring", (3, 4), detail=3)
        leaf(s, x, 35, x + 4, 31, 3, "spring", (2, 3), detail=3)
    s.line(10, 44, 22, 41, ("wood", 4), 2.0)
    s.poly([(22, 39), (32, 39), (30, 44), (22, 44)], lambda x, y: ("iron", 4 if y < 42 else 2), detail=3)
    for x in (8, 82):
        post(s, x, 60, g - 1, 6)
    beam(s, 12, 84, 78, 3, lid=2)
    for k in range(3):
        pot(s, 28 + k * 2, 78 - k * 3, 14, 7, tones=(1, 2, 3))
    s.ellipsoid(62, 74, 9, 4, "sand", (2, 3, 4), grain=0.3)


# -- herb planter ------------------------------------------------------------------------

@item("herb-planter", seed=15)
def herb_planter(s: Sprite) -> None:
    g = ground(s)
    # Legs and a raised cedar box.
    for x in (12, 78):
        post(s, x, 70, g - 1, 6, tones=(1, 2, 3))
    s.box(6, 56, 90, 76, 5, "terracotta", (1, 3, 4), side=0, texture="wood")
    for y in (62, 69):
        s.line(6, y, 90, y, ("terracotta", 2), 1.0, clip=True)
    s.ellipse(48, 52, 40, 4, lambda x, y: ("wood", 0))
    # Rosemary: upright needled sprigs in blue-green.
    for k in range(7):
        x = 14 + k * 3.5
        h = 22 + hash01(k, 1, 15) * 10
        s.line(x, 54, x + (k - 3) * 0.8, 54 - h, ("olive", 2), 1.4)
        for j in range(int(h // 3)):
            y = 54 - j * 3 - 3
            s.line(x + (k - 3) * 0.8 * j / (h / 3) - 2, y + 1, x + (k - 3) * 0.8 * j / (h / 3) + 2, y - 1,
                   ("olive", 4 if j % 2 else 3), 1.0)
    # Basil: broad glossy leaves in a mound.
    for k, (x, y, a) in enumerate(((48, 44, -60), (42, 40, -120), (54, 39, -40), (46, 34, -95), (52, 46, -10),
                                   (40, 47, -160), (56, 33, -70), (38, 36, -130))):
        r = math.radians(a)
        leaf(s, 48, 52, x + math.cos(r) * 6, y + math.sin(r) * 5, 7, "spring", (3, 5) if k % 2 else (2, 4))
    # Thyme: a low cushion of tiny leaves with lilac flowers, spilling over the rim.
    canopy(s, [(72, 48, 9), (80, 50, 7), (66, 51, 6)], "stem", (1, 2, 3, 4), seed=15, leaf=1.6)
    for x, y in ((68, 44), (74, 42), (80, 46), (84, 50), (70, 49)):
        s.put(x, y, ("lilac", 4), detail=3)
        s.put(x + 1, y, ("lilac", 3), detail=3)
    for x in (84, 87):
        s.line(x, 54, x + 1, 62, ("stem", 2), 1.0)
    # Little cream name stakes.


# -- wheelbarrow -------------------------------------------------------------------------

@item("wheelbarrow", seed=17)
def wheelbarrow(s: Sprite) -> None:
    g = ground(s)
    # Handles running back to the right, with two legs.
    strut(s, 30, 62, 94, 48, 4, "wood", (1, 4))
    strut(s, 66, 64, 70, g - 1, 3.6, "wood", (1, 3))
    strut(s, 78, 60, 82, g - 3, 3.6, "wood", (1, 2))
    # The tray: a painted scarlet tub, wider at the top.
    tray = [(16, 46), (80, 46), (72, 70), (30, 72)]
    s.poly(tray, lambda x, y: ("scarlet", 4 if x < 34 else 3 if x < 62 else 2))
    s.line(16, 46, 80, 46, ("scarlet", 5), 2.0)
    s.line(30, 71, 72, 69, ("scarlet", 1), 1.4)
    # A heap of rich soil and greens.
    s.ellipsoid(48, 46, 30, 9, "wood", (0, 1, 2), grain=0.5)
    canopy(s, [(30, 38, 7), (44, 33, 8), (60, 37, 7)], "spring", (2, 3, 4, 5), seed=17, leaf=2.2, backing=0)
    s.ellipse(54, 40, 3, 3, lambda x, y: ("ember", 3), detail=3)
    # The wheel: iron tyre, timber spokes and a brass hub.
    wx, wy, r = 26, g - 12, 11

    def wheel(x: int, y: int):
        d = math.hypot(x + 0.5 - wx, y + 0.5 - wy)
        if d > r - 2.6:
            return ("iron", 3 if y < wy else 1)
        a = math.atan2(y + 0.5 - wy, x + 0.5 - wx)
        if d < 2.6:
            return ("brass", 4)
        if abs(((a / (math.pi / 4)) % 1) - 0.5) > 0.38:
            return ("wood", 3)
        return None

    s.fill(lambda x, y: math.hypot(x - wx, y - wy) <= r, (wx - r, wy - r, wx + r, wy + r), wheel)


# -- broom & mop rack --------------------------------------------------------------------

@item("broom-rack", seed=19)
def broom_rack(s: Sprite) -> None:
    g = ground(s)
    # A tidy timber stand: two posts, a notched top rail and a foot board.
    for x in (6, 58):
        post(s, x, 14, g - 1, 6)
    beam(s, 2, 68, 18, 5, lid=2)
    beam(s, 4, 66, g - 8, 5, lid=2)
    # A straw broom standing head-down, its handle in a notch of the rail.
    s.line(24, 6, 22, 62, ("wood", 3), 3.0)
    s.line(23, 6, 21, 62, ("wood", 4), 1.0)

    def straw(x: int, y: int):
        return ("gold", 4 if (x + y // 4) % 3 else 3) if x < 26 else ("gold", 2)

    s.poly([(16, 60), (28, 60), (36, g - 1), (8, g - 1)], straw)
    for y in (63, 67):
        s.line(15, y, 29, y, ("scarlet", 3), 1.4, detail=3, clip=True)
    # A string mop standing in a galvanised bucket.
    s.line(46, 4, 74, 66, ("wood", 3), 3.0)
    s.line(45.5, 4.5, 73, 66, ("wood", 4), 1.0)
    s.poly([(68, 66), (92, 66), (88, g - 1), (72, g - 1)],
           lambda x, y: ("iron", 4 if x < 76 else 3 if x < 84 else 2))
    s.ellipse(80, 66, 12, 3, lambda x, y: ("iron", 1))
    for k in range(6):
        x = 70 + k * 3.6
        s.line(76, 62, x, 69, ("cream", 5 if k % 2 else 4), 1.6, detail=2)
    for y in (73, 81):
        s.line(70, y, 90, y, ("iron", 2), 1.0, clip=True)
    s.line(68, 67, 80, 56, ("iron", 2), 1.0)
    s.line(80, 56, 92, 67, ("iron", 2), 1.0)
    # Pegs on the rail with a hanging dustpan.
    s.rect(40, 23, 43, 28, lambda x, y: ("wood", 4))
    s.poly([(34, 28), (50, 28), (48, 40), (36, 40)], lambda x, y: ("copper", 3 if x < 44 else 2), detail=2)


# -- rug rack ----------------------------------------------------------------------------

@item("rug-rack", seed=21)
def rug_rack(s: Sprite) -> None:
    g = ground(s)
    # Trestle legs either end and the airing rail.
    for x in (12, 82):
        strut(s, x, 22, x - 8, g - 1, 4, "wood", (1, 3))
        strut(s, x, 22, x + 8, g - 1, 4, "wood", (1, 3))
    s.cylinder(4, 92, 19, 24, "wood", (2, 3, 4))
    # The patterned carpet draped over the rail.

    def carpet(x: int, y: int):
        u, v = (x + 0.5 - 18) / 60, (y + 0.5 - 22) / 50
        if u < 0.06 or u > 0.94 or v > 0.92:
            return ("navy", 2)
        if u < 0.12 or u > 0.88 or v > 0.86:
            return ("gold", 4)
        du, dv = abs(u - 0.5), abs(v - 0.45)
        if du * 1.4 + dv < 0.16:
            return ("cream", 5)
        if du * 1.4 + dv < 0.26:
            return ("navy", 3)
        if (int(u * 10) + int(v * 10)) % 2 == 0 and (du > 0.25 or dv > 0.3):
            return ("scarlet", 2)
        return ("scarlet", 3 if x < 48 else 2)

    s.poly([(18, 20), (78, 20), (79, 72), (17, 72)], carpet, detail=2)
    s.rect(17, 18, 79, 24, lambda x, y: ("scarlet", 4 if y < 21 else 3), detail=2)
    for x in range(18, 79, 3):
        s.line(x, 72, x, 76, ("cream", 4), 1.0, detail=2)
    # A rattan beater: a looped trefoil head on a long handle.
    s.line(86, g - 2, 74, 56, ("sand", 3), 2.2)
    for k in range(3):
        a = math.radians(-120 + k * 60)
        cx, cy = 70 + math.cos(a) * 6, 48 + math.sin(a) * 6
        s.ellipse(cx, cy, 5, 5, lambda x, y: ("sand", 4))
        erase_ellipse(s, cx, cy, 3, 3)


# -- watering station --------------------------------------------------------------------

@item("watering-station", seed=23)
def watering_station(s: Sprite) -> None:
    g = ground(s)
    # A stone trough, a timber upright with a brass tap and a coiled green hose.
    s.box(6, g - 22, 62, g - 1, 4, "stone", (1, 3, 4), side=6, texture="stone")
    s.rect(9, g - 25, 56, g - 23, lambda x, y: ("sky", 4 if x < 30 else 3), detail=2)
    post(s, 60, 10, g - 1, 9)
    s.rect(52, 28, 60, 32, lambda x, y: ("brass", 4 if y < 30 else 2), detail=3)
    s.rect(52, 32, 55, 38, lambda x, y: ("brass", 3), detail=3)
    s.ellipse(56, 26, 3.5, 2, lambda x, y: ("brass", 4), detail=3)
    s.ellipse(54, 46, 1.4, 2, lambda x, y: ("sky", 4), detail=4)
    # The hose, coiled on a hook on the post's sunny face.
    for k, r in enumerate((11, 8.5, 6)):
        def coil(x: int, y: int, r=r):
            d = math.hypot(x + 0.5 - 64, (y + 0.5 - 48) * 1.1)
            return ("spring", 4 if y < 46 else 2) if abs(d - r) < 1.6 else None

        s.fill(lambda x, y, r=r: abs(math.hypot(x - 64, (y - 48) * 1.1) - r) < 1.6, (50, 34, 78, 62), coil)
    s.line(56, 56, 58, g - 2, ("spring", 3), 2.2)
    s.line(58, g - 2, 82, g - 3, ("spring", 3), 2.2)
    # Two copper watering cans, one on the trough, one on the grass.
    watering_can(s, 26, g - 25, "brass", 14, 11, facing=-1)
    watering_can(s, 82, g - 1, "brass", 12, 10, facing=1)


# -- brick bread oven --------------------------------------------------------------------

@item("brick-bread-oven", size="40", seed=25)
def brick_bread_oven(s: Sprite) -> None:
    from items.iso import textured

    g = 114
    cx = 56
    # A stone plinth with a log store under it.
    s.box(14, 72, 100, g - 1, 6, "stone", (1, 3, 4), side=8, texture="stone")
    s.ellipse(42, g - 12, 14, 10, lambda x, y: ("wood", 0))
    s.rect(28, g - 12, 56, g - 1, lambda x, y: ("wood", 0))
    for k in range(5):
        x, y = 34 + (k % 3) * 7, g - 6 - (k // 3) * 7
        s.ellipse(x, y, 3.5, 3.5, lambda px, py, x=x: ("sand", 4 if px < x else 3), detail=2)
    # The domed brick oven.
    brick = textured("terracotta", 3, "brick", 25)

    def dome(x: int, y: int):
        nx, ny = (x + 0.5 - cx) / 40, (y + 0.5 - 66) / 44
        d = -nx * 0.8 - ny * 0.6
        tone = 4 if d > 0.35 else 3 if d > -0.15 else 2
        b = (y + 0.5 - 66) * 1.0
        a = (x + 0.5) * 1.0
        course = int(b // 4)
        if b % 4 < 1 or (a + (course % 2) * 4) % 8 < 1:
            tone -= 1
        return ("terracotta", tone)

    s.fill(lambda x, y: y < 68 and ((x - cx) / 40) ** 2 + ((y - 68) / 46) ** 2 <= 1, (cx - 40, 20, cx + 40, 68), dome)
    del brick
    s.rect(cx - 41, 66, cx + 41, 70, lambda x, y: ("limestone", 4 if x < cx else 2))
    # The arched mouth glowing with embers.
    s.fill(lambda x, y: y < 66 and ((x - cx + 4) / 17) ** 2 + ((y - 66) / 22) ** 2 <= 1,
           (cx - 22, 40, cx + 14, 66), lambda x, y: ("limestone", 3 if x < cx - 4 else 2))
    s.fill(lambda x, y: y < 66 and ((x - cx + 4) / 13) ** 2 + ((y - 66) / 18) ** 2 <= 1,
           (cx - 18, 44, cx + 10, 66), glow(cx - 4, 64, 13, 14), detail=3)
    s.skip_outline(cx - 18, 46, cx + 10, 66)
    for x in range(cx - 14, cx + 6, 4):
        s.ellipse(x, 63, 2, 1.4, lambda px, py: ("ember", 1), detail=3)
    # Flue on the back of the dome.
    s.box(cx + 14, 10, cx + 24, 30, 3, "terracotta", (1, 3, 4), side=3)
    s.rect(cx + 13, 8, cx + 25, 11, lambda x, y: ("terracotta", 2))
    # A wooden peel leaning on the plinth and two loaves cooling on top.
    s.line(108, g - 1, 94, 30, ("wood", 3), 2.6)
    s.ellipse(92, 24, 7, 10, lambda x, y: ("wood", 4 if x < 92 else 3))
    for x in (22, 32):
        s.ellipsoid(x, 64, 6, 4, "sand", (1, 2, 3, 4), grain=0, detail=3)
        s.line(x - 3, 62, x + 2, 64, ("sand", 1), 1.0, detail=3, clip=True)


# -- market cart -------------------------------------------------------------------------

@item("market-cart", size="40", seed=27)
def market_cart(s: Sprite) -> None:
    g = 114
    # Handles resting on a prop leg at the left.
    strut(s, 4, 72, 30, 76, 3.6, "wood", (1, 4))
    strut(s, 10, 74, 10, g - 1, 3.6, "wood", (1, 3))
    # Awning poles and the striped, scalloped awning.
    for x in (24, 100):
        s.box(x, 22, x + 4, 80, 0, "wood", (1, 3, 4), side=1)

    def awning(x: int, y: int):
        stripe = int((x + 0.5 - 16) // 8) % 2
        tone = 4 if y < 22 else 3
        return ("sky", tone - (1 if x > 92 else 0)) if stripe == 0 else ("cream", 5 if y < 22 else 4)

    scallop = [(16 + k * 4, 30 + (3 if k % 2 else 0)) for k in range(25)]
    s.poly([(20, 12), (104, 12), (112, 30)] + scallop[::-1], awning, detail=2)
    s.line(20, 12, 104, 12, ("cream", 5), 1.4)
    # The cart bed: planked sides on an axle.
    s.box(22, 64, 108, 86, 4, "wood", (1, 3, 4), side=6, texture="wood")
    for y in (71, 78):
        s.line(22, y, 102, y, ("wood", 2), 1.0, clip=True)
    # Round wicker baskets: bread, apples, greens and oranges.
    for k, (x, ramp, kind) in enumerate(((36, "sand", "bread"), (56, "scarlet", "fruit"), (76, "spring", "greens"),
                                         (96, "gold", "fruit"))):
        s.ellipse(x, 62, 10, 3, lambda px, py: ("sand", 1))
        if kind == "bread":
            for j, (bx, by) in enumerate(((x - 4, 56), (x + 4, 57), (x, 52))):
                s.ellipsoid(bx, by, 5, 3.5, "sand", (2, 3, 4, 5), grain=0, detail=3)
                s.line(bx - 2, by - 1, bx + 2, by + 1, ("sand", 1), 1.0, detail=3, clip=True)
        elif kind == "greens":
            canopy(s, [(x - 4, 54, 5), (x + 4, 55, 5), (x, 50, 5)], "spring", (2, 3, 4, 5), seed=27 + k,
                   leaf=2, backing=0)
        else:
            for bx, by in ((x - 5, 58), (x + 1, 59), (x + 6, 58), (x - 2, 54), (x + 4, 54)):
                fruit(s, bx, by, ramp, 3.2, (1, 2, 3, 4))
        s.poly([(x - 11, 58), (x + 11, 58), (x + 9, 66), (x - 9, 66)],
               lambda px, py: ("sand", 3 if (px + py // 2) % 4 < 2 else 2) if px < x + 5 else ("sand", 1))
    # A big spoked wheel.
    wx, wy, r = 70, g - 15, 15

    def wheel(x: int, y: int):
        d = math.hypot(x + 0.5 - wx, y + 0.5 - wy)
        if d > r - 3:
            return ("wood", 3 if y < wy else 1)
        if d < 3.5:
            return ("iron", 3)
        a = math.atan2(y + 0.5 - wy, x + 0.5 - wx)
        return ("wood", 2) if abs(((a / (math.pi / 5)) % 1) - 0.5) > 0.36 else None

    s.fill(lambda x, y: math.hypot(x - wx, y - wy) <= r, (wx - r, wy - r, wx + r, wy + r), wheel)


# -- cider press -------------------------------------------------------------------------

@item("cider-press", seed=29)
def cider_press(s: Sprite) -> None:
    g = ground(s)
    # Base tray with a spout.
    s.box(8, g - 14, 74, g - 1, 4, "wood", (1, 3, 4), side=5, texture="wood")
    s.rect(72, g - 12, 80, g - 9, lambda x, y: ("wood", 2))
    # Oak frame: two uprights and a heavy crossbeam.
    for x in (12, 64):
        post(s, x, 12, g - 14, 7)
    beam(s, 6, 78, 14, 8, lid=3)
    # The great iron screw and its T handle.
    for y in range(22, 46, 3):
        s.line(38, y, 46, y + 2, ("iron", 3), 1.4)
    s.rect(39, 22, 45, 46, lambda x, y: ("iron", 2), clip=False)
    for y in range(23, 46, 3):
        s.line(39, y, 45, y + 1.5, ("iron", 4), 1.0)
    s.line(22, 8, 62, 8, ("iron", 3), 2.6)
    s.rect(39, 6, 45, 14, lambda x, y: ("iron", 3))
    for x in (21, 63):
        s.ellipse(x, 8, 2.6, 2.6, lambda px, py: ("iron", 4))
    # The pressing plate over a slatted, hooped drum full of apples.
    s.box(24, 46, 60, 50, 3, "wood", (1, 3, 4))
    staves(s, 24, 60, 50, g - 14, hoops=(55, 68), count=9)
    s.rect(26, 51, 58, 53, lambda x, y: ("scarlet", 3), detail=2)
    # A wooden jug catching the juice, and apples on the grass.
    s.ellipse(80, g - 7, 1.4, 2, lambda x, y: ("gold", 4), detail=4)
    s.ellipsoid(84, g - 7, 7, 7, "wood", (1, 2, 3, 4), grain=0)
    s.rect(81, g - 16, 87, g - 12, lambda x, y: ("wood", 3))
    s.ellipse(84, g - 16, 3, 1, lambda x, y: ("gold", 4), detail=3)
    for x, y, ramp in ((18, g - 2, "scarlet"), (25, g - 3, "gold"), (90, g - 2, "scarlet")):
        fruit(s, x, y - 2, ramp, 3.4, (1, 2, 3, 4))
