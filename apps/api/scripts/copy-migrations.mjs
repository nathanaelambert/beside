import { cp } from "node:fs/promises";

// tsc emits only JavaScript. DatabaseService reads the migration files at
// runtime to find the latest one, so ship them beside the compiled output.
await cp(
  new URL("../src/db/migrations/", import.meta.url),
  new URL("../dist/apps/api/src/db/migrations/", import.meta.url),
  { recursive: true },
);
console.log("Copied database migrations into dist.");
