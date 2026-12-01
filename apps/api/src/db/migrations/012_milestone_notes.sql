-- One note per person per achievement milestone. Lives outside the domain
-- snapshot (like reward_agreement) so the playground model stays unchanged and
-- visibility is enforced by the API, not by /state filtering.
CREATE TABLE milestone_note (
  milestone_id text NOT NULL REFERENCES milestone(id) ON DELETE CASCADE,
  author_user_id text NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (milestone_id, author_user_id)
);
