ALTER TABLE homebase_member ADD COLUMN avatar_appearance jsonb;
ALTER TABLE app_user ALTER COLUMN email DROP NOT NULL;
