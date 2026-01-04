import { drizzle } from "drizzle-orm/bun-sqlite";
import * as Schema from "./schema.js";
import type { Database } from "bun:sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { join } from "path";

export { Schema };

export type Drizzle = ReturnType<typeof createClient>;

export function createClient(database: Database) {
  const client = drizzle(database, { schema: Schema });
  migrate(client, {
    migrationsFolder: join(__dirname, "../drizzle"),
    migrationsTable: "__workflows_migrations",
  });
  return client;
}
