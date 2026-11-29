#!/usr/bin/env python3
"""Derive lighting maps from the isometric tile pack in assets/isometric.

Writes, for every tile in "separated images":
  normal/tile_NNN.png      normal map (RGB = view-space normal * 0.5 + 0.5, y up, z toward you)
  normal/spritesheet.png   the same, laid out like the colour spritesheet (11 x 11 cells)
  albedo/spritesheet.png   the colours, with the painted-in dark sides of blocks brightened
                           toward their tops (the lighting shades them from the normals instead)
  height/spritesheet.png   R = height of the pixel above the tile's base (0..64 px), G = 1,
                           B = 1 - glow
Below the 11 x 11 grid, every sheet gets one 80 px row of extra sprites: the lighthouse with its
lamp on (x = 0) and off (x = 32), from scripts/lighthouse.py (run that first).
and app/components/tiles/tileInfo.ts with each tile's kind and shadow-casting size.

Blocks get flat faces from the iso geometry (top, left, right) plus a small bump from the
pixel brightness. Props (flowers, logs, rocks) get a dome from their silhouette plus the bump.

Run from apps/mobile:  python3 scripts/isometric_maps.py
"""

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TILES = ROOT / "assets/isometric/separated images"
OUT = ROOT / "assets/isometric"
INFO = ROOT / "app/components/tiles/tileInfo.ts"
CELL = 32
COLUMNS = 11
# Every tile left in the pack folder (the partly submerged ones, 069 on, were removed).
COUNT = len(list(TILES.glob("tile_*.png")))
EXTRA_ROW = 80

# View-space normals of the three block faces for a 2:1 iso camera looking down 30 degrees.
TOP = np.array([0.0, 0.866, 0.5])
LEFT = np.array([-0.707, -0.354, 0.612])
RIGHT = np.array([0.707, -0.354, 0.612])


def kind_of(i: int):
    """(kind, top-centre y, half width, block height in px) for tile i."""
    if i <= 40 or i in (61, 63, 66, 69, 114):
        return "block", 16, 16, 8
    if i == 62:
        return "block", 16, 12, 8
    if 86 <= i <= 94 or 104 <= i <= 113:
        return "water", 20, 16, 4
    if 95 <= i <= 103:
        return "water", 24, 16, 0
    if 82 <= i <= 85:
        return "sparkle", 24, 16, 0
    return "prop", 24, 16, 0


