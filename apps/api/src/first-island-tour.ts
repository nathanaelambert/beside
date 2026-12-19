import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { execute } from "@beside/domain/model";
import type { HomebaseGarden } from "@beside/domain/api";
import { loadCommandDatabase, persistChanges } from "./db/storage.ts";
import { recordRewardProposals } from "./rewards.service.ts";

export async function readFirstTour(
  c: PoolClient,
  island: string,
  viewer: string,
): Promise<HomebaseGarden["firstTour"]> {
  const {
    rows: [r],
  } = await c.query(
    `SELECT
  (SELECT count(*)::int FROM homebase_member hm JOIN app_user u ON u.id=hm.user_id WHERE hm.connection_id=$1 AND u.email IS NOT NULL) AS eligible,
  ft.homebase_id IS NOT NULL AS started, ft.awarded, ft.milestone_id, ft.reward_id, r.required_user_ids,
  (SELECT count(DISTINCT l.author_user_id)::int FROM activity_log l WHERE l.milestone_id=ft.milestone_id AND l.is_success AND r.required_user_ids ? l.author_user_id) AS visits,
  EXISTS(SELECT 1 FROM activity_log l WHERE l.milestone_id=ft.milestone_id AND l.author_user_id=$2 AND l.is_success) AS visited
  FROM app_user me LEFT JOIN first_island_tour ft ON ft.homebase_id=$1 LEFT JOIN reward r ON r.id=ft.reward_id WHERE me.id=$2 AND me.email IS NOT NULL`,
    [island, viewer],
  );
  if (!r) return undefined;
  return {
    eligible: r.eligible,
    started: r.started,
    milestoneId: r.milestone_id,
    rewardId: r.reward_id,
    visits: r.visits,
    required: r.required_user_ids?.length ?? 0,
    canVisit: Boolean(
      r.required_user_ids?.includes(viewer) && !r.visited && !r.awarded,
    ),
    awarded: Boolean(r.awarded),
  };
}

export async function startFirstTour(
  c: PoolClient,
  island: string,
  actorId: string,
) {
  const before = await loadCommandDatabase(c);
  if (
    !before.memberships.some(
      (m) => m.connectionId === island && m.userId === actorId,
    )
  )
    throw new NotFoundException("Island not found.");
  const tour = await readFirstTour(c, island, actorId);
  if (!tour) throw new NotFoundException("Island not found.");
  if (tour.started) return;
  if (
    tour.eligible < 2 ||
    !(
      await c.query("SELECT 1 FROM homebase_starter_oak WHERE homebase_id=$1", [
        island,
      ])
    ).rowCount
  )
    throw new ConflictException(
      "Plant the oak and invite a second member first.",
    );
  const now = new Date().toISOString();
  const activity = execute(
    before,
    {
      type: "createActivity",
      actorId,
      templateId: "walk",
      name: "Welcome to our island",
      description:
        "Welcome each other at the oak, at your own pace. Everyone's visit earns your island's first cottage.",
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
      parentId: null,
      name: "Meet at the oak",
      quantity: 1,
      policy: "open",
      startAt: null,
      endAt: null,
      itemId: "cozy-cottage",
    },
    now,
  );
  await persistChanges(c, before, milestone.db);
  await recordRewardProposals(c, before, milestone.db, () => actorId);
  const reward = milestone.db.milestones.find(
    (m) => m.id === milestone.entityId,
  )!.rewardId;
  await c.query(
    "INSERT INTO first_island_tour(homebase_id,milestone_id,reward_id) VALUES($1,$2,$3)",
    [island, milestone.entityId, reward],
  );
}
