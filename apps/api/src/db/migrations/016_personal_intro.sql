-- A guest keeps the same player ID on upgrade. Visiting another island cannot earn a second bonus.
CREATE TABLE player_intro_completion (
  player_id text PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now()
);
