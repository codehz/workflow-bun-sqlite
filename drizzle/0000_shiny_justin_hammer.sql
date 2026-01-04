CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`correlation_id` text,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`run_id` text NOT NULL,
	`payload_cbor` blob
);
--> statement-breakpoint
CREATE INDEX `idx_events_run_id` ON `events` (`run_id`);--> statement-breakpoint
CREATE INDEX `idx_events_correlation_id` ON `events` (`correlation_id`);--> statement-breakpoint
CREATE TABLE `hooks` (
	`run_id` text NOT NULL,
	`hook_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`owner_id` text NOT NULL,
	`project_id` text NOT NULL,
	`environment` text NOT NULL,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`metadata_cbor` blob
);
--> statement-breakpoint
CREATE INDEX `idx_hooks_run_id` ON `hooks` (`run_id`);--> statement-breakpoint
CREATE INDEX `idx_hooks_token` ON `hooks` (`token`);--> statement-breakpoint
CREATE TABLE `queue_jobs` (
	`job_id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`data` blob,
	`status` text NOT NULL,
	`attempt` integer DEFAULT 1 NOT NULL,
	`retry_limit` integer DEFAULT 3 NOT NULL,
	`singleton_key` text,
	`next_run_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `queue_jobs_singleton_key_unique` ON `queue_jobs` (`singleton_key`);--> statement-breakpoint
CREATE INDEX `idx_queue_jobs_name_status` ON `queue_jobs` (`name`,`status`);--> statement-breakpoint
CREATE INDEX `idx_queue_jobs_singleton_key` ON `queue_jobs` (`singleton_key`);--> statement-breakpoint
CREATE INDEX `idx_queue_jobs_next_run_at` ON `queue_jobs` (`next_run_at`);--> statement-breakpoint
CREATE TABLE `workflow_runs` (
	`run_id` text PRIMARY KEY NOT NULL,
	`output` blob,
	`deployment_id` text,
	`status` text,
	`workflow_name` text,
	`execution_context` blob,
	`input_cbor` blob,
	`error` text,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`completed_at` integer,
	`started_at` integer,
	`expired_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_workflow_runs_workflow_name` ON `workflow_runs` (`workflow_name`);--> statement-breakpoint
CREATE INDEX `idx_workflow_runs_status` ON `workflow_runs` (`status`);--> statement-breakpoint
CREATE TABLE `steps` (
	`run_id` text NOT NULL,
	`step_id` text PRIMARY KEY NOT NULL,
	`step_name` text NOT NULL,
	`status` text NOT NULL,
	`input_cbor` blob,
	`output_cbor` blob,
	`error` text,
	`attempt` integer NOT NULL,
	`started_at` integer,
	`completed_at` integer,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`retry_after` integer
);
--> statement-breakpoint
CREATE INDEX `idx_steps_run_id` ON `steps` (`run_id`);--> statement-breakpoint
CREATE INDEX `idx_steps_status` ON `steps` (`status`);--> statement-breakpoint
CREATE TABLE `streams` (
	`id` text NOT NULL,
	`stream_id` text NOT NULL,
	`run_id` text,
	`data` blob NOT NULL,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`eof` integer NOT NULL,
	PRIMARY KEY(`stream_id`, `id`)
);
--> statement-breakpoint
CREATE INDEX `idx_streams_run_id` ON `streams` (`run_id`);