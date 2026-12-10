"""Turn a registered item into its shipped outputs (pure: no file writes)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional

from PIL import Image

from items import GROWTH_STAGES, ItemArt
from toolkit import (
    SCALE,
    Mat,
    Sprite,
    alpha_rows,
    contact_shadow,
    downsample,
    pixel_art,
    quantize,
    render,
    tones_used,
)

CATALOG = 32
CATALOG_BASE_ROW = 29
MAX_TONES = 5


@dataclass
class Built:
    art: ItemArt
    sprite: Sprite
    image: Image.Image  # 3x frame: contact shadow under the outlined sprite.
    rows: List[int]
    pixel_art: dict
    logical: List[List[Optional[Mat]]]
    # Growing items: the sprout and young frames (32 x 32), each a full build.
    stages: Dict[str, "Built"] = field(default_factory=dict)


def fit_catalog(mats: List[List[Optional[Mat]]]) -> List[List[Optional[Mat]]]:
    """Place a logical buffer in the 32 x 32 catalog cell, base on row 29.

    Frames larger than the cell are reduced by area voting, so 40/48/64-wide
    island art still derives a catalog sprite that keeps the same silhouette.
    """
    h, w = len(mats), len(mats[0])
    ys = [y for y in range(h) if any(mats[y])]
    xs = [x for x in range(w) if any(mats[y][x] for y in range(h))]
    top, bottom, left, right = ys[0], ys[-1], xs[0], xs[-1]
    bw, bh = right - left + 1, bottom - top + 1
    factor = max(1.0, bw / CATALOG, bh / (CATALOG_BASE_ROW + 1))
    ow, oh = int(round(bw / factor)), int(round(bh / factor))
    out: List[List[Optional[Mat]]] = [[None] * CATALOG for _ in range(CATALOG)]
    ox = (CATALOG - ow) // 2
    oy = CATALOG_BASE_ROW + 1 - oh
    for y in range(oh):
        for x in range(ow):
            votes = {}
            covered = 0
            total = 0
            sy0, sy1 = top + int(y * factor), top + max(int(y * factor) + 1, int((y + 1) * factor))
            sx0, sx1 = left + int(x * factor), left + max(int(x * factor) + 1, int((x + 1) * factor))
            for sy in range(sy0, min(sy1, bottom + 1)):
                for sx in range(sx0, min(sx1, right + 1)):
                    total += 1
                    m = mats[sy][sx]
                    if m is not None:
                        covered += 1
                        votes[m] = votes.get(m, 0) + 1
            if total and covered * 2 >= total:
                out[oy + y][ox + x] = max(votes.items(), key=lambda kv: (kv[1], -kv[0][1]))[0]
    return out


def catalog_block(sprite: Sprite) -> int:
    """Device pixels per catalog pixel: 3 (one logical pixel), or 2 when the art is small
    enough to fit the cell at 1.5x, so little plants still fill the picker."""
    rows = [y for y, row in enumerate(sprite.mats) if any(row)]
    cols = [x for x in range(sprite.W) if any(row[x] for row in sprite.mats)]
    w, h = cols[-1] - cols[0] + 1, rows[-1] - rows[0] + 1
    return 2 if w <= 2 * (CATALOG - 2) and h <= 2 * (CATALOG_BASE_ROW - 1) else SCALE


def build(art: ItemArt) -> Built:
    if not art.growth:
        return build_frame(art)
    built = build_frame(art.stage("mature"))
    built.art = art
    # Stage fallbacks are drawn 1:1 in the island's 32 x 32 plant cell, so they keep
    # one catalog pixel per logical pixel; only the picker sprite fills its cell.
    built.stages = {stage: build_frame(art.stage(stage), fill=False) for stage in GROWTH_STAGES}
    return built


def build_frame(art: ItemArt, fill: bool = True) -> Built:
    width, height = art.frame
    sprite = Sprite(width, height, seed=art.seed)
    art.draw(sprite)
    # The base row is a hard floor: leafy edges and mounds never dip below it.
    for y in range((height - 2) * SCALE, height * SCALE):
        sprite.mats[y] = [None] * (width * SCALE)

    used = tones_used(sprite.mats)
    for ramp, tones in used.items():
        if len(tones) > MAX_TONES + 1:  # One extra step is reserved for the outline.
            raise ValueError(f"{art.id}: {ramp} uses {len(tones)} tones; keep it to {MAX_TONES}")

    outlined = sprite.outline()
    body = render(outlined)
    image = contact_shadow(sprite, outlined)
    image.alpha_composite(body)
    rows = alpha_rows(body, width, height)
    bottom = max(i for i, span in enumerate(rows) if span)
    if bottom != height - 3:
        raise ValueError(f"{art.id}: base must sit on logical row {height - 3}, found {bottom}")

    # Outline at 1x, then apply the hand-tuned pixels last so they always win.
    logical = Sprite(CATALOG, CATALOG).outline(fit_catalog(downsample(sprite, catalog_block(sprite) if fill else SCALE)))
    for x, y, mat in art.fix1x:
        logical[y][x] = mat
    logical = quantize(logical, 16)
    pa = pixel_art(logical)
    if max(i for i, row in enumerate(pa["pixels"]) if row.strip(".")) != CATALOG_BASE_ROW:
        raise ValueError(f"{art.id}: derived catalog sprite must stand on row {CATALOG_BASE_ROW}")
    return Built(art, sprite, image, rows, pa, logical)


def catalog_image(built: Built) -> Image.Image:
    return render(built.logical)


def scale_up(image: Image.Image, factor: int) -> Image.Image:
    return image.resize((image.width * factor, image.height * factor), Image.NEAREST)


__all__ = ["Built", "build", "catalog_image", "scale_up", "SCALE"]
