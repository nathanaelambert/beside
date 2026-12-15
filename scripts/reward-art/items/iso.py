"""Isometric (2:1) building blocks matching the cottages' 3/4 view.

Ground coordinates ``(u, v)`` and height ``z`` are in device pixels:

    sx = cx + (u - v)          sy = cy + (u + v) / 2 - z

``+u`` runs down-right and ``+v`` down-left, so a face on the plane ``v = const``
looks toward the lower left (into the key light) and a face on ``u = const``
looks toward the lower right (warm shadow). Every face is painted through an
affine map, so shaders get face-local coordinates for courses, shingles, panes
and clock faces that stay straight on the slanted wall.
"""

from __future__ import annotations

import math
from typing import Callable, Optional, Sequence, Tuple

from toolkit import Mat, Sprite, hash01

Vec = Tuple[float, float, float]
FaceShader = Callable[[float, float, int, int], Optional[Mat]]


class Iso:
    def __init__(self, s: Sprite, front: float, cx: Optional[float] = None, ground: Optional[float] = None):
        """``front`` is ``A + B`` for a footprint ``|u| <= A, |v| <= B``: its front corner lands
        on the last device row of the base."""
        self.s = s
        self.cx = s.W / 2 if cx is None else cx
        g = (s.height - 2) * 3 if ground is None else ground
        self.cy = g - 0.5 - front / 2

    def p(self, u: float, v: float, z: float = 0.0) -> Tuple[float, float]:
        return (self.cx + (u - v), self.cy + (u + v) / 2 - z)

    # -- faces -------------------------------------------------------------------------
    def face(self, origin: Vec, e1: Vec, e2: Vec, pts: Sequence[Tuple[float, float]], shader: FaceShader,
             detail: int = 1, clip: bool = False) -> None:
        """Paint a planar polygon given in face coordinates ``(a, b)``: the 3D point is
        ``origin + a * e1 + b * e2``. The shader receives ``(a, b, x, y)``."""
        s0 = self.p(*origin)
        d1 = (e1[0] - e1[1], (e1[0] + e1[1]) / 2 - e1[2])
        d2 = (e2[0] - e2[1], (e2[0] + e2[1]) / 2 - e2[2])
        det = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(det) < 1e-9:
            return
        screen = [(s0[0] + a * d1[0] + b * d2[0], s0[1] + a * d1[1] + b * d2[1]) for a, b in pts]

        def shade(x: int, y: int):
            dx, dy = x + 0.5 - s0[0], y + 0.5 - s0[1]
            a = (dx * d2[1] - dy * d2[0]) / det
            b = (d1[0] * dy - d1[1] * dx) / det
            return shader(a, b, x, y)

        self.s.poly(screen, shade, detail, clip)

    def wall_v(self, v: float, u0: float, u1: float, z0: float, z1, shader: FaceShader, **kw) -> None:
        """Lit wall on ``v = const`` from ``u0`` to ``u1``; ``z1`` may be a list of
        ``(a, z)`` points for a shaped top (a gable). Face coords: ``a`` along u, ``b`` = z."""
        top = [(u1 - u0, z1), (0, z1)] if not isinstance(z1, (list, tuple)) else list(z1)
        self.face((u0, v, 0), (1, 0, 0), (0, 0, 1), [(0, z0), (u1 - u0, z0)] + top, shader, **kw)

    def wall_u(self, u: float, v0: float, v1: float, z0: float, z1, shader: FaceShader, **kw) -> None:
        """Shaded wall on ``u = const``. Face coords: ``a`` runs from the front corner (v1)
        back toward v0, ``b`` = z."""
        top = [(v1 - v0, z1), (0, z1)] if not isinstance(z1, (list, tuple)) else list(z1)
        self.face((u, v1, 0), (0, -1, 0), (0, 0, 1), [(0, z0), (v1 - v0, z0)] + top, shader, **kw)

    def slab(self, u0: float, u1: float, v0: float, v1: float, z: float, shader: FaceShader, **kw) -> None:
        """Horizontal face at height z. Face coords are (u, v)."""
        self.face((0, 0, z), (1, 0, 0), (0, 1, 0), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], shader, **kw)

    def block(self, u0: float, u1: float, v0: float, v1: float, z0: float, z1: float, ramp: str,
              tones: Tuple[int, int, int], texture: str = "", detail: int = 1) -> None:
        """A box: lit front-left wall, shaded front-right wall and a lid. ``tones`` are
        (shadow wall, lit wall, lid)."""
        shadow, lit, lid = tones
        self.wall_u(u1, v0, v1, z0, z1, textured(ramp, shadow, texture, self.s.seed), detail=detail)
        self.wall_v(v1, u0, u1, z0, z1, textured(ramp, lit, texture, self.s.seed + 1), detail=detail)
        self.slab(u0, u1, v0, v1, z1, textured(ramp, lid, "", self.s.seed), detail=detail)

    # -- roofs -------------------------------------------------------------------------
    def pyramid(self, u0: float, u1: float, v0: float, v1: float, z: float, apex: float, ramp: str,
                tones: Tuple[int, int], texture: str = "tiles", lift: float = 0.0, detail: int = 1) -> None:
        """A pyramid (or hip) roof over a footprint. ``lift`` sweeps the eave corners up."""
        uc, vc = (u0 + u1) / 2, (v0 + v1) / 2
        top = (uc, vc, z + apex)
        lit, shade = tones
        n = 12
        # Front-right slope (faces +u): eave from (u1, v0) to (u1, v1).
        for side, (pa, pb), tone in (("u", ((u1, v0), (u1, v1)), shade), ("v", ((u0, v1), (u1, v1)), lit)):
            eave = []
            for k in range(n + 1):
                t = k / n
                uu = pa[0] + (pb[0] - pa[0]) * t
                vv = pa[1] + (pb[1] - pa[1]) * t
                zz = z + lift * (2 * t - 1) ** 4
                eave.append(self.p(uu, vv, zz))
            apex_pt = self.p(*top)
            pts = eave + [apex_pt]

            def shader(x: int, y: int, tone=tone, eave=eave, apex_pt=apex_pt):
                return roof_texture(ramp, tone, texture, x, y, apex_pt, eave, self.s.seed)

            self.s.poly(pts, shader, detail)

    def cone(self, cx: float, base_y: float, rx: float, height: float, ramp: str, tones: Sequence[int],
             texture: str = "shingles", detail: int = 1) -> None:
        """A conical cap in screen space: base ellipse (rx, rx/2) and an apex above it."""
        ry = rx / 2
        apex = (cx, base_y - height)
        seed = self.s.seed

        def inside(x: float, y: float) -> bool:
            nx = (x - cx) / rx
            if abs(nx) > 1:
                return False
            front = base_y + ry * math.sqrt(1 - nx * nx)
            if y > front:
                return False
            # Above the base ellipse, inside the triangle to the apex.
            return y >= apex[1] + (base_y - apex[1]) * abs(nx) * 0.98 - 0.5 or (
                y >= base_y and y <= front)

        def shader(x: int, y: int):
            nx = (x + 0.5 - cx) / rx
            d = -nx * 0.9 + 0.1
            t = clamp01((y - apex[1]) / max(1, base_y + ry - apex[1]))
            row = int(t * height / 4.5)
            if texture == "shingles":
                stag = int((nx * 14 + (row % 2) * 0.5))
                h = hash01(stag, row, seed)
                d += -0.35 if (y - apex[1]) % 5 == 0 else 0
                d += (h - 0.5) * 0.3
            idx = int(clamp01((d + 1) / 2) * len(tones) * 0.999)
            return (ramp, tones[idx])

        self.s.fill(inside, (cx - rx, apex[1], cx + rx, base_y + ry), shader, detail)


