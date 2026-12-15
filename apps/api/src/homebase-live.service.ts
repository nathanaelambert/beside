import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { HomebaseLive, HomebaseLiveQuery } from "@beside/domain/api";
import { DatabaseService } from "./db/database.service.ts";

@Injectable()
export class HomebaseLiveService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async read(
    userId: string,
    homebaseId: string,
    query: HomebaseLiveQuery,
  ): Promise<HomebaseLive> {
    return (await this.snapshot(userId, homebaseId, query)).signal;
  }

  async snapshot(
    userId: string,
    homebaseId: string,
    query: HomebaseLiveQuery,
    sessionHash?: string,
  ) {
    // One MVCC snapshot, no held connection, writes, or model-wide reads. A
    // guest's last session can expire without a write, so compute its visibility
    // here instead of relying on mutation-only notifications.
    const {
      rows: [row],
    } = await this.database
      .getPool()
      .query<HomebaseLive & { wakeAt: Date | null }>(
        `SELECT h.garden_revision::text AS "gardenRevision",
         roster.join_cursor AS "joinCursor", revision.value AS "membersVersion",
         CASE WHEN revision.value IS DISTINCT FROM $3 THEN roster.members END AS members,
         roster.joined AS "joinedUserIds",
         LEAST(view_session.expires_at, roster.next_expiry) AS "wakeAt"
       FROM homebase h
       JOIN homebase_member viewer ON viewer.connection_id = h.id AND viewer.user_id = $1
       LEFT JOIN auth_session view_session ON view_session.token_hash = $5 AND view_session.user_id = viewer.user_id
       CROSS JOIN LATERAL (
         SELECT COALESCE(max(row_order), 0)::text AS join_cursor,
           min(guest_expiry) AS next_expiry,
           COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', user_id, 'name', name, 'avatarAppearance', avatar_appearance
           )) ORDER BY row_order) FILTER (WHERE active), '[]'::jsonb) AS members,
           COALESCE(array_agg(user_id ORDER BY row_order)
             FILTER (WHERE active AND row_order > $4::numeric), ARRAY[]::text[]) AS joined
         FROM (
           SELECT m.row_order, m.user_id, u.name, m.avatar_appearance,
             (u.email IS NOT NULL OR expiry.last_expiry IS NOT NULL) AS active, expiry.last_expiry AS guest_expiry
           FROM homebase_member m JOIN app_user u ON u.id = m.user_id
           LEFT JOIN LATERAL (
             SELECT max(s.expires_at) AS last_expiry FROM auth_session s
              WHERE u.email IS NULL AND s.user_id = u.id AND s.expires_at > now()
           ) expiry ON true
           WHERE m.connection_id = h.id
         ) roster_rows
       ) roster
       CROSS JOIN LATERAL (SELECT md5(roster.members::text || ':' || roster.join_cursor) AS value) revision
       WHERE h.id = $2 AND ($5::text IS NULL OR view_session.expires_at > now())`,
        [
          userId,
          homebaseId,
          query.membersVersion ?? null,
          query.after ?? null,
          sessionHash ?? null,
        ],
      );
    if (!row) throw new NotFoundException("Home base not found.");
    const { members, wakeAt, ...signal } = row;
    return { signal: members ? { ...signal, members } : signal, wakeAt };
  }
}
