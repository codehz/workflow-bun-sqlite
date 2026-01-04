import type { Storage, World } from "@workflow/world";
import { Database } from "bun:sqlite";
import type { SqliteWorldConfig } from "./config.js";
import { createClient, type Drizzle } from "./drizzle/index.js";
import { createQueue } from "./queue.js";
import { SqliteBoss } from "./sqlite-boss.js";
import {
  createEventsStorage,
  createHooksStorage,
  createRunsStorage,
  createStepsStorage,
} from "./storage.js";
import { createStreamer } from "./streamer.js";

function createStorage(drizzle: Drizzle): Storage {
  return {
    runs: createRunsStorage(drizzle),
    events: createEventsStorage(drizzle),
    hooks: createHooksStorage(drizzle),
    steps: createStepsStorage(drizzle),
  };
}

const dbConnections = new Map<string, Database>();

function getOrCreateDatabase(connectionString: string): Database {
  let db = dbConnections.get(connectionString);
  if (!db) {
    db = new Database(connectionString);
    dbConnections.set(connectionString, db);
  }
  return db;
}

export function createWorld(
  config: SqliteWorldConfig = {
    connectionString: process.env.WORKFLOW_SQLITE_URL || "file:world.sqlite",
    jobPrefix: process.env.WORKFLOW_SQLITE_JOB_PREFIX,
    queueConcurrency:
      parseInt(process.env.WORKFLOW_SQLITE_WORKER_CONCURRENCY || "10", 10) ||
      10,
  },
): World & { start(): Promise<void> } {
  const sqlite = getOrCreateDatabase(config.connectionString);
  const drizzle = createClient(sqlite);
  const boss = new SqliteBoss(drizzle);
  const queue = createQueue(boss, config);
  const storage = createStorage(drizzle);
  const streamer = createStreamer(drizzle);

  return {
    ...storage,
    ...streamer,
    ...queue,
    async start() {
      await queue.start();
    },
  };
}

// Re-export schema for users who want to extend or inspect the database schema
export type { SqliteWorldConfig } from "./config.js";
export * from "./drizzle/schema.js";