def clamp01(v: float) -> float:
    return 0.0 if v < 0 else 0.999 if v >= 1 else v


def roof_texture(ramp: str, tone: int, texture: str, x: int, y: int, apex, eave, seed: int):
    """Tiles run down the slope from the apex to the eave in curved courses."""
    if texture == "plain":
        return (ramp, tone)
    ax, ay = apex
    # Position along the eave from the angle around the apex.
    ang = math.atan2(y + 0.5 - ay, x + 0.5 - ax)
    a0 = math.atan2(eave[0][1] - ay, eave[0][0] - ax)
    a1 = math.atan2(eave[-1][1] - ay, eave[-1][0] - ax)
    t = (ang - a0) / (a1 - a0) if a1 != a0 else 0
    ex = eave[0][0] + (eave[-1][0] - eave[0][0]) * t
    ey = eave[0][1] + (eave[-1][1] - eave[0][1]) * t
    full = math.hypot(ex - ax, ey - ay) or 1
    r = math.hypot(x + 0.5 - ax, y + 0.5 - ay) / full
    col = int(t * 14)
    course = int(r * 9 + (col % 2) * 0.5)
    tt = tone
    if texture == "tiles":
        # Barrel tiles: a lit ridge and a dark channel per column, darker at each course lip.
        frac = (t * 14) % 1
        tt = tone + (1 if frac < 0.3 else -1 if frac > 0.78 else 0)
        if (r * 9 + (col % 2) * 0.5) % 1 > 0.86:
            tt -= 1
    elif texture == "slate":
        if (r * 11) % 1 > 0.82:
            tt -= 1
        elif hash01(int(t * 18), int(r * 11), seed) > 0.85:
            tt += 1
    elif texture == "shingles":
        if (r * 10 + (int(t * 16) % 2) * 0.5) % 1 > 0.8:
            tt -= 1
        elif hash01(int(t * 16), course, seed) > 0.8:
            tt += 1
    if r > 0.93:
        tt = tone - 1  # The eave's shadowed lip.
    return (ramp, max(0, tt))


