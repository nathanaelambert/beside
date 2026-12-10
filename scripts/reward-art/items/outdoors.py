"""Outdoors: for the day you set out together: a first trip, a first race, a first camp."""

from __future__ import annotations

import math

from items import item
from items.craft import beam, erase_ellipse, glow, grass_base, post, rope, sag, strut, tufts
from items.flora import canopy, ground, leaf, tuft
from items.parts import moss
from toolkit import Sprite, hash01

CX = 48


def wheel(s: Sprite, wx: float, wy: float, r: float, ramp: str = "iron", spokes: int = 8, tyre: float = 2.4) -> None:
    """A thin spoked wheel (spokes and rim, open between them)."""
    for k in range(int(r * 7)):
        a = k / (r * 7) * 2 * math.pi
        x, y = wx + math.cos(a) * (r - tyre / 2), wy + math.sin(a) * (r - tyre / 2)
        s.ellipse(x, y, tyre / 2 + 0.3, tyre / 2 + 0.3, lambda px, py, a=a: (ramp, 3 if math.sin(a) < 0 else 1))
    for k in range(spokes):
        a = k / spokes * math.pi * 2 + 0.2
        s.line(wx, wy, wx + math.cos(a) * (r - tyre), wy + math.sin(a) * (r - tyre), (ramp, 4), 0.8)
    s.ellipse(wx, wy, 2, 2, lambda px, py: ("brass", 4), detail=3)


# -- A-frame tent ------------------------------------------------------------------------

@item("a-frame-tent", size="40", seed=3)
def a_frame_tent(s: Sprite) -> None:
    g = 114
    apex, ridge = (44, 22), (92, 12)
    fl, fr, br = (8, g - 2), (80, g - 2), (114, g - 14)
    # Guy ropes and pegs.
    for (x0, y0), (x1, y1) in ((apex, (2, g - 8)), (ridge, (118, g - 22))):
        s.line(x0, y0, x1, y1, ("cream", 2), 1.0)
        s.rect(x1 - 1, y1 - 2, x1 + 2, y1 + 4, lambda x, y: ("wood", 3))
    # The far, shaded roof slope.

    def side(x: int, y: int):
        seam = (x - apex[0]) % 14 < 1.4
        return ("olive", 1 if seam else 2)

    s.poly([apex, ridge, br, fr], side)
    # The sunny front gable in sage canvas with a cream trim band.

    def gable(x: int, y: int):
        t = (y + 0.5 - apex[1]) / (fl[1] - apex[1])
        if t > 0.9:
            return ("cream", 4)
        return ("olive", 4 if x < apex[0] - 10 * t else 3)

    s.poly([apex, fr, fl], gable)
    # The open door: a dark inner triangle with both flaps rolled up.
    door = [(apex[0], apex[1] + 18), (apex[0] + 18, g - 2), (apex[0] - 18, g - 2)]
    s.poly(door, lambda x, y: ("wood", 0))
    s.poly([(apex[0], apex[1] + 30), (apex[0] + 10, g - 2), (apex[0] - 10, g - 2)],
           glow(apex[0], g - 10, 12, 14, 3), detail=2)
    s.skip_outline(apex[0] - 10, apex[1] + 30, apex[0] + 11, g - 2)
    for side_ in (-1, 1):
        x0 = apex[0] + side_ * 6
        s.line(x0, apex[1] + 14, apex[0] + side_ * 20, g - 22, ("cream", 4 if side_ < 0 else 3), 4.6)
        s.line(apex[0] + side_ * 15, g - 30, apex[0] + side_ * 15 + 1, g - 24, ("wood", 2), 1.0, detail=2)
    # Ridge pole ends and the ridge line.
    s.line(apex[0], apex[1], ridge[0], ridge[1], ("olive", 5), 1.6)
    s.line(apex[0], apex[1] - 4, apex[0], apex[1] + 1, ("wood", 3), 2.4)
    # A little pennant on top and a lantern hung by the door.
    s.poly([(apex[0], apex[1] - 4), (apex[0] + 9, apex[1] - 7), (apex[0], apex[1] - 10)],
           lambda x, y: ("scarlet", 3), detail=3)
    s.line(apex[0], apex[1] - 10, apex[0], apex[1] - 3, ("wood", 2), 1.0)
    tufts(s, [(10, g - 1), (86, g - 1), (60, g - 1)])


