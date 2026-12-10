"""Statues: carved landmarks on stone plinths."""

from __future__ import annotations

import math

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


# -- flagship statues (48 x 48) --------------------------------------------------------

def trail_stone(s: Sprite, cx: float, cy: float, rx: float, ry: float, ramp: str, tilt: float = 0.0,
                seed: int = 1) -> None:
    """A weathered, flat-bedded trail stone: an irregular slab with a sunlit top face,
    chipped facets along its flank and a shaded underside."""
    n = 11
    pts = []
    for k in range(n):
        a = k * 2 * math.pi / n + hash01(k, 0, seed) * 0.25
        r = 1 + (hash01(k, 1, seed) - 0.5) * 0.28
        # Flatter on top and bottom, like a bedded river stone.
        x = cx + math.cos(a) * rx * r
        y = cy + math.sin(a) * ry * r * (0.85 if math.sin(a) < 0 else 1.0) + math.cos(a) * rx * tilt
        pts.append((x, y))

    def shader(x: int, y: int):
        dx = (x + 0.5 - cx) / rx
        dy = (y + 0.5 - cy - dx * rx * tilt) / ry
        # Facets: the angle around the centre picks a flat plane, not a smooth curve.
        facet = int((math.atan2(dy, dx) + math.pi) / (2 * math.pi) * 9)
        fa = (facet + 0.5) / 9 * 2 * math.pi - math.pi
        fx, fy = math.cos(fa), math.sin(fa)
        rr = min(1.0, math.hypot(dx, dy))
        top = dy < -0.2 and rr < 0.85
        d = (fx * -0.6 + fy * -0.75) * rr + (0.55 if top else 0.15) - (0.35 if dy > 0.45 else 0)
        h = hash01(x // 3, y // 2, seed)
        d += -0.2 if h < 0.08 else 0.15 if h > 0.93 else 0
        tone = 5 if d > 0.7 else 4 if d > 0.35 else 3 if d > 0.0 else 2 if d > -0.4 else 1
        return (ramp, tone)

    s.poly(pts, shader)
    # A crisp lip where the top face meets the flank.
    for k in range(int(rx * 1.4)):
        t = k / (rx * 1.4)
        x = cx - rx * 0.75 + t * rx * 1.5
        y = cy - ry * 0.05 + (x - cx) * tilt + math.sin(t * math.pi) * ry * 0.25
        s.mark(int(x), int(y), (ramp, 2 if x > cx else 3), 1)


@item("great-cairn", size="48", seed=7)
def great_cairn(s: Sprite) -> None:
    from items.flora import ground, tuft

    g = ground(s)
    cx = 72
    s.ellipsoid(cx, g - 4, 46, 4, "stem", (1, 2, 3), grain=0.35)
    # Balanced stones, broad to small, each settled a little off-centre.
    stack = [
        (cx - 2, g - 15, 40, 14, "stone", 0.04),
        (cx + 5, g - 35, 31, 11, "slate", -0.06),
        (cx - 4, g - 52, 26, 10, "limestone", 0.08),
        (cx + 3, g - 67, 19, 9, "stone", -0.05),
        (cx - 2, g - 80, 15, 8, "slate", 0.07),
        (cx + 2, g - 91, 9, 6, "limestone", -0.04),
    ]
    for k, (x, y, rx, ry, ramp, tilt) in enumerate(stack):
        trail_stone(s, x, y, rx, ry, ramp, tilt, seed=k + 3)
    # Prayer and trail ribbons: a string of little flags from the crown to a stake.
    stake = (cx + 50, g - 8)
    s.rect(stake[0] - 1.5, stake[1] - 22, stake[0] + 2, stake[1] + 6, lambda x, y: ("wood", 3 if x < stake[0] else 1))
    start = (cx + 4, g - 90)
    colors = (("scarlet", 3), ("gold", 4), ("sky", 3), ("spring", 4), ("cream", 4), ("scarlet", 4), ("sky", 4))
    pts = []
    for k in range(25):
        t = k / 24
        pts.append((start[0] + (stake[0] - start[0]) * t,
                    start[1] + (stake[1] - 22 - start[1]) * t + math.sin(t * math.pi) * 12))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        s.line(x0, y0, x1, y1, ("wood", 1), 1.0)
    for k, (ramp, tone) in enumerate(colors):
        x, y = pts[3 + k * 3]
        s.poly([(x - 3.5, y), (x + 3.5, y + 0.5), (x + 3, y + 9), (x - 3.5, y + 8)],
               lambda px, py, r=ramp, t=tone: (r, t + (1 if px < x else 0)), detail=3)
    # A ribbon knotted around the middle stone, its tails lifting in the breeze.
    for k, (ramp, tone) in enumerate((("scarlet", 3), ("gold", 4))):
        y0 = g - 53 + k * 4
        s.line(cx - 24, y0, cx + 18, y0 + 2, (ramp, tone), 2.0, detail=3, clip=True)
        tail = [(cx - 28 - j * 4, y0 - 2 + math.sin(j * 1.2 + k) * 3 + j * 1.2) for j in range(5)]
        prev = (cx - 26, y0)
        for pt in tail:
            s.line(prev[0], prev[1], pt[0], pt[1], (ramp, tone), 2.2, detail=3)
            prev = pt
    moss(s, [(cx - 30, g - 8, 4), (cx + 26, g - 6, 3), (cx - 8, g - 26, 2), (cx + 18, g - 44, 2)])
    for x, ramp in ((cx - 44, "slate"), (cx + 38, "limestone"), (cx - 36, "stone")):
        s.ellipsoid(x, g - 3.5, 5, 3.5, ramp, (2, 3, 4), grain=0)
    tuft(s, cx + 34, g - 3, 4, 8, 6, seed=3)
    tuft(s, cx - 40, g - 2, 4, 7, 5, seed=6)


@item("zen-sand-garden", size="48", seed=9)
def zen_sand_garden(s: Sprite) -> None:
    from items.flora import ground
    from items.iso import Iso, textured

    A = 32
    iso = Iso(s, front=2 * A + 2)
    H, FRAME = 10, 5
    # Cedar frame: a low box with a sunken sand bed.
    iso.block(-A, A, -A, A, 0, H, "wood", (1, 3, 4), texture="planks")
    stones = ((-8, -6, 12.0), (14, 12, 8.0))

    def sand(u: float, v: float, x: int, y: int):
        # Concentric ripples around each stone; straight raked rows elsewhere.
        best = None
        for su, sv, r in stones:
            d = math.hypot(u - su, v - sv) - r
            if d < 16 and (best is None or d < best):
                best = d
        phase = best if best is not None else (u + v) * 0.7
        groove = (phase % 4) < 1.2
        lit = (phase % 4) < 2.4 and not groove
        return ("sand", 2 if groove else 5 if lit else 4)

    iso.slab(-A + FRAME, A - FRAME, -A + FRAME, A - FRAME, H - 1, sand, detail=2)
    # The inner frame edges cast a thin shadow on the sand.
    iso.wall_v(-A + FRAME, -A + FRAME, A - FRAME, H - 1, H, lambda a, b, x, y: ("sand", 1))
    iso.wall_u(-A + FRAME, -A + FRAME, A - FRAME, H - 1, H, lambda a, b, x, y: ("sand", 1))
    # Corner posts with brass caps.
    for u, v in ((A - 3, A - 3), (-A + 3, A - 3), (A - 3, -A + 3)):
        iso.block(u - 3, u + 3, v - 3, v + 3, 0, H + 4, "wood", (1, 3, 4))
    # Two mossy contemplative stones.
    for (su, sv, r), (rx, ry) in zip(stones, ((15, 13), (10, 9))):
        x, y = iso.p(su, sv, H)
        s.ellipsoid(x, y - ry * 0.55, rx, ry, "stone", (1, 2, 3, 4, 5), grain=0.2)
        s.line(x - rx * 0.2, y - ry * 1.2, x + rx * 0.3, y - ry * 0.2, ("stone", 2), 1.0, clip=True)
        moss(s, [(int(x - rx * 0.3), int(y - ry * 1.15), 3), (int(x + rx * 0.2), int(y - ry * 1.3), 2)])
    # A small raked-sand rake resting on the frame.
    p0, p1 = iso.p(A - 2, -10, H + 1), iso.p(A - 2, 14, H + 1)
    s.line(p0[0], p0[1], p1[0], p1[1], ("wood", 4), 1.6)
