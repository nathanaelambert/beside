"""Deterministic pixel-art primitives for Beside catalog sprites.

Every sprite is authored natively at 3x density (one logical pixel = 3x3 device
pixels) into a *material buffer*: each device pixel stores a ``(ramp, tone)``
pair from the shared ramps in ``packages/rewards/art/ramps.json``. Colors are
only resolved at export, which keeps three rules easy to enforce:

* light always comes from the upper left (``LIGHT``), shading picks ramp tones
  rather than arbitrary colors, and every material uses at most 5 tones;
* outlines are *selective*: a darker step of the pixel's own ramp, never black;
* the derived 32 x 32 catalog sprite is a downsample of the same buffer, so the
  picker and the island always show the same object.

Nothing here is random: texture comes from an integer hash of the coordinates.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional, Sequence, Tuple

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAMPS_PATH = ROOT / "packages" / "rewards" / "art" / "ramps.json"
SCALE = 3

_ramp_data = json.loads(RAMPS_PATH.read_text())
RAMPS: Dict[str, List[str]] = _ramp_data["ramps"]
CONTACT_SHADOW = _ramp_data["contactShadow"]

# Upper-left key light, slightly toward the viewer (x right, y down, z out).
_l = (-0.56, -0.62, 0.55)
_n = math.sqrt(sum(c * c for c in _l))
LIGHT = tuple(c / _n for c in _l)

Mat = Tuple[str, int]
Shader = Callable[[int, int], Optional[Mat]]

# Logical frame sizes shipped at 3x, as (width, height).
SIZES = {"32": (32, 32), "40": (40, 40), "48": (48, 48), "64x70": (64, 70)}


def hex_rgb(value: str) -> Tuple[int, int, int]:
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16))


def rgb_hex(rgb: Sequence[int]) -> str:
    return "#%02x%02x%02x" % tuple(rgb[:3])


def color(mat: Mat) -> str:
    ramp, tone = mat
    tones = RAMPS[ramp]
    return tones[max(0, min(len(tones) - 1, tone))]


def hash01(x: int, y: int, seed: int = 0) -> float:
    """Stable 0..1 hash of integer coordinates."""
    h = (x * 374761393 + y * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h ^= h >> 16
    return (h & 0xFFFF) / 0xFFFF


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def band(d: float, tones: Sequence[int], bias: float = 0.0) -> int:
    """Map a lighting term in [-1, 1] onto an ordered tone list (dark -> light)."""
    t = clamp((d + 1.0) / 2.0 + bias, 0.0, 0.999)
    return tones[int(t * len(tones))]


@dataclass
class Sprite:
    """A logical ``width x height`` frame painted at 3x into a material buffer."""

    width: int
    height: int
    seed: int = 1
    mats: List[List[Optional[Mat]]] = field(init=False)
    weight: List[List[int]] = field(init=False)

    def __post_init__(self) -> None:
        self.W = self.width * SCALE
        self.H = self.height * SCALE
        self.mats = [[None] * self.W for _ in range(self.H)]
        # Downsampling weight: details (eyes, seams) survive the 1x derivation.
        self.weight = [[1] * self.W for _ in range(self.H)]
        self.no_outline: set = set()

    # -- raw access -------------------------------------------------------------
    def put(self, x: int, y: int, mat: Optional[Mat], detail: int = 1) -> None:
        if 0 <= x < self.W and 0 <= y < self.H:
            self.mats[y][x] = mat
            self.weight[y][x] = detail

    def get(self, x: int, y: int) -> Optional[Mat]:
        if 0 <= x < self.W and 0 <= y < self.H:
            return self.mats[y][x]
        return None

    def mark(self, x: int, y: int, mat: Mat, detail: int = 1) -> None:
        """Paint only inside the existing silhouette (accents never grow it)."""
        if self.get(x, y) is not None:
            self.put(x, y, mat, detail)

    # -- shapes -----------------------------------------------------------------
    def fill(self, inside: Callable[[float, float], bool], bbox, shader: Shader,
             detail: int = 1, clip: bool = False) -> None:
        x0, y0, x1, y1 = bbox
        for y in range(max(0, int(math.floor(y0))), min(self.H, int(math.ceil(y1)) + 1)):
            for x in range(max(0, int(math.floor(x0))), min(self.W, int(math.ceil(x1)) + 1)):
                if clip and self.mats[y][x] is None:
                    continue
                if inside(x + 0.5, y + 0.5):
                    mat = shader(x, y)
                    if mat is not None:
                        self.put(x, y, mat, detail)

    def poly(self, points: Sequence[Tuple[float, float]], shader: Shader,
             detail: int = 1, clip: bool = False) -> None:
        xs = [p[0] for p in points]
        ys = [p[1] for p in points]

        def inside(px: float, py: float) -> bool:
            hit = False
            j = len(points) - 1
            for i in range(len(points)):
                xi, yi = points[i]
                xj, yj = points[j]
                if (yi > py) != (yj > py):
                    if px < (xj - xi) * (py - yi) / (yj - yi) + xi:
                        hit = not hit
                j = i
            return hit

        self.fill(inside, (min(xs), min(ys), max(xs), max(ys)), shader, detail, clip)

    def rect(self, x0: float, y0: float, x1: float, y1: float, shader: Shader,
             detail: int = 1, clip: bool = False) -> None:
        """Half-open pixel rectangle [x0, x1) x [y0, y1)."""
        self.fill(lambda px, py: x0 <= px < x1 and y0 <= py < y1,
                  (x0, y0, x1, y1), shader, detail, clip)

    def ellipse(self, cx: float, cy: float, rx: float, ry: float, shader: Shader,
                detail: int = 1, clip: bool = False) -> None:
        self.fill(lambda px, py: ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1.0,
                  (cx - rx, cy - ry, cx + rx, cy + ry), shader, detail, clip)

    def line(self, x0: float, y0: float, x1: float, y1: float, mat: Mat,
             width: float = 1.0, detail: int = 1, clip: bool = False) -> None:
        length = max(1e-6, math.hypot(x1 - x0, y1 - y0))
        r = width / 2.0

        def inside(px: float, py: float) -> bool:
            t = clamp(((px - x0) * (x1 - x0) + (py - y0) * (y1 - y0)) / (length * length), 0, 1)
            return math.hypot(px - (x0 + t * (x1 - x0)), py - (y0 + t * (y1 - y0))) <= r

        self.fill(inside, (min(x0, x1) - r, min(y0, y1) - r, max(x0, x1) + r, max(y0, y1) + r),
                  lambda x, y: mat, detail, clip)

    # -- lit volumes ------------------------------------------------------------
    def ellipsoid(self, cx: float, cy: float, rx: float, ry: float, ramp: str,
                  tones: Sequence[int], bias: float = 0.0, grain: float = 0.08,
                  detail: int = 1, clip: bool = False) -> None:
        seed = self.seed

        def shader(x: int, y: int) -> Mat:
            nx = (x + 0.5 - cx) / rx
            ny = (y + 0.5 - cy) / ry
            nz = math.sqrt(max(0.0, 1.0 - nx * nx - ny * ny))
            d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
            # Clustered (2 px) jitter breaks the bands without single-pixel noise.
            d += (hash01(x // 2, y // 2, seed) - 0.5) * grain
            return (ramp, band(d * 1.25 - 0.15, tones, bias))

        self.ellipse(cx, cy, rx, ry, shader, detail, clip)

    def cylinder(self, x0: float, x1: float, y0: float, y1: float, ramp: str,
                 tones: Sequence[int], bias: float = 0.0, grain: float = 0.0,
                 detail: int = 1) -> None:
        """Upright cylinder: the light term only depends on the column."""
        cx = (x0 + x1) / 2.0
        r = max(0.5, (x1 - x0) / 2.0)
        seed = self.seed

        def shader(x: int, y: int) -> Mat:
            nx = clamp((x + 0.5 - cx) / r, -1, 1)
            nz = math.sqrt(max(0.0, 1 - nx * nx))
            d = nx * LIGHT[0] + nz * LIGHT[2] * 0.9
            d += (hash01(x // 2, y // 3, seed) - 0.5) * grain
            return (ramp, band(d * 1.35 - 0.1, tones, bias))

        self.rect(x0, y0, x1, y1, shader, detail)

    def box(self, x0: float, y0: float, x1: float, y1: float, top: float, ramp: str,
            tones: Tuple[int, int, int], side: float = 0.0, texture: str = "",
            detail: int = 1) -> None:
        """A block seen in the catalog's 3/4 view.

        ``[x0, x1) x [y0, y1)`` is the front face; ``top`` device pixels of lid
        sit above it. ``tones`` are (shadow side, front, lid). ``side`` pixels of
        the right end turn away from the light. ``texture`` is "", "stone"
        (sparse chipped blocks) or "wood" (grain streaks along the board).
        """
        shadow, front, lid = tones
        self.rect(x0, y0, x1, y1, self.textured(ramp, front, texture), detail)
        if side:
            self.rect(x1 - side, y0, x1, y1, self.textured(ramp, shadow, texture), detail)
        if top:
            self.rect(x0, y0 - top, x1, y0, self.textured(ramp, lid, texture), detail)

    def textured(self, ramp: str, tone: int, texture: str = "") -> Shader:
        """Flat tone with clustered material texture (never single-pixel noise)."""
        seed = self.seed
        top_tone = len(RAMPS[ramp]) - 1

        def shader(x: int, y: int) -> Mat:
            if texture == "wood":
                # Streaks 6-12 px long, offset per row so they never line up.
                h = hash01((x + int(hash01(y, 0, seed) * 9)) // 7, y, seed)
                t = tone - 1 if h < 0.12 else tone + 1 if h > 0.93 else tone
            elif texture == "stone":
                h = hash01(x // 4, y // 3, seed)
                t = tone - 1 if h < 0.07 else tone + 1 if h > 0.94 else tone
            else:
                t = tone
            return (ramp, int(clamp(t, 0, top_tone)))

        return shader

    # -- finishing --------------------------------------------------------------
    def outline(self, buffer: Optional[List[List[Optional[Mat]]]] = None,
                lit_step: int = 1) -> List[List[Optional[Mat]]]:
        """Selective outline: shadow-side edges take the ramp's darkest tone; edges
        that face the light (top/left) only step one tone down."""
        mats = buffer if buffer is not None else self.mats
        h = len(mats)
        w = len(mats[0])
        out = [row[:] for row in mats]

        def empty(x: int, y: int) -> bool:
            return not (0 <= x < w and 0 <= y < h) or mats[y][x] is None

        for y in range(h):
            for x in range(w):
                mat = mats[y][x]
                if mat is None or (buffer is None and (x, y) in self.no_outline):
                    continue
                ramp, tone = mat
                if empty(x + 1, y) or empty(x, y + 1):
                    out[y][x] = (ramp, 0)
                elif (empty(x - 1, y) and not (empty(x + 1, y) or empty(x + 2, y))) or (
                    empty(x, y - 1) and not (empty(x, y + 1) or empty(x, y + 2))
                ):
                    # Lit edges of features at least 3 px thick step down; thinner
                    # strokes (poles, stems) keep their light so they never go muddy.
                    out[y][x] = (ramp, max(0, min(tone - lit_step, 1 if tone > 2 else tone - lit_step)))
        return out

    def skip_outline(self, x0: int, y0: int, x1: int, y1: int) -> None:
        """Keep glow, sparkles and other emissive edges free of a dark rim."""
        for y in range(y0, y1):
            for x in range(x0, x1):
                self.no_outline.add((x, y))


def tones_used(mats: Iterable[Iterable[Optional[Mat]]]) -> Dict[str, set]:
    used: Dict[str, set] = {}
    for row in mats:
        for mat in row:
            if mat is not None:
                used.setdefault(mat[0], set()).add(mat[1])
    return used


def render(mats: List[List[Optional[Mat]]]) -> Image.Image:
    h = len(mats)
    w = len(mats[0])
    image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = image.load()
    for y in range(h):
        for x in range(w):
            mat = mats[y][x]
            if mat is not None:
                px[x, y] = hex_rgb(color(mat)) + (255,)
    return image


def contact_shadow(sprite: Sprite, mats: List[List[Optional[Mat]]]) -> Image.Image:
    """A flat, pixel-snapped contact shadow hugging each foot (visual only).

    Every column touching the ground within the bottom logical row casts a short
    shadow, widened by one logical pixel and dipping one logical row below the
    base. Separate feet keep separate shadows; it is drawn under the sprite.
    """
    h = len(mats)
    w = len(mats[0])
    image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bottom = max((y for y in range(h) if any(mats[y])), default=None)
    if bottom is None:
        return image
    feet = {x for y in range(bottom - SCALE + 1, bottom + 1) for x in range(w) if mats[y][x]}
    rgb = hex_rgb(CONTACT_SHADOW["color"])
    alpha = int(round(255 * CONTACT_SHADOW["alpha"]))
    px = image.load()
    for x in range(w):
        near = min((abs(x - f) for f in feet), default=99)
        if near > SCALE:
            continue
        # Rounded ends: the outermost columns are one row shallower.
        depth = SCALE - (1 if near > SCALE - 2 else 0)
        for y in range(bottom - 1, min(h, bottom + depth)):
            px[x, y] = rgb + (alpha,)
    return image


def downsample(sprite: Sprite, block: int = SCALE) -> List[List[Optional[Mat]]]:
    """Logical-resolution material buffer, one decision per ``block`` x ``block`` cell
    (3x3 by default; small plants use 2x2 so their catalog sprite fills the picker cell).

    The block keeps its dominant ramp at the median tone of that ramp, which
    flattens texture into clean bands. Detail strokes (weight >= 3, such as eyes,
    emblems and seams) win their block outright so features survive at 1x.
    """
    out: List[List[Optional[Mat]]] = []
    for ly in range(sprite.H // block):
        row: List[Optional[Mat]] = []
        for lx in range(sprite.W // block):
            ramps: Dict[str, List[int]] = {}
            detail: Optional[Tuple[int, Mat]] = None
            coverage = 0
            for dy in range(block):
                for dx in range(block):
                    x, y = lx * block + dx, ly * block + dy
                    mat = sprite.mats[y][x]
                    if mat is None:
                        continue
                    coverage += 1
                    weight = sprite.weight[y][x]
                    ramps.setdefault(mat[0], []).extend([mat[1]] * weight)
                    if weight >= 3 and (detail is None or weight > detail[0]):
                        detail = (weight, mat)
            if coverage * 9 < 4 * block * block:
                row.append(None)
            elif detail is not None:
                row.append(detail[1])
            else:
                ramp, tones = max(ramps.items(), key=lambda kv: (len(kv[1]), kv[0]))
                tones.sort()
                row.append((ramp, tones[(len(tones) - 1) // 2]))
        out.append(row)
    return out


def alpha_rows(image: Image.Image, logical_width: int, logical_height: int) -> List[int]:
    """Per logical row, the opaque span as ``start << 7 | end`` (end exclusive)."""
    alpha = image.getchannel("A").load()
    rows: List[int] = []
    for ly in range(logical_height):
        cols = [
            lx
            for lx in range(logical_width)
            if any(
                alpha[lx * SCALE + dx, ly * SCALE + dy] > 0
                for dy in range(SCALE)
                for dx in range(SCALE)
            )
        ]
        rows.append((min(cols) << 7 | (max(cols) + 1)) if cols else 0)
    return rows


def quantize(mats: List[List[Optional[Mat]]], limit: int = 16) -> List[List[Optional[Mat]]]:
    """Merge the rarest colors into their nearest neighbours until <= ``limit``."""
    counts: Dict[Mat, int] = {}
    for row in mats:
        for mat in row:
            if mat is not None:
                counts[mat] = counts.get(mat, 0) + 1
    mapping = {mat: mat for mat in counts}
    live = dict(counts)
    while len(live) > limit:
        rare = min(live, key=lambda m: (live[m], m))
        rgb = hex_rgb(color(rare))
        nearest = min(
            (m for m in live if m != rare),
            key=lambda m: sum((a - b) ** 2 for a, b in zip(rgb, hex_rgb(color(m)))),
        )
        live[nearest] += live.pop(rare)
        for key, value in mapping.items():
            if value == rare:
                mapping[key] = nearest
    return [[mapping[m] if m is not None else None for m in row] for row in mats]


PALETTE_KEYS = "abcdefghijklmnopqrstuvwxyz"


def pixel_art(mats: List[List[Optional[Mat]]]) -> dict:
    """Serialise a logical material buffer as a ``PixelArt`` record."""
    colors: List[str] = []
    for ramp in RAMPS:
        for tone, value in enumerate(RAMPS[ramp]):
            if any(m == (ramp, tone) for row in mats for m in row) and value not in colors:
                colors.append(value)
    # Darkest first reads naturally in diffs, matching the hand-authored catalog.
    colors.sort(key=lambda c: (sum(hex_rgb(c)), c))
    keys = {c: PALETTE_KEYS[i] for i, c in enumerate(colors)}
    pixels = ["".join(keys[color(m)] if m is not None else "." for m in row) for row in mats]
    return {"format": "pixel-art", "palette": {keys[c]: c for c in colors}, "pixels": pixels}
