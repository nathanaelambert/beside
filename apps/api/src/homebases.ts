import { randomBytes } from "node:crypto";
import { NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import type { InviteStatus } from "@beside/domain/api";
import type { AvatarAppearance } from "@beside/domain/avatar";
import { execute, id } from "@beside/domain/model";
import { loadCommandDatabase, persistChanges } from "./db/storage.ts";

// The caller supplies one locked transaction, including during registration.
export async function createHomebase(
  client: PoolClient,
  userId: string,
  name: string,
) {
  const homebaseId = id("homebase");
  const inviteCode = randomBytes(24).toString("base64url");
  await client.query("INSERT INTO homebase(id, name) VALUES ($1, $2)", [
    homebaseId,
    name,
  ]);
  await client.query(
    "INSERT INTO homebase_member(id, connection_id, user_id) VALUES ($1, $2, $3)",
    [id("member"), homebaseId, userId],
  );
  await client.query(
    "INSERT INTO homebase_invite(homebase_id, code) VALUES ($1, $2)",
    [homebaseId, inviteCode],
  );
  return { id: homebaseId, name, inviteCode, memberIds: [userId] };
}

export async function joinHomebase(
  client: PoolClient,
  userId: string,
  inviteCode: string,
  {
    avatarAppearance,
    enrollInActivities = true,
  }: {
    avatarAppearance?: AvatarAppearance;
    enrollInActivities?: boolean;
  } = {},
) {
  const { homebase_id: homebaseId, joined } = await resolveInvitation(
    client,
    userId,
    inviteCode,
  );
  if (joined) return { entityId: homebaseId, duplicate: true };
  const membership = await client.query(
    `INSERT INTO homebase_member(id, connection_id, user_id, avatar_appearance)
     VALUES ($1, $2, $3, $4) ON CONFLICT (connection_id, user_id) DO NOTHING`,
    [id("member"), homebaseId, userId, avatarAppearance],
  );
  if (!membership.rowCount) return { entityId: homebaseId, duplicate: true };
  if (enrollInActivities)
    await enrollHomebaseMemberInActivities(client, userId, homebaseId);
  return { entityId: homebaseId, duplicate: false };
}

async function resolveInvitation(
  client: PoolClient,
  userId: string,
  inviteCode: string,
) {
  const {
    rows: [invite],
  } = await client.query<{ homebase_id: string; joined: boolean }>(
    `SELECT i.homebase_id, EXISTS (
       SELECT 1 FROM homebase_member m WHERE m.connection_id = i.homebase_id AND m.user_id = $2
     ) AS joined FROM homebase_invite i WHERE i.code = $1`,
    [inviteCode, userId],
  );
  if (!invite)
    throw new NotFoundException(
      "Invitation code was not found. Check the code and try again.",
    );
  return invite;
}

export async function homebaseInviteStatus(
  client: PoolClient,
  userId: string,
  inviteCode: string,
): Promise<InviteStatus> {
  const invite = await resolveInvitation(client, userId, inviteCode);
  return invite.joined
    ? { status: "current", homebaseId: invite.homebase_id }
    : { status: "other" };
}

/** Run inside the caller's locked transaction after membership or credentials are saved. */
export async function enrollHomebaseMemberInActivities(
  client: PoolClient,
  userId: string,
  homebaseId?: string,
) {
  const pending = await client.query(
    `SELECT 1 FROM activity a
     JOIN homebase_member m ON m.connection_id = a.connection_id
     WHERE m.user_id = $1
       AND ($2::text IS NULL OR a.connection_id = $2)
       AND NOT EXISTS (
         SELECT 1 FROM participation p
         WHERE p.activity_id = a.id AND p.user_id = $1
       )
     LIMIT 1`,
    [userId, homebaseId ?? null],
  );
  if (!pending.rowCount) return;
  const before = await loadCommandDatabase(client);
  const bases = new Set(
    before.memberships
      .filter(
        (member) =>
          member.userId === userId &&
          (!homebaseId || member.connectionId === homebaseId),
      )
      .map((member) => member.connectionId),
  );
  const enrolled = new Set(
    before.participations
      .filter((row) => row.userId === userId)
      .map((row) => row.activityId),
  );
  const activities = before.activities.filter(
    (activity) =>
      bases.has(activity.connectionId) && !enrolled.has(activity.id),
  );
  if (!activities.length) return;
  let after = structuredClone(before);
  const now = new Date().toISOString();
  for (const activity of activities) {
    const root = after.milestones.find(
      (milestone) =>
        milestone.activityId === activity.id && milestone.kind === "join",
    )!;
    after.participations.push({
      id: id("participation"),
      activityId: activity.id,
      userId,
      target: after.activityTemplates.find(
        (template) => template.id === activity.templateId,
      )!.target,
      status: "invited",
    });
    after = execute(
      after,
      {
        type: "recordLog",
        actorId: userId,
        input: {
          authorUserId: userId,
          milestoneId: root.id,
          isSuccess: true,
          title: "Joined activity with home-base membership",
          durationMinutes: 0,
          occurredAt: now,
          origin: "automation",
        },
      },
      now,
    ).db;
  }
  await persistChanges(client, before, after);
}
