import { ConflictException } from "@nestjs/common";
import type { HomebaseGarden } from "@beside/domain/api";
import { execute } from "@beside/domain/model";
import type { PoolClient } from "pg";
import { loadDatabase, persistChanges } from "./db/storage.ts";

// Caller holds the normal write lock. Admissions, retries and two open tabs cannot
// race the solo check or leave an activity behind without its board milestone.
export async function createBoardMilestone(
  c: PoolClient,
  actorId: string,
  island: string,
  name: string,
  garden: HomebaseGarden,
) {
  if (
    !garden.introReward?.earned ||
    !garden.oak ||
    garden.firstTour?.eligible !== 1 ||
    garden.firstTour.started
  )
    throw new ConflictException(
      "The first board milestone is available after the solo welcome walk.",
    );
  const guests = await c.query(
    `SELECT 1 FROM homebase_member m JOIN auth_session s ON s.user_id=m.user_id
     WHERE m.connection_id=$1 AND m.user_id<>$2 AND s.expires_at>now() LIMIT 1`,
    [island, actorId],
  );
  if (guests.rowCount)
    throw new ConflictException("Another player has joined the island.");
  const db = await loadDatabase(c);
  const now = new Date().toISOString();
  const activity = execute(
    db,
    {
      type: "createActivity",
      actorId,
      templateId: "custom-project",
      name,
      description: "",
      connectionId: island,
      subjectIds: [],
      target: 1,
    },
    now,
  );
  const milestone = execute(
    activity.db,
    {
      type: "createMilestone",
      actorId,
      activityId: activity.entityId,
      name,
      parentId: null,
      quantity: 1,
      policy: "open",
      startAt: null,
      endAt: null,
      itemId: null,
    },
    now,
  );
  await persistChanges(c, db, milestone.db);
  await c.query(
    "INSERT INTO intro_board_milestone(homebase_id,player_id,milestone_id) VALUES ($1,$2,$3)",
    [island, actorId, milestone.entityId],
  );
}
