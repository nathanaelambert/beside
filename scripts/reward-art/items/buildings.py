"""Landmark buildings in the cottages' 3/4 view (64 x 70 frames, single stage).

Every footprint stays inside the level-one cottage's; sails, canopies and roofs may
reach out above it. The front-left walls face the sun, the front-right walls sit in
warm shadow, exactly like the cottages beside them.
"""

from __future__ import annotations

import math

from items import item
from items.flora import canopy, leaf
from items.iso import Iso, clamp01, cylinder, prism, round_shade, textured
from items.parts import moss
from toolkit import Sprite, hash01

CX = 96  # Frames are 192 x 210 device pixels.
G = 204  # Exclusive ground row (logical row 67 is the base).


def glow_shader(cx: float, cy: float, rx: float, ry: float, core: int = 4):
    def shader(x: int, y: int):
        d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
        return ("ember", core if d < 0.25 else 3 if d < 0.7 else 2)
    return shader


def grass_skirt(s: Sprite, cx: float, cy: float, rx: float, ry: float, seed: int = 3) -> None:
    """Tufts and moss where the walls meet the lawn (inside the silhouette only)."""
    for k in range(int(rx)):
        a = math.pi * (0.05 + 0.9 * hash01(k, 1, seed))
        x = cx + math.cos(a) * rx * (0.9 + 0.1 * hash01(k, 2, seed)) * (1 if k % 2 else -1)
        y = cy + math.sin(a) * ry
        if hash01(k, 3, seed) > 0.5:
            s.mark(int(x), int(y), ("stem", 3 if x < cx else 2), 1)
            s.mark(int(x), int(y) - 1, ("stem", 3), 1)


def dove(s: Sprite, x: float, y: float, facing: int = 1) -> None:
    """A tiny perched white dove: plump body, round head, a dark eye and a wing line."""
    s.ellipse(x, y, 3.6, 2.6, lambda px, py: ("cream", 5 if py < y else 3), detail=4)
    s.ellipse(x + facing * 3.2, y - 2.6, 2.0, 1.9, lambda px, py: ("cream", 5), detail=4)
    s.poly([(x - facing * 3, y - 1), (x - facing * 7, y - 2.5), (x - facing * 6, y + 0.5)],
           lambda px, py: ("cream", 3), detail=4)
    s.put(int(x + facing * 3.6), int(y - 3), ("iron", 0), detail=5)
    s.put(int(x + facing * 5.2), int(y - 2.2), ("ember", 2), detail=5)
    s.line(x - facing * 1.5, y - 0.5, x + facing * 1.5, y + 0.5, ("cream", 2), 1.0, detail=4)


# -- tea pavilion ----------------------------------------------------------------------

@item("tea-pavilion", size="64x70", seed=3)
def tea_pavilion(s: Sprite) -> None:
    A = 30
    iso = Iso(s, front=2 * A)
    # Stone plinth with a timber deck and a front step.
    iso.block(-A, A, -A, A, 0, 9, "stone", (1, 3, 4), texture="stone")
    iso.slab(-A + 2, A - 2, -A + 2, A - 2, 9, textured("wood", 3, "planks", 3))
    iso.block(4, 18, A, A + 7, 0, 5, "stone", (1, 3, 4), texture="stone")

    # Back screens: warm paper panels in a timber lattice (seen from inside).
    def shoji(base: int):
        def shader(a: float, b: float, x: int, y: int):
            if a % 12 < 1.6 or (b - 9) % 11 < 1.4 or b > 44:
                return ("wood", base - 1)
            return ("paper", 3 if base > 2 else 2)
        return shader

    W = A - 4
    iso.wall_v(-W, -W, W, 9, 50, shoji(3))
    iso.wall_u(-W, -W, W, 9, 50, shoji(2))
    # A hanging scroll on the back wall.
    iso.wall_v(-W + 0.5, -6, 6, 20, 42, lambda a, b, x, y: ("cream", 4) if 1 < a < 11 else ("wood", 1),
               detail=3)
    iso.wall_v(-W + 0.6, -3, 3, 26, 36, lambda a, b, x, y: ("stem", 2), detail=3)
    # Back corner post.
    iso.block(-W - 2, -W + 2, -W - 2, -W + 2, 9, 52, "wood", (1, 2, 3))

    # Low tea table with a teapot, two cups and floor cushions.
    iso.block(-10, 4, 6, 20, 9, 12, "scarlet", (1, 2, 3))  # Cushion.
    iso.block(-16, -4, -14, -2, 9, 12, "scarlet", (1, 2, 3))  # Cushion.
    iso.block(-8, 8, -8, 8, 9, 17, "wood", (0, 2, 3))
    iso.slab(-8, 8, -8, 8, 17, lambda a, b, x, y: ("wood", 4 if a + b < 0 else 3))
    tx, ty = iso.p(0, 0, 17)
    s.ellipsoid(tx - 1, ty - 4, 4.5, 3.8, "cream", (2, 3, 4, 5), grain=0, detail=4)
    s.line(tx + 3, ty - 5, tx + 6, ty - 8, ("cream", 3), 1.4, detail=4)
    s.rect(tx - 2, ty - 9, tx + 1, ty - 7, lambda x, y: ("cream", 2), detail=4)
    for cx, cy in (iso.p(-5, 5, 17), iso.p(5, -4, 17)):
        s.rect(cx - 1.5, cy - 3, cx + 2, cy, lambda x, y: ("cream", 4), detail=4)

    # Front posts and lintels.
    for u, v in ((A - 4, A - 4), (A - 4, -W), (-W, A - 4)):
        iso.block(u - 2, u + 2, v - 2, v + 2, 9, 52, "wood", (1, 3, 4))
    iso.wall_v(A - 2, -W - 2, A - 2, 46, 52, textured("wood", 3, "planks", 5))
    iso.wall_u(A - 2, -W - 2, A - 2, 46, 52, textured("wood", 1, "planks", 6))
    # A low railing either side of the entrance.
    iso.wall_v(A - 2, -W, -2, 16, 19, lambda a, b, x, y: ("wood", 3))
    iso.wall_u(A - 2, -W, A - 4, 16, 19, lambda a, b, x, y: ("wood", 1))
    for u in (-W + 10, -W + 22):
        iso.block(u - 1, u + 1, A - 3, A - 1, 9, 19, "wood", (1, 2, 3))

    # Sweeping hip roof with upturned eaves and a jewel finial.
    R = A + 9
    iso.pyramid(-R, R, -R, R, 52, 46, "slate", (4, 2), texture="tiles", lift=7)
    ridge_u = iso.p(R, R, 52)
    apex = iso.p(0, 0, 98)
    s.line(apex[0], apex[1], ridge_u[0], ridge_u[1] + 1, ("slate", 5), 1.6)
    for corner in ((-R, R), (R, -R), (R, R)):
        px, py = iso.p(corner[0], corner[1], 59)
        s.ellipse(px, py, 2.2, 2.2, lambda x, y: ("brass", 3), detail=3)
    s.rect(apex[0] - 1.5, apex[1] - 8, apex[0] + 2, apex[1] + 1, lambda x, y: ("brass", 3 if x < apex[0] else 2))
    s.ellipsoid(apex[0], apex[1] - 10, 3.2, 3.2, "brass", (2, 3, 4, 5), grain=0)

    # A paper lantern hanging from the front eave, glowing warm cream.
    hx, hy = iso.p(R - 8, R - 8, 50)
    s.line(hx, hy, hx, hy + 10, ("iron", 1), 1.0)
    s.ellipse(hx, hy + 18, 6, 8, lambda x, y: ("ember", 4) if ((x - hx + 1) / 4) ** 2 + ((y - hy - 17) / 5) ** 2 < 1
              else ("paper", 3 if (y - hy) % 4 else 1), detail=4)
    s.skip_outline(int(hx - 7), int(hy + 10), int(hx + 3), int(hy + 27))
    s.rect(hx - 3, hy + 9, hx + 4, hy + 11, lambda x, y: ("scarlet", 2), detail=3)
    s.rect(hx - 3, hy + 25, hx + 4, hy + 27, lambda x, y: ("scarlet", 2), detail=3)
    s.line(hx, hy + 27, hx, hy + 32, ("scarlet", 3), 1.2, detail=3)
    moss(s, [(int(iso.p(-A, A, 0)[0]) + 6, G - 12, 2), (int(iso.p(A, -A, 0)[0]) - 8, G - 10, 2)])


