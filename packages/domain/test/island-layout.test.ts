import assert from "node:assert/strict";
import { it } from "node:test";
import {
  EXPANSION_ZONES,
  EXPANSION_ZONE_IDS,
  ISLAND_CELL_SIZE,
  ISLAND_MAX_COL,
  ISLAND_MAX_ROW,
  ISLAND_MIN_COL,
  ISLAND_MIN_ROW,
  ISLAND_OUTLINE_KNOTS,
  ISLAND_PINNED_KNOT_INDICES,
  ISLAND_TERRACE_STAIRS,
  getIslandLayout,
  islandCellKind,
  islandCoastLength,
  islandGroundAt,
  islandHeightAt,
  islandNearestCoast,
  islandOutlineSamples,
  islandSignedDistance,
  islandTrailheads,
  islandZoneAt,
  type IslandCell,
  type IslandZone,
} from "../src/island-layout.ts";
import { checkMeadowPlacement } from "../src/garden.ts";
import { Ground, WORLD_HEIGHT, WORLD_WIDTH } from "../src/meadow-terrain.ts";

it("samples a closed organic coastline and preserves the harbor", () => {
  const layout = getIslandLayout("meadow-v1");
  const samples = layout.outlineSamples();
  assert.ok(samples.length > ISLAND_OUTLINE_KNOTS.length * 10);
  assert.strictEqual(samples, islandOutlineSamples());
  assert.equal(samples[0]!.along, 0);
  assert.ok(samples.at(-1)!.along < islandCoastLength);
  assert.ok(
    samples.slice(1).every(({ along }, i) => along > samples[i]!.along),
  );
  for (const i of ISLAND_PINNED_KNOT_INDICES) {
    const [u, v] = ISLAND_OUTLINE_KNOTS[i];
    assert.ok(samples.some((point) => point.u === u && point.v === v));
    assert.ok(Math.abs(islandSignedDistance(u, v)) < 1e-10);
  }
  const harborSamples = samples.filter(
    ({ u, v }) => Math.hypot(u - 11.4, v - 14.95) < 1.2,
  );
  assert.ok(harborSamples.length > 10);
  assert.ok(
    harborSamples.every(
      ({ u, v }) => Math.abs(islandSignedDistance(u, v)) < 1e-10,
    ),
  );

  const jetty = islandNearestCoast(11.4, 15);
  assert.ok(Math.abs(islandSignedDistance(11.4, 15)) < 0.06);
  assert.ok(jetty.distance < 0.06);
  assert.ok(jetty.along > 0 && jetty.along < islandCoastLength);
  assert.ok(islandSignedDistance(12.22, 16.5) < -0.5);
  assert.equal(islandZoneAt(12.22, 16.5), null);
  assert.equal(islandHeightAt(12.22, 16.5), -14);
  assert.equal(islandZoneAt(6, 16), "core");
  assert.equal(islandZoneAt(15.5, 15.5), "core");
  assert.equal(islandGroundAt(8 * 16, 16.75 * 16), Ground.Shore);
  assert.ok(
    samples.some(({ u, v }) => Math.abs(islandSignedDistance(u, v)) > 0.1),
  );
});

it("preserves walkable core terrain and connects plantable centres to all three trailheads", () => {
  const walkable = (col: number, row: number) =>
    ["grass", "path", "blanket"].includes(islandCellKind(col, row));
  const key = ({ col, row }: IslandCell) => `${col},${row}`;
  const cellZone = ({ col, row }: IslandCell) =>
    islandZoneAt(col + 0.5, row + 0.5);
  const directions = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;
  function walkFrom(start: IslandCell, zone: IslandZone) {
    const reachable = [start];
    const visited = new Set([key(start)]);
    for (const { col, row } of reachable) {
      for (const [dx, dy] of directions) {
        const cell = { col: col + dx, row: row + dy };
        if (visited.has(key(cell))) continue;
        visited.add(key(cell));
        if (cellZone(cell) === zone && walkable(cell.col, cell.row))
          reachable.push(cell);
      }
    }
    return reachable;
  }
  const core = new Set(walkFrom({ col: 6, row: 3 }, "core").map(key));
  assert.ok(core.has("8,15"));
  assert.ok(core.has("15,15"));
  assert.deepEqual(
    EXPANSION_ZONES.map(({ id }) => id),
    EXPANSION_ZONE_IDS,
  );
  for (const { id, landmark, trailhead } of EXPANSION_ZONES) {
    assert.strictEqual(trailhead, islandTrailheads[id]);
    assert.ok(
      trailhead.gateCells.every(
        ({ col, row }) => islandCellKind(col, row) === "path",
      ),
    );
    assert.equal(islandZoneAt(landmark.u, landmark.v), id);
    assert.notEqual(
      islandGroundAt(landmark.u * 16, landmark.v * 16),
      Ground.Lawn,
    );
    const gate = trailhead.gateCells.find((cell) => cellZone(cell) === id);
    assert.ok(gate);
    assert.ok(
      trailhead.gateCells.some(
        (cell) =>
          core.has(key(cell)) &&
          Math.abs(cell.col - gate.col) + Math.abs(cell.row - gate.row) === 1,
      ),
    );
    const reachable = walkFrom(gate, id);
    const centres = reachable.filter(
      ({ col, row }) =>
        checkMeadowPlacement(
          { x: col * 16 + 8, y: row * 16 + 8 },
          [],
          EXPANSION_ZONE_IDS,
        ) === null,
    );
    assert.ok(
      centres.length >= 25,
      `${id} had ${centres.length} reachable centres`,
    );
    if (id === "mossback-rise") {
      assert.deepEqual(
        new Set(
          centres.map(({ col, row }) => islandHeightAt(col + 0.5, row + 0.5)),
        ),
        new Set([0, 8, 16]),
      );
      const crossed = new Set<number>();
      for (const { col, row } of reachable) {
        const u = col + 0.5;
        const v = row + 0.5;
        const height = islandHeightAt(u, v);
        for (const [dx, dy] of directions) {
          const next = { col: col + dx, row: row + dy };
          if (cellZone(next) !== id || !walkable(next.col, next.row)) continue;
          const nextHeight = islandHeightAt(u + dx, v + dy);
          if (nextHeight <= height) continue;
          assert.deepEqual([dx, dy], [0, -1]);
          assert.equal(islandCellKind(col, row), "path");
          const stair = ISLAND_TERRACE_STAIRS.find(
            ({ minU, maxU, lowerHeight, upperHeight, riserAt }) =>
              minU <= u &&
              u < maxU &&
              height === lowerHeight &&
              nextHeight === upperHeight &&
              v - 1 < riserAt(u) &&
              riserAt(u) <= v,
          );
          assert.ok(stair, `Missing stair crossing at ${col}, ${row}`);
          crossed.add(stair.upperHeight);
        }
      }
      assert.deepEqual(crossed, new Set([8, 16]));
    }
  }
});

