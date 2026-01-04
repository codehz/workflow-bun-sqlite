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

const cachedWorlds = new WeakMap<SqliteWorldConfig, World>();

const defaultConfig = {
  connectionString: process.env.WORKFLOW_SQLITE_URL || "file:world.sqlite",
  jobPrefix: process.env.WORKFLOW_SQLITE_JOB_PREFIX,
  queueConcurrency:
    parseInt(process.env.WORKFLOW_SQLITE_WORKER_CONCURRENCY || "10", 10) || 10,
};

export function createWorld(config: SqliteWorldConfig = defaultConfig): World {
  if (cachedWorlds.has(config)) {
    return cachedWorlds.get(config)!;
  }

  const world = createNewWorld(config);
  cachedWorlds.set(config, world);
  return world;
}

function createNewWorld(config: SqliteWorldConfig): World {
  const sqlite = new Database(config.connectionString);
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
