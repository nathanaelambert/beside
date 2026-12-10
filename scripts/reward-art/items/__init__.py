"""Catalog item registry. Each module registers its items with ``@item``.

Add a new category module here (and import it below) for each wave of art.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Dict, Optional, Sequence, Tuple

from toolkit import SIZES, Mat, Sprite


@dataclass
class ItemArt:
    id: str
    size: str
    draw: Callable[[Sprite], None]
    # Hand-tuned logical pixels for the derived 32 x 32 catalog sprite.
    fix1x: Sequence[Tuple[int, int, Optional[Mat]]] = field(default_factory=tuple)
    seed: int = 1

    @property
    def frame(self) -> Tuple[int, int]:
        return SIZES[self.size]


ITEMS: Dict[str, ItemArt] = {}


def item(item_id: str, size: str = "32", fix1x=(), seed: int = 1):
    if size not in SIZES:
        raise ValueError(f"{item_id}: unsupported size {size}; use one of {sorted(SIZES)}")

    def register(draw: Callable[[Sprite], None]):
        if item_id in ITEMS:
            raise ValueError(f"duplicate catalog art id {item_id}")
        ITEMS[item_id] = ItemArt(item_id, size, draw, tuple(fix1x), seed)
        return draw

    return register


# Registration order is output order.
from items import statues, flagpoles, furniture  # noqa: E402,F401
