import type { Pool } from "pg";
import type { Database, Reward } from "@beside/domain/types";
import { blankDatabase } from "./storage.ts";

type GuestSnapshot = Pick<
  Database,
  "users" | "connections" | "memberships" | "rewardItems"
> & { rewards: (Reward & { obtainedAt: string })[] };

// Keep the roster, earned rewards and their catalog entries in one MVCC
// snapshot without holding a connection across model-wide table reads.
export async function loadGuestDatabase(
  pool: Pool,
  userId: string,
): Promise<Database> {
  const { rows } = await pool.query<GuestSnapshot>(
    `WITH bases AS (
       SELECT h.id, h.name, h.row_order
       FROM homebase h JOIN homebase_member viewer ON viewer.connection_id = h.id
       WHERE viewer.user_id = $1
     ), members AS (
       SELECT m.id, m.connection_id, m.user_id, m.avatar_appearance, m.row_order
       FROM homebase_member m JOIN app_user u ON u.id = m.user_id
       WHERE m.connection_id IN (SELECT id FROM bases)
         AND (u.email IS NOT NULL OR EXISTS (
           SELECT 1 FROM auth_session s WHERE s.user_id = u.id AND s.expires_at > now()
         ))
     ), earned AS (
       SELECT id, homebase_id, item_id, obtained_at, required_user_ids,
              upgrade_count, build_ready_at, row_order
       FROM reward
       WHERE homebase_id IN (SELECT id FROM bases) AND obtained_at IS NOT NULL
     )
     SELECT
       ARRAY(SELECT json_build_object('id', id, 'name', name, 'email', email, 'color', color)
             FROM app_user WHERE id = $1 OR id IN (SELECT user_id FROM members)
             ORDER BY row_order) AS users,
       ARRAY(SELECT json_build_object('id', id, 'name', name)
             FROM bases ORDER BY row_order) AS connections,
       ARRAY(SELECT jsonb_build_object('id', id, 'connectionId', connection_id, 'userId', user_id)
               || CASE WHEN avatar_appearance IS NULL THEN '{}'::jsonb
                       ELSE jsonb_build_object('avatarAppearance', avatar_appearance) END
             FROM members ORDER BY row_order) AS memberships,
       ARRAY(SELECT json_build_object(
               'id', id, 'homebaseId', homebase_id, 'itemId', item_id,
               'obtainedAt', obtained_at, 'requiredUserIds', required_user_ids,
               'upgradeCount', upgrade_count, 'buildReadyAt', build_ready_at)
             FROM earned ORDER BY row_order) AS rewards,
       ARRAY(SELECT json_build_object('id', id, 'name', name, 'category', category, 'artifact', artifact)
             FROM reward_item WHERE id IN (SELECT item_id FROM earned)
             ORDER BY row_order) AS "rewardItems"`,
    [userId],
  );
  const snapshot = rows[0]!;
  // JSON timestamps bypass the driver's usual timestamptz parser.
  return {
    ...blankDatabase(),
    ...snapshot,
    rewards: snapshot.rewards.map((reward) => ({
      ...reward,
      obtainedAt: new Date(reward.obtainedAt).toISOString(),
      buildReadyAt: reward.buildReadyAt
        ? new Date(reward.buildReadyAt).toISOString()
        : null,
    })),
  };
}
