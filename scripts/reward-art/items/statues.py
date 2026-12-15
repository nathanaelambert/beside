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


# -- Wave 2 landmarks (48 x 48) ----------------------------------------------------------

def base_steps(s: Sprite, cx: float, w: float, g: int, ramp: str = "stone", h1: float = 8, h2: float = 7,
               inset: float = 8) -> int:
    """A broad two-step stone base. Returns the y of its upper lid."""
    s.box(cx - w / 2, g - h1, cx + w / 2, g, 4, ramp, (1, 2, 3), side=6, texture="stone")
    top = g - h1 - 4
    s.box(cx - w / 2 + inset, top - h2, cx + w / 2 - inset, top, 4, ramp, (1, 3, 4), side=6, texture="stone")
    return top - h2 - 4


def ring_path(s: Sprite, cx: float, cy: float, rx: float, ry: float, rot: float, width: float, ramp: str,
              tones=(2, 3, 4), front_only: bool = False, detail: int = 1) -> None:
    """A thin metal ring: an ellipse rotated by ``rot`` radians, lit along its upper-left arc."""
    n = int((rx + ry) * 2.2)
    for k in range(n):
        a = k / n * 2 * math.pi
        x0, y0 = math.cos(a) * rx, math.sin(a) * ry
        x = cx + x0 * math.cos(rot) - y0 * math.sin(rot)
        y = cy + x0 * math.sin(rot) + y0 * math.cos(rot)
        if front_only and math.sin(a) < 0:
            continue
        lit = (x - cx) * -0.6 + (y - cy) * -0.75
        tone = tones[2] if lit > rx * 0.3 else tones[1] if lit > -rx * 0.3 else tones[0]
        s.ellipse(x, y, width / 2, width / 2, lambda px, py, t=tone: (ramp, t), detail)


@item("sundial", size="48", seed=3)
def sundial(s: Sprite) -> None:
    from items.flora import ground

    g = ground(s)
    cx = 72
    lid = base_steps(s, cx, 92, g)
    # A turned baluster pedestal with a carved collar.
    s.box(cx - 18, lid - 8, cx + 18, lid, 4, "limestone", (1, 3, 4), side=5, texture="stone")
    top = 62

    def baluster(x: float, y: float) -> bool:
        t = (y - top) / (lid - 8 - top)
        w = 10 + 6 * math.sin(math.pi * min(1.0, t * 1.15))
        return top <= y < lid - 8 and abs(x - cx) <= w

    def turned(x: int, y: int):
        t = (y + 0.5 - top) / (lid - 8 - top)
        w = 10 + 6 * math.sin(math.pi * min(1.0, t * 1.15))
        nx = (x + 0.5 - cx) / w
        tone = 5 if nx < -0.55 else 4 if nx < -0.05 else 3 if nx < 0.5 else 2
        if abs(y - (top + 14)) < 1.5:
            tone -= 1
        return ("limestone", tone)

    s.fill(baluster, (cx - 18, top, cx + 18, lid - 8), turned)
    s.box(cx - 26, top - 6, cx + 26, top, 4, "limestone", (1, 3, 5), side=5)
    # The brass dial: an engraved disc, hour ticks and a tall gnomon.
    dy = top - 12
    s.ellipse(cx, dy + 3, 34, 9, lambda x, y: ("brass", 1))
    s.ellipse(cx, dy, 34, 9, lambda x, y: ("brass", 4 if x < cx - 10 else 3))
    s.ellipse(cx, dy, 27, 6.6, lambda x, y: ("brass", 3 if x < cx else 2), detail=2)
    s.ellipse(cx, dy, 25, 5.8, lambda x, y: ("brass", 4 if x < cx - 6 else 3), detail=2)
    for k in range(12):
        a = math.pi * k / 11
        x, y = cx - math.cos(a) * 30, dy + math.sin(a) * 7.6
        s.put(int(x), int(y), ("brass", 1), detail=3)
        s.put(int(x), int(y) - 1, ("brass", 1), detail=3)
    # The gnomon: a thin triangular plate on edge along the dial's noon line.
    s.poly([(cx - 20, dy + 2), (cx - 16, dy - 1), (cx + 14, dy - 22), (cx + 16, dy - 20), (cx + 14, dy + 2)],
           lambda x, y: ("brass", 5 if y < dy - 6 else 4))
    s.line(cx - 18, dy, cx + 15, dy - 21, ("brass", 6), 1.2, clip=True)
    s.line(cx + 14, dy - 20, cx + 14, dy + 2, ("brass", 2), 2.0)
    s.line(cx + 16, dy + 2, cx + 28, dy + 5, ("brass", 1), 2.0, clip=True)  # The gnomon's shadow.
    moss(s, [(cx - 40, g - 6, 3), (cx + 34, g - 4, 2), (cx - 10, lid - 2, 2)])
    from items.flora import tuft

    tuft(s, cx - 48, g - 1, 5, 9, 7, seed=4)
    tuft(s, cx + 50, g - 1, 4, 8, 6, seed=5)


