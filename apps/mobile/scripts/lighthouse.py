#!/usr/bin/env python3
"""Paint the island's lighthouse as pixel art in the style of the tile pack.

The reference (docs/references/lighthouse.png) gives the shape and angle: a tower on a stone
plinth, a red band, two galleries with rails, a lantern room and a red roof. The look follows
the pack: a few hand-picked tones per material, light from the top left, a dark outline in each
material's own darkest tone, and texture everywhere: whitewashed bricks with mortar joints,
red bricks, rough stone blocks on the plinth, flagstones on the galleries, roof tiles.

How: the tower is modelled as solids (cylinders, discs, a cone) and rasterised with the
pack's 2:1 iso camera, keeping the nearest surface per pixel along with where on the solid it
is (angle, height, radius). Each pixel is then painted from that: which brick it falls in, the
brick's tone, whether it's a joint or a lit top edge, and a shading band from the normal.

Writes assets/isometric/lighthouse/:
  lighthouse.png       lamp on (the glass glows)
  lighthouse_off.png   lamp off
  normal.png           view-space normal map, with the bricks and joints bumped in
  height.png           R = height above the base (0..64 px), G = 1, B = 1 - glow
The sprite is 32 x 80; the centre of its footprint at ground level is pixel (16, 72).

Run from apps/mobile, before isometric_maps.py:  python3 scripts/lighthouse.py
"""

import math
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/isometric/lighthouse"
W, H = 32, 80
ANCHOR = (16, 72)
COS, SIN = math.cos(math.radians(30)), math.sin(math.radians(30))
UP_SCREEN = np.array([0.0, -SIN, COS])
TOWARD = np.array([0.0, COS, SIN])
# Light from the top left, a little toward you, like the pack.
LIGHT = np.array([-0.62, 0.38, 0.69])
LIGHT = LIGHT / np.linalg.norm(LIGHT)


def hexes(*values):
    return [tuple(int(v[i : i + 2], 16) for i in (1, 3, 5)) for v in values]


# Tones, lightest first; the last one is the outline.
TONES = {
    "brick": hexes("#f4efe4", "#dcd3c3", "#bdb2a0", "#968a79", "#6d6259", "#3b2f36"),
    "mortar": hexes("#a99d8c", "#8b7f70", "#6d6259", "#544a45", "#3b2f36", "#2e222f"),
    "red": hexes("#f0614b", "#d23f37", "#a82d31", "#7a2330", "#561b2a", "#2e1522"),
    "stone": hexes("#a8b5b2", "#819796", "#577277", "#394a50", "#202e37", "#151d28"),
    "roof": hexes("#ec6a4c", "#cf4434", "#a52f30", "#77232e", "#521a29", "#2e1522"),
    "iron": hexes("#577277", "#394a50", "#2a3a42", "#202e37", "#172029", "#10141f"),
    "wood": hexes("#ad7757", "#8f5a46", "#7a4841", "#5e3638", "#4d2b32", "#241527"),
    "glass_on": hexes("#fffbd0", "#fbff86", "#f9c22b", "#f79617", "#c86a1a", "#5a2d1f"),
    "glass_off": hexes("#8fd3ff", "#4d65b4", "#484a77", "#323353", "#252540", "#151d28"),
    "dark": hexes("#394a50", "#202e37", "#172029", "#151d28", "#10141f", "#0b0e16"),
}