# -- observatory -----------------------------------------------------------------------

@item("observatory", size="64x70", seed=5)
def observatory(s: Sprite) -> None:
    base = G - 0.5 - 22
    # Stone plinth ring, then the cream drum in courses.
    cylinder(s, CX, base, 46, 8, round_shade("stone", (1, 2, 3, 4), "stone", 5, course=4, block=0.4))
    drum_top = base - 8 - 64
    cylinder(s, CX, base - 8, 41, 64, round_shade("cream", (1, 2, 3, 4), "stone", 5, course=8, block=0.45))
    # An arched oak door on the sunny side and a glowing window on the shaded one.
    def arch(x0: float, x1: float, y0: float, y1: float, mat_fn, detail: int = 3):
        r = (x1 - x0) / 2
        s.fill(lambda x, y: x0 <= x < x1 and y1 > y and (y >= y0 + r or (x - x0 - r) ** 2 + (y - y0 - r) ** 2 <= r * r),
               (x0, y0, x1, y1), mat_fn, detail)

    arch(CX - 22, CX - 6, base - 6 - 30, base + 12, lambda x, y: ("limestone", 2), 2)
    arch(CX - 20, CX - 8, base - 4 - 28, base + 12,
         lambda x, y: ("wood", 1 if (x - CX) % 4 == 0 else 3 if x < CX - 14 else 2), 3)
    s.put(CX - 10, int(base - 12), ("brass", 4), detail=4)
    arch(CX + 14, CX + 24, base - 54, base - 36, lambda x, y: ("limestone", 1), 2)
    arch(CX + 15.5, CX + 22.5, base - 52.5, base - 37.5, glow_shader(CX + 18, base - 44, 4, 6), 4)
    s.skip_outline(CX + 15, int(base - 53), CX + 23, int(base - 37))
    s.rect(CX + 18, base - 52, CX + 19, base - 37, lambda x, y: ("limestone", 1), detail=3)

    # Cornice, then the patinated copper dome.
    cylinder(s, CX, drum_top + 2, 45, 6, round_shade("limestone", (2, 3, 4, 5)))
    top = drum_top - 4
    rx, ry_up, ry = 43, 44, 21.5

    def dome_inside(x: float, y: float) -> bool:
        nx = (x - CX) / rx
        if abs(nx) > 1:
            return False
        if y <= top:
            return ((y - top) / ry_up) ** 2 + nx * nx <= 1
        return y <= top + ry * math.sqrt(1 - nx * nx)

    def dome(x: int, y: int):
        nx = (x + 0.5 - CX) / rx
        ny = min(0.0, (y + 0.5 - top) / ry_up)
        nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
        d = nx * -0.6 + ny * -0.55 + nz * 0.5
        # Verdigris streaks run down from the ribs.
        streak = hash01(int((nx * 30) // 1), 0, 5)
        d += 0.25 if streak > 0.78 and ny > -0.85 else -0.15 if streak < 0.15 else 0
        tone = 5 if d > 0.75 else 4 if d > 0.45 else 3 if d > 0.1 else 2 if d > -0.25 else 1
        # Ribs: meridians of the dome.
        lat = math.sqrt(max(0.0, 1 - ny * ny))
        for phi in (-1.1, -0.55, 0.55, 1.1):
            if abs(nx - math.sin(phi) * lat) < 0.022:
                tone = max(1, tone - 2)
        return ("copper", tone)

    s.fill(dome_inside, (CX - rx, top - ry_up, CX + rx, top + ry), dome, 1)
    # The observing slit, open toward the viewer, with a brass telescope.
    slit = -0.12

    def slit_inside(x: float, y: float) -> bool:
        ny = min(0.0, (y - top) / ry_up)
        if y > top + ry * 0.9 or y < top - ry_up * 0.96:
            return False
        lat = math.sqrt(max(0.0, 1 - ny * ny))
        center = CX + rx * math.sin(slit) * lat
        return abs(x - center) <= 4.5 * (0.5 + 0.5 * lat)

    s.fill(slit_inside, (CX - 20, top - ry_up, CX + 10, top + ry), lambda x, y: ("navy", 0), 3)
    s.line(CX - 6, top - 2, CX - 30, top - 30, ("brass", 2), 7.0, detail=3)
    s.line(CX - 7, top - 4, CX - 30, top - 32, ("brass", 4), 2.0, detail=3)
    s.ellipse(CX - 31, top - 31, 4.2, 4.2, lambda x, y: ("brass", 3 if x < CX - 31 else 1), detail=3)
    s.ellipse(CX - 31.5, top - 31.5, 2.0, 2.0, lambda x, y: ("navy", 1), detail=4)
    # Finial: a little brass star on a spindle.
    s.line(CX, top - ry_up, CX, top - ry_up - 7, ("brass", 2), 1.6)
    from items.parts import bevelled_star

    bevelled_star(s, CX, top - ry_up - 11, 6, 2.6, "brass", (2, 3, 4, 5), detail=3)
    moss(s, [(CX - 40, int(base) + 4, 3), (CX + 30, int(base) + 10, 2), (CX - 18, int(base) + 14, 2)])


# -- windmill --------------------------------------------------------------------------

@item("windmill", size="64x70", seed=7)
def windmill(s: Sprite) -> None:
    r_bottom, r_top, height = 36, 23, 96
    base = G - 0.5 - r_bottom / 2
    top_y = base - height

    def radius(y: float) -> float:
        t = clamp01((base - y) / height)
        return r_bottom + (r_top - r_bottom) * t

    def inside(x: float, y: float) -> bool:
        if y > base + r_bottom / 2 or y < top_y - r_top / 2:
            return False
        r = radius(min(y, base))
        nx = (x - CX) / r
        if abs(nx) > 1:
            return False
        k = r / 2 * math.sqrt(1 - nx * nx)
        return top_y - k <= y <= base + k if y > base else True

    def tower(x: int, y: int):
        r = radius(min(y + 0.5, base))
        nx = max(-1.0, min(1.0, (x + 0.5 - CX) / r))
        k = r / 2 * math.sqrt(1 - nx * nx)
        z = base + k - (y + 0.5)
        d = -nx * 0.95 + 0.25 - (0.25 if nx > 0.55 else 0)
        if z < 30:
            ramp = "stone"
            t = (1, 2, 3, 4)[min(3, int(clamp01((d + 1) / 2) * 4))]
            row = int(z // 6)
            ang = math.asin(nx)
            if z % 6 < 1 or (ang + (row % 2) * 0.2) % 0.4 < 0.05:
                t -= 1
            elif hash01(int((ang + (row % 2) * 0.2) // 0.4), row, 7) > 0.82:
                t += 1
            return (ramp, max(0, t))
        t = (1, 2, 3, 4)[min(3, int(clamp01((d + 1) / 2) * 4))]
        if hash01(int(nx * 9), int(z // 5), 7) > 0.92:
            t -= 1
        return ("cream", t)

    s.fill(inside, (CX - r_bottom, top_y - r_top, CX + r_bottom, base + r_bottom / 2), tower)
    # Stone band, door and two small windows.
    for x in range(CX - r_bottom, CX + r_bottom):
        y = int(base - 30 + (r_bottom - 2) / 2 * math.sqrt(max(0.0, 1 - ((x - CX) / (r_bottom - 2)) ** 2)))
        s.mark(x, y, ("stone", 4 if x < CX else 2), 2)
        s.mark(x, y + 1, ("stone", 1), 2)
    s.fill(lambda x, y: CX - 20 <= x < CX - 6 and (y >= base - 14 or (x - CX + 13) ** 2 + (y - base + 14) ** 2 <= 49)
           and y < base + 12, (CX - 20, base - 22, CX - 6, base + 12),
           lambda x, y: ("wood", 1 if (x - CX) % 4 == 0 else 3 if x < CX - 13 else 2), 3)
    s.put(CX - 8, int(base + 2), ("brass", 4), detail=4)
    for wx, wy in ((CX - 10, base - 52), (CX + 8, base - 74)):
        s.rect(wx - 4, wy - 5, wx + 4, wy + 5, lambda x, y: ("wood", 1), detail=3)
        s.rect(wx - 3, wy - 4, wx + 3, wy + 4, glow_shader(wx - 1, wy - 1, 3, 4, 3), detail=4)
        s.rect(wx, wy - 4, wx + 1, wy + 4, lambda x, y: ("wood", 1), detail=3)
    # A shingled cap.
    iso = Iso(s, front=r_bottom)
    iso.cone(CX, top_y + 2, r_top + 5, 30, "wood", (1, 2, 3, 4))
    s.ellipsoid(CX + 1, top_y - 30, 3, 3, "brass", (2, 3, 4), grain=0)

    # Sails: four lattice frames with canvas, on a plane facing the sun.
    hub_v, hub_z = 22, height + 8

    def sail_shader(a: float, b: float, x: int, y: int):
        if b < 1.4 or b > 12.6 or a % 8 < 1.3:
            return ("wood", 3 if b > 7 else 2)
        if a > 34:
            # Reefed toward the tip: the open lattice shows the sky.
            return ("wood", 2) if abs(b - 7) < 0.8 else None
        return ("cream", 4 if b < 8 else 3)

    for k, angle in enumerate((70, 160, 250, 340)):
        rad = math.radians(angle)
        du, dz = math.cos(rad), math.sin(rad)
        pu, pz = -math.sin(rad), math.cos(rad)
        origin = (du * 10, hub_v, hub_z + dz * 10)
        e1 = (du, 0, dz)
        e2 = (pu, 0, pz)
        # Stock (arm) first, then the frame beside it.
        iso.face(origin, e1, e2, [(-10, -1.5), (54, -1.5), (54, 1.5), (-10, 1.5)],
                 lambda a, b, x, y: ("wood", 2 if b < 0 else 1))
        iso.face(origin, e1, e2, [(8, 1.5), (52, 1.5), (52, 14), (8, 14)], sail_shader)
    hx, hy = iso.p(0, hub_v, hub_z)
    s.ellipse(hx, hy, 5, 5, lambda x, y: ("wood", 3 if x < hx else 1), detail=3)
    s.ellipse(hx - 0.5, hy - 0.5, 2, 2, lambda x, y: ("brass", 4), detail=4)
    moss(s, [(CX - 30, int(base) + 6, 3), (CX + 26, int(base) + 10, 2)])


# -- clocktower ------------------------------------------------------------------------

@item("clocktower", size="64x70", seed=11)
def clocktower(s: Sprite) -> None:
    A = 22
    iso = Iso(s, front=2 * A + 4)
    # Stone plinth step, stone lower storey, timber-framed upper storey.
    iso.block(-A - 2, A + 2, -A - 2, A + 2, 0, 5, "stone", (1, 3, 4), texture="stone")
    iso.block(-A, A, -A, A, 5, 38, "limestone", (1, 3, 4), texture="stone")

    def timber(base_tone: int, light: bool):
        def shader(a: float, b: float, x: int, y: int):
            if a < 3 or a > 2 * A - 3 or b < 41 or b > 84 or abs(b - 62) < 1.6:
                return ("wood", 2 if light else 1)
            if abs((a - 3) - (b - 41) * 0.85) < 1.4 and b < 62 or abs((2 * A - 3 - a) - (b - 41) * 0.85) < 1.4 and b < 62:
                return ("wood", 2 if light else 1)
            return ("cream", base_tone)
        return shader

    iso.wall_u(A, -A, A, 38, 86, timber(2, False))
    iso.wall_v(A, -A, A, 38, 86, timber(4, True))
    iso.slab(-A, A, -A, A, 86, lambda a, b, x, y: ("wood", 3))
    # Jettied cornice.
    iso.block(-A - 3, A + 3, -A - 3, A + 3, 86, 91, "wood", (1, 3, 4), texture="planks")

    # The clocks: glowing cream faces with brass rings, ticks and hands at ten past two.
    def clock(cu: float, cz: float, r: float, lit: bool):
        def shader(a: float, b: float, x: int, y: int):
            du, dz = a - cu, b - cz
            d = math.hypot(du, dz)
            if d > r:
                return None
            if d > r - 2.2:
                return ("brass", (4 if du + dz > 0 else 2) if lit else (3 if du + dz > 0 else 1))
            ang = math.atan2(dz, du)
            if d > r - 4.6 and abs((ang / (math.pi / 6)) - round(ang / (math.pi / 6))) < 0.12:
                return ("wood", 0)
            for hand_ang, length in ((math.radians(30), r * 0.45), (math.radians(160), r * 0.72)):
                hx, hz = math.cos(hand_ang), math.sin(hand_ang)
                proj = du * hx + dz * hz
                if 0 <= proj <= length and abs(du * hz - dz * hx) < 1.0:
                    return ("brass", 1)
            return ("cream", (5 if d < r * 0.55 else 4) if lit else 3)
        return shader

    iso.wall_v(A + 0.5, -A, A, 48, 80, clock(A, 64, 14.5, True), detail=4)
    s.skip_outline(*map(int, (iso.p(-A, A, 80)[0], iso.p(-A, A, 80)[1] - 4, iso.p(A, A, 48)[0], iso.p(A, A, 48)[1] + 2)))
    iso.wall_u(A + 0.5, -A, A, 52, 76, clock(A, 64, 11, False), detail=3)

    # Arched door and a slit window in the stone storey.
    def door(a: float, b: float, x: int, y: int):
        da = a - 13
        if b > 28 or abs(da) > 7 or (b > 22 and (da ** 2 + (b - 22) ** 2) > 49):
            return None
        if abs(da) > 5.5 or ((b > 22) and da ** 2 + (b - 22) ** 2 > 30):
            return ("limestone", 1)
        return ("wood", 1 if int(da + 6) % 4 == 0 else 3)

    iso.wall_v(A + 0.4, -A, A, 5, 30, door, detail=3)
    iso.wall_u(A + 0.4, -A, A, 16, 30, lambda a, b, x, y: ("wood", 0) if abs(a - 22) < 2 else None, detail=3)

    # Belfry: open arches with a brass bell inside.
    iso.block(-A + 2, A - 2, -A + 2, A - 2, 91, 112, "limestone", (1, 3, 4), texture="stone")

    def belfry(a: float, b: float, x: int, y: int):
        for c in (11, 29):
            if abs(a - c) < 6 and (b < 104 or (a - c) ** 2 + (b - 104) ** 2 < 36) and b > 94:
                return ("navy", 0)
        return None

    iso.wall_v(A - 1.6, -A + 2, A - 2, 91, 112, belfry, detail=3)
    iso.wall_u(A - 1.6, -A + 2, A - 2, 91, 112, belfry, detail=3)
    bx, by = iso.p(4, 8, 100)
    s.ellipse(bx, by - 1, 4, 4.5, lambda x, y: ("brass", 4 if x < bx else 2), detail=4)
    # The pitched slate spire and a brass finial.
    R = A + 3
    iso.pyramid(-R, R, -R, R, 112, 52, "slate", (4, 2), texture="slate", lift=2)
    apex = iso.p(0, 0, 164)
    s.line(apex[0], apex[1], apex[0], apex[1] - 10, ("brass", 3), 1.6)
    s.ellipsoid(apex[0], apex[1] - 4, 2.5, 2.5, "brass", (2, 3, 4, 5), grain=0)
    s.poly([(apex[0] + 1, apex[1] - 10), (apex[0] + 8, apex[1] - 8), (apex[0] + 1, apex[1] - 6)],
           lambda x, y: ("brass", 3))
    moss(s, [(int(iso.p(-A, A, 0)[0]) + 6, G - 16, 2), (int(iso.p(A, A, 0)[0]) + 8, G - 6, 2)])


# -- dovecote tower --------------------------------------------------------------------

@item("dovecote-tower", size="64x70", seed=13)
def dovecote_tower(s: Sprite) -> None:
    R = 34
    iso = Iso(s, front=R * (math.cos(math.pi / 8) + math.sin(math.pi / 8)))
    H = 66

    def wall(k: int, light: float):
        base_tone = 4 if light > 0.45 else 3 if light > -0.1 else 2

        def shader(a: float, b: float, x: int, y: int):
            length = 2 * R * math.sin(math.pi / 8)
            if b < 16:
                tone = base_tone - (1 if base_tone > 2 else 0)
                return textured("terracotta", tone, "brick", 13)(a, b, x, y)
            if abs(b - 40) < 2.2:
                return ("limestone", base_tone + 1 if b > 54 else base_tone - 1)
            # Rows of tiny arched roost holes with little ledges.
            for row in (28, 54):
                for hole in (length * 0.3, length * 0.7):
                    da, db = a - hole, b - row
                    if abs(da) < 2.6 and (-4 < db < 2 or (db >= 2 and da * da + (db - 2) ** 2 < 7)):
                        return ("navy", 0)
                    if abs(da) < 3.6 and -6 < db <= -4:
                        return ("limestone", base_tone)
            t = base_tone
            if hash01(int(a // 5), int(b // 4), 13 + k) > 0.9:
                t -= 1
            return ("cream", t)

        return shader

    prism(s, iso, 8, R, 0, H, wall)
    # Octagonal terracotta cap with a little lantern cupola.
    verts = []
    Rr = R + 9
    for k in range(8):
        a = math.radians(22.5 + k * 45)
        verts.append((Rr * math.cos(a), Rr * math.sin(a)))
    apex = (0, 0, H + 40)
    faces = []
    for k in range(8):
        (u0, v0), (u1, v1) = verts[k], verts[(k + 1) % 8]
        mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
        if mu + mv <= -6:
            continue
        n = math.hypot(mu, mv)
        light = (-mu * 0.45 + mv * 0.9) / n
        faces.append((mu + mv, (u0, v0), (u1, v1), light))
    for _, (u0, v0), (u1, v1), light in sorted(faces):
        tone = 5 if light > 0.6 else 4 if light > 0.1 else 3 if light > -0.4 else 2
        p0, p1, pa = iso.p(u0, v0, H), iso.p(u1, v1, H), iso.p(*apex)

        def tiles(x: int, y: int, tone=tone, p0=p0, p1=p1, pa=pa):
            # Courses parallel to the eave.
            t = ((y + 0.5) - pa[1]) / max(1.0, (p0[1] + p1[1]) / 2 - pa[1])
            tt = tone - (1 if (t * 9) % 1 > 0.8 else 0)
            col = ((x + 0.5 - pa[0]) / max(0.2, t + 0.05)) % 6
            if col < 1:
                tt -= 1
            return ("terracotta", max(1, tt))

        s.poly([p0, p1, pa], tiles)
    # Cupola.
    cx, cy = iso.p(0, 0, H + 36)
    s.rect(cx - 5, cy - 10, cx + 6, cy + 2, lambda x, y: ("cream", 4 if x < cx + 1 else 2))
    s.rect(cx - 2, cy - 7, cx + 2, cy - 1, lambda x, y: ("navy", 0), detail=3)
    s.poly([(cx - 8, cy - 9), (cx + 9, cy - 9), (cx + 0.5, cy - 20)], lambda x, y: ("terracotta", 4 if x < cx else 2))
    s.line(cx + 0.5, cy - 20, cx + 0.5, cy - 26, ("iron", 2), 1.2)
    # Doves on the ledge and the roof.
    for u, v, z, facing in ((R * 0.2, R * 0.95, 43, -1), (R * 0.85, R * 0.4, 43, 1)):
        x, y = iso.p(u, v, z)
        dove(s, x, y - 2, facing)
    x, y = iso.p(Rr * 0.5, Rr * 0.6, H + 10)
    dove(s, x - 4, y - 4, -1)
    dove(s, cx + 10, cy - 10, 1)
    moss(s, [(CX - 34, G - 26, 2), (CX + 30, G - 24, 2)])


# -- greenhouse ------------------------------------------------------------------------

@item("greenhouse", size="64x70", seed=17)
def greenhouse(s: Sprite) -> None:
    A, B = 34, 20
    iso = Iso(s, front=A + B)
    EAVE, RIDGE, SILL = 46, 70, 11

    def frames(ramp_tone, a: float, b: float, pane: float = 11.0):
        return a % pane < 1.6 or b < SILL + 1.5 or b > EAVE - 1.5

    # Interior back walls (seen through the glass): dim glass and frames.
    iso.wall_v(-B, -A, A, SILL, EAVE, lambda a, b, x, y: ("wood", 1) if frames(0, a, b) else ("glass", 1))
    iso.wall_u(-A, -B, B, SILL, [(2 * B, EAVE), (B, RIDGE - 2), (0, EAVE)],
               lambda a, b, x, y: ("wood", 1) if a % 10 < 1.4 else ("glass", 1))
    iso.slab(-A, A, -B, B, SILL, lambda a, b, x, y: ("terracotta", 1))
    # Lush interior: potted palms, ferns and climbers, warm and misty.
    for u, v, r, h in ((-22, -6, 13, 30), (-2, -8, 15, 40), (18, -6, 12, 28), (-12, 8, 9, 18), (12, 9, 8, 16)):
        px, py = iso.p(u, v, SILL)
        s.rect(px - 4, py - 7, px + 5, py + 1, lambda x, y: ("terracotta", 3 if x < px else 2))
        canopy(s, [(px - r * 0.4, py - h * 0.55, r * 0.6), (px + r * 0.45, py - h * 0.5, r * 0.55),
                   (px, py - h * 0.85, r * 0.6)], "palm", (1, 2, 3, 4), seed=u + 40, leaf=2.4)
    # Front glass: panes take a misty tint of whatever grows behind them.

    def glass(lit: bool):
        def shader(a: float, b: float, x: int, y: int):
            if frames(0, a, b) or (b > 27 and b < 29):
                return ("wood", 4 if lit else 2)
            behind = s.get(x, y)
            streak = (a * 0.8 - b) % 22 < 3.5
            if behind is not None and behind[0] in ("palm", "terracotta"):
                tone = min(4, behind[1] + 1)
                return (behind[0], tone)
            return ("glass", (5 if streak else 4) if lit else (3 if streak else 2))
        return shader

    # Brick sill walls.
    iso.wall_u(A, -B, B, 0, SILL, textured("terracotta", 2, "brick", 17))
    iso.wall_v(B, -A, A, 0, SILL, textured("terracotta", 4, "brick", 18))
    iso.slab(-A, A, B - 2, B, SILL, lambda a, b, x, y: ("limestone", 4))
    iso.wall_v(B, -A, A, SILL, EAVE, glass(True))
    # Gable end with a glazed door.
    def gable(a: float, b: float, x: int, y: int):
        if abs(a - B) < 8 and b < 38 and b > SILL - 11:
            if abs(a - B) > 6.4 or b > 36.4 or abs(a - B) < 0.8:
                return ("wood", 2)
            return ("glass", 3) if b > 22 else ("wood", 3)
        if a % 10 < 1.4 or b > EAVE - 1.5 and b < EAVE + 0.5:
            return ("wood", 2)
        behind = s.get(x, y)
        if behind is not None and behind[0] == "palm":
            return ("palm", min(3, behind[1] + 1))
        return ("glass", 2 if (a - b) % 20 > 3 else 3)

    iso.wall_u(A, -B, B, SILL, [(2 * B, EAVE), (B, RIDGE), (0, EAVE)], gable)
    iso.wall_u(A + 0.3, B - 28, B - 12, 0, 12, lambda a, b, x, y: None)
    # The pitched glass roof, lit, with glazing bars and a crested ridge.

    def roof(a: float, b: float, x: int, y: int):
        if a % 11 < 1.6 or b < 1.5:
            return ("wood", 4)
        behind = s.get(x, y)
        streak = (a - b * 1.6) % 26 < 4
        if behind is not None and behind[0] == "palm":
            return ("palm", min(4, behind[1] + 2))
        return ("glass", 5 if streak else 4)

    length = math.hypot(B, RIDGE - EAVE)
    iso.face((-A, B, EAVE), (1, 0, 0), (0, -B / length, (RIDGE - EAVE) / length),
             [(0, 0), (2 * A, 0), (2 * A, length), (0, length)], roof)
    r0, r1 = iso.p(-A, 0, RIDGE), iso.p(A, 0, RIDGE)
    s.line(r0[0], r0[1] - 1, r1[0], r1[1] - 1, ("wood", 3), 2.2)
    for k in range(9):
        t = k / 8
        x, y = r0[0] + (r1[0] - r0[0]) * t, r0[1] + (r1[1] - r0[1]) * t
        s.ellipse(x, y - 3.5, 1.4, 1.6, lambda px, py: ("iron", 2), detail=2)
    s.ellipsoid(r1[0], r1[1] - 5, 2.4, 2.4, "brass", (2, 3, 4), grain=0)
    # Terracotta pots and a watering can by the door.
    for u, v in ((A + 6, B - 4), (A + 6, -B + 8)):
        px, py = iso.p(u, v, 0)
        s.rect(px - 4, py - 7, px + 5, py, lambda x, y: ("terracotta", 4 if x < px else 2), detail=2)
        canopy(s, [(px, py - 10, 5)], "spring", (2, 3, 4), seed=u, leaf=2, backing=0)
    moss(s, [(int(iso.p(-A, B, 0)[0]) + 8, G - 14, 2)])


# -- Wave 2 landmark buildings -----------------------------------------------------------

from items.craft import glow  # noqa: E402

def shingle_face(ramp: str, tone: int, row: float = 5.0, seed: int = 1, lip: bool = True):
    """Face shader for shingle or tile courses running along ``a``, stacked up ``b``."""

    def shader(a: float, b: float, x: int, y: int):
        r = int(b // row)
        stag = (r % 2) * 4
        t = tone
        if lip and b % row < 1:
            t -= 1
        elif (a + stag) % 8 < 1:
            t -= 1
        elif hash01(int((a + stag) // 8), r, seed) > 0.85:
            t += 1
        return (ramp, max(0, t))

    return shader


def gable_roof(iso: Iso, A: float, B: float, eave: float, ridge: float, ramp: str, tones=(4, 2, 1),
               over: float = 5, end_wall=None) -> None:
    """A pitched roof with its ridge along ``u``: the gable end (``end_wall`` shader, boxed out
    under the eaves) on ``u = A``, then the sunlit front slope. Eaves overhang by ``over``."""
    lit, shade, back = tones
    L = math.hypot(B + over, ridge - eave)
    width = 2 * A + over
    if end_wall is not None:
        iso.wall_u(A, -B - over, B + over, eave - 1, [(2 * (B + over), eave), (B + over, ridge), (0, eave)],
                   end_wall)
    iso.face((-A - over, B + over, eave), (1, 0, 0), (0, -(B + over) / L, (ridge - eave) / L),
             [(0, 0), (width, 0), (width, L), (0, L)], shingle_face(ramp, lit, seed=iso.s.seed + 1))
    # Barge boards along the gable end and a ridge cap.
    pts = [iso.p(A, B + over, eave), iso.p(A, 0, ridge), iso.p(A, -B - over, eave)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        iso.s.line(x0, y0, x1, y1, (ramp, shade), 2.6)
    r0, r1 = iso.p(-A - over, 0, ridge), iso.p(A, 0, ridge)
    iso.s.line(r0[0], r0[1] - 0.5, r1[0], r1[1] - 0.5, (ramp, lit + 1), 2.0)
    del back


# -- bandstand ---------------------------------------------------------------------------

@item("bandstand", size="64x70", seed=19)
def bandstand(s: Sprite) -> None:
    R = 42
    iso = Iso(s, front=R * (math.cos(math.pi / 8) + math.sin(math.pi / 8)) + 2)
    DECK, EAVE = 14, 62
    verts = [(R * math.cos(math.radians(22.5 + k * 45)), R * math.sin(math.radians(22.5 + k * 45))) for k in range(8)]

    # Stone plinth with an octagonal timber deck.
    def plinth(k: int, light: float):
        tone = 4 if light > 0.45 else 3 if light > -0.1 else 2
        return lambda a, b, x, y: textured("stone", tone, "stone", 19 + k)(a, b, x, y)

    prism(s, iso, 8, R, 0, DECK, plinth)
    top = [iso.p(u, v, DECK) for u, v in verts]
    s.poly(top, lambda x, y: ("wood", 3 if (x + y * 2) % 9 else 2))
    # Front steps.
    iso.block(R * 0.6, R * 0.6 + 10, R * 0.2, R * 0.6, 0, 7, "stone", (1, 3, 4), texture="stone")
    # Posts: the far ones first, a music stand inside, then the near ones with balustrades.
    posts = [(u * 0.9, v * 0.9) for u, v in verts]
    order = sorted(range(8), key=lambda k: posts[k][0] + posts[k][1])
    for k in order[:4]:
        u, v = posts[k]
        iso.block(u - 2, u + 2, v - 2, v + 2, DECK, EAVE, "cream", (2, 3, 4))
    mx, my = iso.p(-4, -4, DECK)
    s.line(mx, my, mx, my - 22, ("iron", 2), 1.4)
    s.poly([(mx - 7, my - 30), (mx + 7, my - 28), (mx + 6, my - 20), (mx - 6, my - 22)], lambda x, y: ("iron", 3))
    s.rect(mx - 5, my - 29, mx + 5, my - 24, lambda x, y: ("cream", 5), detail=3)
    # Balustrade on the near edges (the entrance edge is left open).
    for k in range(8):
        (u0, v0), (u1, v1) = posts[k], posts[(k + 1) % 8]
        if (u0 + u1) + (v0 + v1) <= 0 or k == 0:
            continue
        length = math.hypot(u1 - u0, v1 - v0)
        e1 = ((u1 - u0) / length, (v1 - v0) / length, 0)
        light = (-(u0 + u1) * 0.45 + (v0 + v1) * 0.9) / (2 * R)

        def rail(a: float, b: float, x: int, y: int, light=light):
            tone = 4 if light > 0.3 else 3 if light > -0.2 else 2
            if b > DECK + 13:
                return ("cream", tone + 1)
            if b < DECK + 2:
                return ("cream", tone - 1)
            return ("cream", tone) if a % 5 < 2 else None

        iso.face((u0, v0, 0), e1, (0, 0, 1), [(0, DECK), (length, DECK), (length, DECK + 15), (0, DECK + 15)], rail)
    for k in order[4:]:
        u, v = posts[k]
        iso.block(u - 2.5, u + 2.5, v - 2.5, v + 2.5, DECK, EAVE, "cream", (2, 4, 5))
    # Fascia band under the eaves.
    for k in range(8):
        (u0, v0), (u1, v1) = verts[k], verts[(k + 1) % 8]
        if (u0 + u1) + (v0 + v1) <= -2:
            continue
        length = math.hypot(u1 - u0, v1 - v0)
        e1 = ((u1 - u0) / length, (v1 - v0) / length, 0)
        light = (-(u0 + u1) * 0.45 + (v0 + v1) * 0.9) / (2 * R)
        iso.face((u0, v0, 0), e1, (0, 0, 1), [(0, EAVE), (length, EAVE), (length, EAVE + 6), (0, EAVE + 6)],
                 lambda a, b, x, y, l=light: ("scarlet", 3 if l > 0.2 else 2))
    # An octagonal verdigris copper roof.
    Rr = R + 8
    rverts = [(Rr * math.cos(math.radians(22.5 + k * 45)), Rr * math.sin(math.radians(22.5 + k * 45))) for k in range(8)]
    apex = iso.p(0, 0, EAVE + 46)
    faces = []
    for k in range(8):
        (u0, v0), (u1, v1) = rverts[k], rverts[(k + 1) % 8]
        mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
        if mu + mv <= -6:
            continue
        light = (-mu * 0.45 + mv * 0.9) / math.hypot(mu, mv)
        faces.append((mu + mv, (u0, v0), (u1, v1), light))
    for _, (u0, v0), (u1, v1), light in sorted(faces):
        tone = 5 if light > 0.6 else 4 if light > 0.1 else 3 if light > -0.4 else 2
        p0, p1 = iso.p(u0, v0, EAVE + 6), iso.p(u1, v1, EAVE + 6)

        def seams(x: int, y: int, tone=tone, p0=p0, p1=p1):
            t = ((y + 0.5) - apex[1]) / max(1.0, (p0[1] + p1[1]) / 2 - apex[1])
            col = ((x + 0.5 - apex[0]) / max(0.2, t + 0.05)) % 9
            return ("copper", max(1, tone - (1 if col < 1.2 else 0)))

        s.poly([p0, p1, apex], seams)
    # Warm string lights swagged under the eaves.
    for k in range(8):
        (u0, v0), (u1, v1) = verts[k], verts[(k + 1) % 8]
        if (u0 + u1) + (v0 + v1) <= 0:
            continue
        for j in range(1, 6):
            t = j / 6
            x, y = iso.p(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, EAVE - 2 - 5 * math.sin(math.pi * t))
            s.ellipse(x, y, 1.8, 1.8, lambda px, py: ("ember", 4), detail=4)
            s.skip_outline(int(x) - 2, int(y) - 2, int(x) + 3, int(y) + 3)
    # Finial with a little pennant.
    s.line(apex[0], apex[1], apex[0], apex[1] - 14, ("brass", 3), 1.6)
    s.ellipsoid(apex[0], apex[1] - 2, 3, 3, "brass", (2, 3, 4, 5), grain=0)
    s.poly([(apex[0] + 1, apex[1] - 14), (apex[0] + 11, apex[1] - 11), (apex[0] + 1, apex[1] - 8)],
           lambda x, y: ("scarlet", 3))
    moss(s, [(CX - 40, G - 22, 2), (CX + 36, G - 18, 2)])


# -- treehouse ---------------------------------------------------------------------------

@item("treehouse", size="64x70", seed=23)
def treehouse(s: Sprite) -> None:
    from items.flora import branch, trunk

    # The back of the crown.
    canopy(s, [(48, 52, 26), (96, 36, 32), (146, 50, 26), (70, 30, 22), (124, 28, 22)], "oak", (1, 2, 3, 4),
           seed=23, leaf=3.0)
    # A stout trunk with root flare, and limbs reaching up into the crown.
    trunk(s, CX, 70, G, 22, 30, flare=12, seed=23)
    branch(s, CX - 6, 96, 52, 58, 10, 5)
    branch(s, CX + 6, 92, 142, 56, 10, 5)
    branch(s, CX, 80, CX + 4, 40, 10, 6)
    # The hut on its platform, raised into the boughs.
    iso = Iso(s, front=60, ground=G - 66)
    A, B = 34, 26
    iso.block(-A, A, -B, B, -8, 0, "wood", (1, 2, 3), texture="planks")
    iso.slab(-A, A, -B, B, 0, textured("wood", 3, "planks", 23))
    a, b = 24, 18
    iso.block(-a, a, -b, b, 0, 36, "wood", (1, 3, 4), texture="planks")

    def front(a_: float, b_: float, x: int, y: int):
        if 8 < a_ < 20 and b_ < 26:
            return ("wood", 0) if a_ < 18.5 and b_ < 24.5 else ("wood", 2)
        if 30 < a_ < 42 and 14 < b_ < 28:
            if abs(a_ - 36) < 0.8 or abs(b_ - 21) < 0.8:
                return ("wood", 1)
            return glow(0, 0, 1, 1)(0, 0)
        return None

    iso.wall_v(b + 0.4, -a, a, 0, 36, front, detail=3)
    iso.wall_u(a + 0.4, -b, b, 16, 30, lambda a_, b_, x, y: ("ember", 3) if 12 < a_ < 24 and 18 < b_ < 28 else None,
               detail=3)
    gable_roof(iso, a, b, 36, 62, "scarlet", (3, 1, 1), over=6,
               end_wall=lambda a_, b_, x, y: ("wood", 2 if (a_ // 5) % 2 else 1))
    # A railing round the platform's near edges.
    for u0, v0, u1, v1 in ((-A, B, A, B), (A, -B, A, B)):
        for t in range(0, 11):
            pu, pv = u0 + (u1 - u0) * t / 10, v0 + (v1 - v0) * t / 10
            x0, y0 = iso.p(pu, pv, 0)
            s.line(x0, y0, x0, y0 - 12, ("wood", 3), 1.6)
        p0, p1 = iso.p(u0, v0, 12), iso.p(u1, v1, 12)
        s.line(p0[0], p0[1], p1[0], p1[1], ("wood", 4), 2.2)
    # Leafy clumps at the sides, in front of the limbs but clear of the hut.
    canopy(s, [(22, 80, 18), (172, 76, 16)], "oak", (1, 2, 3, 4, 5), seed=29, leaf=3.0)
    # A rope ladder hanging from the platform to the grass.
    top = iso.p(-6, B, -8)
    for dx in (0, 12):
        s.line(top[0] + dx, top[1], top[0] + dx + 2, G - 3, ("cream", 3), 1.2)
    for k in range(1, 12):
        y = top[1] + k * (G - 3 - top[1]) / 12
        s.line(top[0] + 0.2 * k / 12, y, top[0] + 12 + 0.2, y, ("wood", 3), 2.0)
    moss(s, [(CX - 20, G - 8, 3), (CX + 22, G - 6, 2)])


# -- kiln workshop -----------------------------------------------------------------------

@item("kiln-workshop", size="64x70", seed=29)
def kiln_workshop(s: Sprite) -> None:
    A, B = 34, 24
    iso = Iso(s, front=A - 14 + B + 1, cx=CX - 12)
    STONE, EAVE, RIDGE = 22, 46, 74
    # The brick bottle kiln built into the right end of the workshop.
    kx, ky = iso.p(A - 6, 2, 0)
    cylinder(s, kx + 18, ky + 2, 24, 44, round_shade("terracotta", (1, 2, 3, 4), "stone", 29, course=4, block=0.3))

    def neck(x: float, y: float) -> bool:
        t = (ky - 40 - y) / 70
        if not 0 <= t <= 1:
            return False
        w = 24 - 14 * math.sin(min(1.0, t * 1.4) * math.pi / 2)
        return abs(x - kx - 18) <= w

    def bricks(x: int, y: int):
        t = (ky - 40 - y) / 70
        w = 24 - 14 * math.sin(min(1.0, t * 1.4) * math.pi / 2)
        nx = (x + 0.5 - kx - 18) / w
        tone = 4 if nx < -0.4 else 3 if nx < 0.3 else 2
        if y % 4 == 0 or (x + (y // 4) % 2 * 3) % 6 == 0:
            tone -= 1
        return ("terracotta", tone)

    s.fill(neck, (kx - 8, ky - 112, kx + 44, ky - 38), bricks)
    s.ellipse(kx + 18, ky - 110, 10, 3, lambda x, y: ("terracotta", 1))
    s.ellipse(kx + 18, ky - 110, 7, 2, lambda x, y: ("ember", 3), detail=3)
    # Firebox arch glowing at the kiln's foot.
    fx, fy = kx + 12, ky - 2
    s.fill(lambda x, y: y < fy and ((x - fx) / 9) ** 2 + ((y - fy) / 14) ** 2 <= 1, (fx - 9, fy - 14, fx + 9, fy),
           glow(fx, fy - 3, 9, 12), detail=3)
    s.skip_outline(int(fx - 9), int(fy - 14), int(fx + 9), int(fy))
    # Workshop: fieldstone lower storey, timber-framed plaster above.
    iso.block(-A, A - 14, -B, B, 0, STONE, "stone", (1, 3, 4), texture="stone")

    def framed(tone: int, light: bool):
        def shader(a: float, b: float, x: int, y: int):
            if b < STONE + 2 or b > EAVE - 2 or a % 16 < 2:
                return ("wood", 2 if light else 1)
            if abs((a % 16) - (b - STONE) * 0.6) < 1.2:
                return ("wood", 2 if light else 1)
            return ("cream", tone)
        return shader

    iso.wall_u(A - 14, -B, B, STONE, EAVE, framed(2, False))
    iso.wall_v(B, -A, A - 14, STONE, EAVE, framed(4, True))

    # Door, window and a pottery shelf by the door.
    def front(a: float, b: float, x: int, y: int):
        if 26 < a < 38 and b < 32:
            return ("wood", 1) if a < 27.5 or a > 36.5 or b > 30.5 else ("wood", 3 if int(a) % 4 else 2)
        if 46 < a < 58 and 28 < b < 40:
            return ("wood", 1) if abs(a - 52) < 0.8 or abs(b - 34) < 0.8 else ("ember", 3)
        return None

    iso.wall_v(B + 0.4, -A, A - 14, 0, 44, front, detail=3)
    for k, (a0, z) in enumerate(((8, 10), (8, 22))):
        p0, p1 = iso.p(-A + a0, B + 3, z), iso.p(-A + a0 + 16, B + 3, z)
        s.line(p0[0], p0[1], p1[0], p1[1], ("wood", 3), 2.4)
        for j, ramp in enumerate(("terracotta", "copper", "cream")):
            x, y = iso.p(-A + a0 + 3 + j * 5, B + 3, z)
            h = 6 + (j + k) % 3 * 2
            s.rect(x - 2, y - h, x + 2, y - 1, lambda px, py, r=ramp, x=x: (r, 4 if px < x else 3), detail=3)
            s.rect(x - 1, y - h - 1, x + 1, y - h, lambda px, py, r=ramp: (r, 2), detail=3)
    gable_roof(iso, A - 14, B, EAVE, RIDGE, "slate", (4, 2, 2), over=5,
               end_wall=lambda a, b, x, y: ("wood", 2 if int(a) % 6 else 1))
    moss(s, [(int(iso.p(-A, B, 0)[0]) + 6, G - 14, 2)])


# -- garden shed -------------------------------------------------------------------------

@item("garden-shed", size="64x70", seed=31)
def garden_shed(s: Sprite) -> None:
    A, B = 30, 22
    iso = Iso(s, front=A + B + 2)
    EAVE, RIDGE = 44, 72
    iso.block(-A - 2, A + 2, -B - 2, B + 2, 0, 4, "stone", (1, 3, 4), texture="stone")
    iso.wall_u(A, -B, B, 4, EAVE, shingle_face("wood", 2, row=6, seed=31))
    iso.wall_v(B, -A, A, 4, EAVE, shingle_face("wood", 3, row=6, seed=32))

    # A half-open plank door showing tools in the dark, and a window with a flower box.
    def door(a: float, b: float, x: int, y: int):
        if 32 < a < 48 and 4 < b < 34:
            if a < 33.5 or a > 46.5 or b > 32.5:
                return ("terracotta", 2)
            if 36 < a < 38 and 10 < b < 30:
                return ("iron", 2)
            if 41 < a < 43 and 8 < b < 28:
                return ("wood", 3)
            return ("wood", 0)
        if 10 < a < 24 and 20 < b < 34:
            if abs(a - 17) < 0.8 or abs(b - 27) < 0.8 or a < 11 or a > 23 or b > 33:
                return ("cream", 4)
            return ("glass", 3 if (a - b) % 9 < 2 else 2)
        return None

    iso.wall_v(B + 0.4, -A, A, 0, 40, door, detail=3)
    # The door leaf swung outward, in sage paint.
    hinge = A - 15 - 3
    iso.face((-A + 48, B, 4), (0.5, 0.86, 0), (0, 0, 1), [(0, 0), (15, 0), (15, 30), (0, 30)],
             lambda a, b, x, y: ("olive", 4 if int(a) % 5 else 3), detail=2)
    del hinge
    # Flower box under the window.
    p0, p1 = iso.p(-A + 8, B + 3, 18), iso.p(-A + 26, B + 3, 18)
    s.line(p0[0], p0[1], p1[0], p1[1], ("terracotta", 3), 4.0)
    for j in range(6):
        x, y = iso.p(-A + 9 + j * 3, B + 3, 22)
        s.ellipse(x, y, 2.4, 2.2, lambda px, py, j=j: (("rose", "gold", "sky")[j % 3], 4), detail=4)
        s.put(int(x), int(y) + 2, ("stem", 3), detail=3)
    gable_roof(iso, A, B, EAVE, RIDGE, "terracotta", (4, 2, 2), over=6,
               end_wall=shingle_face("wood", 2, row=6, seed=33))
    # A round vent in the gable and a spade leaning by the door.
    vx, vy = iso.p(A + 0.5, 0, 56)
    s.ellipse(vx, vy, 4, 4, lambda x, y: ("wood", 0), detail=3)
    sx, sy = iso.p(A - 6, B + 6, 0)
    s.line(sx + 4, sy - 2, sx + 14, sy - 40, ("wood", 3), 2.4)
    s.rect(sx + 11, sy - 46, sx + 18, sy - 42, lambda x, y: ("wood", 4))
    s.poly([(sx - 2, sy + 2), (sx + 8, sy + 2), (sx + 9, sy - 10), (sx + 1, sy - 12)],
           lambda x, y: ("iron", 4 if x < sx + 4 else 2), detail=2)
    moss(s, [(int(iso.p(-A, B, 0)[0]) + 6, G - 12, 2), (int(iso.p(A, -B, 0)[0]) - 6, G - 30, 2)])
