import assert from "node:assert/strict";
import { it } from "node:test";
import { createPool } from "../src/db/storage.ts";

it("bounds pool acquisition without changing pool capacity or the SQL deadline", async (t) => {
  const previous = process.env.DATABASE_POOL_TIMEOUT_MS;
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_POOL_TIMEOUT_MS;
    else process.env.DATABASE_POOL_TIMEOUT_MS = previous;
  });

  for (const [value, expected] of [
    ["", 15_000],
    ["5000", 5000],
    ["0", 15_000],
    ["1.5", 15_000],
    ["invalid", 15_000],
    ["15001", 15_000],
  ] as const) {
    process.env.DATABASE_POOL_TIMEOUT_MS = value;
    const pool = createPool("postgresql://localhost/test");
    try {
      assert.equal(pool.options.max, 5);
      assert.equal(pool.options.statement_timeout, 15_000);
      assert.equal(pool.options.connectionTimeoutMillis, expected);
    } finally {
      await pool.end();
    }
  }
});
