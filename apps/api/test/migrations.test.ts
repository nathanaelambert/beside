import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { it } from "node:test";
import { createSeed } from "@beside/domain/seed";
import { execute } from "@beside/domain/model";
import { parseDatabase } from "@beside/domain/validation";
import { createPool, loadDatabase } from "../src/db/storage.ts";
import { sqlName, tables } from "../src/db/tables.ts";
import { syncRewardCatalog } from "../src/db/catalog-sync.ts";
import { rewardItems } from "@beside/domain/catalog";

it(
  "creates coordinate gardens with required grid positions and cascading homebase ownership",
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const pool = createPool(process.env.TEST_DATABASE_URL!);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "CREATE TEMP TABLE homebase (id text PRIMARY KEY) ON COMMIT DROP",
      );
      await client.query("SET LOCAL search_path TO pg_temp");
      // Temp parent and child must share the same table lifetime.
      const migration = await readFile(
        new URL(
          "../src/db/migrations/005_homebase_starter_oak.sql",
          import.meta.url,
        ),
        "utf8",
      );
      await client.query(
        migration.replace("CREATE TABLE", "CREATE TEMP TABLE"),
      );
      await client.query(
        "INSERT INTO homebase VALUES ('west'), ('east'), ('new'), ('invalid')",
      );
      await client.query(
        "INSERT INTO homebase_starter_oak (homebase_id, x, y) VALUES ('west', 112, 104), ('east', 176, 104)",
      );
      await client.query(
        "INSERT INTO homebase_starter_oak (homebase_id, x, y) VALUES ('new', 104, 104)",
      );
      const { rows } = await client.query(
        "SELECT homebase_id, x, y FROM homebase_starter_oak ORDER BY homebase_id",
      );
      assert.deepEqual(rows, [
        { homebase_id: "east", x: 176, y: 104 },
        { homebase_id: "new", x: 104, y: 104 },
        { homebase_id: "west", x: 112, y: 104 },
      ]);
      const columns = await client.query(
        "SELECT attname FROM pg_attribute WHERE attrelid = 'homebase_starter_oak'::regclass AND attnum > 0 AND NOT attisdropped ORDER BY attnum",
      );
      assert.deepEqual(
        columns.rows.map((row) => row.attname),
        ["homebase_id", "x", "y"],
      );
      for (const [homebaseId, x, y, code] of [
        ["invalid", null, 104, "23502"],
        ["invalid", 104, null, "23502"],
        ["invalid", -8, 104, "23514"],
        ["invalid", 288, 104, "23514"],
        ["invalid", 104, 240, "23514"],
        ["invalid", 105, 104, "23514"],
        ["missing", 104, 104, "23503"],
        ["west", 104, 104, "23505"],
      ]) {
        await client.query("SAVEPOINT invalid_oak");
        await assert.rejects(
          client.query(
            "INSERT INTO homebase_starter_oak (homebase_id, x, y) VALUES ($1, $2, $3)",
            [homebaseId, x, y],
          ),
          { code },
        );
        await client.query("ROLLBACK TO SAVEPOINT invalid_oak");
      }
      await client.query("DELETE FROM homebase WHERE id = 'west'");
      const remaining = await client.query(
        "SELECT homebase_id FROM homebase_starter_oak ORDER BY homebase_id",
      );
      assert.deepEqual(remaining.rows, [
        { homebase_id: "east" },
        { homebase_id: "new" },
      ]);
    } finally {
      await client.query("ROLLBACK");
      client.release();
      await pool.end();
    }
  },
);

