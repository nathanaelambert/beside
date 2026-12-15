# Reward art pipeline

Deterministic Python/PIL builder for Beside catalog sprites. Every item is authored
once, natively at 3× density, and the pipeline derives everything else from it:

| Output | Where | Used by |
| --- | --- | --- |
| 3× island frame (PNG, contact shadow baked in) | `apps/mobile/assets/images/catalog/<id>.png` | iso island, detailed `RewardSprite` |
| Static `require()` registry + alpha rows (`start << 7 \| end`) | `apps/mobile/app/components/iso-world/catalogArt.generated.ts` | `islandArt()` in `catalogArt.ts` |
| Derived 32 × 32 `PixelArt` (≤ 16 colors, base on row 29) | `packages/rewards/src/catalog/art.generated.ts` | catalog `artifact`, pickers, API, playground |
| Shared ramps for TypeScript | `packages/rewards/src/art-ramps.ts` | `worldDetailArt.ts` |

Material ramps live in `packages/rewards/art/ramps.json` and are read by both the
builder and TypeScript (through the generated `art-ramps.ts`; a rewards test keeps
them identical).

## Commands

```sh
python3 scripts/reward-art/build.py            # write PNGs and generated modules
python3 scripts/reward-art/build.py --check    # exit 1 if any output is stale
python3 scripts/reward-art/qa.py --prefix wave0 # contact sheets in /tmp/beside-catalog-qa/
```

Requires Python 3.9+ and Pillow. Generated TypeScript is formatted with the repo's
prettier (`node_modules/.bin/prettier`), so run `pnpm install` first.

## Authoring an item

1. Add a draw function to the category module in `items/` (or a new module, imported
   at the bottom of `items/__init__.py`) and register it with
   `@item("<catalog id>", size="32" | "40" | "48" | "64x70")`.
2. Paint with `toolkit.Sprite` primitives in device pixels (3 per logical pixel):
   `box`, `cylinder`, `ellipsoid`, `poly`, `rect`, `line`, plus parts in `items/parts.py`.
   Pick tones from a ramp, never raw colors. The key light is upper left.
3. Mark small features with `detail=3+` so they survive the 1× derivation, and add
   `fix1x=[(x, y, (ramp, tone) | None), …]` for hand-tuned catalog pixels.
4. Run `build.py`, then `qa.py`, and inspect the light/dark catalog, meadow,
   silhouette and zoom sheets before shipping.

Rules the builder enforces: the base stands on logical row `height - 3` (row 29 in
the 32 × 32 cell), at most 5 tones per ramp plus the outline step, ≤ 16 colors in the
derived sprite. Outlines are selective (darkest ramp tone on the shadow side, one step
down on lit edges, none on strokes thinner than 3 px) and never pure black.
