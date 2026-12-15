import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { MilestoneNotes } from "@beside/domain/api";
import type { PoolClient } from "pg";
import { DatabaseService } from "./db/database.service.ts";

type Note = MilestoneNotes["notes"][number];
type NoteRow = Omit<Note, "createdAt" | "updatedAt"> & {
  milestoneId: string;
  createdAt: Date;
  updatedAt: Date;
};
const noteColumns = `n.milestone_id AS "milestoneId", n.author_user_id AS "authorUserId",
  n.body, n.created_at AS "createdAt", n.updated_at AS "updatedAt"`;
const serialize = ({ milestoneId: _, ...row }: NoteRow): Note => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/**
 * Whether user $2 has reached milestone `m`: an achievement milestone with a
 * successful log by them, while they are a saved (non-guest) member of the home
 * base that owns its activity. Expects `m` and `a` (its activity) in scope.
 */
const reachedBy = (user: string) => `(m.kind = 'achievement' AND EXISTS (
  SELECT 1 FROM activity_log AS l
  JOIN app_user AS u ON u.id = l.author_user_id
  JOIN homebase_member AS hm ON hm.user_id = u.id AND hm.connection_id = a.connection_id
  WHERE l.milestone_id = m.id AND l.author_user_id = ${user}
    AND l.is_success AND u.email IS NOT NULL))`;

/**
 * Linked notes live outside the domain snapshot, so only these queries decide
 * who sees them: the people who reached a milestone read its notes, everyone
 * else in the home base sees only a count.
 */
@Injectable()
export class MilestoneNotesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  summaries(
    userId: string,
    activityId: string,
    isGuest: boolean,
  ): Promise<MilestoneNotes[]> {
    if (isGuest) return Promise.resolve([]);
    return this.database.transaction(false, async (client) => {
      const member = await client.query(
        `SELECT 1 FROM activity AS a
         JOIN homebase_member AS hm ON hm.connection_id = a.connection_id
         WHERE a.id = $1 AND hm.user_id = $2`,
        [activityId, userId],
      );
      if (!member.rowCount) throw new NotFoundException("Activity not found.");
      const milestones = await client.query<{ id: string; reached: boolean }>(
        `SELECT m.id, ${reachedBy("$2")} AS reached
         FROM milestone AS m JOIN activity AS a ON a.id = m.activity_id
         WHERE m.activity_id = $1 AND m.kind = 'achievement'`,
        [activityId, userId],
      );
      const notes = await client.query<NoteRow>(
        `SELECT ${noteColumns}
         FROM milestone_note AS n JOIN milestone AS m ON m.id = n.milestone_id
         WHERE m.activity_id = $1 AND m.kind = 'achievement'
         ORDER BY n.created_at, n.author_user_id`,
        [activityId],
      );
      const byMilestone = new Map<string, NoteRow[]>();
      for (const row of notes.rows) {
        const rows = byMilestone.get(row.milestoneId);
        if (rows) rows.push(row);
        else byMilestone.set(row.milestoneId, [row]);
      }
      return milestones.rows
        .filter(({ id, reached }) => reached || byMilestone.has(id))
        .map(({ id, reached }) => summarize(id, reached, byMilestone.get(id)));
    });
  }

  /** Write or replace the caller's own note. Allowed any time after reaching. */
  saveMine(userId: string, milestoneId: string, body: string) {
    return this.database.transaction(true, async (client) => {
      const milestone = await resolve(client, userId, milestoneId);
      if (milestone.kind !== "achievement")
        throw new BadRequestException("Milestone zero can't have notes.");
      if (!milestone.reached)
        throw new ForbiddenException(
          "Reach this milestone before writing a note.",
        );
      await client.query(
        `INSERT INTO milestone_note (milestone_id, author_user_id, body)
         VALUES ($1, $2, $3)
         ON CONFLICT (milestone_id, author_user_id) DO UPDATE
         SET body = EXCLUDED.body, updated_at = now()`,
        [milestoneId, userId, body],
      );
      return this.forMilestone(client, milestoneId, true);
    });
  }

  /** Remove the caller's own note. Repeating it is harmless. */
  deleteMine(userId: string, milestoneId: string) {
    return this.database.transaction(true, async (client) => {
      const milestone = await resolve(client, userId, milestoneId);
      if (milestone.kind !== "achievement")
        throw new BadRequestException("Milestone zero can't have notes.");
      await client.query(
        "DELETE FROM milestone_note WHERE milestone_id = $1 AND author_user_id = $2",
        [milestoneId, userId],
      );
      return this.forMilestone(client, milestoneId, milestone.reached);
    });
  }

  private async forMilestone(
    client: PoolClient,
    milestoneId: string,
    unlocked: boolean,
  ) {
    const { rows } = await client.query<NoteRow>(
      `SELECT ${noteColumns} FROM milestone_note AS n
       WHERE n.milestone_id = $1
       ORDER BY n.created_at, n.author_user_id`,
      [milestoneId],
    );
    return summarize(milestoneId, unlocked, rows);
  }
}

/** 404s unless the milestone exists in one of the viewer's home bases. */
async function resolve(client: PoolClient, userId: string, milestoneId: string) {
  const { rows } = await client.query<{ kind: string; reached: boolean }>(
    `SELECT m.kind, ${reachedBy("$2")} AS reached
     FROM milestone AS m
     JOIN activity AS a ON a.id = m.activity_id
     JOIN homebase_member AS hm ON hm.connection_id = a.connection_id
     WHERE m.id = $1 AND hm.user_id = $2`,
    [milestoneId, userId],
  );
  const milestone = rows[0];
  if (!milestone) throw new NotFoundException("Milestone not found.");
  return milestone;
}

// Locked summaries carry only the count: never note text or author IDs.
function summarize(
  milestoneId: string,
  unlocked: boolean,
  rows: NoteRow[] = [],
): MilestoneNotes {
  return {
    milestoneId,
    noteCount: rows.length,
    unlocked,
    notes: unlocked ? rows.map(serialize) : [],
  };
}
