-- One welcome milestone and one Cozy cottage keepsake per island. Keep the
-- completion record if a member later removes the original activity or keepsake.
CREATE TABLE first_island_tour (
  homebase_id text PRIMARY KEY REFERENCES homebase(id) ON DELETE CASCADE,
  milestone_id text UNIQUE REFERENCES milestone(id) ON DELETE SET NULL,
  reward_id text UNIQUE REFERENCES reward(id) ON DELETE SET NULL,
  awarded boolean NOT NULL DEFAULT false
);

CREATE FUNCTION notify_first_tour() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE island text;
BEGIN
  IF TG_TABLE_NAME = 'activity_log' THEN
    SELECT homebase_id INTO island FROM first_island_tour WHERE milestone_id = NEW.milestone_id;
  ELSIF TG_TABLE_NAME = 'reward' THEN
    UPDATE first_island_tour SET awarded = true WHERE reward_id = NEW.id AND NOT awarded
      RETURNING homebase_id INTO island;
  ELSIF TG_TABLE_NAME = 'homebase_member' THEN
    IF EXISTS (SELECT 1 FROM app_user WHERE id=NEW.user_id AND email IS NOT NULL)
       AND EXISTS (SELECT 1 FROM homebase_starter_oak WHERE homebase_id=NEW.connection_id)
       AND NOT EXISTS (SELECT 1 FROM first_island_tour WHERE homebase_id=NEW.connection_id)
       AND 2=(SELECT count(*) FROM homebase_member m JOIN app_user u ON u.id=m.user_id WHERE m.connection_id=NEW.connection_id AND u.email IS NOT NULL)
    THEN island := NEW.connection_id; END IF;
  ELSIF TG_TABLE_NAME = 'app_user' THEN
    UPDATE homebase SET garden_revision=garden_revision+1 WHERE id IN
      (SELECT m.connection_id FROM homebase_member m JOIN homebase_starter_oak o ON o.homebase_id=m.connection_id WHERE m.user_id=NEW.id
       AND NOT EXISTS (SELECT 1 FROM first_island_tour t WHERE t.homebase_id=m.connection_id)
       AND 2=(SELECT count(*) FROM homebase_member peer JOIN app_user u ON u.id=peer.user_id WHERE peer.connection_id=m.connection_id AND u.email IS NOT NULL));
  ELSE island := NEW.homebase_id;
  END IF;
  IF island IS NOT NULL THEN UPDATE homebase SET garden_revision=garden_revision+1 WHERE id=island; END IF;
  RETURN NULL;
END; $$;
CREATE TRIGGER tour_started AFTER INSERT OR UPDATE OF milestone_id,reward_id ON first_island_tour
  FOR EACH ROW EXECUTE FUNCTION notify_first_tour();
CREATE TRIGGER tour_visit AFTER INSERT ON activity_log FOR EACH ROW WHEN (NEW.is_success) EXECUTE FUNCTION notify_first_tour();
CREATE TRIGGER tour_award AFTER UPDATE OF obtained_at ON reward FOR EACH ROW
  WHEN (OLD.obtained_at IS NULL AND NEW.obtained_at IS NOT NULL) EXECUTE FUNCTION notify_first_tour();
CREATE TRIGGER tour_join AFTER INSERT ON homebase_member FOR EACH ROW EXECUTE FUNCTION notify_first_tour();
CREATE TRIGGER tour_upgrade AFTER UPDATE OF email ON app_user FOR EACH ROW
  WHEN (OLD.email IS NULL AND NEW.email IS NOT NULL) EXECUTE FUNCTION notify_first_tour();
