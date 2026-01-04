import {
  type Event,
  type Hook,
  type Step,
  StepStatusSchema,
  type WorkflowRun,
  WorkflowRunStatusSchema,
} from "@workflow/world";
import { Cbor } from "./cbor";
import {
  blob,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { textEnum } from "./enum";
import { sql } from "drizzle-orm";
import { boolean } from "./boolean";

export type SerializedContent = any[];

const workflowRunStatus = textEnum("status", WorkflowRunStatusSchema.options);

const stepStatus = textEnum("step_status", StepStatusSchema.options);

const sqliteNowMs = sql`(cast((julianday('now') - 2440587.5)*86400000 as integer))`;

export const runs = sqliteTable(
  "workflow_runs",
  {
    runId: text("run_id").primaryKey(),
    output: Cbor<SerializedContent | null>()("output"),
    deploymentId: text("deployment_id"),
    status: workflowRunStatus("status"),
    workflowName: text("workflow_name"),
    executionContext: Cbor<Record<string, any>>()("execution_context"),
    input: Cbor<SerializedContent>()("input_cbor"),
    error: text("error"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .$onUpdateFn(() => new Date())
      .notNull(),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    expiredAt: integer("expired_at", { mode: "timestamp_ms" }),
  },
  (tb) => [
    index("idx_workflow_runs_workflow_name").on(tb.workflowName),
    index("idx_workflow_runs_status").on(tb.status),
  ],
);

export const events = sqliteTable(
  "events",
  {
    eventId: text("id").primaryKey(),
    eventType: text("type").$type<Event["eventType"]>().notNull(),
    correlationId: text("correlation_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .notNull(),
    runId: text("run_id").notNull(),
    eventData: Cbor<unknown>()("payload_cbor"),
  },
  (tb) => [
    index("idx_events_run_id").on(tb.runId),
    index("idx_events_correlation_id").on(tb.correlationId),
  ],
);

export const steps = sqliteTable(
  "steps",
  {
    runId: text("run_id").notNull(),
    stepId: text("step_id").primaryKey(),
    stepName: text("step_name").notNull(),
    status: stepStatus("status").notNull(),
    input: Cbor<SerializedContent>()("input_cbor"),
    output: Cbor<SerializedContent>()("output_cbor"),
    error: text("error"),
    attempt: integer("attempt").notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .$onUpdateFn(() => new Date())
      .notNull(),
    retryAfter: integer("retry_after", { mode: "timestamp_ms" }),
  },
  (tb) => [
    index("idx_steps_run_id").on(tb.runId),
    index("idx_steps_status").on(tb.status),
  ],
);

export const hooks = sqliteTable(
  "hooks",
  {
    runId: text("run_id").notNull(),
    hookId: text("hook_id").primaryKey(),
    token: text("token").notNull(),
    ownerId: text("owner_id").notNull(),
    projectId: text("project_id").notNull(),
    environment: text("environment").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .notNull(),
    metadata: Cbor<SerializedContent>()("metadata_cbor"),
  },
  (tb) => [
    index("idx_hooks_run_id").on(tb.runId),
    index("idx_hooks_token").on(tb.token),
  ],
);

export const streams = sqliteTable(
  "streams",
  {
    chunkId: text("id").$type<`chnk_${string}`>().notNull(),
    streamId: text("stream_id").notNull(),
    runId: text("run_id"),
    chunkData: blob("data", { mode: "buffer" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .notNull(),
    eof: boolean("eof").notNull(),
  },
  (tb) => [
    primaryKey({ columns: [tb.streamId, tb.chunkId] }),
    index("idx_streams_run_id").on(tb.runId),
  ],
);

const queueJobStatus = textEnum("status", [
  "pending",
  "processing",
  "completed",
  "failed",
] as const);

export const queueJobs = sqliteTable(
  "queue_jobs",
  {
    jobId: text("job_id").primaryKey(),
    name: text("name").notNull(),
    data: Cbor<any>()("data"),
    status: queueJobStatus("status").notNull(),
    attempt: integer("attempt").notNull().default(1),
    retryLimit: integer("retry_limit").notNull().default(3),
    singletonKey: text("singleton_key").unique(),
    nextRunAt: integer("next_run_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sqliteNowMs)
      .$onUpdateFn(() => new Date())
      .notNull(),
  },
  (tb) => [
    index("idx_queue_jobs_name_status").on(tb.name, tb.status),
    index("idx_queue_jobs_singleton_key").on(tb.singletonKey),
    index("idx_queue_jobs_next_run_at").on(tb.nextRunAt),
  ],
);