# -- campfire & kettle -------------------------------------------------------------------

@item("campfire-kettle", seed=5)
def campfire_kettle(s: Sprite) -> None:
    g = ground(s)
    # Tripod of three peeled sticks over the fire.
    for x1, tones in ((16, (2, 4)), (80, (1, 3)), (58, (1, 2))):
        strut(s, 48, 8, x1, g - 2, 3.4, "wood", tones)
    # Back ring stones, crossed logs, flames, front ring stones.
    for k in range(7):
        a = math.pi + k * math.pi / 6
        x, y = 48 + math.cos(a) * 30, g - 10 + math.sin(a) * 6
        s.ellipsoid(x, y, 7, 5, "stone", (1, 2, 3, 4), grain=0.2)
    s.line(28, g - 6, 66, g - 14, ("wood", 2), 6)
    s.line(30, g - 14, 68, g - 6, ("wood", 1), 6)
    for x in (66, 68):
        s.ellipse(x, g - 10, 3, 3, lambda px, py: ("sand", 3))

    def flame(x: int, y: int):
        d = abs(x + 0.5 - 48) / max(1.0, (g - 8 - y) * 0.45 + 2)
        h = (g - 8 - y) / 30
        return ("ember", 4 if d < 0.35 and h < 0.6 else 3 if d < 0.7 else 2)

    s.poly([(34, g - 8), (38, g - 22), (42, g - 18), (46, g - 36), (52, g - 22), (56, g - 30), (62, g - 8)], flame,
           detail=3)
    s.skip_outline(34, g - 38, 63, g - 8)
    for k in range(7):
        a = k * math.pi / 6
        x, y = 48 + math.cos(a) * 30, g - 8 + math.sin(a) * 6
        s.ellipsoid(x, y, 7.5, 5.5, "stone", (1, 2, 3, 4, 5), grain=0.2)
    # The blackened iron kettle on a chain.
    for y in range(12, 34, 3):
        s.rect(47, y, 49, y + 2, lambda x, y_: ("iron", 3))
    s.ellipsoid(48, 46, 13, 10, "iron", (0, 1, 2, 3), grain=0)
    s.rect(38, 37, 58, 40, lambda x, y: ("iron", 2))
    s.ellipse(48, 35, 5, 2, lambda x, y: ("iron", 3))
    s.line(36, 42, 28, 34, ("iron", 2), 2.6)
    s.line(37, 36, 48, 30, ("iron", 3), 1.2)
    s.line(59, 36, 48, 30, ("iron", 3), 1.2)
    for k in range(5):
        s.put(int(26 - k + math.sin(k) * 1.5), 30 - k * 3, ("cream", 5), 2)
    s.skip_outline(18, 14, 30, 32)


# -- kayak rack --------------------------------------------------------------------------

def kayak(s: Sprite, x0: float, x1: float, y: float, h: float, ramp: str) -> None:
    """A long pointed hull seen from the side, with a cockpit rim and a deck line."""
    cx = (x0 + x1) / 2
    half = (x1 - x0) / 2

    def inside(x: float, y_: float) -> bool:
        t = (x - cx) / half
        if abs(t) > 1:
            return False
        top = y - h * 0.45 * (1 - t ** 4) - 1.5 * t * t
        bot = y + h * 0.55 * (1 - t ** 2) ** 0.8
        return top <= y_ <= bot

    def shade(x: int, y_: int):
        return (ramp, 4 if y_ < y - 1 else 3 if y_ < y + h * 0.25 else 2)

    s.fill(inside, (x0, y - h, x1, y + h), shade)
    s.line(x0 + 4, y - 0.5, x1 - 4, y - 0.5, (ramp, 5), 1.0, clip=True)
    s.ellipse(cx - 4, y - h * 0.45, 12, 2.6, lambda px, py: ("iron", 1), detail=2)
    s.ellipse(cx - 4, y - h * 0.5, 10, 1.4, lambda px, py: ("iron", 0), detail=2)