@item("armillary-sphere", size="48", seed=5)
def armillary_sphere(s: Sprite) -> None:
    from items.flora import ground

    g = ground(s)
    cx = 72
    lid = base_steps(s, cx, 80, g)
    # A fluted stone column with a base collar and a capital.
    s.box(cx - 16, lid - 6, cx + 16, lid, 3, "stone", (1, 3, 4), side=4)
    s.cylinder(cx - 11, cx + 11, 74, lid - 6, "stone", (1, 2, 3, 4, 5))
    for k in range(-3, 4):
        s.line(cx + k * 3, 76, cx + k * 3, lid - 8, ("stone", 2 if k > 0 else 3), 1.0, clip=True)
    s.box(cx - 16, 68, cx + 16, 74, 4, "stone", (1, 3, 5), side=4)
    # The brass cradle and the interlocking rings.
    sy, r = 38, 28
    ring_path(s, cx, sy + 2, r + 4, r * 0.45, 0, 3.2, "brass", (1, 2, 3), front_only=True)
    s.rect(cx - 2, sy + 14, cx + 3, 66, lambda x, y: ("brass", 3 if x < cx else 2))
    ring_path(s, cx, sy, r, r, 0, 3.6, "brass", (2, 3, 4))
    ring_path(s, cx, sy, r, r * 0.32, -0.42, 3.0, "brass", (2, 3, 5))
    ring_path(s, cx, sy, r * 0.36, r, 0.35, 3.0, "brass", (2, 4, 5))
    ring_path(s, cx, sy, r, r * 0.3, 0.38, 2.4, "brass", (1, 3, 4))
    # A small globe at the heart and the polar arrow through it.
    s.ellipsoid(cx, sy, 6.5, 6.5, "copper", (2, 3, 4, 5), grain=0, detail=3)
    s.line(cx - 34, sy + 28, cx + 34, sy - 28, ("brass", 4), 2.2, detail=2)
    s.poly([(cx + 40, sy - 33), (cx + 29, sy - 30), (cx + 37, sy - 22)], lambda x, y: ("brass", 5), detail=3)
    for k in range(3):
        s.line(cx - 36 + k * 3, sy + 30 - k * 3, cx - 40 + k * 3, sy + 24 - k * 3, ("brass", 3), 1.6, detail=3)
    moss(s, [(cx - 34, g - 6, 3), (cx + 30, g - 4, 2)])