def luminance(rgb):
    return (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255.0


def gradient(field, mask):
    """Central differences that ignore pixels outside the mask."""
    gx = np.zeros_like(field)
    gy = np.zeros_like(field)
    h, w = field.shape
    for y in range(h):
        for x in range(w):
            if not mask[y, x]:
                continue
            l = field[y, x - 1] if x > 0 and mask[y, x - 1] else field[y, x]
            r = field[y, x + 1] if x < w - 1 and mask[y, x + 1] else field[y, x]
            u = field[y - 1, x] if y > 0 and mask[y - 1, x] else field[y, x]
            d = field[y + 1, x] if y < h - 1 and mask[y + 1, x] else field[y, x]
            gx[y, x] = (r - l) / 2
            gy[y, x] = (d - u) / 2
    return gx, gy


def distance_inside(mask):
    """Chamfer distance from each opaque pixel to the nearest transparent one."""
    big = 999.0
    d = np.where(mask, big, 0.0)
    h, w = mask.shape
    for _ in range(2):
        for y in range(h):
            for x in range(w):
                if d[y, x] == 0:
                    continue
                best = d[y, x]
                for dy, dx, c in ((-1, 0, 1), (0, -1, 1), (-1, -1, 1.4), (-1, 1, 1.4)):
                    yy, xx = y + dy, x + dx
                    best = min(best, (d[yy, xx] if 0 <= yy < h and 0 <= xx < w else 0) + c)
                d[y, x] = best
        for y in reversed(range(h)):
            for x in reversed(range(w)):
                if d[y, x] == 0:
                    continue
                best = d[y, x]
                for dy, dx, c in ((1, 0, 1), (0, 1, 1), (1, 1, 1.4), (1, -1, 1.4)):
                    yy, xx = y + dy, x + dx
                    best = min(best, (d[yy, xx] if 0 <= yy < h and 0 <= xx < w else 0) + c)
                d[y, x] = best
    return d


def maps(i: int):
    img = np.asarray(Image.open(TILES / f"tile_{i:03d}.png").convert("RGBA")).astype(float)
    alpha = img[..., 3]
    mask = alpha > 0
    lum = luminance(img[..., :3])
    kind, cy, hw, block = kind_of(i)
    normal = np.zeros((CELL, CELL, 3))
    height = np.zeros((CELL, CELL))
    ys, xs = np.nonzero(mask)
    bottom = ys.max() if len(ys) else CELL - 1

    if kind in ("block", "water"):
        face = np.zeros((CELL, CELL), dtype=int)  # 0 top, 1 left, 2 right
        for y in range(CELL):
            for x in range(CELL):
                px, py = x + 0.5, y + 0.5
                edge = cy + (hw / 2) * (1 - min(1.0, abs(px - 16) / hw))
                if py <= edge or block == 0:
                    face[y, x] = 0
                    height[y, x] = block
                else:
                    face[y, x] = 1 if px < 16 else 2
                    height[y, x] = max(0.0, block - (py - edge))
        base = np.where(face[..., None] == 0, TOP, np.where(face[..., None] == 1, LEFT, RIGHT))
        # Bump only within a face, so the face edges stay crisp.
        gx = np.zeros_like(lum)
        gy = np.zeros_like(lum)
        for f in range(3):
            fx, fy = gradient(lum, mask & (face == f))
            gx += fx
            gy += fy
        strength = 1.2 if kind == "block" else 0.6
        normal = base + strength * np.stack([-gx, gy, np.zeros_like(gx)], axis=-1)
    elif kind == "sparkle":
        normal[...] = TOP
    else:
        dist = distance_inside(mask)
        dome = np.minimum(dist, 6.0)
        dx, dy = gradient(dome, mask)
        bx, by = gradient(lum, mask)
        normal = np.stack([-dx * 0.55 - bx * 1.2, dy * 0.55 + by * 1.2, np.ones_like(dx)], axis=-1)
        # Props stand up: lean their normals a little toward the sky.
        normal = normal + np.array([0.0, 0.35, 0.0])
        for y in range(CELL):
            for x in range(CELL):
                if mask[y, x]:
                    height[y, x] = max(0.0, bottom - 1 - y)

    length = np.linalg.norm(normal, axis=-1, keepdims=True)
    normal = normal / np.maximum(length, 1e-6)
    normal_rgba = np.zeros((CELL, CELL, 4), dtype=np.uint8)
    normal_rgba[..., :3] = np.clip((normal * 0.5 + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8)
    normal_rgba[..., 3] = alpha.astype(np.uint8)
    normal_rgba[~mask] = 0

    height_rgba = np.zeros((CELL, CELL, 4), dtype=np.uint8)
    height_rgba[..., 0] = np.clip(height / 64 * 255 + 0.5, 0, 255).astype(np.uint8)
    height_rgba[..., 1] = 255
    height_rgba[..., 2] = 255
    height_rgba[..., 3] = alpha.astype(np.uint8)
    height_rgba[~mask] = 0

    # Brighten the dark sides of blocks toward their top, matching the top's colour so the
    # hue stays, and never pushing a pixel past what the top face would look like.
    flat = img.copy()
    if kind in ("block", "water"):
        lit = mask & (lum > 0.12)
        top = lit & (face == 0)
        if top.any():
            top_rgb = img[top, :3].mean(axis=0)
            top_lum = lum[top].mean()
            for f in (1, 2):
                side = lit & (face == f)
                if not side.any():
                    continue
                side_rgb = img[side, :3].mean(axis=0)
                gain = np.clip(top_rgb * 0.86 / np.maximum(side_rgb, 1.0), 1.0, 2.2) ** 0.85
                region = np.argwhere(mask & (face == f))
                for y, x in region:
                    cap = max(1.0, top_lum * 0.92 / max(lum[y, x], 1e-3))
                    flat[y, x, :3] = np.clip(img[y, x, :3] * np.minimum(gain, cap), 0, 255)
    albedo = Image.fromarray(flat.astype(np.uint8), "RGBA")

    info = {"kind": kind, "block": block}
    if len(ys):
        info["top"] = int(ys.min())
        info["width"] = int(xs.max() - xs.min() + 1)
    return (
        albedo,
        Image.fromarray(normal_rgba, "RGBA"),
        Image.fromarray(height_rgba, "RGBA"),
        info,
    )


def main():
    size = COLUMNS * CELL
    names = ("albedo", "normal", "height")
    sheets = {name: Image.new("RGBA", (size, size + EXTRA_ROW)) for name in names}
    for name in names:
        (OUT / name).mkdir(exist_ok=True)
    # Maps of tiles no longer in the pack.
    for stale in (OUT / "normal").glob("tile_*.png"):
        if int(stale.stem.split("_")[1]) >= COUNT:
            stale.unlink()
    infos = []
    for i in range(COUNT):
        albedo, normal, height, info = maps(i)
        normal.save(OUT / "normal" / f"tile_{i:03d}.png")
        at = ((i % COLUMNS) * CELL, (i // COLUMNS) * CELL)
        sheets["albedo"].paste(albedo, at)
        sheets["normal"].paste(normal, at)
        sheets["height"].paste(height, at)
        infos.append(info)
    # The lighthouse, lamp on and off, in the extra row.
    lighthouse = OUT / "lighthouse"
    for x, name in ((0, "lighthouse"), (CELL, "lighthouse_off")):
        sprite = Image.open(lighthouse / f"{name}.png").convert("RGBA")
        sheets["albedo"].paste(sprite, (x, size))
        sheets["normal"].paste(Image.open(lighthouse / "normal.png"), (x, size))
        h = Image.open(lighthouse / "height.png").convert("RGBA")
        if name == "lighthouse_off":
            # No glow with the lamp off.
            px = np.asarray(h).copy()
            px[..., 2] = np.where(px[..., 3] > 0, 255, 0)
            h = Image.fromarray(px, "RGBA")
        sheets["height"].paste(h, (x, size))
    for name, sheet in sheets.items():
        sheet.save(OUT / name / "spritesheet.png")

    INFO.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "// Generated by scripts/isometric_maps.py. Do not edit by hand.",
        "",
        'export type TileKind = "block" | "water" | "prop" | "sparkle"',
        "",
        "export interface TileInfo {",
        "  kind: TileKind",
        "  /** Height of the block's sides in px (0 for props and flat tiles). */",
        "  block: number",
        "  /** First opaque row of the 32 x 32 cell. */",
        "  top: number",
        "  /** Opaque width in px. */",
        "  width: number",
        "}",
        "",
        "export const TILE_INFO: readonly TileInfo[] = [",
    ]
    for info in infos:
        lines.append(
            f'  {{ kind: "{info["kind"]}", block: {info["block"]}, top: {info.get("top", 32)}, '
            f'width: {info.get("width", 0)} }},'
        )
    lines += ["]", ""]
    INFO.write_text("\n".join(lines))
    print(f"wrote maps for {COUNT} tiles")


if __name__ == "__main__":
    main()