@item("kayak-rack", size="40", seed=7)
def kayak_rack(s: Sprite) -> None:
    g = 114
    # Two timber sawhorse stands with two arms each.
    for x in (30, 90):
        strut(s, x, 40, x - 12, g - 1, 5, "wood", (1, 3))
        strut(s, x, 40, x + 10, g - 1, 5, "wood", (1, 3))
        for y in (54, 80):
            s.box(x - 12, y, x + 12, y + 4, 2, "wood", (1, 3, 4))
    kayak(s, 4, 116, 50, 12, "scarlet")
    kayak(s, 8, 112, 76, 12, "gold")
    # Two paddles crossed against the front.
    for (x0, y0, x1, y1), ramp in (((40, g - 1, 80, 30), "sky"), ((84, g - 1, 50, 34), "sky")):
        s.line(x0, y0, x1, y1, ("wood", 3), 2.0)
        for x, y in ((x0, y0), (x1, y1)):
            s.ellipse(x, y - 4 if y < 60 else y - 4, 4, 7, lambda px, py, r=ramp: (r, 4 if px < x else 3), detail=2)


# -- bike rack ---------------------------------------------------------------------------

@item("bike-rack", size="40", seed=9)
def bike_rack(s: Sprite) -> None:
    g = 114
    # The timber stand: a low frame with a slotted front-wheel cradle.
    beam(s, 10, 110, g - 8, 7, lid=3)
    for x in (22, 32):
        post(s, x, 74, g - 8, 4)
    s.rect(18, 72, 38, 76, lambda x, y: ("wood", 3))
    # The touring bicycle: wheels, mint frame, cream fenders, saddle and wicker basket.
    fw, rw, wy, r = (26, 86, g - 22, 19)
    wheel(s, fw, wy, r)
    wheel(s, rw, wy, r)
    for cx_ in (fw, rw):
        for k in range(12):
            a = math.radians(-170 + k * 12)
            s.put(int(cx_ + math.cos(a) * (r + 2)), int(wy + math.sin(a) * (r + 2)), ("cream", 4), 2)
    frame = ("copper", 4)
    bb = (56, wy + 2)
    seat, head = (74, 56), (36, 52)
    for a, b in ((rw, wy), bb), (bb, seat), (seat, (rw, wy)), (bb, head), (seat, head):
        s.line(a[0] if not isinstance(a, int) else a, a[1] if not isinstance(a, int) else wy, b[0], b[1], frame, 3.0)
    s.line(head[0], head[1], fw, wy, ("copper", 3), 3.0)
    s.line(head[0], head[1], head[0] - 2, head[1] - 10, ("copper", 3), 2.4)
    s.line(head[0] - 8, head[1] - 12, head[0] + 4, head[1] - 10, ("iron", 2), 2.0)
    s.line(seat[0], seat[1], seat[0] + 1, seat[1] - 6, ("iron", 3), 2.0)
    s.poly([(seat[0] - 6, seat[1] - 9), (seat[0] + 7, seat[1] - 8), (seat[0] + 4, seat[1] - 5), (seat[0] - 4, seat[1] - 5)],
           lambda x, y: ("wood", 2), detail=2)
    s.ellipse(bb[0], bb[1], 4, 4, lambda x, y: ("iron", 3), detail=2)
    s.line(bb[0], bb[1], bb[0] + 4, bb[1] + 7, ("iron", 2), 1.6)
    # Basket full of flowers on the handlebars.
    s.poly([(18, 38), (40, 38), (38, 52), (20, 52)],
           lambda x, y: ("sand", 4 if (x + (y // 3) * 2) % 5 < 3 else 3) if x < 34 else ("sand", 2), detail=2)
    s.line(18, 38, 40, 38, ("sand", 5), 1.6)
    for x, y, ramp in ((22, 34, "rose"), (28, 32, "gold"), (34, 34, "sky"), (25, 30, "cream")):
        s.ellipse(x, y, 3, 2.6, lambda px, py, r=ramp: (r, 4 if r != "cream" else 5), detail=3)
        s.put(x, y, ("gold", 3), detail=4)


# -- archery target ----------------------------------------------------------------------

@item("archery-target", seed=11)
def archery_target(s: Sprite) -> None:
    g = ground(s)
    # A wooden tripod easel behind the boss.
    strut(s, 48, 18, 70, g - 1, 4, "wood", (1, 2))
    strut(s, 40, 40, 22, g - 1, 4, "wood", (2, 4))
    strut(s, 56, 40, 74, g - 1, 4, "wood", (1, 3))
    # The straw boss: a thick bound rim and painted rings.
    tx, ty, rx, ry = 48, 44, 30, 30

    def boss(x: int, y: int):
        d = math.hypot((x + 0.5 - tx) / rx, (y + 0.5 - ty) / ry)
        if d > 0.88:
            return ("gold", 3 if (x + y // 2) % 4 < 2 else 2) if x > tx + 6 else ("gold", 4 if (x + y // 2) % 4 < 2 else 3)
        ring = int(d / 0.88 * 5)
        return (("gold", 4), ("scarlet", 3), ("sky", 3), ("iron", 1), ("cream", 5))[min(4, ring)]

    s.ellipse(tx + 2, ty + 2, rx, ry, lambda x, y: ("gold", 1))
    s.ellipse(tx, ty, rx, ry, boss, detail=2)
    for a in range(0, 360, 45):
        r = math.radians(a)
        s.line(tx + math.cos(r) * rx * 0.89, ty + math.sin(r) * ry * 0.89, tx + math.cos(r) * rx,
               ty + math.sin(r) * ry, ("gold", 1), 1.2, clip=True)
    # Three feathered arrows stuck in it.
    for (x0, y0), (x1, y1) in (((46, 42), (68, 28)), ((40, 50), (60, 44)), ((54, 54), (76, 50))):
        s.line(x0, y0, x1, y1, ("wood", 4), 1.6, detail=3)
        for k in (-1, 1):
            s.line(x1 - 4, y1 + 1, x1 + 1, y1 + k * 3.5, ("scarlet" if k < 0 else "cream", 3 if k < 0 else 5), 1.6,
                   detail=4)


# -- yoga deck ---------------------------------------------------------------------------

@item("yoga-deck", size="40", seed=13)
def yoga_deck(s: Sprite) -> None:
    from items.iso import Iso, textured

    A, B = 44, 30
    iso = Iso(s, front=A + B)
    # A low cedar platform.
    iso.block(-A, A, -B, B, 0, 8, "terracotta", (1, 3, 4), texture="planks")
    iso.slab(-A, A, -B, B, 8, textured("terracotta", 4, "planks", 13))
    # Two woven mats rolled out side by side.

    def mat(ramp: str):
        def shader(a: float, b: float, x: int, y: int):
            return (ramp, 4 if int(a // 4) % 2 == 0 else 3) if abs(b) < 8 else (ramp, 2)
        return shader

    iso.face((-36, -10, 9), (1, 0, 0), (0, 1, 0), [(0, -9), (62, -9), (62, 9), (0, 9)], mat("olive"), detail=2)
    iso.face((-36, 14, 9), (1, 0, 0), (0, 1, 0), [(0, -8), (56, -8), (56, 8), (0, 8)], mat("rose"), detail=2)
    # A rolled mat, a folded towel and a water bottle.
    x, y = iso.p(32, -16, 9)
    s.ellipsoid(x, y - 5, 10, 5, "sky", (2, 3, 4), grain=0, detail=2)
    s.ellipse(x + 8, y - 5, 3, 4.6, lambda px, py: ("sky", 1 if (px + py) % 3 else 4), detail=2)
    x, y = iso.p(30, 16, 9)
    s.box(x - 7, y - 6, x + 7, y, 3, "cream", (3, 4, 5), detail=2)
    x, y = iso.p(-30, -24, 9)
    s.rect(x - 3, y - 16, x + 3, y, lambda px, py: ("glass", 4 if px < x else 3), detail=3)
    s.rect(x - 2, y - 19, x + 2, y - 16, lambda px, py: ("spring", 3), detail=3)
    # A potted fern at the back corner.
    x, y = iso.p(-A + 6, B - 6, 8)
    s.poly([(x - 6, y - 10), (x + 6, y - 10), (x + 4, y), (x - 4, y)], lambda px, py: ("terracotta", 3 if px < x else 2))
    canopy(s, [(x - 5, y - 16, 6), (x + 5, y - 16, 6), (x, y - 22, 6)], "spring", (2, 3, 4, 5), seed=13, leaf=2.2,
           backing=0)


# -- bouldering rock ---------------------------------------------------------------------

@item("bouldering-rock", size="40", seed=15)
def bouldering_rock(s: Sprite) -> None:
    g = 114
    # A chunky faceted granite boulder.
    pts = [(14, g - 8), (10, 70), (22, 40), (44, 22), (70, 18), (92, 30), (108, 58), (106, g - 10)]

    def facet(x: int, y: int):
        planes = ((30, 50, 5), (56, 34, 5), (84, 44, 3), (40, 86, 3), (96, 80, 2), (70, 70, 4), (20, 80, 4))
        best = min(planes, key=lambda p: (x - p[0]) ** 2 + (y - p[1]) ** 2)
        tone = best[2]
        h = hash01(x // 3, y // 3, 15)
        if h < 0.08:
            tone -= 1
        elif h > 0.95:
            tone = min(5, tone + 1)
        return ("stone", max(1, tone))

    s.poly(pts, facet)
    for (x0, y0), (x1, y1) in (((44, 22), (40, 60)), ((70, 18), (72, 54)), ((40, 60), (72, 54)), ((72, 54), (106, 60)),
                               ((40, 60), (30, g - 10))):
        s.line(x0, y0, x1, y1, ("stone", 2), 1.0, clip=True)
    # Chalk handprints and smudges, and a few holds marked with tape.
    for x, y in ((36, 46), (58, 30), (80, 48), (50, 70)):
        s.ellipse(x, y, 3.4, 2.8, lambda px, py: ("cream", 5), detail=3)
        for k in range(3):
            s.put(x - 2 + k * 2, y - 4, ("cream", 5), detail=3)
    for x, y, ramp in ((66, 40, "scarlet"), (30, 64, "sky"), (90, 62, "gold")):
        s.rect(x - 2, y - 1, x + 3, y + 1, lambda px, py, r=ramp: (r, 3), detail=4)
    moss(s, [(18, g - 14, 3), (100, g - 12, 2)])
    # A crash pad at its foot.
    s.box(30, g - 12, 92, g - 1, 6, "navy", (1, 3, 4), side=6)
    s.rect(30, g - 8, 86, g - 6, lambda x, y: ("scarlet", 3), detail=2)
    s.rect(54, g - 18, 66, g - 16, lambda x, y: ("navy", 2), detail=2)


# -- fishing spot ------------------------------------------------------------------------

@item("fishing-spot", seed=17)
def fishing_spot(s: Sprite) -> None:
    g = ground(s)
    # A little pool of water to the right with a red-and-white bobber.

    def water(x: int, y: int):
        d = math.hypot((x + 0.5 - 70) / 24, (y + 0.5 - (g - 8)) / 7)
        return ("sky", 4 if int(d * 5) % 2 == 0 and d < 0.7 else 3 if x < 70 else 2)

    s.ellipse(70, g - 8, 25, 7, lambda x, y: ("stone", 3 if y < g - 8 else 2))
    s.ellipse(70, g - 9, 22, 5.5, water, detail=2)
    s.ellipse(78, g - 11, 3, 3, lambda x, y: ("scarlet", 3) if y < g - 11 else ("cream", 5), detail=4)
    # A forked stick propping a bamboo rod; the line arcs down to the bobber.
    strut(s, 30, g - 1, 34, 52, 3, "wood", (1, 3))
    s.line(34, 52, 30, 46, ("wood", 3), 2.0)
    s.line(34, 52, 38, 46, ("wood", 2), 2.0)
    s.line(8, g - 6, 86, 10, ("gold", 3), 2.6)
    s.line(8, g - 7, 86, 9, ("gold", 5), 0.9, clip=True)
    for t in (0.2, 0.45, 0.7):
        x, y = 8 + 78 * t, g - 6 + (10 - g + 6) * t
        s.line(x - 1, y - 1, x + 1, y + 2, ("gold", 1), 1.0, clip=True)
    s.ellipse(14, g - 10, 3, 3, lambda x, y: ("iron", 3), detail=3)
    rope(s, sag(86, 10, 78, g - 14, 4, 12), ("cream", 2), 0.8)
    # A wicker creel with a leather strap.
    s.box(6, 60, 30, g - 1, 4, "sand", (1, 3, 4), side=4, texture="wood")
    for y in range(62, g - 1, 4):
        s.line(6, y, 26, y, ("sand", 2), 1.0, clip=True)
    s.rect(14, 54, 22, 60, lambda x, y: ("wood", 1))
    s.line(8, 58, 18, 40, ("wood", 2), 1.6)
    s.line(18, 40, 28, 58, ("wood", 2), 1.6)
    s.rect(16, 66, 20, 70, lambda x, y: ("brass", 4), detail=3)
    tufts(s, [(44, g - 1), (94, g - 3)])


# -- trail pack --------------------------------------------------------------------------

@item("trail-pack", seed=19)
def trail_pack(s: Sprite) -> None:
    g = ground(s)
    # Trekking poles leaning crossed behind the pack.
    for x0, x1 in ((24, 70), (72, 30)):
        s.line(x0, g - 1, x1, 10, ("iron", 3), 2.0)
        s.rect(x1 - 2, 8, x1 + 2, 18, lambda x, y: ("wood", 1))
        s.ellipse(x0, g - 8, 3, 1.4, lambda x, y: ("iron", 2))
    # The canvas rucksack: body, front pocket, flap with leather straps and brass buckles.
    s.poly([(26, 36), (70, 36), (76, g - 2), (20, g - 2)], lambda x, y: ("olive", 4 if x < 36 else 3 if x < 60 else 2))
    s.ellipse(48, g - 2, 28, 3, lambda x, y: ("olive", 1))
    s.box(30, 62, 66, 82, 3, "olive", (1, 3, 4), side=5)
    s.rect(44, 62, 52, 70, lambda x, y: ("wood", 2), detail=3)
    s.rect(46, 68, 50, 72, lambda x, y: ("brass", 4), detail=4)
    s.poly([(24, 34), (72, 34), (70, 54), (26, 54)], lambda x, y: ("olive", 5 if x < 40 else 4 if x < 60 else 3))
    for x in (36, 60):
        s.rect(x - 2, 46, x + 3, 66, lambda px, py: ("wood", 2), detail=3)
        s.rect(x - 2.5, 58, x + 3.5, 62, lambda px, py: ("brass", 4), detail=4)
    # A rolled scarlet blanket strapped on top.
    s.ellipsoid(48, 28, 28, 8, "scarlet", (1, 2, 3, 4), grain=0)
    for x in range(26, 72, 7):
        s.line(x, 21, x, 35, ("navy", 2), 1.0, clip=True)
    s.ellipse(75, 28, 3, 7, lambda x, y: ("scarlet", 2 if (x + y) % 3 else 4))
    for x in (34, 62):
        s.rect(x - 1.5, 19, x + 2, 37, lambda px, py: ("wood", 1), detail=3)


# -- finish-line posts -------------------------------------------------------------------

@item("finish-line", size="40", seed=21)
def finish_line(s: Sprite) -> None:
    g = 114
    for x in (8, 104):
        grass_base(s, x + 4, 18)
        post(s, x, 30, g - 1, 8)
        # A checkered flag on each post top.
        s.line(x + 4, 30, x + 4, 6, ("wood", 3), 2.0)
        fx = x + 5 if x < 60 else x + 3 - 18
        s.rect(fx, 6, fx + 18, 18, lambda px, py, fx=fx: ("cream", 5) if ((px - fx) // 4 + (py - 6) // 4) % 2
               else ("iron", 1), detail=3)
    # The ribbon tape across the gap, rippling in the breeze with a loose tail.
    pts = []
    for k in range(48):
        t = k / 47
        x = 16 + t * 88
        y = 52 + 10 * 4 * t * (1 - t) + math.sin(t * 9) * 2.5
        pts.append((x, y))

    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        twist = math.cos((x0 - 16) / 88 * 9)
        s.line(x0, y0, x1, y1, ("scarlet", 4 if twist > 0.3 else 3 if twist > -0.3 else 2), 8.0)
        s.line(x0, y0 - 2, x1, y1 - 2, ("cream", 5), 1.2, clip=True)
        s.line(x0, y0 + 2, x1, y1 + 2, ("cream", 4), 1.2, clip=True)
    for (x, y) in ((16, 52), (104, 52)):
        s.rect(x - 2, y - 4, x + 3, y + 4, lambda px, py: ("brass", 3), detail=3)
    # Tails fluttering past the right post.
    for k, (dx, dy) in enumerate(((8, 6), (14, 2), (18, 8))):
        s.line(108 - k * 2, 54, 108 + dx - k * 2 - 10, 54 + dy + 8, ("scarlet", 3), 4.0)