def hash2(a, b, seed=0):
    x = (a * 374761393 + b * 668265263 + seed * 2246822519) & 0xFFFFFFFF
    x = ((x ^ (x >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((x ^ (x >> 16)) & 0xFFFF) / 65535.0


def project(p):
    x, y, z = p
    return ANCHOR[0] + x, ANCHOR[1] + y * SIN - z * COS


class Canvas:
    def __init__(self):
        self.depth = np.full((H, W), -1e9)
        self.material = np.full((H, W), "", dtype=object)
        self.info = [[None] * W for _ in range(H)]
        self.normal = np.zeros((H, W, 3))
        self.height = np.zeros((H, W))
        self.part = np.full((H, W), -1, dtype=int)

    def plot(self, p, n, material, part, **info):
        sx, sy = project(p)
        ix, iy = int(math.floor(sx)), int(math.floor(sy))
        if not (0 <= ix < W and 0 <= iy < H):
            return
        d = float(np.dot(p, TOWARD))
        if d <= self.depth[iy, ix]:
            return
        n = np.asarray(n, dtype=float)
        n = n / np.linalg.norm(n)
        self.depth[iy, ix] = d
        self.material[iy, ix] = material
        self.info[iy][ix] = {"z": p[2], "n": n, **info}
        self.normal[iy, ix] = (n[0], float(np.dot(n, UP_SCREEN)), float(np.dot(n, TOWARD)))
        self.height[iy, ix] = p[2] * COS
        self.part[iy, ix] = part

    def cylinder(self, r0, r1, z0, z1, material, part):
        steps_a = int(2 * math.pi * max(r0, r1) * 5)
        steps_z = int((z1 - z0) * 5) + 2
        slope = (r0 - r1) / max(z1 - z0, 1e-6)
        for i in range(steps_a):
            a = 2 * math.pi * i / steps_a - math.pi
            for j in range(steps_z):
                z = z0 + (z1 - z0) * j / (steps_z - 1)
                r = r0 + (r1 - r0) * (z - z0) / max(z1 - z0, 1e-6)
                p = (r * math.sin(a), r * math.cos(a), z)
                n = (math.sin(a), math.cos(a), slope)
                self.plot(p, n, material, part, a=a, r=r, side=True)

    def disc(self, r, z, material, part, inner=0.0):
        rings = int((r - inner) * 5) + 2
        for i in range(rings):
            rr = inner + (r - inner) * i / (rings - 1)
            count = max(8, int(2 * math.pi * rr * 5))
            for k in range(count):
                a = 2 * math.pi * k / count - math.pi
                p = (rr * math.sin(a), rr * math.cos(a), z)
                self.plot(p, (0, 0, 1), material, part, a=a, r=rr, side=False)

    def cone(self, r, z0, z1, material, part):
        steps_a = int(2 * math.pi * r * 5)
        steps_z = int((z1 - z0) * 5) + 2
        slope = r / (z1 - z0)
        for i in range(steps_a):
            a = 2 * math.pi * i / steps_a - math.pi
            for j in range(steps_z):
                t = j / (steps_z - 1)
                rr = r * (1 - t)
                p = (rr * math.sin(a), rr * math.cos(a), z0 + (z1 - z0) * t)
                n = (math.sin(a), math.cos(a), slope)
                self.plot(p, n, material, part, a=a, r=rr, side=True, t=t)


def build(c: Canvas):
    # Stone plinth, with flagstones on top.
    c.cylinder(12.5, 12, 0, 4.5, "plinth", 0)
    c.disc(12, 4.5, "flags", 0)
    # Door step.
    for x in np.arange(-3.2, 3.21, 0.2):
        for y in np.arange(11.6, 14.2, 0.2):
            c.plot((x, y, 5.2), (0, 0, 1), "step", 0, a=0.0, r=12.0, side=False)
        for z in np.arange(4.5, 5.21, 0.15):
            c.plot((x, 14.2, z), (0, 1, 0), "step", 0, a=0.0, r=14.0, side=True)
    # The tower: whitewashed bricks, tapering.
    c.cylinder(8.5, 7, 4.5, 44, "tower", 1)
    # Two galleries: a stone deck with a lip, iron posts and a rail.
    for z, radius, part in ((29.5, 10.2, 2), (44, 9.6, 4)):
        c.disc(radius, z, "flags", part)
        c.cylinder(radius, radius, z - 1.4, z, "deck_lip", part)
        for k in range(12):
            a = 2 * math.pi * k / 12 + (0.26 if part == 4 else 0)
            for zz in np.arange(z, z + 2.8, 0.15):
                p = ((radius - 0.4) * math.sin(a), (radius - 0.4) * math.cos(a), zz)
                n = (math.sin(a), math.cos(a), 0)
                c.plot(p, n, "rail", part + 1, a=a, r=radius, side=True)
        c.cylinder(radius - 0.3, radius - 0.3, z + 2.7, z + 3.1, "rail", part + 1)
    # Lantern room.
    c.cylinder(5.6, 5.6, 44, 53, "lantern", 6)
    # Roof: a lip, then a cone of tiles, and an iron finial.
    c.cylinder(7, 7, 52.6, 53.8, "roof_lip", 7)
    c.disc(7, 53.8, "roof", 7)
    c.cone(7, 53.8, 59.5, "roof", 7)
    for z in np.arange(59.5, 62.5, 0.15):
        for x in (-0.5, 0, 0.5):
            c.plot((x, 0.6, z), (0, 1, 0.2), "rail", 8, a=0.0, r=0.5, side=True)


def facing(a, centre, width):
    return abs((a - centre + math.pi) % (2 * math.pi) - math.pi) < width


EDGES = (0.62, 0.3, 0.02)


def band_of(lit):
    """0 (lit) .. 3 (in shade): the pack's few flat bands."""
    return sum(1 for edge in EDGES if lit <= edge)


def paint(c: Canvas, lamp_on: bool):
    color = np.zeros((H, W, 3), dtype=np.uint8)
    glow = np.zeros((H, W))
    painted = np.full((H, W), "", dtype=object)
    for y in range(H):
        for x in range(W):
            m = c.material[y, x]
            if not m:
                continue
            i = c.info[y][x]
            n, z, a, r = i["n"], i["z"], i["a"], i["r"]
            lit = float(np.dot(n, LIGHT))
            band = band_of(lit)
            # Checker dither right at a band edge keeps the shading crunchy, not smooth.
            for edge in EDGES:
                if abs(lit - edge) < 0.05 and (x + y) % 2 == 0:
                    band = band_of(lit - 0.1) if lit > edge else band_of(lit + 0.1)
            arc = a * r
            mat, tone = m, band + 1

            if m == "tower":
                red = 19 <= z <= 27
                row = int(math.floor(z / 3.1))
                offset = 3.3 if row % 2 else 0.0
                col = int(math.floor((arc + offset) / 6.6))
                in_row = (z / 3.1) % 1
                in_col = ((arc + offset) / 6.6) % 1
                mat = "red" if red else "brick"
                # Whitewash: mostly the base tone, a brick here and there a shade off.
                tone = min(3, band) + (1 if hash2(row, col) < 0.15 else 0)
                if in_row < 0.24 or in_col < 0.12:
                    tone = min(4, band + 2)
                elif in_row > 0.8 and band <= 1:
                    tone = max(0, tone - 1)  # the lit top edge of a brick
                # The door, in a stone frame.
                if facing(a, 0, 0.27) and 4.5 <= z <= 14.5:
                    mat = "wood"
                    tone = 2 + (1 if int(arc * 2.2) % 2 else 0)
                    if z > 13.4 or not facing(a, 0, 0.21):
                        mat, tone = "stone", band + 1
                # Two small windows with stone sills.
                for centre, low in ((-0.75, 32.5), (0.55, 15.5)):
                    if facing(a, centre, 0.15) and low <= z <= low + 4.2:
                        mat, tone = "dark", 1 if z > low + 3.4 else 3
                        if z < low + 0.7:
                            mat, tone = "stone", band
            elif m == "plinth":
                row = int(math.floor(z / 2.25))
                offset = 3.5 if row % 2 else 0.0
                col = int(math.floor((arc + offset) / 7))
                in_row = (z / 2.25) % 1
                in_col = ((arc + offset) / 7) % 1
                mat = "stone"
                tone = band + (1 if hash2(row, col, 3) < 0.3 else 0)
                if in_row < 0.22 or in_col < 0.12:
                    tone = band + 3
                elif in_row > 0.75:
                    tone = max(0, tone - 1)
            elif m == "flags":
                ring = int(math.floor(r / 2.6))
                spokes = (a + math.pi) * (ring + 1) * 1.1
                joint = (r / 2.6) % 1 < 0.2 or spokes % 1 < 0.12
                mat = "stone"
                tone = 3 if joint else (1 if hash2(ring, int(spokes), 5) < 0.35 else 0)
            elif m == "deck_lip":
                mat, tone = "stone", band + 1
            elif m == "step":
                mat, tone = "stone", 2 if i["side"] else 0
            elif m == "rail":
                mat, tone = "iron", band
            elif m == "lantern":
                if (a * 8 / (2 * math.pi)) % 1 < 0.16:
                    mat, tone = "iron", band + 1
                elif lamp_on:
                    mat = "glass_on"
                    core = 47 < z < 50.5 and facing(a, 0, 0.8)
                    tone = 0 if core else 1 if facing(a, 0, 1.4) else 2
                    glow[y, x] = 1.0
                else:
                    mat = "glass_off"
                    tone = 0 if (facing(a, -0.6, 0.1) and 47 < z < 51) else band + 1
            elif m == "roof_lip":
                mat, tone = "roof", band + 2
            elif m == "roof":
                t = i.get("t", 0.0)
                course = int(math.floor(t * 4.2))
                offset = 0.5 if course % 2 else 0.0
                across = (a + math.pi) / (2 * math.pi) * 14 + offset
                tone = band + (1 if hash2(course, int(across), 7) < 0.3 else 0)
                if (t * 4.2) % 1 < 0.25 or across % 1 < 0.1:
                    tone = band + 2
            color[y, x] = TONES[mat][min(5, max(0, tone))]
            painted[y, x] = mat

    # Outline in each material's own darkest tone, on the silhouette and wherever a nearer
    # part overlaps a farther one.
    out = color.copy()
    mask = c.part >= 0
    for y in range(H):
        for x in range(W):
            if not mask[y, x]:
                continue
            edge = False
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy, xx = y + dy, x + dx
                if not (0 <= yy < H and 0 <= xx < W) or not mask[yy, xx]:
                    edge = True
                elif c.part[yy, xx] != c.part[y, x] and c.depth[yy, xx] < c.depth[y, x] - 2.5:
                    edge = True
            if edge:
                out[y, x] = TONES[painted[y, x]][5]
                glow[y, x] = 0
    return out, mask, glow


def bumped_normals(c: Canvas, color, mask):
    """Geometry normals plus a bump from the painted brightness, so joints sink in."""
    lum = (0.299 * color[..., 0] + 0.587 * color[..., 1] + 0.114 * color[..., 2]) / 255.0
    n = c.normal.copy()

    def at(y, x, yy, xx):
        inside = 0 <= yy < H and 0 <= xx < W and mask[yy, xx]
        return lum[yy, xx] if inside and c.part[yy, xx] == c.part[y, x] else lum[y, x]

    for y in range(H):
        for x in range(W):
            if not mask[y, x]:
                continue
            gx = (at(y, x, y, x + 1) - at(y, x, y, x - 1)) / 2
            gy = (at(y, x, y + 1, x) - at(y, x, y - 1, x)) / 2
            v = n[y, x] + 1.1 * np.array([-gx, gy, 0.0])
            n[y, x] = v / max(np.linalg.norm(v), 1e-6)
    return n


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, on in (("lighthouse", True), ("lighthouse_off", False)):
        c = Canvas()
        build(c)
        color, mask, glow = paint(c, on)
        rgba = np.zeros((H, W, 4), dtype=np.uint8)
        rgba[..., :3] = color
        rgba[..., 3] = np.where(mask, 255, 0)
        Image.fromarray(rgba, "RGBA").save(OUT / f"{name}.png")
        if on:
            normal = bumped_normals(c, color, mask)
            nm = np.zeros((H, W, 4), dtype=np.uint8)
            nm[..., :3] = np.clip((normal * 0.5 + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8)
            nm[..., 3] = rgba[..., 3]
            nm[~mask] = 0
            Image.fromarray(nm, "RGBA").save(OUT / "normal.png")
            h = np.zeros((H, W, 4), dtype=np.uint8)
            h[..., 0] = np.clip(c.height / 64 * 255 + 0.5, 0, 255).astype(np.uint8)
            h[..., 1] = 255
            h[..., 2] = np.clip((1 - glow) * 255 + 0.5, 0, 255).astype(np.uint8)
            h[..., 3] = rgba[..., 3]
            h[~mask] = 0
            Image.fromarray(h, "RGBA").save(OUT / "height.png")
    print("painted the lighthouse")


if __name__ == "__main__":
    main()