@item("wishing-well", size="48", seed=7)
def wishing_well(s: Sprite) -> None:
    from items.flora import ground
    from items.iso import cylinder, round_shade
    from items.craft import post, rope

    g = ground(s)
    cx = 72
    base = g - 1 - 13
    # Posts behind the shaft.
    for x in (cx - 40, cx + 34):
        post(s, x, 30, base - 20, 7)
    # The round fieldstone shaft, its dark mouth and a mossy rim.
    cylinder(s, cx, base, 52, 38, round_shade("stone", (1, 2, 3, 4), "stone", 7, course=7, block=0.45))
    top = base - 38
    s.ellipse(cx, top, 52, 26, lambda x, y: ("stone", 4 if x < cx else 3))
    s.ellipse(cx, top, 44, 21, lambda x, y: ("navy", 0))
    s.ellipse(cx + 4, top + 6, 30, 12, lambda x, y: ("navy", 1), detail=2)
    s.ellipse(cx + 8, top + 8, 8, 3, lambda x, y: ("sky", 3), detail=3)
    moss(s, [(cx - 44, top + 4, 3), (cx + 30, top + 18, 3), (cx - 30, base + 6, 3), (cx + 40, base, 2)])
    # Front posts (the near pair) up through the rim to the roof.
    for x in (cx - 40, cx + 34):
        post(s, x, 30, top + 14, 7)
    # The windlass: an axle with a crank, and the rope down to the bucket.
    s.cylinder(cx - 34, cx + 34, 36, 42, "wood", (1, 2, 3, 4))
    s.rect(cx + 40, 38, cx + 46, 41, lambda x, y: ("iron", 3))
    s.line(cx + 46, 39, cx + 46, 50, ("iron", 3), 2.2)
    s.line(cx + 46, 50, cx + 52, 50, ("wood", 3), 3.0)
    s.cylinder(cx - 6, cx + 6, 34, 44, "cream", (1, 2, 3))
    rope(s, [(cx, 44), (cx, 60)], ("cream", 2), 1.4)
    s.poly([(cx - 8, 60), (cx + 8, 60), (cx + 6, 74), (cx - 6, 74)], lambda x, y: ("wood", 3 if x < cx else 2))
    for y in (63, 71):
        s.line(cx - 8, y, cx + 8, y, ("iron", 2), 1.4, clip=True)
    s.line(cx - 8, 60, cx, 54, ("iron", 2), 1.0)
    s.line(cx + 8, 60, cx, 54, ("iron", 2), 1.0)
    # A shingled gable roof.

    def shingles(x: int, y: int):
        row = (y - 4) // 4
        edge = ((x + (row % 2) * 4) % 8) == 0
        lit = x < cx
        tone = (4 if lit else 2) - (1 if edge else 0) - (1 if (y % 4) == 3 else 0)
        return ("terracotta", max(1, tone))

    s.poly([(cx - 3, 4), (cx - 58, 34), (cx - 52, 38), (cx - 3, 12), (cx + 50, 38), (cx + 56, 34)], shingles)
    s.poly([(cx - 3, 12), (cx - 52, 38), (cx + 50, 38)], lambda x, y: ("wood", 1))
    s.rect(cx - 6, 2, cx + 1, 7, lambda x, y: ("terracotta", 5))


