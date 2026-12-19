import { Pool, types, type PoolClient } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import type { ApiState, WireRewardItem, WireState } from "@beside/domain/api";
import type { Database } from "@beside/domain/types";
import { rewardItems } from "@beside/domain/catalog";
import { activityTemplates, subjectTemplates } from "@beside/domain/templates";
import { sqlName, tables } from "./tables.ts";

types.setTypeParser(1700, Number);

const builtInCatalogArtifacts = new Map(
  rewardItems.map((item) => [item.id, item.artifact]),
);
const builtInCatalogIds = [...builtInCatalogArtifacts.keys()];
const tableColumns = Object.fromEntries(
  tables.map(([key, , columns]) => [key, columns]),
) as unknown as { [K in (typeof tables)[number][0]]: readonly string[] };

function mapRows<T>(
  rows: Record<string, unknown>[],
  columns: readonly string[],
): T[] {
  return rows.map(
    (row) =>
      Object.fromEntries(
        columns.flatMap((column) => {
          const value = row[sqlName(column)];
          if (column === "avatarAppearance" && value === null) return [];
          return [
            [column, value instanceof Date ? value.toISOString() : value],
          ];
        }),
      ) as T,
  );
}

async function loadRewardItems(
  client: PoolClient,
  {
    hydrateCatalogArt,
    omitCatalogArt = false,
    onlyIds = null,
  }: {
    hydrateCatalogArt: boolean;
    omitCatalogArt?: boolean;
    onlyIds?: string[] | null;
  },
): Promise<WireRewardItem[]> {
  if (onlyIds && !onlyIds.length) return [];
  const skipBuiltInArt = hydrateCatalogArt || omitCatalogArt;
  const selectArtifact = skipBuiltInArt
    ? "CASE WHEN id = ANY($1::text[]) THEN NULL ELSE artifact END AS artifact"
    : "artifact";
  const params: unknown[] = [];
  if (skipBuiltInArt) params.push(builtInCatalogIds);
  const where = onlyIds
    ? `WHERE id = ANY($${params.push(onlyIds)}::text[])`
    : "";
  const result = await client.query<Record<string, unknown>>(
    `SELECT id, name, category, ${selectArtifact} FROM reward_item ${where} ORDER BY row_order`,
    params,
  );
  return result.rows.map((row) => {
    const id = row.id as string;
    const base = {
      id,
      name: row.name as string,
      category: row.category as string,
    };
    const builtIn = builtInCatalogArtifacts.get(id);
    if (builtIn !== undefined) {
      if (omitCatalogArt) return base;
      return {
        ...base,
        artifact: hydrateCatalogArt
          ? structuredClone(builtIn)
          : (row.artifact as ApiState["rewardItems"][number]["artifact"]),
      };
    }
    return {
      ...base,
      artifact: row.artifact as ApiState["rewardItems"][number]["artifact"],
    };
  });
}

