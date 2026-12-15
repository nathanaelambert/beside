-- A durable invalidation marker, not an event log. Triggers use the same
-- transaction as the write, on any API instance, and never advance with time.
ALTER TABLE homebase ADD COLUMN garden_revision bigint NOT NULL DEFAULT 0;

CREATE FUNCTION mark_homebase_garden_change() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  affected_homebase text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN
    RETURN NULL;
  END IF;

  IF TG_TABLE_NAME = 'reward_placement' THEN
    SELECT homebase_id INTO affected_homebase FROM reward
    WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.reward_id ELSE NEW.reward_id END;
  ELSIF TG_TABLE_NAME = 'reward' THEN
    -- Garden snapshots include earned inventory and placement/build metadata,
    -- but not pending reward plans or changes to a reward's required roster.
    IF TG_OP = 'UPDATE' THEN
      IF (NEW.obtained_at IS NULL AND OLD.obtained_at IS NULL) OR
        (NEW.obtained_at, NEW.item_id, NEW.upgrade_count, NEW.build_ready_at)
        IS NOT DISTINCT FROM
        (OLD.obtained_at, OLD.item_id, OLD.upgrade_count, OLD.build_ready_at) THEN
        RETURN NULL;
      END IF;
    ELSIF (CASE WHEN TG_OP = 'DELETE' THEN OLD.obtained_at ELSE NEW.obtained_at END) IS NULL THEN
      RETURN NULL;
    END IF;
    affected_homebase := CASE WHEN TG_OP = 'DELETE' THEN OLD.homebase_id ELSE NEW.homebase_id END;
  ELSE
    affected_homebase := CASE WHEN TG_OP = 'DELETE' THEN OLD.homebase_id ELSE NEW.homebase_id END;
  END IF;

  UPDATE homebase SET garden_revision = garden_revision + 1 WHERE id = affected_homebase;
  RETURN NULL;
END;
$$;

CREATE TRIGGER homebase_oak_garden_changed
AFTER INSERT OR UPDATE OR DELETE ON homebase_starter_oak
FOR EACH ROW EXECUTE FUNCTION mark_homebase_garden_change();
CREATE TRIGGER homebase_expansion_garden_changed
AFTER INSERT OR UPDATE OR DELETE ON homebase_expansion
FOR EACH ROW EXECUTE FUNCTION mark_homebase_garden_change();
CREATE TRIGGER reward_placement_garden_changed
AFTER INSERT OR UPDATE OR DELETE ON reward_placement
FOR EACH ROW EXECUTE FUNCTION mark_homebase_garden_change();
CREATE TRIGGER earned_reward_garden_changed
AFTER INSERT OR UPDATE OR DELETE ON reward
FOR EACH ROW EXECUTE FUNCTION mark_homebase_garden_change();