it("only climbs north or west on playable ground and keeps lawn one tile clear of risers", () => {
  const playable = (u: number, v: number) =>
    [Ground.Lawn, Ground.Path, Ground.Blanket].some(
      (ground) => islandGroundAt(u * 16, v * 16) === ground,
    );
  const pixel = 1 / ISLAND_CELL_SIZE;
  for (let v = ISLAND_MIN_ROW; v <= ISLAND_MAX_ROW; v += pixel) {
    for (let u = ISLAND_MIN_COL; u <= ISLAND_MAX_COL; u += pixel) {
      const height = islandHeightAt(u, v);
      if (
        u >= 0 &&
        u < WORLD_WIDTH / 16 &&
        v >= 0 &&
        v < WORLD_HEIGHT / 16 &&
        islandZoneAt(u, v) === "core"
      )
        assert.equal(height, 0);
      if (!playable(u, v)) continue;
      for (const [east, south] of [
        [u + pixel, v],
        [u, v + pixel],
        [u + 0.25, v],
        [u, v + 0.25],
      ] as const) {
        if (playable(east, south))
          assert.ok(
            islandHeightAt(east, south) <= height,
            `Uphill from ${u}, ${v} to ${east}, ${south}`,
          );
      }
      if (
        islandZoneAt(u, v) !== "mossback-rise" ||
        islandGroundAt(u * 16, v * 16) !== Ground.Lawn
      )
        continue;
      for (let step = 0; step < 32; step++) {
        const angle = (step * Math.PI) / 16;
        const highU = u + 0.999 * Math.cos(angle);
        const highV = v + 0.999 * Math.sin(angle);
        assert.ok(
          islandHeightAt(highU, highV) <= height,
          `Riser too close to ${u}, ${v}`,
        );
      }
    }
  }
  const shore = islandOutlineSamples().find(
    ({ u, v }) => u < -6 && v > 4 && islandSignedDistance(u + 0.4, v) > 0,
  )!;
  const beachHeight = islandHeightAt(shore.u + 0.4, shore.v);
  assert.ok(beachHeight > -12 && beachHeight < 0);
  assert.equal(
    islandGroundAt((shore.u + 0.4) * 16, shore.v * 16),
    Ground.Shore,
  );
});

it("feathers both coast joins and the ends of the curved risers", () => {
  const regions = [
    { minU: -8, maxU: 0, minV: -5, maxV: 5, band: 1.2 }, // Northwest join
    { minU: -4, maxU: 2, minV: 12, maxV: 17, band: 1.2 }, // Southwest join
    { minU: -8, maxU: 22, minV: -6, maxV: 4, band: 0.85 }, // Northern rim
  ];
  for (const { minU, maxU, minV, maxV, band } of regions) {
    const onShore = (u: number, v: number) => {
      const distance = islandSignedDistance(u, v);
      return distance > 0 && distance <= band;
    };
    for (let u = minU; u <= maxU; u += 1 / 16) {
      for (let v = minV; v <= maxV; v += 1 / 16) {
        if (!onShore(u, v)) continue;
        const height = islandHeightAt(u, v);
        for (let step = 0; step < 8; step++) {
          const angle = (step * Math.PI) / 8;
          const nextU = u + 0.25 * Math.cos(angle);
          const nextV = v + 0.25 * Math.sin(angle);
          if (!onShore(nextU, nextV)) continue;
          assert.ok(
            Math.abs(islandHeightAt(nextU, nextV) - height) <= 3,
            `Shoreline height jump from ${u}, ${v} to ${nextU}, ${nextV}`,
          );
        }
      }
    }
  }

  for (const { minU, maxU, riserAt } of ISLAND_TERRACE_STAIRS) {
    assert.notEqual(riserAt(1), riserAt(3));
    assert.equal(riserAt(minU), riserAt(maxU));
    const u = maxU + 1.5;
    assert.equal(islandGroundAt(u * 16, (riserAt(u) + 0.5) * 16), Ground.Riser);
  }
});