export function postgresUrl(connectionString: string) {
  const url = new URL(connectionString);
  if (
    ["prefer", "require", "verify-ca"].includes(
      url.searchParams.get("sslmode") ?? "",
    )
  ) {
    url.searchParams.set("sslmode", "verify-full");
  }
  return url.toString();
}
export function createPool(connectionString: string) {
  const pool = new Pool({
    connectionString: postgresUrl(connectionString),
    max: 5,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
  // Report the event without logging connection strings or SQL parameters.
  pool.on("error", () => console.error("PostgreSQL idle connection error"));
  if (process.env.VERCEL) attachDatabasePool(pool);
  return pool;
}
export function emptyDatabase(): Database {
  return {
    version: 3,
    rewardItems: structuredClone(rewardItems),
    activityTemplates: structuredClone(activityTemplates),
    subjectTemplates: structuredClone(subjectTemplates),
    users: [],
    connections: [],
    memberships: [],
    subjects: [],
    activities: [],
    activitySubjects: [],
    participations: [],
    rewards: [],
    milestones: [],
    logs: [],
    logShares: [],
    contributions: [],
    events: [],
    deliveries: [],
  };
}
export async function loadDatabase(
  client: PoolClient,
  {
    includeEvents = true,
    hydrateCatalogArt = false,
  }: { includeEvents?: boolean; hydrateCatalogArt?: boolean } = {},
): Promise<Database> {
  const db = { version: 3 } as Database;
  for (const [key, table, columns] of tables) {
    if (!includeEvents && (key === "events" || key === "deliveries")) {
      Object.assign(db, { [key]: [] });
      continue;
    }
    if (key === "rewardItems" && hydrateCatalogArt) {
      db.rewardItems = (await loadRewardItems(client, {
        hydrateCatalogArt: true,
      })) as Database["rewardItems"];
      continue;
    }
    const result = await client.query(
      `SELECT ${columns.map(sqlName).join(", ")} FROM ${table} ORDER BY row_order`,
    );
    Object.assign(db, { [key]: mapRows(result.rows, columns) });
  }
  return db;
}

/**
 * Load the command working set without historical events/deliveries or built-in
 * pixel-art blobs. Commands only append events or delete by removed entity IDs,
 * which `persistChanges` handles directly in SQL.
 */
export function loadCommandDatabase(client: PoolClient): Promise<Database> {
  return loadDatabase(client, {
    includeEvents: false,
    hydrateCatalogArt: true,
  });
}

export async function hasUnsettledExpiredMilestones(
  client: PoolClient,
  now: string,
): Promise<boolean> {
  const {
    rows: [row],
  } = await client.query<{ pending: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM milestone m
       JOIN milestone root
         ON root.activity_id = m.activity_id AND root.kind = 'join'
       JOIN participation p
         ON p.activity_id = m.activity_id AND p.status = 'active'
       WHERE m.kind = 'achievement'
         AND m.policy <> 'open'
         AND m.end_at IS NOT NULL
         AND m.end_at < $1::timestamptz
         AND EXISTS (
           SELECT 1 FROM activity_log join_log
           WHERE join_log.milestone_id = root.id
             AND join_log.author_user_id = p.user_id
             AND join_log.is_success
             AND join_log.created_at <= m.end_at
         )
         AND NOT EXISTS (
           SELECT 1 FROM activity_log outcome
           WHERE outcome.milestone_id = m.id
             AND outcome.author_user_id = p.user_id
         )
     ) AS pending`,
    [now],
  );
  return Boolean(row?.pending);
}

/**
 * SQL equivalent of `stateForUser(db, userId)` (including active-guest filtering
 * and optional built-in catalog art omission) scoped strictly to the viewer's
 * home bases, activities, logs, subjects, and event deliveries.
 */
export async function loadStateForUser(
  client: PoolClient,
  userId: string,
  { omitCatalogArt = false }: { omitCatalogArt?: boolean } = {},
): Promise<WireState> {
  const {
    rows: [viewer],
  } = await client.query<{ email: string | null }>(
    "SELECT email FROM app_user WHERE id = $1",
    [userId],
  );
  const guest = viewer ? viewer.email === null : false;

  const connectionsResult = await client.query<Record<string, unknown>>(
    `SELECT h.id, h.name
     FROM homebase h
     WHERE EXISTS (
       SELECT 1 FROM homebase_member m
       JOIN app_user u ON u.id = m.user_id
       WHERE m.connection_id = h.id
         AND m.user_id = $1
         AND (
           u.email IS NOT NULL
           OR EXISTS (
             SELECT 1 FROM auth_session s
             WHERE s.user_id = u.id AND s.expires_at > now()
           )
         )
     )
     ORDER BY h.row_order`,
    [userId],
  );
  const connections = mapRows<ApiState["connections"][number]>(
    connectionsResult.rows,
    tableColumns.connections,
  );
  const baseIds = connections.map((base) => base.id);

  const memberships = baseIds.length
    ? mapRows<ApiState["memberships"][number]>(
        (
          await client.query<Record<string, unknown>>(
            `SELECT m.id, m.connection_id, m.user_id, m.avatar_appearance
             FROM homebase_member m
             JOIN app_user u ON u.id = m.user_id
             WHERE m.connection_id = ANY($1::text[])
               AND (
                 u.email IS NOT NULL
                 OR EXISTS (
                   SELECT 1 FROM auth_session s
                   WHERE s.user_id = u.id AND s.expires_at > now()
                 )
               )
             ORDER BY m.row_order`,
            [baseIds],
          )
        ).rows,
        tableColumns.memberships,
      )
    : [];

  const rewards = baseIds.length
    ? mapRows<ApiState["rewards"][number]>(
        (
          await client.query<Record<string, unknown>>(
            `SELECT ${tableColumns.rewards.map(sqlName).join(", ")}
             FROM reward
             WHERE homebase_id = ANY($1::text[])
               AND ($2::boolean = false OR obtained_at IS NOT NULL)
             ORDER BY row_order`,
            [baseIds, guest],
          )
        ).rows,
        tableColumns.rewards,
      )
    : [];

  if (guest) {
    const earnedItemIds = [...new Set(rewards.map((reward) => reward.itemId))];
    const userIds = [
      ...new Set([userId, ...memberships.map((member) => member.userId)]),
    ];
    const rewardItemsList = await loadRewardItems(client, {
      hydrateCatalogArt: !omitCatalogArt,
      omitCatalogArt,
      onlyIds: earnedItemIds,
    });
    const usersResult = await client.query<Record<string, unknown>>(
      "SELECT id, name, color FROM app_user WHERE id = ANY($1::text[]) ORDER BY row_order",
      [userIds],
    );
    return {
      version: 3,
      users: mapRows<ApiState["users"][number]>(usersResult.rows, [
        "id",
        "name",
        "color",
      ]),
      connections,
      memberships,
      subjects: [],
      activities: [],
      participations: [],
      logs: [],
      events: [],
      deliveries: [],
      rewards,
      subjectTemplates: [],
      activityTemplates: [],
      rewardItems: rewardItemsList,
      activitySubjects: [],
      milestones: [],
      logShares: [],
      contributions: [],
    };
  }

  const activities = baseIds.length
    ? mapRows<ApiState["activities"][number]>(
        (
          await client.query<Record<string, unknown>>(
            `SELECT ${tableColumns.activities.map(sqlName).join(", ")}
             FROM activity
             WHERE connection_id = ANY($1::text[])
             ORDER BY row_order`,
            [baseIds],
          )
        ).rows,
        tableColumns.activities,
      )
    : [];
  const activityIds = activities.map((activity) => activity.id);

  const participations = activityIds.length
    ? mapRows<ApiState["participations"][number]>(
        (
          await client.query<Record<string, unknown>>(
            `SELECT ${tableColumns.participations.map(sqlName).join(", ")}
             FROM participation
             WHERE activity_id = ANY($1::text[])
             ORDER BY row_order`,
            [activityIds],
          )
        ).rows,
        tableColumns.participations,
      )
    : [];
  const milestones = activityIds.length
    ? mapRows<ApiState["milestones"][number]>(
        (
          await client.query<Record<string, unknown>>(
            `SELECT ${tableColumns.milestones.map(sqlName).join(", ")}
             FROM milestone
             WHERE activity_id = ANY($1::text[])
             ORDER BY row_order`,
            [activityIds],
          )
        ).rows,
        tableColumns.milestones,
      )
    : [];
  const logsResult = await client.query<Record<string, unknown>>(
    `SELECT ${tableColumns.logs.map((column) => `l.${sqlName(column)}`).join(", ")}
     FROM activity_log l
     WHERE l.author_user_id = $1
        OR EXISTS (
          SELECT 1 FROM log_share s
          WHERE s.log_id = l.id AND s.connection_id = ANY($2::text[])
        )
     ORDER BY l.row_order`,
    [userId, baseIds],
  );
  const deliveriesResult = await client.query<Record<string, unknown>>(
    `SELECT ${tableColumns.deliveries.map(sqlName).join(", ")}
     FROM event_delivery
     WHERE recipient_user_id = $1
     ORDER BY row_order`,
    [userId],
  );
  const subjectTemplatesResult = await client.query<Record<string, unknown>>(
    `SELECT ${tableColumns.subjectTemplates.map(sqlName).join(", ")}
     FROM subject_template
     ORDER BY row_order`,
  );
  const activityTemplatesResult = await client.query<Record<string, unknown>>(
    `SELECT ${tableColumns.activityTemplates.map(sqlName).join(", ")}
     FROM activity_template
     ORDER BY row_order`,
  );
  const rewardItemsList = await loadRewardItems(client, {
    hydrateCatalogArt: !omitCatalogArt,
    omitCatalogArt,
  });

  const logs = mapRows<ApiState["logs"][number]>(
    logsResult.rows,
    tableColumns.logs,
  );
  const deliveries = mapRows<ApiState["deliveries"][number]>(
    deliveriesResult.rows,
    tableColumns.deliveries,
  );
  const logIds = logs.map((log) => log.id);
  const participationIds = participations.map((person) => person.id);
  const logSubjectIds = [
    ...new Set(
      logs.map((log) => log.subjectId).filter((id): id is string => id !== null),
    ),
  ];
  const eventIds = [...new Set(deliveries.map((delivery) => delivery.eventId))];

  const logShares =
    logIds.length && baseIds.length
      ? mapRows<ApiState["logShares"][number]>(
          (
            await client.query<Record<string, unknown>>(
              `SELECT ${tableColumns.logShares.map(sqlName).join(", ")}
               FROM log_share
               WHERE log_id = ANY($1::text[]) AND connection_id = ANY($2::text[])
               ORDER BY row_order`,
              [logIds, baseIds],
            )
          ).rows,
          tableColumns.logShares,
        )
      : [];
  const contributions =
    logIds.length && participationIds.length
      ? mapRows<ApiState["contributions"][number]>(
          (
            await client.query<Record<string, unknown>>(
              `SELECT ${tableColumns.contributions.map(sqlName).join(", ")}
               FROM log_contribution
               WHERE log_id = ANY($1::text[]) AND participation_id = ANY($2::text[])
               ORDER BY row_order`,
              [logIds, participationIds],
            )
          ).rows,
          tableColumns.contributions,
        )
      : [];
  const subjects = mapRows<ApiState["subjects"][number]>(
    (
      await client.query<Record<string, unknown>>(
        `SELECT ${tableColumns.subjects.map((column) => `s.${sqlName(column)}`).join(", ")}
         FROM subject s
         WHERE s.owner_user_id = $1
            OR s.id = ANY($2::text[])
            OR EXISTS (
              SELECT 1 FROM activity_subject a
              WHERE a.subject_id = s.id AND a.activity_id = ANY($3::text[])
            )
         ORDER BY s.row_order`,
        [userId, logSubjectIds, activityIds],
      )
    ).rows,
    tableColumns.subjects,
  );
  const events = eventIds.length
    ? mapRows<ApiState["events"][number]>(
        (
          await client.query<Record<string, unknown>>(
            `SELECT ${tableColumns.events.map(sqlName).join(", ")}
             FROM domain_event
             WHERE id = ANY($1::text[])
             ORDER BY row_order`,
            [eventIds],
          )
        ).rows,
        tableColumns.events,
      )
    : [];

  const subjectIds = subjects.map((subject) => subject.id);
  const userIds = [
    ...new Set([
      userId,
      ...memberships.map((member) => member.userId),
      ...activities.map((activity) => activity.creatorUserId),
      ...subjects.map((subject) => subject.ownerUserId),
      ...logs.map((log) => log.authorUserId),
      ...events.map((event) => event.actorUserId),
      ...rewards.flatMap((reward) => reward.requiredUserIds),
    ]),
  ];

  const activitySubjects =
    activityIds.length && subjectIds.length
      ? mapRows<ApiState["activitySubjects"][number]>(
          (
            await client.query<Record<string, unknown>>(
              `SELECT ${tableColumns.activitySubjects.map(sqlName).join(", ")}
               FROM activity_subject
               WHERE activity_id = ANY($1::text[]) AND subject_id = ANY($2::text[])
               ORDER BY row_order`,
              [activityIds, subjectIds],
            )
          ).rows,
          tableColumns.activitySubjects,
        )
      : [];
  const usersResult = await client.query<Record<string, unknown>>(
    "SELECT id, name, color FROM app_user WHERE id = ANY($1::text[]) ORDER BY row_order",
    [userIds],
  );

  return {
    version: 3,
    users: mapRows<ApiState["users"][number]>(usersResult.rows, [
      "id",
      "name",
      "color",
    ]),
    connections,
    memberships,
    subjects,
    activities,
    participations,
    logs,
    events,
    deliveries,
    rewards,
    subjectTemplates: mapRows<ApiState["subjectTemplates"][number]>(
      subjectTemplatesResult.rows,
      tableColumns.subjectTemplates,
    ),
    activityTemplates: mapRows<ApiState["activityTemplates"][number]>(
      activityTemplatesResult.rows,
      tableColumns.activityTemplates,
    ),
    rewardItems: rewardItemsList,
    activitySubjects,
    milestones,
    logShares,
    contributions,
  };
}

export async function persistChanges(
  client: PoolClient,
  before: Database,
  after: Database,
) {
  const removedByKey = new Map<Exclude<keyof Database, "version">, string[]>();
  for (const [key] of tables) {
    const retained = new Set(after[key].map((row) => row.id));
    removedByKey.set(
      key,
      before[key]
        .filter((row) => !retained.has(row.id))
        .map((row) => row.id),
    );
  }

  // Delete historical events/deliveries for removed entities in SQL before
  // upserting newly emitted events so command loads never need to pull the
  // full event_delivery/domain_event tables into Node.
  const removedLogs = removedByKey.get("logs") ?? [];
  const removedMilestones = removedByKey.get("milestones") ?? [];
  const removedActivities = removedByKey.get("activities") ?? [];
  const removedRewards = removedByKey.get("rewards") ?? [];
  const removedHomebases = removedByKey.get("connections") ?? [];
  const removedSubjects = removedByKey.get("subjects") ?? [];
  const removedUsers = removedByKey.get("users") ?? [];
  if (
    removedLogs.length ||
    removedMilestones.length ||
    removedActivities.length ||
    removedRewards.length ||
    removedHomebases.length ||
    removedSubjects.length ||
    removedUsers.length
  ) {
    const params = [
      removedLogs,
      removedMilestones,
      removedActivities,
      removedRewards,
      removedHomebases,
      removedSubjects,
      removedUsers,
    ];
    const doomedEvents = `(
      (entity_type = 'log' AND entity_id = ANY($1::text[]))
      OR (entity_type = 'milestone' AND entity_id = ANY($2::text[]))
      OR (entity_type = 'activity' AND entity_id = ANY($3::text[]))
      OR (entity_type = 'reward' AND entity_id = ANY($4::text[]))
      OR (entity_type = 'homebase' AND entity_id = ANY($5::text[]))
      OR (entity_type = 'subject' AND entity_id = ANY($6::text[]))
      OR (entity_type = 'user' AND entity_id = ANY($7::text[]))
    )`;
    await client.query(
      `DELETE FROM event_delivery
       WHERE connection_id = ANY($5::text[])
          OR event_id IN (SELECT id FROM domain_event WHERE ${doomedEvents})`,
      params,
    );
    await client.query(
      `DELETE FROM domain_event WHERE ${doomedEvents}`,
      params,
    );
  }

  for (const [key, table, columns] of tables) {
    const previous = new Map(
      before[key].map((record) => [record.id, JSON.stringify(record)]),
    );
    for (const record of after[key]) {
      if (previous.get(record.id) === JSON.stringify(record)) continue;
      const values = columns.map((column) => {
        const value = (record as unknown as Record<string, unknown>)[column];
        return value !== null && typeof value === "object"
          ? JSON.stringify(value)
          : value;
      });
      await client.query(
        `INSERT INTO ${table} (${columns.map(sqlName).join(", ")}) VALUES (${values.map((_, index) => `$${index + 1}`).join(", ")}) ON CONFLICT (id) DO UPDATE SET ${columns
          .slice(1)
          .map((column) => `${sqlName(column)} = EXCLUDED.${sqlName(column)}`)
          .join(", ")}`,
        values,
      );
    }
  }
  for (const [key, table] of [...tables].reverse()) {
    const removed = removedByKey.get(key) ?? [];
    if (!removed.length) continue;
    // Invitations live outside the domain snapshot and must disappear with a base.
    if (key === "connections")
      await client.query(
        "DELETE FROM homebase_invite WHERE homebase_id = ANY($1::text[])",
        [removed],
      );
    await client.query(`DELETE FROM ${table} WHERE id = ANY($1::text[])`, [
      removed,
    ]);
  }
}
