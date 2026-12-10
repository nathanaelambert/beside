"""Flagpoles: cloth on a turned pole, for firsts and kick-offs."""

from __future__ import annotations

import math

from items import item
from items.parts import GROUND, bevelled_star, cloth_shader, pole, wave_edges
from toolkit import Sprite

POLE_X = 30
POLE_TOP = 14


# The rose emblem, redrawn on the 1x grid: cream petals around a deep heart.
ROSE_1X = [
    (13, 10, ("rose", 3)), (14, 8, ("rose", 4)), (15, 12, ("rose", 3)),
    (15, 9, ("paper", 3)), (16, 9, ("paper", 3)), (17, 9, ("rose", 4)),
    (15, 10, ("paper", 2)), (16, 10, ("rose", 1)), (17, 10, ("paper", 2)),
    (15, 11, ("stem", 3)), (16, 11, ("paper", 2)), (17, 11, ("rose", 3)),
]


@item("rose-pennant", fix1x=ROSE_1X)
def rose_pennant(s: Sprite) -> None:
    pole(s, POLE_X, POLE_TOP, GROUND - 4)
    x0, x1 = POLE_X + 6, 87
    tops, bottoms = wave_edges(x0, x1, 17, 31, 47, 33, amp=3.2, waves=0.9)
    s.poly(tops + bottoms[::-1], cloth_shader("rose", (1, 2, 3, 4, 5), x0, x1, 17, 47, 0.9))
    # Sleeve around the pole and a stitched hem.
    s.rect(x0, 17, x0 + 4, 47, lambda x, y: ("rose", 2 if x < x0 + 2 else 1))
    for y in range(19, 46, 4):
        s.put(x0 + 1, y, ("rose", 4), detail=2)
    # A little rose: cream petals spiralling around a deep center.
    cx, cy = 50, 31
    s.ellipse(cx, cy, 5.2, 4.8, lambda x, y: ("paper", 3 if x + y < cx + cy else 2), detail=3)
    s.line(cx - 2.5, cy - 1, cx + 1.5, cy - 2.5, ("rose", 2), 1, detail=4)
    s.line(cx + 2.5, cy - 1, cx + 1, cy + 2.5, ("rose", 2), 1, detail=4)
    s.line(cx - 2, cy + 2, cx - 3, cy - 0.5, ("rose", 3), 1, detail=3)
    s.put(cx, cy, ("rose", 1), detail=5)
    s.line(cx - 1, cy + 5, cx - 5, cy + 8, ("stem", 3), 1.3, detail=3)
    s.line(cx + 1, cy + 5, cx + 4, cy + 7, ("stem", 2), 1.3, detail=3)


@item("blue-banner")
def blue_banner(s: Sprite) -> None:
    pole(s, POLE_X, POLE_TOP, GROUND - 4)
    x0, x1 = POLE_X + 6, 87
    tops, bottoms = wave_edges(x0, x1, 16, 18, 46, 44, amp=2.6, waves=0.75)
    tail_top, tail_bottom = tops[-1], bottoms[-1]
    notch = (73.0, (tail_top[1] + tail_bottom[1]) / 2 + 1)
    s.poly(tops + [notch] + bottoms[::-1],
           cloth_shader("navy", (1, 2, 3, 4, 5), x0, x1, 16, 46, 0.75))
    s.rect(x0, 16, x0 + 4, 46, lambda x, y: ("navy", 1 if x >= x0 + 2 else 2))
    # Gold trim along the hoist and a five-point star emblem.
    s.rect(x0 + 4, 17, x0 + 5, 45, lambda x, y: ("brass", 3), detail=2, clip=True)
    bevelled_star(s, 52, 30.5, 7.2, 3.1, "brass", (2, 3, 4, 5), detail=4)


# -- Wave 2 ------------------------------------------------------------------------------