it(
  "migrates legacy PostgreSQL data through signed island expansions and milestone notes, preserving progress, placements and invites",
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const pool = createPool(process.env.TEST_DATABASE_URL!);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const schema = `migration_${crypto.randomUUID().replaceAll("-", "")}`;
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET LOCAL search_path TO "${schema}"`);
      await client.query(
        await readFile(
          new URL("../src/db/migrations/001_initial.sql", import.meta.url),
          "utf8",
        ),
      );
      let seed = createSeed();
      const now = "2026-11-26T12:00:00.000Z";
      const activityId = seed.activities.find(
        (activity) => activity.connectionId === "mn",
      )!.id;
      const planned = execute(
        seed,
        {
          type: "createMilestone",
          actorId: "mosaab",
          activityId,
          parentId: null,
          name: "Legacy garden reward",
          quantity: 1,
          policy: "open",
          startAt: null,
          endAt: null,
          itemId: "sunflower",
        },
        now,
      );
      seed = planned.db;
      for (const actorId of ["mosaab", "nathaniel"])
        seed = execute(
          seed,
          {
            type: "recordLog",
            actorId,
            input: {
              milestoneId: planned.entityId,
              authorUserId: actorId,
              isSuccess: true,
              origin: "manual",
              title: "Done",
              durationMinutes: 0,
            },
          },
          now,
        ).db;
      // The original seventeen items: the whole catalog when these migrations shipped.
      const legacyCatalog = new Set(
        rewardItems.slice(0, 17).map((item) => item.id),
      );
      // Later migrations seed these catalog rows into existing databases.
      const seededByMigration = new Set([
        "cozy-cottage",
        "woodland-cottage",
        "plum-cottage",
        "moss-cottage",
        "clubhouse-cottage",
      ]);
      for (const [key, table, currentColumns] of tables) {
        const columns: string[] = currentColumns.filter(
          (column) =>
            !column.startsWith("upgrade") &&
            column !== "buildReadyAt" &&
            column !== "avatarAppearance",
        );
        if (key === "connections" || key === "activities")
          columns.push("personalOwnerId");
        for (const row of seed[key]) {
          // Legacy databases only held the original catalog; later items arrive by sync.
          if (
            key === "rewardItems" &&
            (seededByMigration.has(row.id) || !legacyCatalog.has(row.id))
          )
            continue;
          const record = { ...row } as unknown as Record<string, unknown>;
          if (key === "connections")
            record.personalOwnerId = record
              .id!.toString()
              .startsWith("personal_")
              ? record.id!.toString().slice(9)
              : null;
          if (key === "activities") {
            const solo = record
              .connectionId!.toString()
              .startsWith("personal_");
            record.personalOwnerId = solo ? record.creatorUserId : null;
            if (solo) record.connectionId = null;
          }
          if (
            key === "logShares" &&
            record.connectionId!.toString().startsWith("personal_")
          )
            continue;
          const values = columns.map((column) => {
            const value = record[column];
            return value !== null && typeof value === "object"
              ? JSON.stringify(value)
              : value;
          });
          await client.query(
            `INSERT INTO ${table} (${columns.map(sqlName).join(", ")}) VALUES (${columns.map((_, index) => `$${index + 1}`).join(", ")})`,
            values,
          );
        }
      }
      await client.query(
        "INSERT INTO homebase_invite(homebase_id, code) VALUES ('mn', 'existing-invitation-code')",
      );
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/002_uniform_homebases.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/005_homebase_starter_oak.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      await client.query(
        "INSERT INTO homebase_starter_oak VALUES ('mn', 216, 224)",
      );
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/008_reward_agreements_and_placements.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const placed = seed.rewards.find((reward) => reward.obtainedAt)!;
      await client.query(
        "INSERT INTO reward_placement (reward_id, x, y) VALUES ($1, 104, 104)",
        [placed.id],
      );
      await client.query("SET CONSTRAINTS ALL IMMEDIATE");
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/009_reward_upgrades.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/010_island_art_cottages.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const cottages = await client.query(
        "SELECT id, name, category FROM reward_item WHERE category = 'Buildings' ORDER BY id",
      );
      assert.deepEqual(cottages.rows, [
        { id: "clubhouse-cottage", name: "Clubhouse", category: "Buildings" },
        { id: "cozy-cottage", name: "Cozy cottage", category: "Buildings" },
        { id: "moss-cottage", name: "Moss cottage", category: "Buildings" },
        { id: "plum-cottage", name: "Plum cottage", category: "Buildings" },
        {
          id: "woodland-cottage",
          name: "Woodland cottage",
          category: "Buildings",
        },
      ]);
      const placement = await client.query(
        "SELECT placement.x, placement.y, reward.upgrade_count, reward.build_ready_at FROM reward_placement placement JOIN reward ON reward.id = placement.reward_id",
      );
      assert.deepEqual(placement.rows, [
        { x: 104, y: 104, upgrade_count: 0, build_ready_at: null },
      ]);
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/011_homebase_avatars_and_guests.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/012_island_expansions.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const oak = await client.query(
        "SELECT x, y FROM homebase_starter_oak WHERE homebase_id = 'mn'",
      );
      assert.deepEqual(oak.rows, [{ x: 216, y: 224 }]);
      const legacyPlacement = await client.query(
        "SELECT x, y FROM reward_placement WHERE reward_id = $1",
        [placed.id],
      );
      assert.deepEqual(legacyPlacement.rows, [{ x: 104, y: 104 }]);

      for (const [table, key, id] of [
        ["homebase_starter_oak", "homebase_id", "mn"],
        ["reward_placement", "reward_id", placed.id],
      ] as const) {
        const setPosition = (x: number, y: number) =>
          client.query(`UPDATE ${table} SET x = $1, y = $2 WHERE ${key} = $3`, [
            x,
            y,
            id,
          ]);
        for (const [x, y] of [
          [-160, -112],
          [408, 296],
        ] as const) {
          assert.equal((await setPosition(x, y)).rowCount, 1);
        }
        for (const [x, y] of [
          [-168, 0],
          [0, -120],
          [416, 0],
          [0, 304],
          [-7, 8],
          [8, -7],
        ] as const) {
          await client.query("SAVEPOINT invalid_coordinate");
          await assert.rejects(setPosition(x, y), { code: "23514" });
          await client.query("ROLLBACK TO SAVEPOINT invalid_coordinate");
          await client.query("RELEASE SAVEPOINT invalid_coordinate");
        }
      }
      await client.query(
        "INSERT INTO homebase (id, name) VALUES ('expansion-test', 'Expansion test')",
      );
      const insertExpansion = (base: string, zone: string) =>
        client.query(
          "INSERT INTO homebase_expansion (homebase_id, zone_id, unlocked_by_user_id) VALUES ($1, $2, 'mosaab')",
          [base, zone],
        );
      for (const zone of ["driftwood-cove", "mossback-rise", "gull-point"])
        await insertExpansion("expansion-test", zone);
      for (const [base, zone, code] of [
        ["expansion-test", "driftwood-cove", "23505"],
        ["expansion-test", "missing-zone", "23514"],
        ["missing-base", "driftwood-cove", "23503"],
      ] as const) {
        await client.query("SAVEPOINT invalid_expansion");
        await assert.rejects(insertExpansion(base, zone), { code });
        await client.query("ROLLBACK TO SAVEPOINT invalid_expansion");
        await client.query("RELEASE SAVEPOINT invalid_expansion");
      }
      await client.query("DELETE FROM homebase WHERE id = 'expansion-test'");
      assert.equal(
        (await client.query("SELECT zone_id FROM homebase_expansion")).rowCount,
        0,
      );

      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/013_milestone_notes.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const noteColumns = await client.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'milestone_note' ORDER BY ordinal_position",
        [schema],
      );
      assert.deepEqual(
        noteColumns.rows.map((row) => row.column_name),
        ["milestone_id", "author_user_id", "body", "created_at", "updated_at"],
      );
      // Roll the constraint checks back so the preservation checks below see
      // the seed unchanged.
      await client.query("SAVEPOINT note_checks");
      // A leaf milestone without logs, so deleting it only cascades to notes.
      const {
        rows: [noted],
      } = await client.query(
        `SELECT m.id FROM milestone m
         WHERE m.kind = 'achievement'
           AND NOT EXISTS (SELECT 1 FROM activity_log l WHERE l.milestone_id = m.id)
           AND NOT EXISTS (SELECT 1 FROM milestone c WHERE c.parent_id = m.id)
         ORDER BY m.id LIMIT 1`,
      );
      assert.ok(noted);
      await client.query(
        "INSERT INTO milestone_note (milestone_id, author_user_id, body) VALUES ($1, 'mosaab', 'First'), ($1, 'nathaniel', 'Second')",
        [noted.id],
      );
      for (const [author, body, code] of [
        ["mosaab", "Another", "23505"],
        ["mosaab_missing", "Unknown author", "23503"],
        ["rishik", "   ", "23514"],
        ["rishik", "x".repeat(1001), "23514"],
      ]) {
        await client.query("SAVEPOINT invalid_note");
        await assert.rejects(
          client.query(
            "INSERT INTO milestone_note (milestone_id, author_user_id, body) VALUES ($1, $2, $3)",
            [noted.id, author, body],
          ),
          { code },
        );
        await client.query("ROLLBACK TO SAVEPOINT invalid_note");
        await client.query("RELEASE SAVEPOINT invalid_note");
      }
      await client.query("DELETE FROM milestone WHERE id = $1", [noted.id]);
      assert.equal(
        (
          await client.query(
            "SELECT 1 FROM milestone_note WHERE milestone_id = $1",
            [noted.id],
          )
        ).rowCount,
        0,
      );
      await client.query("ROLLBACK TO SAVEPOINT note_checks");
      await client.query("RELEASE SAVEPOINT note_checks");

      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/014_homebase_live.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      await client.query(
        await readFile(
          new URL(
            "../src/db/migrations/015_homebase_events.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const revision = async (homebase: string) =>
        (
          await client.query<{ garden_revision: string }>(
            "SELECT garden_revision FROM homebase WHERE id = $1",
            [homebase],
          )
        ).rows[0]?.garden_revision;
      assert.equal(await revision("mn"), "0");
      assert.equal(await revision(placed.homebaseId), "0");
      await client.query("SAVEPOINT live_revision_checks");
      await client.query(
        "INSERT INTO homebase (id, name) VALUES ('live-rev-test', 'Live rev test')",
      );
      for (const zone of ["driftwood-cove", "mossback-rise", "gull-point"])
        await insertExpansion("live-rev-test", zone);
      assert.equal(await revision("live-rev-test"), "3");
      await client.query("ROLLBACK TO SAVEPOINT live_revision_checks");
      await client.query("RELEASE SAVEPOINT live_revision_checks");

      for (const file of [
        "016_first_island_tour.sql",
        "017_personal_intro.sql",
        "018_intro_board_milestone.sql",
      ]) {
        await client.query(
          await readFile(
            new URL(`../src/db/migrations/${file}`, import.meta.url),
            "utf8",
          ),
        );
      }

      // As in scripts/migrate.ts, catalog items added since ship with the code.
      await syncRewardCatalog(client);
      const snapshot = await loadDatabase(client);
      assert.ok(
        snapshot.memberships.every(
          (member) => !Object.hasOwn(member, "avatarAppearance"),
        ),
      );
      const upgraded = parseDatabase(snapshot);
      for (const key of Object.keys(seed) as (keyof typeof seed)[]) {
        if (key !== "logShares")
          assert.deepEqual(upgraded[key], seed[key], `Preserve ${key}`);
      }
      assert.deepEqual(
        new Set(
          upgraded.logShares.map(
            (share) => `${share.logId}:${share.connectionId}`,
          ),
        ),
        new Set(
          seed.logShares.map((share) => `${share.logId}:${share.connectionId}`),
        ),
      );
      const { rows } = await client.query(
        "SELECT homebase_id, code FROM homebase_invite",
      );
      assert.equal(rows.length, seed.connections.length);
      assert.equal(
        rows.find((row) => row.homebase_id === "mn").code,
        "existing-invitation-code",
      );
      assert.ok(rows.every((row) => row.code.length >= 20));
      const columns = await client.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND column_name = 'personal_owner_id'",
        [schema],
      );
      assert.equal(columns.rowCount, 0);
    } finally {
      await client.query("ROLLBACK");
      client.release();
      await pool.end();
    }
  },
);

it(
  "upserts the built-in catalog idempotently, appending new items and keeping row order",
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const pool = createPool(process.env.TEST_DATABASE_URL!);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL search_path TO pg_temp");
      const initial = await readFile(
        new URL("../src/db/migrations/001_initial.sql", import.meta.url),
        "utf8",
      );
      const table = initial.slice(
        initial.indexOf("CREATE TABLE reward_item"),
        initial.indexOf(");", initial.indexOf("CREATE TABLE reward_item")) + 2,
      );
      await client.query(table.replace("CREATE TABLE", "CREATE TEMP TABLE"));
      await client.query(
        "ALTER TABLE reward_item ADD COLUMN row_order bigint GENERATED ALWAYS AS IDENTITY",
      );
      const [first, second] = rewardItems;
      // A stale built-in (old art, old name) and a custom item are already stored.
      await client.query(
        "INSERT INTO reward_item (id, name, category, artifact) VALUES ($1, 'Old name', $2, $3), ('custom-keepsake', 'Custom', 'Keepsakes', $4)",
        [
          second!.id,
          second!.category,
          JSON.stringify(first!.artifact),
          JSON.stringify(first!.artifact),
        ],
      );
      const order = async () =>
        (
          await client.query<{ id: string; row_order: string }>(
            "SELECT id, row_order FROM reward_item ORDER BY row_order",
          )
        ).rows;
      const before = await order();

      assert.deepEqual(await syncRewardCatalog(client), {
        changed: rewardItems.length,
      });
      const after = await order();
      // Existing rows keep their position; new items follow in catalog order.
      assert.deepEqual(after.slice(0, 2), before);
      assert.deepEqual(
        after.slice(2).map((row) => row.id),
        rewardItems
          .filter((item) => item.id !== second!.id)
          .map((item) => item.id),
      );
      const { rows } = await client.query(
        "SELECT id, name, category, artifact FROM reward_item WHERE id = ANY($1::text[])",
        [[second!.id, "custom-keepsake"]],
      );
      assert.deepEqual(
        rows.find((row) => row.id === second!.id),
        second,
      );
      assert.equal(
        rows.find((row) => row.id === "custom-keepsake").name,
        "Custom",
      );
      // A second run finds nothing to change.
      assert.deepEqual(await syncRewardCatalog(client), { changed: 0 });
      assert.deepEqual(await order(), after);
    } finally {
      await client.query("ROLLBACK");
      client.release();
      await pool.end();
    }
  },
);
