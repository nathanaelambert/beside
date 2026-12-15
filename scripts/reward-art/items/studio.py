"""Studio: tools of a craft, for the first thing you made or learned together.

The chalkboard is a dark-slate A-frame (never the pinned-paper bulletin board) and the
gramophone stands on a parlour side table (never on a crate)."""

from __future__ import annotations

import math

from items import item
from items.craft import beam, book_spines, erase_ellipse, glow, post, strut, tufts
from items.flora import canopy, ground
from toolkit import Sprite, hash01

CX = 48


def lamp(s: Sprite, x: float, base: float, reach: float = 14, ramp: str = "spring") -> None:
    """An articulated desk lamp: brass arm, shade toward the left and a warm pool of light."""
    s.ellipse(x, base - 1, 5, 1.8, lambda px, py: ("brass", 2), detail=2)
    s.line(x, base - 2, x + 4, base - 14, ("brass", 3), 1.6, detail=2)
    s.line(x + 4, base - 14, x - reach + 8, base - 20, ("brass", 3), 1.6, detail=2)
    hx, hy = x - reach + 6, base - 20
    s.poly([(hx + 2, hy - 3), (hx + 5, hy + 1), (hx - 4, hy + 7), (hx - 8, hy + 3)],
           lambda px, py: (ramp, 4 if py < hy + 1 else 2), detail=3)
    s.ellipse(hx - 2, hy + 5, 2.4, 1.6, lambda px, py: ("ember", 4), detail=4)


# -- painter's easel ---------------------------------------------------------------------

@item("easel", seed=3)
def easel(s: Sprite) -> None:
    g = ground(s)
    # Back leg, then two splayed front legs meeting at the top.
    strut(s, 48, 10, 66, g - 1, 3.4, "wood", (1, 2))
    strut(s, 46, 8, 22, g - 1, 4, "wood", (2, 4))
    strut(s, 50, 8, 74, g - 1, 4, "wood", (1, 3))
    # The canvas: a sunny landscape of sky, sun, hills and a tree.
    x0, y0, x1, y1 = 22, 16, 74, 56

    def painting(x: int, y: int):
        u, v = (x + 0.5 - x0) / (x1 - x0), (y + 0.5 - y0) / (y1 - y0)
        if math.hypot(u - 0.72, v - 0.26) < 0.11:
            return ("gold", 5 if u < 0.72 else 4)
        hill1 = 0.62 + 0.1 * math.sin(u * 5.5)
        hill2 = 0.78 + 0.06 * math.sin(u * 7 + 2)
        if v > hill2:
            return ("spring", 3 if (x + y) % 5 else 2)
        if v > hill1:
            return ("spring", 4 if u < 0.6 else 3)
        if abs(u - 0.3) < 0.035 and v > 0.4:
            return ("wood", 2)
        if math.hypot(u - 0.3, v - 0.38) < 0.1:
            return ("oak", 3 if u < 0.3 else 2)
        return ("sky", 5 if v < 0.25 else 4 if v < 0.45 else 5)

    s.box(x0 - 2, y0 - 2, x1 + 2, y1 + 2, 0, "cream", (2, 3, 3), side=2)
    s.rect(x0, y0, x1, y1, painting, detail=2)
    # A clamp on top and the ledge below.
    s.rect(44, 10, 52, 15, lambda x, y: ("wood", 3))
    beam(s, 16, 80, y1 + 2, 4, lid=2)
    # A palette with paint dabs resting against the leg.
    s.ellipse(70, 74, 13, 7, lambda x, y: ("sand", 4 if x < 68 else 3))
    erase_ellipse(s, 64, 77, 2.2, 1.6)
    for x, y, ramp in ((66, 71, "scarlet"), (71, 70, "gold"), (76, 72, "sky"), (77, 76, "spring"), (71, 77, "cream")):
        s.ellipse(x, y, 2, 1.6, lambda px, py, r=ramp: (r, 4 if r != "cream" else 5), detail=4)
    s.line(56, 80, 70, 64, ("wood", 4), 1.4, detail=3)
    s.rect(68, 62, 72, 66, lambda x, y: ("scarlet", 3), detail=3)


