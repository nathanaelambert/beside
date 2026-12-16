import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { AvatarAppearance } from "@beside/domain/avatar";
import { randomStarterAvatarAppearance } from "@beside/domain/avatar-options";
import { execute } from "@beside/domain/model";
import { settleExpiredMilestones } from "@beside/domain/expiry";
import { stateForUser } from "@beside/domain/view";
import { rewardItems } from "@beside/domain/catalog";
import type { Command } from "@beside/domain/types";
import { DatabaseService } from "./db/database.service.ts";
import { loadGuestDatabase } from "./db/guest-state.ts";
import { loadDatabase, persistChanges } from "./db/storage.ts";
import {
  createHomebase,
  homebaseInviteStatus,
  joinHomebase,
} from "./homebases.ts";
import { recordRewardProposals } from "./rewards.service.ts";
import { rewardBuildReadyAt } from "./reward-construction.ts";

const builtInItems = new Set(rewardItems.map((item) => item.id));

/**
 * Drop the ~1.5 KB pixel grid of every built-in item; clients that ask for this
 * bundle the catalog and hydrate it by id. Custom items keep their artifact.
 */
export function withoutCatalogArt<
  T extends { rewardItems: { id: string; artifact: unknown }[] },
>(state: T) {
  return {
    ...state,
    rewardItems: state.rewardItems.map((item) => {
      if (!builtInItems.has(item.id)) return item;
      const { artifact: _artifact, ...slim } = item;
      return slim;
    }),
  };
}

@Injectable()
export class DomainService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  async state(
    userId: string,
    isGuest = false,
    { omitCatalogArt = false }: { omitCatalogArt?: boolean } = {},
  ) {
    const { db, serverTime } = isGuest
      ? await this.guestSnapshot(userId)
      : await this.accountSnapshot();
    const state = { ...stateForUser(db, userId), serverTime };
    return omitCatalogArt ? withoutCatalogArt(state) : state;
  }

  private async guestSnapshot(userId: string) {
    await this.database.syncCatalog();
    const db = await loadGuestDatabase(this.database.getPool(), userId);
    return { db, serverTime: new Date().toISOString() };
  }

  private accountSnapshot() {
    // Hobby cron runs daily. Settle on reads too so an opened workspace reflects
    // expired windows immediately, even between scheduled invocations.
    return this.database.transaction(true, async (client) => {
      const before = await loadDatabase(client);
      const serverTime = new Date().toISOString();
      const settled = settleExpiredMilestones(before, serverTime);
      if (settled.failuresRecorded)
        await persistChanges(client, before, settled.db);
      let db = settled.db;
      const guests = new Set(
        db.users.filter((user) => user.email === null).map((user) => user.id),
      );
      if (guests.size) {
        const { rows } = await client.query<{ user_id: string }>(
          "SELECT DISTINCT user_id FROM auth_session WHERE user_id = ANY($1::text[]) AND expires_at > now()",
          [[...guests]],
        );
        const active = new Set(rows.map((row) => row.user_id));
        db = {
          ...db,
          memberships: db.memberships.filter(
            (member) => !guests.has(member.userId) || active.has(member.userId),
          ),
        };
      }
      return { db, serverTime };
    });
  }

  command(command: Command) {
    return this.database.transaction(true, async (client) => {
      const before = await loadDatabase(client);
      const now = new Date().toISOString();
      let result: ReturnType<typeof execute>;
      try {
        result = execute(before, command, now);
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : "Invalid command.",
        );
      }
      if (!result.duplicate) {
        if (command.type === "recordLog") {
          const milestone = result.db.milestones.find(
            (row) => row.id === command.input.milestoneId,
          );
          const previous = before.milestones.find(
            (row) => row.id === command.input.milestoneId,
          );
          if (milestone?.upgradeCreditedAt && !previous?.upgradeCreditedAt) {
            const reward = result.db.rewards.find(
              (row) => row.id === milestone.upgradeRewardId,
            )!;
            reward.buildReadyAt = rewardBuildReadyAt(now);
          }
        }
        await persistChanges(client, before, result.db);
        await recordRewardProposals(
          client,
          before,
          result.db,
          () => command.actorId,
        );
      }
      return { entityId: result.entityId, duplicate: result.duplicate };
    });
  }
  homebases(userId: string, inviteCode?: string) {
    return this.database.transaction(false, async (client) => {
      const result = await client.query(
        `SELECT h.id, h.name, CASE WHEN viewer.email IS NOT NULL THEN i.code END AS "inviteCode",
          COALESCE((SELECT json_agg(m.user_id ORDER BY m.row_order)
           FROM homebase_member m JOIN app_user u ON u.id = m.user_id
           WHERE m.connection_id = h.id AND (
             u.email IS NOT NULL OR EXISTS (
               SELECT 1 FROM auth_session s WHERE s.user_id = u.id AND s.expires_at > now()
             )
           )), '[]'::json) AS "memberIds"
         FROM homebase h JOIN app_user viewer ON viewer.id = $1
         LEFT JOIN homebase_invite i ON i.homebase_id = h.id
         WHERE EXISTS (SELECT 1 FROM homebase_member m WHERE m.connection_id = h.id AND m.user_id = $1)
         AND ($2::text IS NULL OR i.code = $2)
         ORDER BY h.row_order`,
        [userId, inviteCode],
      );
      return result.rows;
    });
  }
  inviteStatus(userId: string, inviteCode: string) {
    return this.database.transaction(false, (client) =>
      homebaseInviteStatus(client, userId, inviteCode),
    );
  }
  saveAvatar(userId: string, homebaseId: string, appearance: AvatarAppearance) {
    return this.database.transaction(true, async (client) => {
      const { rows } = await client.query<{
        avatar_appearance: AvatarAppearance;
      }>(
        `UPDATE homebase_member SET avatar_appearance = $3
         WHERE connection_id = $1 AND user_id = $2 RETURNING avatar_appearance`,
        [homebaseId, userId, appearance],
      );
      if (!rows[0]) throw new NotFoundException("Home base not found.");
      return rows[0].avatar_appearance;
    });
  }
  createHomebase(userId: string, name: string) {
    return this.database.transaction(true, (client) =>
      createHomebase(client, userId, name),
    );
  }
  joinHomebase(userId: string, inviteCode: string) {
    return this.database.transaction(true, (client) =>
      joinHomebase(client, userId, inviteCode, {
        avatarAppearance: randomStarterAvatarAppearance(),
      }),
    );
  }
}
