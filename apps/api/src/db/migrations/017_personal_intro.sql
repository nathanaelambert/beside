-- A guest keeps the same player ID on upgrade. Tracks whether the player has
-- already tried the optional welcome walk once across all islands.
CREATE TABLE player_intro_completion (
  player_id text PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now()
);