# -- drafting table ----------------------------------------------------------------------

@item("drafting-table", seed=5)
def drafting_table(s: Sprite) -> None:
    g = ground(s)
    # Trestle legs and a foot rail.
    for x0, x1 in ((20, 12), (24, 32), (72, 64), (76, 84)):
        strut(s, x0, 50, x1, g - 1, 4, "wood", (1, 3))
    beam(s, 14, 82, 74, 3, lid=1)
    # The tilted board: its lit drawing face slopes toward the viewer.
    board = [(10, 30), (86, 30), (92, 52), (4, 52)]
    s.poly(board, lambda x, y: ("wood", 4 if y < 34 else 3))
    s.poly([(4, 52), (92, 52), (92, 56), (4, 56)], lambda x, y: ("wood", 1))
    # An unrolled blueprint with white plan lines, curling at one end.

    def blueprint(x: int, y: int):
        u, v = (x + 0.5 - 14) / 60, (y + 0.5 - 32) / 18
        if abs(u - 0.5) < 0.3 and abs(v - 0.5) < 0.3 and (abs(abs(u - 0.5) - 0.3) < 0.03 or abs(abs(v - 0.5) - 0.3) < 0.06):
            return ("sky", 5)
        if abs(u - 0.5) < 0.02 and abs(v - 0.5) < 0.3 or abs(v - 0.62) < 0.05 and abs(u - 0.5) < 0.3:
            return ("sky", 5)
        if (x + y) % 7 == 0 and u < 0.15:
            return ("sky", 4)
        return ("navy", 3 if x < 50 else 2)

    s.poly([(14, 32), (70, 32), (74, 50), (10, 50)], blueprint, detail=2)
    s.ellipse(74, 40, 4, 9, lambda x, y: ("navy", 4 if x < 74 else 1), detail=2)
    # T-square along the lower edge and a pencil.
    s.rect(6, 49, 70, 52, lambda x, y: ("sand", 5 if y == 49 else 4), detail=3)
    s.rect(4, 44, 8, 56, lambda x, y: ("sand", 3), detail=3)
    s.line(50, 38, 62, 35, ("gold", 4), 1.4, detail=3)
    # A clamp lamp on the right corner.
    lamp(s, 84, 32, 18)


# -- little free library -----------------------------------------------------------------

@item("little-free-library", seed=7)
def little_free_library(s: Sprite) -> None:
    g = ground(s)
    s.ellipsoid(CX, g - 3, 18, 3, "stem", (1, 2, 3), grain=0.3)
    post(s, CX - 4, 56, g - 1, 9)
    s.box(CX - 10, 54, CX + 12, 58, 2, "wood", (1, 3, 4))
    # A little painted house of books: teal walls, glass door, scarlet roof.
    s.box(CX - 22, 22, CX + 22, 54, 0, "copper", (1, 3, 4), side=6)
    s.rect(CX - 18, 26, CX + 12, 51, lambda x, y: ("wood", 1))
    for y0, y1 in ((27, 38), (40, 50)):
        book_spines(s, CX - 17, CX + 11, y0, y1, seed=y0)
    s.rect(CX - 18, 38, CX + 12, 40, lambda x, y: ("wood", 3))
    # Glass with a sunny glint and a door frame.
    for y in range(26, 51):
        for x in range(CX - 18, CX + 12):
            if 0 <= (x - CX + 18) - (y - 26) * 0.8 < 3:
                s.put(x, y, ("glass", 5), 2)
    for x0, x1, y0, y1 in ((CX - 19, CX + 13, 25, 27), (CX - 19, CX + 13, 50, 52),
                           (CX - 19, CX - 17, 25, 52), (CX + 11, CX + 13, 25, 52)):
        s.rect(x0, y0, x1, y1, lambda x, y: ("cream", 5), detail=2)
    s.ellipse(CX + 8, 39, 1.6, 1.6, lambda x, y: ("brass", 4), detail=4)
    # Roof with a little gable and a heart cut-out.
    s.poly([(CX - 27, 24), (CX, 4), (CX + 27, 24), (CX + 23, 26), (CX, 9), (CX - 23, 26)],
           lambda x, y: ("scarlet", 4 if x < CX else 2))
    s.poly([(CX - 23, 26), (CX, 9), (CX + 23, 26)], lambda x, y: ("cream", 4 if x < CX else 3))
    s.ellipse(CX - 1.5, 17, 2, 2, lambda x, y: ("scarlet", 3), detail=4)
    s.ellipse(CX + 1.5, 17, 2, 2, lambda x, y: ("scarlet", 3), detail=4)
    s.poly([(CX - 3.5, 18), (CX + 3.5, 18), (CX, 22)], lambda x, y: ("scarlet", 3), detail=4)
    # Flowers at the foot of the post.
    for x, ramp in ((CX - 12, "gold"), (CX + 12, "rose"), (CX + 16, "sky")):
        s.line(x, g - 2, x, g - 8, ("stem", 2), 1.2)
        s.ellipse(x, g - 9, 2.4, 2.2, lambda px, py, r=ramp: (r, 4), detail=3)


