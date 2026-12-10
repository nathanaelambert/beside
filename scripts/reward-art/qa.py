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

    python3 scripts/reward-art/qa.py --wave1         # the Wave 1 review set

writes wave1-trees.png and wave1-flowers.png (sprout, young and mature on the lawn with the
1x picker sprite), wave1-wilds-paths.png (3x frames over 1x sprites),
wave1-landmarks-meadow.png (landmarks between the oak and the cozy cottage) and
wave1-silhouettes.png (every Wave 1 item in solid black, 3x and 1x).

    python3 scripts/reward-art/qa.py --wave2         # the Wave 2 review set

writes wave2-flagpoles-furniture.png, wave2-homestead.png and wave2-studio-outdoors.png (3x frames
on the lawn over 1x picker sprites), wave2-landmarks-meadow.png (statues and buildings between
the oak and the cozy cottage) and wave2-silhouettes.png (every Wave 2 item in solid black).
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


WAVE1 = {
    "trees": ["weeping-willow", "red-maple", "silver-birch", "apple-tree", "lemon-tree", "olive-tree",
              "italian-cypress", "coconut-palm", "magnolia-tree", "golden-ginkgo", "jacaranda-tree"],
    "flowers": ["red-poppies", "hydrangea", "marigolds", "bluebells", "daisies", "foxglove", "peonies",
                "irises", "cosmos", "crocus", "rose-bush"],
    "wilds": ["fern", "toadstool-ring", "cattail-reeds", "blueberry-bush", "pumpkin-patch", "lettuce-row",
              "strawberry-patch", "boxwood-ball", "pampas-grass", "bamboo-clump", "mossy-boulder",
              "river-pebbles"],
    "paths": ["stepping-stones", "iron-lamppost", "paper-lantern-pole", "string-light-post",
              "birdhouse-post", "milestone-stone", "rose-trellis", "stone-urn"],
    "landmarks": ["tea-pavilion", "observatory", "windmill", "clocktower", "dovecote-tower", "greenhouse",
                  "great-cairn", "zen-sand-garden"],
}


def framed(img: Image.Image, background: str, pad: int = 2) -> Image.Image:
    panel = Image.new("RGBA", (img.width + 2 * pad, img.height + 2 * pad), background)
    panel.alpha_composite(img, (pad, pad))
    return panel


def grid(cells: List[Image.Image], columns: int, gap: int = 12, background: str = "#2f3f33") -> Image.Image:
    rows = [cells[i:i + columns] for i in range(0, len(cells), columns)]
    cw = max(c.width for c in cells)
    rh = [max(c.height for c in row) for row in rows]
    image = Image.new("RGBA", (columns * (cw + gap) + gap, sum(rh) + gap * (len(rows) + 1)), background)
    y = gap
    for row, h in zip(rows, rh):
        for k, cell in enumerate(row):
            image.alpha_composite(cell, (gap + k * (cw + gap), y + h - cell.height))
        y += h + gap
    return image


def growth_cell(b: Built, zoom: int = 2) -> Image.Image:
    """Sprout, young and mature standing on the lawn (island scale x zoom), with the
    1x picker sprite (x zoom) on the light panel below."""
    frames = [b.stages["sprout"].image, b.stages["young"].image, b.image]
    ground = max(f.height for f in frames)
    lawn_w = sum(f.width for f in frames) + 6 * (len(frames) + 1)
    lawn = meadow_tile(lawn_w, ground + 4)
    x = 6
    for f in frames:
        lawn.alpha_composite(f, (x, ground - f.height + 2 * SCALE))
        x += f.width + 6
    lawn = scale_up(lawn, zoom)
    picker = framed(scale_up(catalog_image(b), zoom), LIGHT_PANEL, 4)
    cell = Image.new("RGBA", (lawn.width, lawn.height + picker.height + 26), "#2f3f33")
    cell.alpha_composite(lawn, (0, 0))
    cell.alpha_composite(picker, (0, lawn.height + 4))
    draw = ImageDraw.Draw(cell)
    label(draw, (picker.width + 10, lawn.height + 8), b.art.id, "#f6f1df")
    label(draw, (picker.width + 10, lawn.height + 22), "sprout / young / mature + 1x picker", "#c9d3b8")
    return cell


def pair_cell(b: Built, zoom: int = 2) -> Image.Image:
    """The 3x island frame on the lawn above the 1x picker sprite, both at the same zoom."""
    lawn = meadow_tile(b.image.width + 12, b.image.height + 4)
    lawn.alpha_composite(b.image, (6, 2 * SCALE - 2))
    lawn = scale_up(lawn, zoom)
    picker = framed(scale_up(catalog_image(b), zoom), LIGHT_PANEL, 4)
    cell = Image.new("RGBA", (max(lawn.width, picker.width), lawn.height + picker.height + 24), "#2f3f33")
    cell.alpha_composite(lawn, (0, 0))
    cell.alpha_composite(picker, (0, lawn.height + 4))
    label(ImageDraw.Draw(cell), (picker.width + 8, lawn.height + 10), b.art.id, "#f6f1df")
    return cell


