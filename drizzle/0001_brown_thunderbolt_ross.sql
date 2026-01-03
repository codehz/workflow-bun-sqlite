CREATE TABLE `queue_jobs` (
	`job_id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`data` blob,
	`status` text NOT NULL,
	`attempt` integer DEFAULT 1 NOT NULL,
	`retry_limit` integer DEFAULT 3 NOT NULL,
	`singleton_key` text,
	`next_run_at` integer DEFAULT cast((julianday('now') - 2440587.5)*86400000 as integer) NOT NULL,
	`created_at` integer DEFAULT cast((julianday('now') - 2440587.5)*86400000 as integer) NOT NULL,
	`updated_at` integer DEFAULT cast((julianday('now') - 2440587.5)*86400000 as integer) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `queue_jobs_singleton_key_unique` ON `queue_jobs` (`singleton_key`);--> statement-breakpoint
CREATE INDEX `idx_queue_jobs_name_status` ON `queue_jobs` (`name`,`status`);--> statement-breakpoint
CREATE INDEX `idx_queue_jobs_singleton_key` ON `queue_jobs` (`singleton_key`);--> statement-breakpoint
CREATE INDEX `idx_queue_jobs_next_run_at` ON `queue_jobs` (`next_run_at`);