# -- brass telescope ---------------------------------------------------------------------

@item("brass-telescope", seed=9)
def brass_telescope(s: Sprite) -> None:
    g = ground(s)
    # A wooden tripod with a spreader.
    for x1, tones in ((22, (2, 4)), (74, (1, 3)), (52, (1, 2))):
        strut(s, 48, 50, x1, g - 1, 4, "wood", tones)
    s.line(30, 74, 66, 74, ("wood", 2), 1.6)
    s.ellipse(48, 50, 6, 4, lambda x, y: ("wood", 3))
    # The brass tube aimed skyward, with rings, a dew cap, eyepiece and finder.
    x0, y0, x1, y1 = 64, 52, 16, 14
    s.line(x0, y0, x1, y1, ("brass", 2), 10)
    s.line(x0 - 1.5, y0 - 2.5, x1 - 1.5, y1 - 2.5, ("brass", 4), 3.4, clip=True)
    s.line(x0 - 2.5, y0 - 3.5, x1 - 2.5, y1 - 3.5, ("brass", 5), 1.2, clip=True)
    for t in (0.22, 0.55, 0.86):
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        s.line(x - 3, y + 4, x + 4, y - 4, ("brass", 1), 2.0, clip=True)
    s.ellipse(x1 - 1, y1 - 1, 6, 6, lambda x, y: ("brass", 3 if x < x1 - 2 else 1))
    s.ellipse(x1 - 1.5, y1 - 1.5, 3.6, 3.6, lambda x, y: ("navy", 1), detail=3)
    s.put(int(x1 - 3), int(y1 - 3), ("sky", 5), detail=4)
    s.line(x0, y0, x0 + 8, y0 + 4, ("iron", 2), 3.6)
    s.line(36, 26, 24, 17, ("brass", 3), 3.0)
    s.ellipse(52, 44, 4, 4, lambda x, y: ("brass", 2))
    # A twinkle where it looks.
    for dx, dy in ((0, -3), (0, 3), (-3, 0), (3, 0), (0, 0)):
        s.put(8 + dx, 6 + dy, ("gold", 5), detail=4)


# -- pottery wheel -----------------------------------------------------------------------

