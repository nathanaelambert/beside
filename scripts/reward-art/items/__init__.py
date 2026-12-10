"""Catalog item registry. Each module registers its items with ``@item``.

Add a new category module here (and import it below) for each wave of art.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Dict, Optional, Sequence, Tuple

from toolkit import SIZES, Mat, Sprite

# Growing plants also ship sprout and young frames, always in a 32 x 32 cell
# (like the tree and flower families); only the mature frame uses `size`.
GROWTH_STAGES = ("sprout", "young")


@dataclass
class ItemArt:
    id: str
    size: str
    draw: Callable[[Sprite], None]
    # Hand-tuned logical pixels for the derived 32 x 32 catalog sprite.
    fix1x: Sequence[Tuple[int, int, Optional[Mat]]] = field(default_factory=tuple)
    seed: int = 1
    # Growing items draw with ``draw(sprite, stage)`` for "sprout", "young" and "mature".
    growth: bool = False

    @property
    def frame(self) -> Tuple[int, int]:
        return SIZES[self.size]

    def stage(self, stage: str) -> "ItemArt":
        """The registered art for one growth stage, as a standalone 32 x 32 item."""
        if stage == "mature":
            return ItemArt(self.id, self.size, lambda s: self.draw(s, "mature"), self.fix1x, self.seed)
        if not self.growth or stage not in GROWTH_STAGES:
            raise ValueError(f"{self.id} has no {stage} stage")
        return ItemArt(f"{self.id}-{stage}", "32", lambda s: self.draw(s, stage), (), self.seed)


ITEMS: Dict[str, ItemArt] = {}


def item(item_id: str, size: str = "32", fix1x=(), seed: int = 1, growth: bool = False):
    if size not in SIZES:
        raise ValueError(f"{item_id}: unsupported size {size}; use one of {sorted(SIZES)}")

    def register(draw: Callable[[Sprite], None]):
        if item_id in ITEMS:
            raise ValueError(f"duplicate catalog art id {item_id}")
        ITEMS[item_id] = ItemArt(item_id, size, draw, tuple(fix1x), seed, growth)
        return draw

    return register


# Registration order is output order.
from items import statues, flagpoles, furniture  # noqa: E402,F401
from items import trees, flowers, wilds, paths, buildings  # noqa: E402,F401
from items import homestead, studio, outdoors  # noqa: E402,F401