@item("moon-gate", size="48", seed=9)
def moon_gate(s: Sprite) -> None:
    from items.craft import erase_ellipse
    from items.flora import ground, leaf

    g = ground(s)
    cx, cy, r = 70, 82, 38
    x0, x1, top = 6, 134, 26
    # A pale plastered garden wall with a shaded return on its right.
    s.rect(x0, top, x1, g, lambda x, y: ("cream", 4 if hash01(x // 6, y // 4, 9) > 0.08 else 3))
    s.rect(x1, top + 3, x1 + 6, g, lambda x, y: ("cream", 2))
    s.rect(x0, g - 8, x1 + 6, g, lambda x, y: ("stone", 3 if x < x1 else 2))
    # A carved stone surround, then the round opening itself.
    s.ellipse(cx, cy, r + 7, r + 7, lambda x, y: ("limestone", 5 if (x - cx) + (y - cy) < -10 else 4 if
                                                 (x - cx) + (y - cy) < 14 else 3))
    erase_ellipse(s, cx, cy, r, r)
    # The wall's thickness shows inside the lower right of the ring.
    for k in range(60):
        a = math.radians(-30 + k * 2.2)
        x, y = cx + math.cos(a) * (r - 1.5), cy + math.sin(a) * (r - 1.5)
        s.ellipse(x - 2, y - 2, 2.4, 2.4, lambda px, py: ("limestone", 2))
    s.rect(cx - 30, cy + r - 6, cx + 30, cy + r - 2, lambda x, y: ("stone", 4))
    # Clay tile coping along the top.
    s.rect(x0 - 4, top - 4, x1 + 8, top + 2, lambda x, y: ("slate", 3 if (x // 6) % 2 else 4))
    s.poly([(x0 - 6, top - 4), (x1 + 10, top - 4), (x1 + 4, top - 12), (x0, top - 12)],
           lambda x, y: ("slate", 4 if (x + (y // 3) * 3) % 8 > 1 else 2))
    s.rect(x0 - 6, top - 14, x1 + 10, top - 11, lambda x, y: ("slate", 5))
    # Trailing ivy from the top left down around the ring.
    vine = [(18, top - 6), (26, top + 10), (24, top + 30), (32, top + 48), (30, top + 70), (36, top + 90)]
    vine2 = [(cx + 18, top - 6), (cx + 30, top + 6), (cx + 40, top + 12), (cx + 50, top + 26)]
    for pts in (vine, vine2):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            s.line(ax, ay, bx, by, ("stem", 2), 1.4)
        for k, (x, y) in enumerate(pts):
            for j in range(3):
                side = -1 if (k + j) % 2 else 1
                leaf(s, x + j, y + j * 4, x + side * 6 + j, y + j * 4 + 3, 4.6, "oak", (2, 4) if side < 0 else (1, 3))
    s.skip_outline(0, 0, 0, 0)


@item("tiered-fountain", size="48", seed=11)
def tiered_fountain(s: Sprite) -> None:
    from items.flora import ground

    g = ground(s)
    cx = 72
    # The broad lower basin: a carved stone wall and a rim around rippling water.
    s.box(cx - 64, 104, cx + 64, g - 1, 0, "limestone", (1, 3, 4), side=0, texture="stone")
    for x in range(cx - 64, cx + 64):
        k = math.sqrt(max(0.0, 1 - ((x - cx) / 64) ** 2))
        for y in range(int(104 + 16 * k) - 1, g):
            if y >= 104:
                pass
        s.put(x, g - 1, ("limestone", 2))
    s.ellipse(cx, 104, 64, 16, lambda x, y: ("limestone", 5 if x < cx - 20 else 4 if x < cx + 30 else 3))

    def water(x: int, y: int):
        d = math.hypot((x + 0.5 - cx) / 56, (y + 0.5 - 104) / 12)
        return ("sky", 5 if int(d * 7 + (x // 9) * 0.3) % 3 == 0 else 4 if x < cx else 3)

    s.ellipse(cx, 104, 56, 12, water, detail=2)
    # Pedestal, mid bowl, upper stem and top bowl.
    s.cylinder(cx - 8, cx + 8, 64, 106, "limestone", (1, 2, 3, 4, 5))
    s.poly([(cx - 34, 62), (cx + 34, 62), (cx + 14, 74), (cx - 14, 74)],
           lambda x, y: ("limestone", 4 if x < cx - 8 else 3 if x < cx + 10 else 2))
    s.ellipse(cx, 62, 34, 7, lambda x, y: ("limestone", 5 if x < cx else 4))
    s.ellipse(cx, 62, 29, 5, lambda x, y: ("sky", 4 if x < cx else 3), detail=2)
    s.cylinder(cx - 4, cx + 4, 34, 60, "limestone", (2, 3, 4, 5))
    s.poly([(cx - 16, 34), (cx + 16, 34), (cx + 6, 42), (cx - 6, 42)],
           lambda x, y: ("limestone", 4 if x < cx else 2))
    s.ellipse(cx, 34, 16, 4, lambda x, y: ("limestone", 5))
    s.ellipse(cx, 34, 12, 2.6, lambda x, y: ("sky", 4), detail=2)
    s.ellipsoid(cx, 24, 4, 6, "limestone", (2, 3, 4, 5), grain=0)
    # Water: a spout jet, then sheets and arcs spilling from each bowl.
    s.line(cx, 18, cx, 10, ("sky", 5), 2.0)
    for side in (-1, 1):
        for k, (r0, y0, drop, x_end) in enumerate(((5, 12, 22, 18), (16, 35, 26, 30), (34, 63, 40, 46))):
            pts = []
            for j in range(11):
                t = j / 10
                x = cx + side * (r0 + (x_end - r0) * t * 0.5 + (x_end - r0) * 0.5 * t)
                y = y0 + drop * t * t
                pts.append((x, y))
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                s.line(ax, ay, bx, by, ("sky", 4 if side < 0 else 3), 2.0)
                s.line(ax, ay - 0.5, bx, by - 0.5, ("sky", 5), 0.8, clip=True)
    s.skip_outline(cx - 50, 8, cx + 50, 104)
    for x, y in ((cx - 46, 100), (cx + 46, 100), (cx - 30, 72), (cx + 30, 72)):
        for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 0)):
            s.put(x + dx, y + dy, ("sky", 5), detail=3)
    moss(s, [(cx - 54, g - 6, 3), (cx + 50, g - 4, 2)])


@item("koi-basin", size="48", seed=13)
def koi_basin(s: Sprite) -> None:
    from items.flora import ground, tuft

    g = ground(s)
    cx, cy, rx, ry = 72, 106, 66, 24
    # Reeds and a mossy rock behind the pond.
    for k in range(7):
        x = cx + 40 + k * 3
        s.line(x, cy - 12, x + (k - 3) * 1.2, cy - 44 + (k % 3) * 5, ("stem", 3 if k % 2 else 2), 1.8)
    s.ellipsoid(cx - 46, cy - 16, 16, 12, "stone", (1, 2, 3, 4, 5), grain=0.2)
    moss(s, [(cx - 50, cy - 24, 3)])
    # A low wall of fitted stones and the rim around the water.
    s.ellipse(cx, cy + 6, rx, ry, lambda x, y: ("stone", 2 if x > cx + 20 else 3))
    s.ellipse(cx, cy, rx, ry, lambda x, y: ("stone", 4 if x < cx - 10 else 3))
    for k in range(26):
        a = k / 26 * 2 * math.pi
        x, y = cx + math.cos(a) * (rx - 3), cy + math.sin(a) * (ry - 2)
        s.line(x, y - 2, x, y + 2 + (5 if math.sin(a) > 0.2 else 0), ("stone", 1), 1.0, clip=True)

    def water(x: int, y: int):
        d = math.hypot((x + 0.5 - cx) / (rx - 9), (y + 0.5 - cy) / (ry - 6))
        return ("navy", 2 if d > 0.7 else 3) if (x // 10 + y // 4) % 5 else ("sky", 3)

    s.ellipse(cx, cy, rx - 8, ry - 6, water, detail=2)
    # Lily pads and a pink water lily.
    for x, y, r in ((cx - 32, cy - 4, 8), (cx + 26, cy + 6, 7), (cx - 6, cy + 10, 6)):
        s.ellipse(x, y, r, r * 0.5, lambda px, py, x=x: ("spring", 4 if px < x else 3), detail=3)
        s.line(x, y, x + r, y - 1, ("navy", 2), 1.0, detail=3)
    for a in range(0, 360, 60):
        r = math.radians(a)
        s.ellipse(cx - 30 + math.cos(r) * 3, cy - 7 + math.sin(r) * 1.5, 2.2, 1.8, lambda px, py: ("rose", 4), detail=4)
    s.put(cx - 30, cy - 7, ("gold", 4), detail=5)
    # Three koi: orange-and-cream bodies with fanned tails.

    def koi(x: float, y: float, facing: int, ramp: str, spots: str) -> None:
        s.ellipse(x, y, 7, 2.8, lambda px, py: (ramp, 4 if py < y else 3), detail=4)
        s.poly([(x - facing * 6, y), (x - facing * 12, y - 3.5), (x - facing * 11, y + 3.5)],
               lambda px, py: (ramp, 3), detail=4)
        s.ellipse(x + facing * 1, y - 0.5, 2.4, 1.4, lambda px, py: (spots, 5), detail=5)

    koi(cx + 4, cy - 4, 1, "ember", "cream")
    koi(cx + 34, cy - 8, -1, "cream", "ember")
    koi(cx - 14, cy + 4, -1, "ember", "cream")
    tuft(s, cx - 60, g - 1, 5, 9, 7, seed=4)
    tuft(s, cx + 62, g - 2, 4, 8, 6, seed=5)


@item("ships-bell", size="48", seed=15)
def ships_bell(s: Sprite) -> None:
    from items.flora import ground
    from items.craft import post, strut

    g = ground(s)
    cx = 72
    # A heavy timber gallows on stone footings, with braces.
    for x in (cx - 46, cx + 38):
        s.box(x - 6, g - 10, x + 14, g - 1, 3, "stone", (1, 3, 4), side=4, texture="stone")
        post(s, x, 22, g - 10, 9)
    s.box(cx - 56, 18, cx + 58, 30, 5, "wood", (1, 3, 4), texture="wood")
    strut(s, cx - 36, 54, cx - 22, 30, 5, "wood", (1, 3))
    strut(s, cx + 38, 54, cx + 24, 30, 5, "wood", (1, 2))
    # The brass bell: crown, waist flaring to a thick lip, a polished band.
    s.box(cx - 8, 30, cx + 8, 38, 0, "iron", (1, 2, 3), side=3)

    def bell(x: float, y: float) -> bool:
        t = (y - 38) / 50
        if not 0 <= t <= 1:
            return False
        w = 14 + 8 * t + 12 * t ** 4
        return abs(x - cx) <= w

    def shine(x: int, y: int):
        t = (y + 0.5 - 38) / 50
        w = 14 + 8 * t + 12 * t ** 4
        nx = (x + 0.5 - cx) / w
        tone = 6 if -0.62 < nx < -0.45 else 5 if nx < -0.25 else 4 if nx < 0.2 else 3 if nx < 0.6 else 2
        if 0.82 < t < 0.88 or 0.2 < t < 0.24:
            tone -= 1
        return ("brass", tone)

    s.fill(bell, (cx - 36, 38, cx + 36, 89), shine)
    s.ellipse(cx, 88, 34, 5, lambda x, y: ("brass", 1))
    s.ellipse(cx + 2, 90, 26, 3, lambda x, y: ("iron", 1))
    s.ellipsoid(cx + 2, 92, 4, 4, "iron", (1, 2, 3), grain=0)
    # A braided bell rope with a turk's-head knot.
    for k in range(14):
        y = 94 + k * 2.6
        s.line(cx + 2 - 1.5, y, cx + 2 + 1.5, y + 2, ("cream", 4 if k % 2 else 3), 2.0)
    s.ellipsoid(cx + 2, 132, 4, 4, "cream", (2, 3, 4), grain=0, detail=3)
    for k in range(-2, 3):
        s.line(cx + 2 + k, 134, cx + 2 + k * 1.6, 138, ("cream", 3), 1.0)


@item("bronze-stag", size="48", seed=17)
def bronze_stag(s: Sprite) -> None:
    from items.flora import ground

    g = ground(s)
    # A mossy stone plinth.
    s.box(18, g - 9, 128, g - 1, 4, "stone", (1, 2, 3), side=6, texture="stone")
    s.box(26, 100, 120, g - 13, 5, "stone", (1, 3, 4), side=6, texture="stone")
    moss(s, [(30, 104, 4), (110, 102, 3), (60, g - 8, 3), (24, g - 6, 3)])
    lid = 95

    def bronze(x: int, y: int):
        # Dark bronze with verdigris settled on the up-facing surfaces.
        h = hash01(x // 3, y // 3, 17)
        if h > 0.88 and y < 80:
            return ("copper", 4)
        return None

    # Legs: far pair darker, near pair lit.
    for (x0, x1), tone in (((94, 98), 0), ((58, 60), 0), ((104, 108), 1), ((66, 66), 1)):
        s.line(x0, 74, x1, lid, ("brass", tone), 6.0)
        s.ellipse(x1, lid, 3.4, 2, lambda px, py: ("brass", 1))
    s.ellipsoid(82, 70, 30, 14, "brass", (0, 1, 2, 3), grain=0.1)
    # Neck and head, raised and looking out.
    s.poly([(52, 70), (66, 62), (58, 34), (46, 36)], lambda x, y: ("brass", 2 if x < 54 else 1))
    s.ellipsoid(46, 36, 8, 6.5, "brass", (1, 2, 3), grain=0)
    s.poly([(42, 32), (28, 40), (30, 45), (46, 42)], lambda x, y: ("brass", 2 if y < 40 else 1))
    s.put(30, 41, ("iron", 0), detail=4)
    s.put(43, 34, ("iron", 0), detail=5)
    s.poly([(52, 30), (60, 24), (58, 32)], lambda x, y: ("brass", 3))
    s.poly([(106, 62), (114, 58), (112, 66)], lambda x, y: ("brass", 3))
    # Branching antlers.
    from items.flora import branch

    for side, base in ((-1, (44, 30)), (1, (50, 30))):
        bx, by = base
        tip = (bx + side * 6 - 8, 4)
        branch(s, bx, by, tip[0], tip[1], 3.0, 1.6, "brass", (1, 3))
        for t, dx, dy in ((0.35, -10, -6), (0.6, 8, -8), (0.8, -8, -4)):
            px, py = bx + (tip[0] - bx) * t, by + (tip[1] - by) * t
            branch(s, px, py, px + dx * (1 if side > 0 else 0.8), py + dy, 2.2, 1.2, "brass", (1, 3))
    # Verdigris settles on every upward-facing edge; a polished glint along the back.
    del bronze
    for x in range(24, 124):
        for y in range(0, 96):
            m = s.get(x, y)
            if m and m[0] == "brass" and s.get(x, y - 1) is None:
                for k in range(2 if y > 50 else 1):
                    if s.get(x, y + k) and s.get(x, y + k)[0] == "brass":
                        s.put(x, y + k, ("copper", 4 if hash01(x // 3, y, 17) > 0.4 else 3))
    s.line(64, 60, 96, 59, ("brass", 4), 1.2, clip=True)


@item("rose-arbor", size="48", seed=19)
def rose_arbor(s: Sprite) -> None:
    from items.craft import post
    from items.flora import canopy, ground
    from items.flowers import rose

    g = ground(s)
    # Back pair of posts and the back arch, a step darker.
    def arch(cx: float, cy: float, r: float, w: float, tones) -> None:
        for k in range(40):
            a = math.pi + k / 39 * math.pi
            x, y = cx + math.cos(a) * r, cy + math.sin(a) * r * 0.85
            s.ellipse(x, y, w / 2, w / 2, lambda px, py, a=a: ("wood", tones[1] if math.cos(a) < 0.2 else tones[0]))

    for x in (26, 128):
        post(s, x, 52, g - 8, 7, tones=(0, 2, 3))
    arch(80, 54, 51, 7, (1, 2))
    # Crossing slats over the top.
    for k in range(9):
        a = math.pi + (k + 0.5) / 9 * math.pi
        x0, y0 = 72 + math.cos(a) * 51, 60 + math.sin(a) * 51 * 0.85
        s.line(x0, y0, x0 + 8, y0 - 6, ("wood", 3), 3.0)
    # Front pair of posts and the front arch.
    for x in (12, 116):
        post(s, x, 60, g - 1, 9)
    arch(72, 62, 55, 9, (3, 4))
    arch(72, 62, 55, 3, (2, 2))
    # Lush roses climbing the posts and smothering the arch.
    clumps = []
    for k in range(13):
        a = math.pi + k / 12 * math.pi
        clumps.append((72 + math.cos(a) * 55, 60 + math.sin(a) * 50, 11 - abs(k - 6) * 0.3))
    clumps += [(14, 80, 9), (20, 100, 8), (12, 120, 8), (128, 84, 9), (122, 104, 8), (130, 122, 7)]
    canopy(s, clumps, "oak", (1, 2, 3, 4), seed=19, leaf=2.6)
    for k in range(22):
        a = math.pi + (k + 0.3) / 21 * math.pi
        rr = 55 + (hash01(k, 1, 19) - 0.5) * 10
        rose(s, 72 + math.cos(a) * rr, 60 + math.sin(a) * rr * 0.9, 4.2)
    for x, y in ((16, 92), (10, 112), (22, 124), (126, 96), (132, 112), (120, 126), (18, 76), (128, 74)):
        rose(s, x, y, 4.2)
    # A flagstone step through the arch.
    s.ellipse(72, g - 4, 26, 4, lambda x, y: ("limestone", 4 if x < 70 else 3))