@item("pottery-wheel", seed=11)
def pottery_wheel(s: Sprite) -> None:
    g = ground(s)
    # Bench frame: a seat plank to the left, the wheel table to the right.
    for x in (8, 34, 58, 86):
        post(s, x, 48 if x > 40 else 58, g - 1, 5, tones=(1, 2, 3))
    beam(s, 4, 40, 58, 5, lid=4)
    beam(s, 6, 90, g - 12, 4, lid=2)
    # The heavy kick wheel below, seen edge-on.
    s.ellipse(72, g - 10, 20, 5, lambda x, y: ("wood", 1))
    s.ellipse(72, g - 12, 20, 5, lambda x, y: ("wood", 3 if x < 66 else 2))
    s.cylinder(70, 74, 52, g - 12, "iron", (1, 2, 3))
    # A splash tray and the wheel head.
    s.box(52, 52, 92, 58, 4, "wood", (1, 3, 4))
    s.ellipse(72, 47, 15, 4, lambda x, y: ("limestone", 3 if x < 68 else 2))
    # A half-thrown vase in wet clay, with throwing rings.
    vase = [(62, 46), (82, 46), (80, 38), (76, 32), (77, 26), (80, 22), (64, 22), (67, 26), (68, 32), (64, 38)]
    s.poly(vase, lambda x, y: ("terracotta", 4 if x < 68 else 3 if x < 75 else 2))
    for y in (29, 35, 41):
        s.line(64, y, 80, y, ("terracotta", 2), 1.0, clip=True)
    s.ellipse(72, 22, 8, 2, lambda x, y: ("terracotta", 1))
    s.ellipse(72, 22, 5.5, 1.2, lambda x, y: ("terracotta", 0))
    # A water bowl and a sponge on the seat.
    s.ellipse(20, 52, 9, 4, lambda x, y: ("cream", 4 if x < 18 else 3))
    s.ellipse(20, 51, 7, 2, lambda x, y: ("sky", 4), detail=2)
    s.box(30, 51, 37, 55, 2, "gold", (2, 4, 5), detail=3)


# -- cello & stand -----------------------------------------------------------------------

@item("cello-stand", seed=13)
def cello_stand(s: Sprite) -> None:
    g = ground(s)
    # A brass music stand: tripod foot, rod and a desk of sheet music.
    sx = 72
    for x1 in (62, 82, 72):
        s.line(sx, g - 12, x1, g - 1, ("brass", 2), 1.6)
    s.cylinder(sx - 1, sx + 1.5, 42, g - 12, "brass", (2, 3, 4))
    s.poly([(58, 26), (88, 26), (90, 44), (56, 44)], lambda x, y: ("brass", 3 if x < 70 else 2))
    s.poly([(60, 24), (86, 24), (87, 40), (59, 40)], lambda x, y: ("cream", 5 if x < 73 else 4), detail=2)
    for k in range(4):
        y = 28 + k * 3
        s.line(61, y, 85, y, ("wood", 2), 1.0, detail=2, clip=True)
        for j in range(4):
            s.put(64 + j * 6 + (k % 2) * 2, y - 1 + (j % 2), ("wood", 0), detail=3)
    s.rect(55, 43, 91, 45, lambda x, y: ("brass", 4))
    # The cello: a varnished figure-of-eight body, f-holes, strings, neck and scroll.
    cx = 36

    def body(x: float, y: float) -> bool:
        upper = ((x - cx) / 14) ** 2 + ((y - 46) / 12) ** 2 <= 1
        lower = ((x - cx) / 18) ** 2 + ((y - 70) / 15) ** 2 <= 1
        waist = abs(x - cx) < 11 and 50 < y < 62
        return upper or lower or waist

    def varnish(x: int, y: int):
        nx = (x + 0.5 - cx) / 18
        d = -nx * 0.9 + (0.3 if y < 60 else 0.0)
        return ("maple", 5 if d > 0.6 else 4 if d > 0.15 else 3 if d > -0.4 else 2)

    s.fill(body, (cx - 18, 34, cx + 18, 85), varnish)
    for side in (-1, 1):
        x = cx + side * 6
        s.line(x, 58, x, 70, ("maple", 0), 1.2, detail=3, clip=True)
        s.put(int(x - side), 57, ("maple", 0), detail=3)
        s.put(int(x + side), 71, ("maple", 0), detail=3)
    s.rect(cx - 5, 74, cx + 5, 77, lambda x, y: ("wood", 0), detail=3)
    s.rect(cx - 3, 64, cx + 3, 66, lambda x, y: ("cream", 4), detail=3)
    s.rect(cx - 3, 8, cx + 3, 46, lambda x, y: ("wood", 0))
    for k in (-1, 1):
        s.line(cx + k, 10, cx + k, 75, ("sand", 3), 0.6, detail=2)
    s.ellipse(cx, 6, 4, 4.5, lambda x, y: ("maple", 4 if x < cx else 2))
    s.ellipse(cx + 0.5, 6, 1.6, 1.8, lambda x, y: ("maple", 1))
    for y in (9, 13):
        s.line(cx - 6, y, cx + 6, y, ("wood", 1), 1.4)
    s.line(cx, 85, cx, g - 1, ("iron", 3), 1.6)