def landmark_meadow(built: List[Built], per_row: int = 4) -> Image.Image:
    """Landmarks on real meadow grass, each row framed by the meadow oak and the cozy cottage."""
    rows = [built[i:i + per_row] for i in range(0, len(built), per_row)]
    return grid([meadow_sheet(row) for row in rows], 1, gap=8)


def silhouette_grid(built: List[Built], columns: int = 10) -> Image.Image:
    cells = []
    for b in built:
        body = silhouette(b.image)
        small = scale_up(silhouette(catalog_image(b)), 2)
        cell = Image.new("RGBA", (max(body.width, small.width) + 8, body.height + small.height + 30), "#ffffff")
        cell.alpha_composite(body, (4, 4))
        cell.alpha_composite(small, (4, body.height + 10))
        label(ImageDraw.Draw(cell), (4, cell.height - 14), b.art.id, "#555555")
        cells.append(cell)
    return grid(cells, columns, gap=6, background="#ffffff")


def wave1(out: Path) -> None:
    def built(group: str) -> List[Built]:
        return [build(ITEMS[i]) for i in WAVE1[group]]

    trees, flowers = built("trees"), built("flowers")
    wilds_paths = built("wilds") + built("paths")
    landmarks = built("landmarks")
    sheets = {
        "wave1-trees": grid([growth_cell(b) for b in trees], 3),
        "wave1-flowers": grid([growth_cell(b, 3) for b in flowers], 3),
        "wave1-wilds-paths": grid([pair_cell(b, 3) for b in wilds_paths], 5),
        "wave1-landmarks-meadow": landmark_meadow(landmarks),
        "wave1-silhouettes": silhouette_grid(trees + flowers + wilds_paths + landmarks),
    }
    for name, sheet in sheets.items():
        path = out / f"{name}.png"
        sheet.save(path)
        print(path)


WAVE2 = {
    "flagpoles": ["weathervane", "windsock", "bunting-mast", "crest-banner", "trail-signpost", "signal-flag-mast"],
    "furniture": ["picnic-table", "porch-swing", "hammock", "adirondack-pair", "tea-table", "bistro-parasol",
                  "rocking-chair", "log-stool-circle", "cushion-nook"],
    "homestead": ["clothesline", "washtub", "firewood-stack", "sorting-bay", "rain-barrel", "potting-bench",
                  "herb-planter", "wheelbarrow", "broom-rack", "rug-rack", "watering-station", "brick-bread-oven",
                  "market-cart", "cider-press"],
    "studio": ["easel", "drafting-table", "little-free-library", "brass-telescope", "pottery-wheel", "cello-stand",
               "gramophone-stand", "cinema-screen", "typewriter-desk", "chalkboard", "globe-stand"],
    "outdoors": ["a-frame-tent", "campfire-kettle", "kayak-rack", "bike-rack", "archery-target", "yoga-deck",
                 "bouldering-rock", "fishing-spot", "trail-pack", "finish-line"],
    "statues": ["sundial", "armillary-sphere", "wishing-well", "moon-gate", "tiered-fountain", "koi-basin",
                "ships-bell", "bronze-stag", "rose-arbor"],
    "buildings": ["bandstand", "treehouse", "kiln-workshop", "garden-shed"],
}


def wave2(out: Path) -> None:
    def built(*groups: str) -> List[Built]:
        return [build(ITEMS[i]) for g in groups for i in WAVE2[g]]

    flag_furn = built("flagpoles", "furniture")
    homestead = built("homestead")
    studio_out = built("studio", "outdoors")
    landmarks = built("statues", "buildings")
    sheets = {
        "wave2-flagpoles-furniture": grid([pair_cell(b, 3) for b in flag_furn], 5),
        "wave2-homestead": grid([pair_cell(b, 3) for b in homestead], 5),
        "wave2-studio-outdoors": grid([pair_cell(b, 3) for b in studio_out], 6),
        "wave2-landmarks-meadow": landmark_meadow(landmarks, per_row=5),
        "wave2-silhouettes": silhouette_grid(flag_furn + homestead + studio_out + landmarks, 11),
    }
    for name, sheet in sheets.items():
        path = out / f"{name}.png"
        sheet.save(path)
        print(path)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", default="/tmp/beside-catalog-qa")
    parser.add_argument("--prefix", default="catalog")
    parser.add_argument("--only", action="append", default=[])
    parser.add_argument("--wave1", action="store_true", help="write the Wave 1 review sheets")
    parser.add_argument("--wave2", action="store_true", help="write the Wave 2 review sheets")
    args = parser.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    if args.wave1:
        wave1(out)
        return 0
    if args.wave2:
        wave2(out)
        return 0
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
