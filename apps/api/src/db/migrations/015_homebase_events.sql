-- NOTIFY is delivered after commit and identical payloads coalesce in a transaction.
CREATE FUNCTION notify_homebase_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  person text;
  island text;
BEGIN
  IF TG_TABLE_NAME = 'homebase' THEN
    PERFORM pg_notify('beside_island', NEW.id);
  ELSIF TG_TABLE_NAME = 'homebase_member' THEN
    IF TG_OP <> 'INSERT' THEN PERFORM pg_notify('beside_island', OLD.connection_id); END IF;
    IF TG_OP <> 'DELETE' THEN PERFORM pg_notify('beside_island', NEW.connection_id); END IF;
  ELSE
    IF TG_TABLE_NAME = 'app_user' THEN person := NEW.id;
    ELSIF TG_OP = 'DELETE' THEN person := OLD.user_id;
    ELSE person := NEW.user_id; END IF;
    FOR island IN SELECT connection_id FROM homebase_member WHERE user_id = person LOOP
      PERFORM pg_notify('beside_island', island);
    END LOOP;
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER live_garden AFTER UPDATE OF garden_revision ON homebase
  FOR EACH ROW WHEN (OLD.garden_revision IS DISTINCT FROM NEW.garden_revision) EXECUTE FUNCTION notify_homebase_change();
CREATE TRIGGER live_roster AFTER INSERT OR UPDATE OR DELETE ON homebase_member
  FOR EACH ROW EXECUTE FUNCTION notify_homebase_change();
CREATE TRIGGER live_profile AFTER UPDATE OF name, email ON app_user
  FOR EACH ROW WHEN ((OLD.name, OLD.email) IS DISTINCT FROM (NEW.name, NEW.email)) EXECUTE FUNCTION notify_homebase_change();
CREATE TRIGGER live_sessions AFTER INSERT OR DELETE OR UPDATE OF expires_at ON auth_session
  FOR EACH ROW EXECUTE FUNCTION notify_homebase_change();
