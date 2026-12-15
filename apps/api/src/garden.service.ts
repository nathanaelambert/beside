import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  ExpansionZoneId,
  HomebaseGarden,
  PlaceRewardInput,
  PlantStarterOakInput,
  RewardPlacement,
} from "@beside/domain/api";
import {
  checkMeadowPlacement,
  starterOakItemId,
  type MeadowPoint,
  type PlacementRejection,
} from "@beside/domain/garden";
import { MEADOW_LAYOUT_ID } from "@beside/domain/island-layout";
import {
  islandExpansionProgress,
  unlockedIslandZones,
} from "@beside/domain/island-expansions";
import type { PoolClient } from "pg";
import { DatabaseService } from "./db/database.service.ts";
import { readFirstTour, startFirstTour } from "./first-island-tour.ts";
import { createBoardMilestone } from "./intro-board-milestone.ts";
import { rewardBuildReadyAt } from "./reward-construction.ts";

function rejectPlacement(rejection: PlacementRejection | null) {
  if (rejection === "locked-zone")
    throw new BadRequestException(
      "Clear that island area before placing there.",
    );
  if (rejection)
    throw new BadRequestException(
      rejection === "occupied"
        ? "That spot is occupied."
        : "Choose a clear patch of lawn.",
    );
}

/** Everything saved in a home base's meadow: the starter oak and earned rewards. */
@Injectable()
export class GardenService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  get(userId: string, homebaseId: string) {
    return this.database.transaction(false, (client) =>
      this.read(client, userId, homebaseId),
    );
  }

  startTour(userId: string, homebaseId: string) {
    return this.database.transaction(true, async (client) => {
      await startFirstTour(client, homebaseId, userId);
      return this.read(client, userId, homebaseId);
    });
  }

  completeIntroWalk(
    userId: string,
    homebaseId: string,
    destination: MeadowPoint,
    isGuest: boolean,
  ) {
    return this.database.transaction(true, async (client) => {
      const garden = await this.read(client, userId, homebaseId);
      if (!isGuest && !garden.oak)
        throw new ConflictException("Plant the starter oak first.");
      if (!garden.introWalkCompleted) {
        const occupied: MeadowPoint[] = [
          ...(garden.oak ? [garden.oak] : []),
          ...garden.rewards,
        ];
        rejectPlacement(
          checkMeadowPlacement(
            destination,
            occupied,
            unlockedIslandZones(garden.expansions),
          ),
        );
        await client.query(
          "INSERT INTO player_intro_completion(player_id) VALUES ($1) ON CONFLICT DO NOTHING",
          [userId],
        );
      }
      return this.read(client, userId, homebaseId);
    });
  }

  createIntroMilestone(userId: string, homebaseId: string, name: string) {
    return this.database.transaction(true, async (client) => {
      const garden = await this.read(client, userId, homebaseId);
      if (garden.introMilestone) return garden;
      await createBoardMilestone(client, userId, homebaseId, name, garden);
      return this.read(client, userId, homebaseId);
    });
  }

  plant(userId: string, homebaseId: string, position: PlantStarterOakInput) {
    const { x, y } = position;
    return this.database.transaction(true, async (client) => {
      const garden = await this.read(client, userId, homebaseId);
      if (garden.oak?.x === x && garden.oak.y === y) return garden;
      if (garden.oak)
        throw new ConflictException(
          "This home base already has its starter oak.",
        );
      rejectPlacement(
        checkMeadowPlacement(
          { x, y, itemId: starterOakItemId },
          garden.rewards,
          unlockedIslandZones(garden.expansions),
        ),
      );
      await client.query(
        "INSERT INTO homebase_starter_oak (homebase_id, x, y) VALUES ($1, $2, $3)",
        [homebaseId, x, y],
      );
      return this.read(client, userId, homebaseId);
    });
  }

  /**
   * Place an earned reward, or move one that already stands in the meadow.
   * Retrying the same position is a no-op, so a lost response can be replayed.
   */
  placeReward(
    userId: string,
    homebaseId: string,
    rewardId: string,
    position: PlaceRewardInput,
  ) {
    const { x, y } = position;
    return this.database.transaction(true, async (client) => {
      const garden = await this.read(client, userId, homebaseId);
      const { rows } = await client.query<{
        obtained_at: Date | null;
        item_id: string;
      }>(
        "SELECT obtained_at, item_id FROM reward WHERE id = $1 AND homebase_id = $2",
        [rewardId, homebaseId],
      );
      if (!rows.length) throw new NotFoundException("Reward not found.");
      if (!rows[0]!.obtained_at)
        throw new ConflictException(
          "This reward lands once everyone completes its milestone.",
        );
      const current = garden.rewards.find((row) => row.rewardId === rewardId);
      if (
        current &&
        (position.onlyIfUnplaced || (current.x === x && current.y === y))
      )
        return garden;
      const others: MeadowPoint[] = [
        ...(garden.oak ? [garden.oak] : []),
        ...garden.rewards.filter((row) => row.rewardId !== rewardId),
      ];
      // Saved placements carry their item ids, so landmarks keep their room.
      rejectPlacement(
        checkMeadowPlacement(
          { x, y, itemId: rows[0]!.item_id },
          others,
          unlockedIslandZones(garden.expansions),
        ),
      );
      await client.query(
        `INSERT INTO reward_placement (reward_id, x, y, placed_by, placed_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (reward_id) DO UPDATE
         SET x = EXCLUDED.x, y = EXCLUDED.y, placed_by = EXCLUDED.placed_by, placed_at = EXCLUDED.placed_at`,
        [rewardId, x, y, userId],
      );
      if (!current)
        await client.query(
          "UPDATE reward SET build_ready_at = $1 WHERE id = $2",
          [rewardBuildReadyAt(new Date().toISOString()), rewardId],
        );
      return this.read(client, userId, homebaseId);
    });
  }

  unlockExpansion(userId: string, homebaseId: string, zoneId: ExpansionZoneId) {
    return this.database.transaction(true, async (client) => {
      const garden = await this.read(client, userId, homebaseId);
      const expansion = garden.expansions.find((row) => row.zoneId === zoneId)!;
      if (expansion.status === "unlocked") return garden;
      if (expansion.status !== "eligible")
        throw new ConflictException(
          "Complete this island area's requirements before clearing it.",
        );

      await client.query(
        `INSERT INTO homebase_expansion (homebase_id, zone_id, unlocked_by_user_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (homebase_id, zone_id) DO NOTHING`,
        [homebaseId, zoneId, userId],
      );
      return this.read(client, userId, homebaseId);
    });
  }

  private async read(
    client: PoolClient,
    userId: string,
    homebaseId: string,
  ): Promise<HomebaseGarden> {
    const { rows } = await client.query<{
      x: number | null;
      y: number | null;
      revision: string;
      intro_earned: boolean;
      intro_id: string | null;
      intro_activity_id: string | null;
      intro_name: string | null;
      intro_completed: boolean;
    }>(
      `SELECT oak.x, oak.y, h.garden_revision::text AS revision,
         EXISTS (SELECT 1 FROM player_intro_completion p WHERE p.player_id = member.user_id) AS intro_earned,
         personal.id AS intro_id, personal.activity_id AS intro_activity_id, personal.name AS intro_name,
         EXISTS (SELECT 1 FROM activity_log l WHERE l.milestone_id = personal.id AND l.author_user_id = member.user_id AND l.is_success) AS intro_completed
       FROM homebase_member AS member
       JOIN homebase AS h ON h.id = member.connection_id
       LEFT JOIN homebase_starter_oak AS oak ON oak.homebase_id = member.connection_id
       LEFT JOIN intro_board_milestone AS b ON b.player_id = member.user_id AND b.homebase_id = h.id
       LEFT JOIN milestone AS personal ON personal.id = b.milestone_id
       WHERE member.connection_id = $1 AND member.user_id = $2`,
      [homebaseId, userId],
    );
    if (!rows.length) throw new NotFoundException("Home base not found.");
    const { x, y, revision } = rows[0]!;
    const oak: HomebaseGarden["oak"] =
      x === null || y === null ? null : { x, y, itemId: starterOakItemId };
    const placed = await client.query<{
      rewardId: string;
      itemId: string;
      x: number;
      y: number;
      placedByUserId: string | null;
      placedAt: Date;
      upgradeCount: number;
      buildReadyAt: Date | null;
    }>(
      `SELECT p.reward_id AS "rewardId", r.item_id AS "itemId", p.x, p.y,
         p.placed_by AS "placedByUserId", p.placed_at AS "placedAt",
         r.upgrade_count AS "upgradeCount", r.build_ready_at AS "buildReadyAt"
       FROM reward_placement AS p JOIN reward AS r ON r.id = p.reward_id
       WHERE r.homebase_id = $1 AND r.obtained_at IS NOT NULL
       ORDER BY p.placed_at, p.reward_id`,
      [homebaseId],
    );
    const waiting = await client.query<{
      id: string;
      itemId: string;
      obtainedAt: Date;
    }>(
      `SELECT r.id, r.item_id AS "itemId", r.obtained_at AS "obtainedAt"
       FROM reward r
       WHERE r.homebase_id = $1 AND r.obtained_at IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM reward_placement p WHERE p.reward_id = r.id)
       ORDER BY r.obtained_at, r.row_order`,
      [homebaseId],
    );
    const expansions = await client.query<{
      zoneId: ExpansionZoneId;
      unlockedAt: Date;
      unlockedByUserId: string | null;
    }>(
      `SELECT zone_id AS "zoneId", unlocked_at AS "unlockedAt",
         unlocked_by_user_id AS "unlockedByUserId"
       FROM homebase_expansion WHERE homebase_id = $1`,
      [homebaseId],
    );
    return {
      firstTour: await readFirstTour(client, homebaseId, userId),
      introWalkCompleted: rows[0]!.intro_earned,
      introMilestone: rows[0]!.intro_id
        ? {
            id: rows[0]!.intro_id,
            activityId: rows[0]!.intro_activity_id!,
            name: rows[0]!.intro_name!,
            completed: rows[0]!.intro_completed,
          }
        : null,
      layoutId: MEADOW_LAYOUT_ID,
      revision,
      unplacedRewards: waiting.rows.map((reward) => ({
        ...reward,
        obtainedAt: reward.obtainedAt.toISOString(),
      })),
      expansions: islandExpansionProgress(
        expansions.rows.map((row) => ({
          ...row,
          unlockedAt: row.unlockedAt.toISOString(),
        })),
        {
          starterOak: oak ? 1 : 0,
          earnedRewards: waiting.rows.length + placed.rows.length,
          placedRewards: placed.rows.length,
        },
      ),
      serverTime: new Date().toISOString(),
      oak,
      rewards: placed.rows.map((row): RewardPlacement => ({
        ...row,
        placedAt: row.placedAt.toISOString(),
        buildReadyAt: row.buildReadyAt?.toISOString() ?? null,
      })),
    };
  }
}