def textured(ramp: str, tone: int, texture: str, seed: int) -> FaceShader:
    """Face-local wall textures: stone courses, brick bond, plaster, wood planks."""
    from toolkit import RAMPS

    top = len(RAMPS[ramp]) - 1

    def shader(a: float, b: float, x: int, y: int):
        t = tone
        if texture == "stone":
            course = int(b // 7)
            off = (course % 2) * 6
            if b % 7 < 1:
                t -= 1
            elif (a + off) % 12 < 1:
                t -= 1
            elif hash01(int((a + off) // 12), course, seed) > 0.82:
                t += 1
            elif hash01(int((a + off) // 12), course, seed) < 0.12:
                t -= 1
        elif texture == "brick":
            course = int(b // 3)
            off = (course % 2) * 3
            if b % 3 < 1 or (a + off) % 6 < 1:
                t -= 1
            elif hash01(int((a + off) // 6), course, seed) > 0.8:
                t += 1
        elif texture == "plaster":
            h = hash01(int(a // 5), int(b // 4), seed)
            if h > 0.9:
                t -= 1
            elif h < 0.06:
                t += 1
        elif texture == "planks":
            if a % 6 < 1:
                t -= 1
            elif hash01(int(a // 6), int(b // 9), seed) > 0.86:
                t += 1
        return (ramp, int(max(0, min(top, t))))

    return shader


def cylinder(s: Sprite, cx: float, base_y: float, rx: float, height: float, shader) -> None:
    """A vertical round tower (base ellipse rx by rx/2). ``shader(nx, z, x, y)``: ``nx`` in
    [-1, 1] across the visible face (negative is the sunlit left), ``z`` the height."""
    ry = rx / 2

    def inside(x: float, y: float) -> bool:
        nx = (x - cx) / rx
        if abs(nx) > 1:
            return False
        k = ry * math.sqrt(1 - nx * nx)
        return base_y - height - k <= y <= base_y + k

    def shade(x: int, y: int):
        nx = max(-1.0, min(1.0, (x + 0.5 - cx) / rx))
        k = ry * math.sqrt(1 - nx * nx)
        z = base_y + k - (y + 0.5)
        return shader(nx, z, x, y)

    s.fill(inside, (cx - rx, base_y - height - ry, cx + rx, base_y + ry), shade)


def round_shade(ramp: str, tones: Sequence[int], texture: str = "", seed: int = 1, course: float = 7.0,
                block: float = 0.5):
    """Column lighting for round towers, with optional stone courses that follow the curve."""

    def shader(nx: float, z: float, x: int, y: int):
        d = -nx * 0.95 + 0.25
        if nx > 0.55:
            d -= 0.25
        idx = int(clamp01((d + 1) / 2) * len(tones))
        t = tones[min(len(tones) - 1, idx)]
        if texture == "stone":
            row = int(z // course)
            ang = math.asin(max(-1.0, min(1.0, nx)))
            col = int((ang + (row % 2) * block / 2) // block)
            if z % course < 1:
                t -= 1
            elif abs(((ang + (row % 2) * block / 2) % block)) < 0.06:
                t -= 1
            elif hash01(col, row, seed) > 0.85:
                t += 1
        elif texture == "plaster":
            if hash01(int(nx * 10), int(z // 4), seed) > 0.92:
                t -= 1
        return (ramp, max(0, t))

    return shader


def prism(s: Sprite, iso: Iso, sides: int, r: float, z0: float, z1: float, shader_for, rot: float = 22.5):
    """A regular vertical prism (an octagonal tower). ``shader_for(face_index, light)`` returns
    a face shader ``(a, b, x, y)``; ``light`` is in [-1, 1] (1 faces the sun)."""
    verts = []
    for k in range(sides):
        a = math.radians(rot + k * 360 / sides)
        verts.append((r * math.cos(a), r * math.sin(a)))
    faces = []
    for k in range(sides):
        (u0, v0), (u1, v1) = verts[k], verts[(k + 1) % sides]
        mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
        # Visible when the outward normal points toward the viewer (+u + v).
        if mu + mv <= 0.01:
            continue
        # Sun from the lower-left facing direction (+v, -u slightly).
        n = math.hypot(mu, mv) or 1
        light = (-mu * 0.45 + mv * 0.9) / n
        faces.append((mu + mv, k, (u0, v0), (u1, v1), light))
    for _, k, (u0, v0), (u1, v1), light in sorted(faces):
        length = math.hypot(u1 - u0, v1 - v0)
        e1 = ((u1 - u0) / length, (v1 - v0) / length, 0)
        iso.face((u0, v0, 0), e1, (0, 0, 1), [(0, z0), (length, z0), (length, z1), (0, z1)],
                 shader_for(k, light))
    return verts