# -- gramophone stand --------------------------------------------------------------------

@item("gramophone-stand", seed=15)
def gramophone_stand(s: Sprite) -> None:
    g = ground(s)
    # A parlour side table on turned legs, with a lower shelf of record sleeves.
    for x in (14, 74):
        s.cylinder(x, x + 6, 58, g - 1, "wood", (1, 2, 3, 4))
        for y in (66, 78):
            s.ellipse(x + 3, y, 4, 2, lambda px, py: ("wood", 3 if px < x + 3 else 1))
    s.box(8, 54, 88, 60, 6, "wood", (1, 3, 4), texture="wood")
    beam(s, 12, 84, 76, 3, lid=2)
    for k, ramp in enumerate(("scarlet", "navy", "gold", "spring", "cream")):
        x = 20 + k * 10
        s.poly([(x, 76), (x + 10, 76), (x + 12, 64), (x + 2, 64)], lambda px, py, r=ramp: (r, 4 if px < x + 6 else 3),
               detail=2)
    # The gramophone: a box base, a spinning record and a brass morning-glory horn.
    s.box(22, 40, 58, 50, 4, "wood", (1, 3, 4))
    s.ellipse(40, 36, 16, 4, lambda x, y: ("iron", 0 if (x + y) % 5 else 1))
    s.ellipse(40, 36, 3, 1, lambda x, y: ("scarlet", 3), detail=3)
    s.line(56, 36, 50, 34, ("brass", 3), 1.6)
    s.rect(54, 30, 58, 38, lambda x, y: ("brass", 3))

    def horn(x: int, y: int):
        u = (x + 0.5 - 56) / 34
        rib = int(math.atan2(y + 0.5 - 14, x + 0.5 - 76) * 4) % 2
        tone = 5 if u > 0.75 and y < 14 else 4 if u > 0.5 else 3 if rib else 2
        return ("brass", tone)

    s.poly([(54, 30), (60, 26), (72, 8), (88, 0), (94, 6), (92, 20), (84, 30), (62, 34)], horn)
    s.ellipse(86, 12, 6, 10, lambda x, y: ("brass", 1), detail=2)
    s.ellipse(87, 12, 3, 6, lambda x, y: ("brass", 0), detail=2)


# -- cinema screen -----------------------------------------------------------------------

@item("cinema-screen", size="40", seed=17)
def cinema_screen(s: Sprite) -> None:
    g = 114
    for x in (6, 106):
        post(s, x, 10, g - 1, 8)
    beam(s, 2, 118, 12, 5, lid=2)
    # A stretched cloth screen showing a warm projected scene.
    x0, y0, x1, y1 = 14, 18, 106, 74

    def screen(x: int, y: int):
        u, v = (x + 0.5 - x0) / (x1 - x0), (y + 0.5 - y0) / (y1 - y0)
        if u < 0.04 or u > 0.96 or v < 0.06 or v > 0.94:
            return ("cream", 3)
        d = math.hypot((u - 0.55) * 1.2, v - 0.5)
        if math.hypot(u - 0.66, v - 0.38) < 0.09:
            return ("gold", 5)
        if v > 0.7 + 0.06 * math.sin(u * 9):
            return ("sand", 2 if d > 0.5 else 3)
        if v > 0.56 + 0.08 * math.sin(u * 5 + 1):
            return ("sand", 3 if d > 0.5 else 4)
        return ("cream", 5 if d < 0.3 else 4 if d < 0.55 else 3)

    s.rect(x0, y0, x1, y1, screen, detail=2)
    for x in range(x0, x1, 8):
        s.put(x + 2, y1, ("cream", 2), 1)
    # Ropes tying the corners to the posts.
    for (ax, ay), (bx, by) in (((14, 18), (6, 14)), ((106, 18), (114, 14)), ((14, 74), (6, 80)), ((106, 74), (114, 80))):
        s.line(ax, ay, bx, by, ("wood", 2), 1.0)
    # A little film projector on a stool, its lens glowing.
    for x0_, x1_ in ((50, 44), (62, 68)):
        strut(s, x0_, 96, x1_, g - 1, 3, "wood", (1, 3))
    s.box(42, 94, 70, 98, 4, "wood", (1, 3, 4))
    s.box(46, 80, 66, 90, 3, "iron", (1, 2, 3), side=4)
    for rx, ry in ((50, 74), (62, 72)):
        s.ellipse(rx, ry, 6, 6, lambda x, y: ("iron", 2 if x > rx else 3))
        s.ellipse(rx, ry, 2, 2, lambda x, y: ("brass", 4), detail=3)
    s.rect(38, 82, 46, 88, lambda x, y: ("iron", 3))
    s.ellipse(37, 85, 3, 3.4, glow(36.5, 84.5, 3, 3.4), detail=4)
    s.skip_outline(33, 81, 40, 89)


