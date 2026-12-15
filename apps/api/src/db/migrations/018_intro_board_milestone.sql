-- Link the first solo board milestone to a normal editable milestone.
CREATE TABLE intro_board_milestone (
  homebase_id text NOT NULL REFERENCES homebase(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  milestone_id text NOT NULL UNIQUE REFERENCES milestone(id) ON DELETE CASCADE,
  PRIMARY KEY (homebase_id, player_id)
);
