import {
  Injectable,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from "@nestjs/common";
import { readdir } from "node:fs/promises";
import type { Pool, PoolClient } from "pg";
import { createPool } from "./storage.ts";


const migrationsDirectory = new URL("./migrations/", import.meta.url);

async function findLatestMigration() {
  const latest = (await readdir(migrationsDirectory))
    .filter((name) => /^\d+_.*\.sql$/.test(name))
    .sort()
    .at(-1);
  if (!latest) throw new Error("No migration files found.");
  return latest;
}

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private pool?: Pool;
  private latestMigration?: Promise<string>;
  getPool() {
    const url = process.env.DATABASE_URL;
    if (!url)
      throw new ServiceUnavailableException(
        "Database is not configured. Set DATABASE_URL and run db:migrate.",
      );
    return (this.pool ??= createPool(url));
  }
  async transaction<T>(
    write: boolean,
    action: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.getPool().connect();
    try {
      await client.query(
        write ? "BEGIN" : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
      );
      // A deliberately simple first-pass write boundary. Serializes commands
      // across Vercel instances, including final cooperative reward completion.
      if (write) await client.query("SELECT pg_advisory_xact_lock(724390821)");
      const value = await action(client);
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  async ready() {
    // The files don't change while the process runs, so read them once. Don't
    // cache a failure, so a later check can retry.
    this.latestMigration ??= findLatestMigration().catch((error) => {
      this.latestMigration = undefined;
      throw error;
    });
    const latestMigration = await this.latestMigration;
    const result = await this.getPool().query(
      "SELECT EXISTS (SELECT 1 FROM beside_migration WHERE name = $1) AS ready",
      [latestMigration],
    );
    if (!result.rows[0]?.ready)
      throw new ServiceUnavailableException("Database migration is pending.");
    return { status: "ok", database: "connected" };
  }
  async onModuleDestroy() {
    await this.pool?.end();
  }
}