# -- typewriter desk ---------------------------------------------------------------------

@item("typewriter-desk", seed=19)
def typewriter_desk(s: Sprite) -> None:
    g = ground(s)
    for x in (10, 80):
        post(s, x, 56, g - 1, 6, tones=(1, 2, 3))
    s.box(6, 50, 90, 60, 7, "wood", (1, 3, 4), texture="wood")
    s.rect(30, 52, 66, 58, lambda x, y: ("wood", 2))
    s.ellipse(48, 55, 2, 1.4, lambda x, y: ("brass", 4), detail=3)
    # A stack of paper and an inkwell.
    for k in range(3):
        s.box(66, 40 - k * 2, 86, 43 - k * 2, 1, "cream", (3, 4, 5), detail=2)
    s.rect(18, 38, 24, 44, lambda x, y: ("navy", 2), detail=3)
    s.line(22, 38, 26, 28, ("cream", 5), 1.2, detail=3)
    # The typewriter: dark body, round keys, a carriage and a curling page.
    s.poly([(28, 44), (64, 44), (62, 34), (30, 34)], lambda x, y: ("iron", 2 if x > 58 else 1))
    s.box(30, 30, 62, 34, 3, "iron", (1, 2, 3))
    for row in range(2):
        for k in range(6):
            x = 33 + k * 5 + row * 2
            s.ellipse(x, 37 + row * 4, 1.6, 1.4, lambda px, py: ("cream", 5), detail=4)
    s.rect(26, 22, 66, 27, lambda x, y: ("iron", 3 if y < 24 else 1))
    s.ellipse(26, 24.5, 2.5, 2.5, lambda x, y: ("iron", 3))
    s.ellipse(66, 24.5, 2.5, 2.5, lambda x, y: ("iron", 2))
    s.poly([(34, 24), (58, 24), (60, 10), (56, 6), (36, 8)], lambda x, y: ("cream", 5 if x < 50 else 4), detail=2)
    for k in range(3):
        s.line(39, 12 + k * 3, 54, 11 + k * 3, ("wood", 2), 1.0, detail=2, clip=True)
    # A warm desk lamp.
    lamp(s, 84, 36, 10, "spring")


# -- chalkboard --------------------------------------------------------------------------

