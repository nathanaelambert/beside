"""Flowers: 32 x 32 plants that grow from a leaf tuft to a bud to full bloom."""

from __future__ import annotations

import math
from typing import Sequence, Tuple

from items import item
from items.flora import bud_stem, canopy, ground, leaf, leaf_tuft, stem
from toolkit import Sprite, hash01

CX = 48


# -- flower heads -----------------------------------------------------------------------

def radial(s: Sprite, x: float, y: float, r: float, petals: int, ramp: str, tones: Sequence[int],
           center: Tuple[str, Sequence[int]], tilt: float = 0.72, rot: float = 0.0,
           petal_w: float = 0.42) -> None:
    """A daisy-like head seen slightly from above: petals radiate around a domed center."""
    for k in range(petals):
        a = rot + k * 2 * math.pi / petals
        px, py = math.cos(a), math.sin(a) * tilt
        tip = (x + px * r, y + py * r)
        w = r * petal_w
        nx, ny = -math.sin(a) * w / 2, math.cos(a) * tilt * w / 2
        # Petals facing the light (upper left) are brighter.
        lit = px * -0.6 + py * -0.8
        tone = tones[2] if lit > 0.2 else tones[1] if lit > -0.45 else tones[0]
        mid = (x + px * r * 0.55, y + py * r * 0.55)
        s.poly([(x, y), (mid[0] + nx, mid[1] + ny), tip, (mid[0] - nx, mid[1] - ny)],
               lambda px_, py_, tone=tone: (ramp, tone), detail=3)
    cramp, ctones = center
    cr = max(1.6, r * 0.32)
    s.ellipsoid(x, y, cr, cr * 0.85, cramp, ctones, grain=0, detail=4)


