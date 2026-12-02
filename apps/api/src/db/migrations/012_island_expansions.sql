CREATE TABLE homebase_expansion (
  homebase_id text NOT NULL REFERENCES homebase(id) ON DELETE CASCADE,
  zone_id text NOT NULL CHECK (zone_id IN ('driftwood-cove', 'mossback-rise', 'gull-point')),
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  unlocked_by_user_id text REFERENCES app_user(id) ON DELETE SET NULL,
  PRIMARY KEY (homebase_id, zone_id)
);

ALTER TABLE homebase_starter_oak
  DROP CONSTRAINT homebase_oak_grid,
  ADD CONSTRAINT homebase_oak_grid
    CHECK (x >= -160 AND x < 416 AND y >= -112 AND y < 304 AND x % 8 = 0 AND y % 8 = 0);

ALTER TABLE reward_placement
  DROP CONSTRAINT reward_placement_grid,
  ADD CONSTRAINT reward_placement_grid
    CHECK (x >= -160 AND x < 416 AND y >= -112 AND y < 304 AND x % 8 = 0 AND y % 8 = 0);
