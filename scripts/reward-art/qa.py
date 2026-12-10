#!/usr/bin/env python3
"""QA contact sheets for authored catalog art.

    python3 scripts/reward-art/qa.py                 # every item, prefix "catalog"
    python3 scripts/reward-art/qa.py --prefix wave0 --only owl-statue --only star-statue

Writes to /tmp/beside-catalog-qa/ (override with --out):
  <prefix>-catalog-light.png  1x picker sprite (2x zoom, as in the picker) + 3x island
                              frame (native) on the light picker panel
  <prefix>-catalog-dark.png   the same on the dark forest panel
  <prefix>-meadow.png         3x frames standing on meadow grass between the oak and
                              the cozy cottage, all at island scale, zoomed 2x
  <prefix>-silhouette.png     solid-black silhouettes (3x and 1x) for readability
  <prefix>-zoom.png           3x frames at 3x zoom above the 1x sprites at 9x, for detail review
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import List

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))

from items import ITEMS  # noqa: E402
from pipeline import Built, build, catalog_image, scale_up  # noqa: E402
from toolkit import RAMPS, ROOT, SCALE, hash01, hex_rgb  # noqa: E402

LIGHT_PANEL = "#f3f0d8"
DARK_PANEL = "#405d46"
INK = "#344b3d"
ASSETS = ROOT / "apps" / "mobile" / "assets" / "images"


def label(draw: ImageDraw.ImageDraw, xy, text: str, fill: str) -> None:
    draw.text(xy, text, fill=fill)


def catalog_sheet(built: List[Built], background: str, ink: str) -> Image.Image:
    cell_w, cell_h = 96 + 24, 64 + 96 + 44
    image = Image.new("RGBA", (max(1, len(built)) * cell_w + 16, cell_h + 16), background)
    draw = ImageDraw.Draw(image)
    for i, b in enumerate(built):
        x = 16 + i * cell_w
        # The picker shows the 32 x 32 sprite at scale 2.
        image.alpha_composite(scale_up(catalog_image(b), 2), (x + 16, 12))
        # The island draws the 3x frame at one logical pixel per point.
        image.alpha_composite(b.image, (x, 12 + 64 + 12))
        label(draw, (x, cell_h - 14), b.art.id, ink)
    return image


def meadow_tile(width: int, height: int) -> Image.Image:
    """Lawn painted with the island's grass ramp in 3x clusters."""
    grass = [hex_rgb(c) for c in RAMPS["grass"]]
    image = Image.new("RGBA", (width, height))
    px = image.load()
    for y in range(height):
        for x in range(width):
            cell = hash01(x // 6 + (y // 3) % 2, y // 3, 11)
            tone = 2 + (1 if cell > 0.8 else -1 if cell < 0.18 else 0)
            if hash01(x // 3, y // 3, 29) > 0.985:
                tone = 4
            px[x, y] = grass[tone] + (255,)
    return image


def meadow_sheet(built: List[Built]) -> Image.Image:
    oak = Image.open(ASSETS / "tree-family" / "oak-mature.png").convert("RGBA")
    cottage = Image.open(ASSETS / "bay-art" / "terracotta-small.png").convert("RGBA")
    # Frames share the island's base rule: the ground point is (height - 1) logical
    # rows from the top; catalog sprites stand on row (height - 3).
    pieces = [oak] + [b.image for b in built] + [cottage]
    gap = 12
    width = sum(p.width for p in pieces) + gap * (len(pieces) + 1)
    ground = 230
    height = ground + 60
    image = meadow_tile(width, height)
    x = gap
    for piece in pieces:
        top = ground - piece.height + 2 * SCALE
        image.alpha_composite(piece, (x, top))
        x += piece.width + gap
    return scale_up(image, 2)


def silhouette(img: Image.Image) -> Image.Image:
    alpha = img.getchannel("A").point(lambda a: 255 if a == 255 else 0)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste((0, 0, 0, 255), mask=alpha)
    return out


def silhouette_sheet(built: List[Built]) -> Image.Image:
    cell = 96 + 24
    image = Image.new("RGBA", (len(built) * cell + 16, 96 + 96 + 48), "#ffffff")
    for i, b in enumerate(built):
        x = 16 + i * cell
        body = Image.new("RGBA", b.image.size, (0, 0, 0, 0))
        # Drop the translucent contact shadow: only the sprite's own shape counts.
        body.alpha_composite(b.image)
        image.alpha_composite(silhouette(body), (x, 12))
        image.alpha_composite(scale_up(silhouette(catalog_image(b)), 3), (x, 12 + 96 + 12))
    return image


def zoom_sheet(built: List[Built]) -> Image.Image:
    widest = max(b.image.width for b in built)
    cell = widest * 3 + 24
    tallest = max(b.image.height for b in built) * 3
    image = Image.new("RGBA", (len(built) * cell + 24, tallest + 32 * 9 + 72), "#7d984d")
    draw = ImageDraw.Draw(image)
    for i, b in enumerate(built):
        x = 24 + i * cell
        image.alpha_composite(scale_up(b.image, 3), (x, 12 + tallest - b.image.height * 3))
        image.alpha_composite(scale_up(catalog_image(b), 9), (x, tallest + 36))
        label(draw, (x, image.height - 18), b.art.id, "#f6f1df")
    return image


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", default="/tmp/beside-catalog-qa")
    parser.add_argument("--prefix", default="catalog")
    parser.add_argument("--only", action="append", default=[])
    args = parser.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    arts = [ITEMS[i] for i in args.only] if args.only else list(ITEMS.values())
    built = [build(a) for a in arts]
    sheets = {
        "catalog-light": catalog_sheet(built, LIGHT_PANEL, INK),
        "catalog-dark": catalog_sheet(built, DARK_PANEL, LIGHT_PANEL),
        "meadow": meadow_sheet(built),
        "silhouette": silhouette_sheet(built),
        "zoom": zoom_sheet(built),
    }
    for name, sheet in sheets.items():
        path = out / f"{args.prefix}-{name}.png"
        sheet.save(path)
        print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