def pompom(s: Sprite, x: float, y: float, r: float, ramp: str, tones: Sequence[int], seed: int = 1,
           ruffle: int = 3, squash: float = 0.9) -> None:
    """A full, ruffled bloom (marigold, peony, rose): a scalloped dome of petal clusters,
    each cluster tucked under a darker frilled edge."""
    canopy(s, [(x, y, r, squash)], ramp, tones, seed=seed, leaf=2.2, bumps=0.07, backing=0, rim=True)
    for cy in range(int(y - r), int(y + r) + 1, 3):
        for cx in range(int(x - r) + (cy // 3) % 2 * 2, int(x + r) + 1, 4):
            if ((cx - x) / r) ** 2 + ((cy - y) / (r * squash)) ** 2 > 0.72:
                continue
            if hash01(cx, cy, seed) < 0.25 * ruffle:
                current = s.get(cx, cy + 2)
                if current is not None and current[0] == ramp:
                    s.mark(cx, cy + 2, (ramp, max(tones[0], current[1] - 1)), 1)
                    s.mark(cx + 1, cy + 2, (ramp, max(tones[0], current[1] - 1)), 1)
    s.mark(int(x - r * 0.4), int(y - r * 0.5), (ramp, tones[-1]), 2)
    s.mark(int(x - r * 0.4) + 1, int(y - r * 0.5), (ramp, tones[-1]), 2)


def bell(s: Sprite, x: float, y: float, w: float, h: float, ramp: str, tones: Sequence[int],
         flare: bool = True) -> None:
    """A hanging bell: rounded top, flared scalloped mouth."""
    s.ellipsoid(x, y, w * 0.5, h * 0.55, ramp, tones, grain=0, detail=2)
    if flare:
        s.poly([(x - w * 0.55, y + h * 0.15), (x + w * 0.55, y + h * 0.15), (x + w * 0.75, y + h * 0.6),
                (x - w * 0.75, y + h * 0.6)], lambda px, py: (ramp, tones[1] if px > x else tones[2]),
               detail=2)
        s.line(x - w * 0.6, y + h * 0.6, x + w * 0.6, y + h * 0.6, (ramp, tones[0]), 1.0, detail=3)


def foliage(s: Sprite, cx: float, w: float, h: float, ramp: str = "stem", tones=(1, 2, 3, 4),
            seed: int = 3, lumps: int = 4) -> None:
    """A low, rounded leafy mound at the base of a clump."""
    g = ground(s)
    clumps = []
    for k in range(lumps):
        t = (k / max(1, lumps - 1)) - 0.5
        r = h * (0.6 - abs(t) * 0.25)
        # An arc: the middle lumps sit higher than the ends.
        clumps.append((cx + t * (w - r * 1.8), g - r * 0.8 - (0.25 - t * t) * h * 1.1, r))
    canopy(s, clumps, ramp, tones, seed=seed, leaf=2.4, bumps=0.1,
           bounds=(cx - w / 2, g - h * 1.2, cx + w / 2, g))


def basal_leaves(s: Sprite, spec: Sequence[Tuple[float, float, float]], width: float = 5.0,
                 ramp: str = "stem", base_y: float = None) -> None:
    """Leaves springing from the soil: (dx, height, lean) each."""
    g = ground(s) if base_y is None else base_y
    for dx, height, lean in spec:
        tones = (3, 4) if dx < 0 else (1, 3)
        leaf(s, CX + dx * 0.3, g - 1, CX + dx + lean, g - height, width, ramp, tones, vein=None)


def base_soil(s: Sprite, w: float = 10) -> None:
    g = ground(s)
    s.ellipsoid(CX, g - 2.5, w, 2.5, "stem", (0, 1, 2), grain=0.3)


def closed_bud(s: Sprite, x: float, y: float, ramp: str, tones: Sequence[int], w: float = 3.4,
               h: float = 5.0, sepal: bool = True) -> None:
    s.ellipsoid(x, y, w, h, ramp, tones, grain=0, detail=3)
    if sepal:
        s.poly([(x - w, y + h * 0.3), (x + w, y + h * 0.3), (x, y + h + 1.5)],
               lambda px, py: ("stem", 3 if px < x else 2), detail=2)


def simple_young(s: Sprite, ramp: str, tones: Sequence[int], height: float = 26, lean: float = 0) -> None:
    """Bud stage for single-stemmed flowers: a stem with two leaves and a closed bud."""
    g = ground(s)
    top = bud_stem(s, height, [(CX, g - 8, CX - 11, g - 15), (CX, g - 11, CX + 11, g - 19)])
    closed_bud(s, CX + lean, top - 2, ramp, tones)


def bush_young(s: Sprite, ramp: str, tones: Sequence[int], leaf_ramp: str = "stem", w: float = 30,
               h: float = 16, buds=((40, 0), (54, 2), (47, -3))) -> None:
    """Bud stage for bushy flowers: a small leaf mound dotted with color."""
    base_soil(s, 12)
    foliage(s, CX, w, h, leaf_ramp, seed=5, lumps=3)
    g = ground(s)
    for x, dy in buds:
        closed_bud(s, x, g - h - 1 + dy, ramp, tones, 2.6, 3.4, sepal=False)


# -- red poppies -----------------------------------------------------------------------

def poppy(s: Sprite, x: float, y: float, r: float = 7.5, turn: float = 0.0) -> None:
    """A papery scarlet cup: two back petals, two front petals and a dark heart."""
    s.ellipse(x, y - 1, r, r * 0.65, lambda px, py: ("scarlet", 2 if px > x else 3), detail=2)
    s.ellipse(x - r * 0.45 + turn, y + 1, r * 0.62, r * 0.6, lambda px, py: ("scarlet", 4), detail=2)
    s.ellipse(x + r * 0.45 + turn, y + 1, r * 0.62, r * 0.6, lambda px, py: ("scarlet", 3), detail=2)
    s.ellipse(x + turn, y - 1.5, r * 0.32, r * 0.22, lambda px, py: ("iron", 0), detail=4)
    s.put(int(x + turn) - 1, int(y - 2), ("navy", 1), detail=4)
    s.put(int(x - r * 0.6), int(y), ("scarlet", 5), detail=3)


@item("red-poppies", growth=True, seed=3)
def red_poppies(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        leaf_tuft(s, "stem", spread=10, height=14, count=4)
        return
    g = ground(s)
    if stage == "young":
        base_soil(s)
        stem(s, [(CX, g - 2), (CX - 2, g - 16), (CX + 2, g - 28)], ("stem", 3), 2.0)
        stem(s, [(CX + 2, g - 2), (CX + 8, g - 14), (CX + 12, g - 18)], ("stem", 2), 1.8)
        closed_bud(s, CX + 3, g - 31, "stem", (1, 2, 3, 4), 3, 4.4, sepal=False)
        s.mark(int(CX + 3), int(g - 34), ("scarlet", 3), 3)
        closed_bud(s, CX + 13, g - 19, "stem", (1, 2, 3), 2.6, 3.4, sepal=False)
        basal_leaves(s, [(-12, 10, -2), (12, 9, 2), (-5, 14, -3)], 4.0)
        return
    base_soil(s, 12)
    basal_leaves(s, [(-14, 10, -2), (13, 9, 3), (-6, 14, -3), (6, 12, 2)], 4.2)
    stem(s, [(CX - 2, g - 2), (CX - 6, g - 18), (CX - 12, g - 34)], ("stem", 3), 1.8)
    stem(s, [(CX + 1, g - 2), (CX + 2, g - 24), (CX + 5, g - 44)], ("stem", 3), 1.8)
    stem(s, [(CX + 3, g - 2), (CX + 12, g - 14), (CX + 18, g - 26)], ("stem", 2), 1.8)
    stem(s, [(CX - 1, g - 2), (CX - 14, g - 12), (CX - 20, g - 20)], ("stem", 2), 1.6)
    # A nodding bud.
    s.ellipse(CX - 21, g - 18, 2.6, 3.4, lambda x, y: ("stem", 3 if x < CX - 21 else 2), detail=3)
    poppy(s, CX - 12, g - 36, 7.5)
    poppy(s, CX + 5, g - 46, 8.0, 0.5)
    poppy(s, CX + 18, g - 28, 6.5, -0.5)


# -- blue hydrangea --------------------------------------------------------------------

def hydrangea_head(s: Sprite, x: float, y: float, r: float, seed: int) -> None:
    canopy(s, [(x, y, r, 0.9)], "sky", (1, 2, 3, 4), seed=seed, leaf=2.6, bumps=0.06, backing=0)
    # Four-petal florets catching the light.
    for k in range(int(r * r / 6)):
        fx = x + (hash01(k, 1, seed) - 0.5) * r * 1.7
        fy = y + (hash01(k, 2, seed) - 0.5) * r * 1.5
        dist = ((fx - x) / r) ** 2 + ((fy - y) / (r * 0.9)) ** 2
        if dist > 0.75:
            continue
        lit = (fx - x) * 0.8 + (fy - y) < r * 0.2
        tone = 5 if lit else 3
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            s.mark(int(fx) + dx, int(fy) + dy, ("sky", tone), 2)
        s.mark(int(fx), int(fy), ("sky", 2), 2)


@item("hydrangea", growth=True, seed=5)
def hydrangea(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        base_soil(s, 11)
        g = ground(s)
        for dx, h, lean in ((-8, 12, -6), (8, 11, 6), (0, 15, 0)):
            leaf(s, CX + dx * 0.2, g - 2, CX + dx + lean, g - h, 9, "stem", (3, 4) if dx <= 0 else (1, 3), vein=1)
        return
    if stage == "young":
        bush_young(s, "sky", (2, 3, 4), "oak", 34, 18, ((40, 1), (56, 2), (48, -3)))
        return
    base_soil(s, 15)
    g = ground(s)
    # Broad, glossy leaves.
    for x0, y0, x1, y1 in ((CX, g - 4, CX - 20, g - 14), (CX, g - 4, CX + 21, g - 12),
                           (CX, g - 6, CX - 12, g - 22), (CX, g - 6, CX + 13, g - 22)):
        leaf(s, x0, y0, x1, y1, 11, "oak", (2, 4) if x1 < x0 else (1, 3), vein=1)
    foliage(s, CX, 40, 14, "oak", (1, 2, 3, 4), seed=7, lumps=4)
    hydrangea_head(s, CX - 13, g - 24, 10, 3)
    hydrangea_head(s, CX + 14, g - 23, 9.5, 5)
    hydrangea_head(s, CX + 1, g - 36, 11.5, 7)


# -- marigolds -------------------------------------------------------------------------

@item("marigolds", growth=True, seed=7)
def marigolds(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        leaf_tuft(s, "oak", spread=9, height=12, count=5, tones=(1, 2, 3, 4))
        return
    if stage == "young":
        bush_young(s, "ember", (1, 2, 3), "oak", 30, 15)
        return
    base_soil(s, 15)
    g = ground(s)
    # Feathery dark foliage.
    foliage(s, CX, 44, 16, "oak", (1, 2, 3), seed=9, lumps=5)
    for k in range(14):
        x = CX - 20 + k * 3
        leaf(s, x, g - 6, x + (hash01(k, 1, 7) - 0.5) * 8, g - 16 - hash01(k, 2, 7) * 6, 2.4, "oak", (2, 3))
    for x, y, r, ramp, tones in ((CX - 14, g - 22, 7.5, "ember", (1, 2, 3, 4)),
                                 (CX + 15, g - 20, 7, "brass", (2, 3, 4, 5)),
                                 (CX + 1, g - 30, 8.5, "ember", (1, 2, 3, 4)),
                                 (CX - 4, g - 16, 6, "brass", (2, 3, 4, 5)),
                                 (CX + 9, g - 12, 5.5, "ember", (1, 2, 3, 4))):
        pompom(s, x, y, r, ramp, tones, seed=int(x), ruffle=3, squash=0.82)


# -- woodland bluebells ----------------------------------------------------------------

@item("bluebells", growth=True, seed=9)
def bluebells(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        leaf_tuft(s, "stem", spread=8, height=16, count=3)
        return
    g = ground(s)
    if stage == "young":
        base_soil(s)
        basal_leaves(s, [(-12, 16, -3), (12, 14, 3), (-4, 20, -2)], 4.5)
        stem(s, [(CX + 2, g - 2), (CX + 4, g - 26), (CX + 12, g - 34)], ("stem", 3), 1.8)
        for k, (x, y) in enumerate(((CX + 6, g - 30), (CX + 10, g - 33), (CX + 13, g - 31))):
            closed_bud(s, x, y + 3, "navy", (2, 3, 4), 1.8, 2.4, sepal=False)
        return
    base_soil(s, 13)
    basal_leaves(s, [(-16, 18, -4), (15, 16, 4), (-6, 24, -3), (7, 20, 2), (0, 14, 0)], 4.6)
    # Arching stems, each hung with bells along one side.
    for sx, top, tip, n in ((CX - 4, g - 50, -16, 5), (CX + 3, g - 58, 16, 6), (CX + 8, g - 38, 18, 4)):
        pts = []
        for k in range(9):
            t = k / 8
            pts.append((sx + tip * t * t, g - 2 - (g - 2 - top) * math.sin(t * math.pi / 2) + 14 * t ** 3))
        stem(s, pts, ("stem", 3), 1.7)
        for k in range(n):
            t = 0.45 + k * 0.55 / n
            idx = min(8, int(t * 8))
            bx, by = pts[idx]
            side = 3.5 if tip > 0 else -3.5
            bell(s, bx + side * 0.6, by + 5, 5.0, 6.5, "navy", (2, 3, 4, 5))
            s.line(bx, by, bx + side * 0.6, by + 2, ("stem", 3), 1.0)


# -- meadow daisies --------------------------------------------------------------------

@item("daisies", growth=True, seed=11)
def daisies(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        leaf_tuft(s, "stem", spread=8, height=10, count=4)
        return
    g = ground(s)
    if stage == "young":
        base_soil(s)
        foliage(s, CX, 26, 10, "stem", (1, 2, 3, 4), seed=4, lumps=3)
        for x, h in ((CX - 6, 24), (CX + 6, 20)):
            stem(s, [(x, g - 6), (x, g - h)], ("stem", 3), 1.6)
            closed_bud(s, x, g - h - 2, "cream", (2, 3, 4), 2.2, 2.6, sepal=True)
        return
    base_soil(s, 14)
    foliage(s, CX, 40, 12, "stem", (1, 2, 3, 4), seed=11, lumps=5)
    heads = ((CX - 15, g - 26, 7.5), (CX + 2, g - 38, 8.5), (CX + 16, g - 26, 7.5),
             (CX - 5, g - 20, 6.5), (CX + 10, g - 14, 6))
    for x, y, r in heads:
        stem(s, [(CX + (x - CX) * 0.3, g - 6), (x, y + 2)], ("stem", 3), 1.6)
    for x, y, r in heads:
        radial(s, x, y, r, 11, "cream", (2, 4, 5), ("gold", (2, 3, 4, 5)), rot=x * 0.1)


# -- tall foxglove ---------------------------------------------------------------------

def foxglove_spire(s: Sprite, x: float, base: float, top: float, seed: int) -> None:
    stem(s, [(x, base), (x, top)], ("stem", 3), 2.0)
    n = int((base - top - 12) / 6)
    for k in range(n):
        y = top + 6 + k * 6
        size = 0.55 + 0.45 * k / max(1, n - 1)
        side = 1 if k % 2 else -1
        bx = x + side * 2.5 * size
        bell(s, bx, y, 6.5 * size, 7.5 * size, "blossom", (1, 2, 3, 4))
        # Speckled throats.
        s.mark(int(bx), int(y + 4 * size), ("rose", 0), 3)
        s.mark(int(bx) + side, int(y + 3 * size), ("cream", 4), 3)
    # Green buds at the tip.
    for k in range(3):
        s.ellipse(x + (k % 2) * 1.5 - 0.5, top + k * 2.5, 1.6, 1.8, lambda px, py: ("stem", 3), detail=2)


@item("foxglove", growth=True, seed=13)
def foxglove(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        base_soil(s, 11)
        g = ground(s)
        for dx, h, lean in ((-9, 8, -7), (9, 7, 7), (-2, 12, -2), (3, 11, 3)):
            leaf(s, CX, g - 2, CX + dx + lean, g - h, 6, "stem", (3, 4) if dx <= 0 else (1, 3), vein=1)
        return
    g = ground(s)
    if stage == "young":
        base_soil(s, 11)
        for dx, h, lean in ((-12, 9, -6), (12, 8, 6), (-3, 12, -3), (4, 11, 3)):
            leaf(s, CX, g - 2, CX + dx + lean, g - h, 6.5, "stem", (3, 4) if dx <= 0 else (1, 3), vein=1)
        stem(s, [(CX, g - 4), (CX, g - 38)], ("stem", 3), 2.0)
        for k in range(5):
            s.ellipse(CX + (1 if k % 2 else -1) * 1.8, g - 38 + k * 5, 2.2, 2.4,
                      lambda px, py, k=k: ("blossom", 2) if k > 2 else ("stem", 3), detail=3)
        return
    base_soil(s, 14)
    for dx, h, lean in ((-15, 10, -6), (15, 9, 6), (-5, 14, -4), (6, 13, 4)):
        leaf(s, CX, g - 2, CX + dx + lean, g - h, 7.5, "stem", (3, 4) if dx <= 0 else (1, 3), vein=1)
    foxglove_spire(s, CX + 8, g - 8, g - 46, 2)
    foxglove_spire(s, CX - 7, g - 6, g - 55, 1)


# -- blush peonies ---------------------------------------------------------------------

@item("peonies", growth=True, seed=17)
def peonies(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        base_soil(s, 11)
        g = ground(s)
        for dx, h in ((-8, 7), (8, 6), (0, 9)):
            s.line(CX + dx * 0.3, g - 2, CX + dx, g - h, ("blossom", 1), 1.8)
            leaf(s, CX + dx, g - h, CX + dx * 1.8, g - h - 5, 5, "stem", (2, 4) if dx <= 0 else (1, 3))
        return
    if stage == "young":
        bush_young(s, "blossom", (3, 4, 5), "stem", 34, 20, ((40, 0), (56, 1), (48, -3)))
        return
    base_soil(s, 15)
    g = ground(s)
    foliage(s, CX, 46, 16, "stem", (1, 2, 3, 4), seed=13, lumps=5)
    for x0, x1, y1 in ((CX - 4, CX - 23, g - 16), (CX + 4, CX + 23, g - 15)):
        leaf(s, x0, g - 6, x1, y1, 7, "stem", (2, 4) if x1 < x0 else (1, 3), vein=1)
    pompom(s, CX - 12, g - 26, 11, "blossom", (3, 4, 5, 6), seed=3, ruffle=3, squash=0.82)
    pompom(s, CX + 13, g - 24, 10, "blossom", (2, 3, 4, 5), seed=5, ruffle=3, squash=0.82)
    pompom(s, CX + 1, g - 38, 9, "cream", (2, 3, 4, 5), seed=7, ruffle=2, squash=0.85)
    s.ellipse(CX + 1, g - 39, 3.5, 2.6, lambda x, y: ("blossom", 4), detail=3)


# -- garden irises ---------------------------------------------------------------------

def iris_bloom(s: Sprite, x: float, y: float, size: float = 1.0) -> None:
    """Three upright standards over three drooping falls with a golden beard."""
    w = 7 * size
    # Falls droop outward and down.
    s.poly([(x - 1, y), (x - w * 1.1, y + 3 * size), (x - w * 0.8, y + 9 * size), (x - 1, y + 4 * size)],
           lambda px, py: ("jacaranda", 3), detail=2)
    s.poly([(x + 1, y), (x + w * 1.1, y + 3 * size), (x + w * 0.8, y + 9 * size), (x + 1, y + 4 * size)],
           lambda px, py: ("jacaranda", 2), detail=2)
    s.poly([(x - 2.5 * size, y + 1), (x + 2.5 * size, y + 1), (x + 1.5 * size, y + 10 * size),
            (x - 1.5 * size, y + 10 * size)], lambda px, py: ("jacaranda", 2 if px > x else 3), detail=2)
    # Standards curl up.
    s.poly([(x - 4 * size, y + 1), (x - 3 * size, y - 8 * size), (x, y - 10 * size), (x, y + 1)],
           lambda px, py: ("lilac", 4), detail=2)
    s.poly([(x + 4 * size, y + 1), (x + 3 * size, y - 8 * size), (x, y - 10 * size), (x, y + 1)],
           lambda px, py: ("lilac", 3), detail=2)
    s.line(x, y + 2, x, y + 6 * size, ("gold", 4), 1.6, detail=4)
    s.line(x - w * 0.7, y + 4 * size, x - w * 0.4, y + 3.5 * size, ("cream", 4), 1.0, detail=3)


@item("irises", growth=True, seed=19)
def irises(s: Sprite, stage: str) -> None:
    g = ground(s)

    def swords(scale: float) -> None:
        for dx, h, lean, tones in ((-6, 18, -6, (3, 4)), (-2, 25, -3, (3, 4)), (2, 23, 2, (1, 3)),
                                   (6, 16, 7, (1, 3)), (0, 28, 0, (2, 4))):
            leaf(s, CX + dx * 0.6, g - 2, CX + dx + lean * scale, g - h * scale, 4.6, "stem", tones)

    if stage == "sprout":
        base_soil(s, 10)
        swords(0.5)
        return
    if stage == "young":
        base_soil(s, 11)
        swords(0.8)
        stem(s, [(CX + 3, g - 4), (CX + 5, g - 32)], ("stem", 3), 1.8)
        closed_bud(s, CX + 5, g - 36, "jacaranda", (2, 3, 4), 2.6, 5, sepal=True)
        return
    base_soil(s, 13)
    swords(1.0)
    stem(s, [(CX - 4, g - 4), (CX - 10, g - 38)], ("stem", 3), 2.0)
    stem(s, [(CX + 4, g - 4), (CX + 11, g - 30)], ("stem", 3), 2.0)
    iris_bloom(s, CX - 10, g - 44, 1.05)
    iris_bloom(s, CX + 12, g - 35, 0.95)
    closed_bud(s, CX + 2, g - 34, "jacaranda", (2, 3, 4), 2.2, 4, sepal=True)


# -- wild cosmos -----------------------------------------------------------------------

@item("cosmos", growth=True, seed=23)
def cosmos(s: Sprite, stage: str) -> None:
    g = ground(s)
    if stage == "sprout":
        base_soil(s, 10)
        for k in range(6):
            a = -math.pi / 2 + (k - 2.5) * 0.35
            s.line(CX, g - 2, CX + math.cos(a) * 13, g - 2 + math.sin(a) * 15, ("stem", 3 if k < 3 else 2), 1.3)
        return
    if stage == "young":
        base_soil(s, 10)
        for dx, h in ((-8, 30), (6, 36), (12, 24)):
            stem(s, [(CX, g - 2), (CX + dx * 0.5, g - h * 0.6), (CX + dx, g - h)], ("stem", 3), 1.4)
            closed_bud(s, CX + dx, g - h - 2, "blossom", (2, 3, 4), 2.0, 2.6, sepal=False)
        for k in range(8):
            x = CX - 12 + k * 3.5
            s.line(x, g - 4, x + (hash01(k, 3, 2) - 0.5) * 6, g - 14, ("stem", 2 + k % 2), 1.1)
        return
    base_soil(s, 13)
    # Feathery thread-leaves.
    for k in range(14):
        x = CX - 18 + k * 2.8
        s.line(x, g - 3, x + (hash01(k, 3, 23) - 0.5) * 10, g - 14 - hash01(k, 4, 23) * 10,
               ("stem", 2 + k % 3), 1.1)
    heads = ((CX - 16, g - 36, 7.5, "blossom", (3, 4, 5)), (CX + 2, g - 48, 8, "rose", (2, 3, 4)),
             (CX + 17, g - 40, 7.5, "cream", (2, 4, 5)), (CX - 4, g - 26, 6.5, "blossom", (4, 5, 6)),
             (CX + 12, g - 20, 6, "rose", (3, 4, 5)))
    for x, y, r, ramp, tones in heads:
        stem(s, [(CX + (x - CX) * 0.2, g - 3), (x + (CX - x) * 0.15, (y + g) / 2), (x, y + 2)],
             ("stem", 3), 1.4)
    for x, y, r, ramp, tones in heads:
        radial(s, x, y, r, 8, ramp, tones, ("gold", (2, 3, 4)), petal_w=0.7, rot=x * 0.07)


# -- spring crocus ---------------------------------------------------------------------

def crocus_cup(s: Sprite, x: float, y: float, h: float = 10.0) -> None:
    w = 4.2
    s.poly([(x - w, y - h * 0.8), (x - w * 0.9, y), (x, y + 2.5), (x + w * 0.9, y), (x + w, y - h * 0.8),
            (x + 1.5, y - h * 0.5), (x, y - h), (x - 1.5, y - h * 0.5)],
           lambda px, py: ("jacaranda", 4 if px < x - 1 else 3 if px < x + 1.5 else 2), detail=2)
    s.line(x - w * 0.6, y - h * 0.5, x - w * 0.6, y - 1, ("jacaranda", 5), 1.0, detail=2)
    s.line(x, y - h * 0.35, x, y - h * 0.62, ("ember", 3), 1.6, detail=4)
    s.put(int(x), int(y - h * 0.65), ("ember", 4), detail=4)
    s.line(x, y + 2, x, y + 7, ("cream", 3), 1.6)


@item("crocus", growth=True, seed=29)
def crocus(s: Sprite, stage: str) -> None:
    g = ground(s)
    # A cushion of moss the cups sit in.
    s.ellipsoid(CX, g - 3.5, 20 if stage == "mature" else 13, 4, "stem", (1, 2, 3), grain=0.35)

    def grass_leaves(n: int, h: float) -> None:
        for k in range(n):
            dx = (k - (n - 1) / 2) * 3.2
            s.line(CX + dx * 0.5, g - 4, CX + dx * 1.2, g - h - hash01(k, 1, 29) * 4,
                   ("spring", 2 + k % 2), 1.4)
            s.line(CX + dx * 0.5 + 0.6, g - 5, CX + dx * 1.2 + 0.3, g - h + 2, ("cream", 4), 0.6)

    if stage == "sprout":
        grass_leaves(5, 12)
        return
    if stage == "young":
        grass_leaves(6, 16)
        for x in (CX - 4, CX + 5):
            closed_bud(s, x, g - 14, "jacaranda", (2, 3, 4), 2.0, 5, sepal=False)
        return
    grass_leaves(9, 18)
    for x, y, h in ((CX - 14, g - 10, 11), (CX, g - 16, 13), (CX + 14, g - 11, 11), (CX - 6, g - 7, 9),
                    (CX + 7, g - 6, 9)):
        crocus_cup(s, x, y, h)


# -- rose bush -------------------------------------------------------------------------

def rose(s: Sprite, x: float, y: float, r: float = 5.0) -> None:
    """A coral rose: a lit cup with a curled outer petal and a deep heart."""
    s.ellipsoid(x, y, r, r * 0.85, "blossom", (2, 3, 4, 5), grain=0, detail=3)
    s.line(x - r * 0.7, y + r * 0.1, x + r * 0.2, y + r * 0.55, ("blossom", 2), 1.0, detail=3, clip=True)
    s.line(x - r * 0.1, y - r * 0.5, x + r * 0.6, y - r * 0.1, ("blossom", 3), 1.0, detail=3, clip=True)
    s.mark(int(x), int(y), ("rose", 2), 4)
    s.mark(int(x - r * 0.5), int(y - r * 0.45), ("blossom", 6), 3)


ROSES = ((32, 58), (46, 48), (60, 50), (66, 64), (40, 70), (54, 66), (28, 74), (70, 76))


@item("rose-bush", growth=True, seed=31)
def rose_bush(s: Sprite, stage: str) -> None:
    if stage == "sprout":
        base_soil(s, 11)
        g = ground(s)
        s.line(CX, g - 2, CX, g - 16, ("wood", 2), 2.0)
        for dx, dy, side in ((-9, -12, -1), (9, -14, 1), (-5, -18, -1), (5, -19, 1)):
            leaf(s, CX, g + dy + 4, CX + dx, g + dy, 5.5, "oak", (3, 4) if side < 0 else (1, 3), vein=1)
        return
    if stage == "young":
        bush_young(s, "blossom", (2, 3, 4), "oak", 32, 18, ((40, 1), (56, 0), (48, -4)))
        return
    base_soil(s, 16)
    g = ground(s)
    canopy(s, [(32, 72, 12), (64, 72, 12), (48, 76, 11), (38, 58, 13), (58, 58, 13), (48, 48, 11)],
           "oak", (1, 2, 3, 4), seed=31, leaf=2.6, bounds=(18, 36, 78, 88))
    for x, y in ROSES:
        rose(s, x, y, 5.2)