@item("weathervane", seed=3)
def weathervane(s: Sprite) -> None:
    from items.craft import strut

    cx = 48
    # A little brick pier, then the slim iron spindle.
    s.ellipsoid(cx, GROUND - 4.5, 13, 4.5, "stone", (1, 2, 3, 4))
    s.box(cx - 8, GROUND - 16, cx + 8, GROUND - 3, 3, "terracotta", (1, 3, 4), side=4, texture="stone")
    s.rect(cx - 8, GROUND - 10, cx + 4, GROUND - 9, lambda x, y: ("terracotta", 2))
    s.cylinder(cx - 2.5, cx + 2.5, 32, GROUND - 18, "iron", (1, 2, 3, 4))
    # Compass arms: east-west across, north-south foreshortened, brass letters at the tips.
    s.line(cx - 30, 56, cx + 30, 56, ("iron", 2), 3.0)
    strut(s, cx - 11, 63, cx + 11, 49, 3.0, "iron", (2, 3))
    for x, y in ((cx - 31, 56), (cx + 31, 56), (cx - 12, 64), (cx + 12, 48)):
        s.ellipse(x, y, 2.6, 2.6, lambda px, py: ("brass", 4 if px < x else 2), detail=3)
    # Letters: N (back right), S (front left), E and W on the bar ends.
    letters = {
        "W": [(0, 0), (1, 4), (2, 2), (3, 4), (4, 0)],
        "E": [(3, 0), (0, 0), (0, 2), (2, 2), (0, 2), (0, 4), (3, 4)],
        "N": [(0, 4), (0, 0), (3, 4), (3, 0)],
        "S": [(3, 0), (0, 0), (0, 2), (3, 2), (3, 4), (0, 4)],
    }
    for ch, (ox, oy) in (("W", (cx - 39, 45)), ("E", (cx + 33, 45)), ("N", (cx + 12, 37)), ("S", (cx - 17, 67))):
        pts = [(ox + px * 1.2, oy + py * 1.6) for px, py in letters[ch]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            s.line(x0, y0, x1, y1, ("brass", 3), 1.3, detail=3)
    s.ellipsoid(cx, 32, 3.5, 3.5, "brass", (2, 3, 4, 5), grain=0)
    # The arrow: a long shaft, a barbed head pointing into the wind and a feathered tail.
    ay = 27
    s.line(cx - 28, ay, cx + 26, ay, ("iron", 2), 2.4)
    s.poly([(cx - 37, ay), (cx - 26, ay - 7), (cx - 28, ay), (cx - 26, ay + 7)],
           lambda x, y: ("iron", 3 if y < ay else 1))
    s.poly([(cx + 18, ay), (cx + 30, ay - 8), (cx + 35, ay - 8), (cx + 27, ay), (cx + 35, ay + 8), (cx + 30, ay + 8)],
           lambda x, y: ("iron", 3 if y < ay else 1))
    # The rooster, in weathered copper, standing on the arrow.
    by = ay - 10
    s.line(cx - 2, ay, cx - 3, by + 4, ("copper", 1), 1.6)
    s.line(cx + 4, ay, cx + 5, by + 4, ("copper", 1), 1.6)
    # A fan of sickle tail feathers behind the body.
    s.poly([(cx + 4, by - 2), (cx + 9, by - 12), (cx + 17, by - 15), (cx + 24, by - 11), (cx + 25, by - 3),
            (cx + 21, by + 5), (cx + 10, by + 5)], lambda x, y: ("copper", 3 if y < by - 6 else 2))
    for k, (x1, y1) in enumerate(((cx + 14, by - 13), (cx + 21, by - 9), (cx + 23, by - 1))):
        s.line(cx + 8, by + 2, x1, y1, ("copper", 1), 1.2, clip=True)
    s.line(cx + 10, by - 11, cx + 22, by - 10, ("copper", 4), 1.2, clip=True)
    s.ellipsoid(cx + 1, by, 11, 6.5, "copper", (1, 2, 3, 4), grain=0)
    # Neck, head, comb, wattle and beak.
    s.poly([(cx - 9, by - 1), (cx - 3, by - 4), (cx - 7, by - 13), (cx - 13, by - 11)],
           lambda x, y: ("copper", 3 if x < cx - 8 else 2))
    hy = by - 12
    s.ellipsoid(cx - 10, hy, 4.4, 3.8, "copper", (2, 3, 4), grain=0)
    s.poly([(cx - 14, hy - 2), (cx - 12, hy - 7), (cx - 10, hy - 4), (cx - 8, hy - 7), (cx - 6, hy - 2)],
           lambda x, y: ("scarlet", 3 if x < cx - 9 else 2), detail=4)
    s.poly([(cx - 14, hy), (cx - 20, hy + 2), (cx - 14, hy + 3)], lambda x, y: ("brass", 4), detail=4)
    s.rect(cx - 13, hy + 4, cx - 10, hy + 8, lambda x, y: ("scarlet", 2), detail=4)
    s.put(cx - 11, hy - 1, ("iron", 0), detail=5)
    # A wing line on the body.
    s.line(cx - 4, by - 1, cx + 6, by + 2, ("copper", 1), 1.2, clip=True)
    s.line(cx - 3, by - 3, cx + 3, by - 3, ("copper", 5), 1.0, clip=True)


@item("windsock", seed=5)
def windsock(s: Sprite) -> None:
    from items.craft import stripes

    px = 18
    pole(s, px, 14, GROUND - 4)
    # A brass hoop at the mouth, then a striped cone tapering out with the wind.
    x0, x1 = px + 10, 90
    tops, bottoms = wave_edges(x0, x1, 17, 33, 47, 39, amp=2.0, waves=1.3)
    band_w = (x1 - x0) / 5

    def sock(x: int, y: int):
        t = (x + 0.5 - x0) / (x1 - x0)
        stripe = int((x + 0.5 - x0) // band_w)
        top = 17 + 16 * t
        bot = 47 - 8 * t
        v = (y + 0.5 - top) / max(1.0, bot - top)
        # Round cone: lit along its upper third, rolling into shade below.
        d = 0.75 - abs(v - 0.3) * 1.9 + (0.15 if (x - x0) % band_w < 2 else 0)
        tone = 4 if d > 0.45 else 3 if d > 0.0 else 2 if d > -0.45 else 1
        ramp = "terracotta" if stripe % 2 == 0 else "cream"
        if ramp == "cream":
            tone = min(5, tone + 1)
        return (ramp, tone)

    s.poly(tops + bottoms[::-1], sock)
    # The open mouth and the hoop.
    s.ellipse(x0 + 1, 32, 3.2, 15, lambda x, y: ("terracotta", 0) if x > x0 - 1 else ("brass", 3), detail=2)
    s.line(x0 - 1, 17, x0 - 1, 47, ("brass", 4), 2.0)
    s.line(px + 6, 18, x0 - 1, 18, ("iron", 2), 1.2)
    s.line(px + 6, 46, x0 - 1, 46, ("iron", 2), 1.2)
    del stripes


@item("bunting-mast", seed=7)
def bunting_mast(s: Sprite) -> None:
    from items.craft import sag

    cx = 48
    pole(s, cx - 3, 8, GROUND - 4)
    # Two swags of pennant bunting from the masthead out to short side stakes.
    colors = (("scarlet", 3), ("gold", 4), ("sky", 3), ("spring", 4), ("rose", 4), ("cream", 4), ("lilac", 3))
    for side, stake_x in ((-1, 8), (1, 88)):
        top = 44
        s.box(stake_x - 2, top, stake_x + 3, GROUND - 1, 2, "wood", (1, 3, 4), side=1)
        pts = sag(cx + side * 3, 15, stake_x, top + 1, 10, 24)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            s.line(x0, y0, x1, y1, ("wood", 1), 1.2)
        for j, k in enumerate(range(5, 23, 6)):
            x, y = pts[k]
            ramp, tone = colors[(j + (0 if side < 0 else 3)) % len(colors)]
            s.poly([(x - 6, y - 1), (x + 6, y - 1), (x + side * 0.5, y + 15)],
                   lambda px, py, r=ramp, t=tone, m=x: (r, t + (1 if px < m - 1 else 0)), detail=3)
    # Ribbons wound round the mast below the finial.
    for k, (ramp, tone) in enumerate(colors[:4]):
        s.line(cx - 3, 22 + k * 9, cx + 3, 26 + k * 9, (ramp, tone), 2.0, detail=3, clip=True)


@item("crest-banner", seed=9)
def crest_banner(s: Sprite) -> None:
    cx = 48
    pole(s, cx - 3, 6, GROUND - 4)
    # A brass crossbar with ball finials.
    s.rect(cx - 22, 14, cx + 22, 17, lambda x, y: ("brass", 4 if y == 14 else 2))
    for x in (cx - 23, cx + 23):
        s.ellipsoid(x, 15.5, 3, 3, "brass", (2, 3, 4, 5), grain=0)
    # The tapestry: a navy field with a gold border, hanging in soft vertical folds,
    # ending in a swallowtail.
    x0, x1, top, bot = cx - 18, cx + 18, 17, 66

    def field(x: int, y: int):
        fold = math.cos((x + 0.5 - x0) / (x1 - x0) * 3 * 2 * math.pi)
        d = fold * 0.5 - (x + 0.5 - cx) / 40
        border = x < x0 + 3 or x >= x1 - 3 or y < top + 3
        if border:
            return ("gold", 4 if d > 0 else 3)
        return ("navy", 3 if d > 0.3 else 2 if d > -0.3 else 1)

    s.poly([(x0, top), (x1, top), (x1, bot), (cx, bot - 10), (x0, bot)], field)
    s.line(x0 + 1, bot - 1, cx, bot - 11, ("gold", 3), 2.4, clip=True)
    s.line(cx, bot - 11, x1 - 1, bot - 1, ("gold", 2), 2.4, clip=True)
    # Heraldic shield: a cream field split by a scarlet chevron with a gold star.
    sx, sy = cx, 26
    shield = [(sx - 10, sy), (sx + 10, sy), (sx + 10, sy + 12), (sx, sy + 22), (sx - 10, sy + 12)]
    s.poly(shield, lambda x, y: ("cream", 5 if x < sx else 4), detail=3)
    s.poly([(sx - 10, sy + 15), (sx, sy + 6), (sx + 10, sy + 15), (sx + 10, sy + 19), (sx, sy + 10), (sx - 10, sy + 19)],
           lambda x, y: ("scarlet", 3 if x < sx else 2), detail=4, clip=True)
    bevelled_star(s, sx, sy + 4.5, 4.2, 1.8, "gold", (3, 4, 5), detail=5)
    # Tassels on the crossbar ends.
    for x in (cx - 22, cx + 22):
        s.line(x, 18, x, 28, ("gold", 3), 1.4)
        s.rect(x - 1.5, 27, x + 2, 32, lambda px, py: ("gold", 4 if px < x else 2), detail=3)


@item("trail-signpost", seed=11)
def trail_signpost(s: Sprite) -> None:
    from items.craft import post, tufts

    cx = 46
    s.ellipsoid(cx + 2, GROUND - 3, 16, 3, "stem", (1, 2, 3), grain=0.3)
    post(s, cx - 4, 10, GROUND - 1, 9)
    s.poly([(cx - 6, 12), (cx + 7, 12), (cx + 0.5, 5)], lambda x, y: ("wood", 4 if x < cx else 2))

    def arrow(y: float, x_from: float, length: float, direction: int, tilt: float, ramp: str, tone: int):
        """A plank arrow from the post outward, ``direction`` -1 (left) or 1 (right)."""
        h = 9
        tip = x_from + direction * length
        neck = tip - direction * 7
        dy = tilt * length
        pts = [(x_from, y), (neck, y + dy), (neck, y + dy - 2), (tip, y + dy + h / 2),
               (neck, y + dy + h + 2), (neck, y + dy + h), (x_from, y + h)]
        s.poly(pts, lambda x, y_, d=dy: (ramp, tone + (1 if y_ < y + d * (x - x_from) / (tip - x_from) + 3 else 0)))
        s.line(x_from, y + h, neck, y + dy + h, (ramp, tone - 2), 1.0, clip=True)
        # Painted lettering: short dashes of a place name.
        for k in range(3):
            a = x_from + direction * (5 + k * 6)
            s.line(a, y + 4 + dy * (k * 6 + 5) / length, a + direction * 4, y + 4 + dy * (k * 6 + 9) / length,
                   ("cream", 5), 1.2, detail=3, clip=True)

    arrow(16, cx - 3, 36, -1, -0.12, "wood", 3)
    arrow(32, cx + 4, 38, 1, 0.1, "wood", 2)
    arrow(48, cx - 3, 30, -1, 0.08, "terracotta", 3)
    tufts(s, [(cx - 8, GROUND - 2), (cx + 12, GROUND - 2)])


@item("signal-flag-mast", seed=13)
def signal_flag_mast(s: Sprite) -> None:
    cx = 48
    pole(s, cx - 3, 8, GROUND - 4)
    # The yardarm across the masthead.
    s.rect(cx - 30, 20, cx + 30, 23, lambda x, y: ("wood", 4 if y == 20 else 2))
    for x in (cx - 30, cx + 30):
        s.ellipse(x, 21.5, 2, 2, lambda px, py: ("brass", 3))
    # Two hoists of nautical code flags, running from the yard tips down toward the base.
    flags = [
        # (pattern, colors)
        ("cross", ("scarlet", 3), ("cream", 5)),
        ("split", ("gold", 4), ("navy", 2)),
        ("border", ("navy", 3), ("cream", 5)),
        ("check", ("navy", 3), ("gold", 4)),
        ("split", ("scarlet", 3), ("cream", 5)),
        ("cross", ("navy", 3), ("cream", 5)),
    ]

    def pattern(kind: str, a, b, x0: float, y0: float, w: float, h: float):
        def shader(x: int, y: int):
            u, v = (x + 0.5 - x0) / w, (y + 0.5 - y0) / h
            if kind == "cross":
                return a if abs(u - 0.5) < 0.17 or abs(v - 0.5) < 0.17 else b
            if kind == "split":
                return a if u < 0.5 else b
            if kind == "border":
                return b if 0.25 < u < 0.75 and 0.25 < v < 0.75 else a
            return a if (int(u * 2) + int(v * 2)) % 2 == 0 else b
        return shader

    for side, start in ((-1, (cx - 30, 23)), (1, (cx + 30, 23))):
        end = (cx + side * 6, GROUND - 14)
        s.line(start[0], start[1], end[0], end[1], ("wood", 1), 1.0)
        for k in range(3):
            t = 0.08 + k * 0.3
            fx = start[0] + (end[0] - start[0]) * t
            fy = start[1] + (end[1] - start[1]) * t
            kind, a, b = flags[k + (0 if side < 0 else 3)]
            w, h = 12, 10
            x0 = fx - (w if side > 0 else 0) + side * 1
            s.rect(x0, fy, x0 + w, fy + h, pattern(kind, a, b, x0, fy, w, h), detail=3)
            # A darker fold down the fly edge.
            edge = x0 if side > 0 else x0 + w - 1
            s.rect(edge, fy, edge + 1, fy + h, lambda x, y, m=a: (m[0], max(0, m[1] - 1)), detail=3, clip=True)
    # A rope cleat on the mast.
    s.rect(cx - 6, 64, cx + 6, 66, lambda x, y: ("iron", 2))