@item("chalkboard", seed=21)
def chalkboard(s: Sprite) -> None:
    g = ground(s)
    # A-frame legs, splayed, seen past the board's edges.
    strut(s, 22, 8, 10, g - 1, 4, "wood", (2, 4))
    strut(s, 74, 8, 86, g - 1, 4, "wood", (1, 3))
    strut(s, 48, 6, 48, 12, 4, "wood", (2, 3))
    # The dark slate board in a timber frame, slightly tapered like an A-frame.
    s.poly([(20, 10), (76, 10), (82, 78), (14, 78)], lambda x, y: ("wood", 3 if x < 48 else 2))
    s.poly([(24, 14), (72, 14), (77, 74), (19, 74)],
           lambda x, y: ("slate", 1 if hash01(x // 4, y // 3, 21) > 0.2 else 2), detail=2)
    # Chalk: a heading, a little sun-and-house sketch, a heart and a tally.
    chalk = ("cream", 5)
    s.line(28, 20, 52, 20, chalk, 1.4, detail=3)
    s.line(28, 25, 44, 25, ("cream", 4), 1.2, detail=3)
    s.line(32, 46, 32, 36, chalk, 1.2, detail=3)
    s.line(32, 36, 40, 30, chalk, 1.2, detail=3)
    s.line(40, 30, 48, 36, chalk, 1.2, detail=3)
    s.line(48, 36, 48, 46, chalk, 1.2, detail=3)
    s.line(32, 46, 48, 46, chalk, 1.2, detail=3)
    s.rect(38, 40, 42, 46, lambda x, y: ("cream", 4), detail=3)
    s.ellipse(62, 30, 4, 4, lambda x, y: ("cream", 5) if math.hypot(x + 0.5 - 62, y + 0.5 - 30) > 2.6 else None,
              detail=3)
    for a in range(0, 360, 60):
        r = math.radians(a)
        s.line(62 + math.cos(r) * 6, 30 + math.sin(r) * 6, 62 + math.cos(r) * 8, 30 + math.sin(r) * 8,
               ("cream", 4), 1.0, detail=3)
    s.ellipse(56, 56, 3, 3, lambda x, y: ("rose", 4), detail=3)
    s.ellipse(61, 56, 3, 3, lambda x, y: ("rose", 4), detail=3)
    s.poly([(53, 57), (64, 57), (58.5, 64)], lambda x, y: ("rose", 4), detail=3)
    for k in range(4):
        s.line(26 + k * 3, 56, 26 + k * 3, 64, chalk, 1.0, detail=3)
    s.line(24, 62, 38, 57, chalk, 1.0, detail=3)
    # Chalk tray with two sticks.
    s.box(14, 78, 82, 82, 3, "wood", (1, 3, 4))
    s.rect(30, 74, 38, 76, lambda x, y: ("cream", 5), detail=4)
    s.rect(56, 74, 62, 76, lambda x, y: ("sky", 4), detail=4)


# -- globe stand -------------------------------------------------------------------------

@item("globe-stand", seed=23)
def globe_stand(s: Sprite) -> None:
    g = ground(s)
    # A turned floor stand on three legs.
    for x1, tones in ((26, (2, 4)), (70, (1, 3)), (50, (1, 2))):
        strut(s, 48, 70, x1, g - 1, 3.6, "wood", tones)
    s.cylinder(44, 52, 56, 74, "wood", (1, 2, 3, 4))
    s.ellipse(48, 74, 7, 3, lambda x, y: ("wood", 2))
    s.ellipse(48, 56, 8, 3, lambda x, y: ("wood", 3))
    # The globe: teal seas and parchment continents.
    gx, gy, r = 48, 32, 22

    def globe(x: int, y: int):
        nx, ny = (x + 0.5 - gx) / r, (y + 0.5 - gy) / r
        nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
        light = -nx * 0.55 - ny * 0.6 + nz * 0.55
        lon = math.atan2(nx, nz) + 0.4
        lat = math.asin(max(-1.0, min(1.0, ny)))
        land = (math.sin(lon * 4.4 + 1) * 0.8 + math.cos(lat * 5 + lon * 2) * 0.8 + math.sin(lat * 9 - lon * 3) * 0.5) > 0.75
        if land:
            return ("sand", 5 if light > 0.55 else 4 if light > 0.1 else 3 if light > -0.3 else 2)
        return ("copper", 4 if light > 0.55 else 3 if light > 0.1 else 2 if light > -0.3 else 1)

    s.ellipse(gx, gy, r, r, globe)
    # The brass meridian ring and its pivot.
    for k in range(48):
        a = math.radians(-100 + k * 4.2)
        x, y = gx + math.cos(a) * (r + 3), gy + math.sin(a) * (r + 3)
        s.ellipse(x, y, 1.6, 1.6, lambda px, py: ("brass", 4 if py < gy else 2))
    s.ellipse(gx, gy - r - 3, 2.4, 2.4, lambda x, y: ("brass", 4))
    s.rect(gx - 3, gy + r, gx + 3, 56, lambda x, y: ("brass", 3 if x < gx else 2))
