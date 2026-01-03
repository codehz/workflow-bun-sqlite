import { and, eq, lt, lte, ne } from "drizzle-orm";
import { EventEmitter } from "node:events";
import { monotonicFactory } from "ulid";
import type { Drizzle } from "./drizzle/index.js";
import { queueJobs } from "./drizzle/schema.js";

/**
 * Type definitions for SqliteBoss
 */
export type Job = {
  id: string;
  name: string;
  data: any;
  attempt: number;
  retryLimit: number;
  singletonKey: string | null;
};

export type SendOptions = {
  name: string;
  options: {
    singletonKey?: string;
    retryLimit?: number;
  };
  data: any;
};

export type WorkHandler = (jobs: Job[]) => Promise<void>;

/**
 * SqliteBoss - SQLite-based job queue manager for Bun applications
 * Manages asynchronous task queuing with support for retries, idempotency, and event-driven processing
 */
export class SqliteBoss extends EventEmitter {
  private db: Drizzle;
  private generateJobId = monotonicFactory();
  private workHandlers = new Map<string, WorkHandler>();
  private isInitialized = false;
  private pendingTasks: Set<Promise<void>> = new Set();

  constructor(db: Drizzle) {
    super();
    this.db = db;
  }

  /**
   * Initialize SqliteBoss: create tables if needed and scan for pending jobs
   */
  async start(): Promise<SqliteBoss> {
    if (this.isInitialized) {
      return this;
    }

    try {
      // Tables are created by Drizzle migrations, so we just verify they exist
      // and scan for any pending jobs that need processing
      await this.scanPendingJobs();
      this.isInitialized = true;
      this.emit("started");
      return this;
    } catch (error) {
      this.emit("error", { phase: "start", error });
      throw error;
    }
  }

  /**
   * Create/register a queue by name (validates queue name)
   */
  async createQueue(name: string): Promise<void> {
    // Validate queue name format
    if (!name || typeof name !== "string") {
      throw new Error(`Invalid queue name: ${name}`);
    }
    // Queue registration is implicit in our design, just validate the name
  }

  /**
   * Send a job to the queue
   */
  async send(options: SendOptions): Promise<void> {
    if (!this.isInitialized) {
      await this.start();
    }

    const { name, options: opts, data } = options;
    const jobId = `job_${this.generateJobId()}`;
    const singletonKey = opts?.singletonKey;
    const retryLimit = opts?.retryLimit ?? 3;

    try {
      // Check if singleton key already exists
      if (singletonKey) {
        const existing = await this.db
          .select()
          .from(queueJobs)
          .where(
            and(
              eq(queueJobs.singletonKey, singletonKey),
              ne(queueJobs.status, "completed"),
            ),
          )
          .limit(1);

        if (existing.length > 0) {
          // Job already queued, skip insertion
          return;
        }
      }

      // Insert new job
      await this.db.insert(queueJobs).values({
        jobId,
        name,
        data,
        status: "pending",
        attempt: 1,
        retryLimit,
        singletonKey: singletonKey ?? null,
        nextRunAt: new Date(),
      });

      // Emit event to trigger processing
      this.emit("job:queued", { jobId, name });

      // Trigger processing if handler is registered
      const handler = this.workHandlers.get(name);
      if (handler) {
        this.processQueue(name, handler).catch((error) => {
          this.emit("error", { phase: "processQueue", jobId, error });
        });
      }
    } catch (error) {
      this.emit("error", { phase: "send", jobId, error });
      throw error;
    }
  }

  /**
   * Register a work handler for a queue
   */
  async work(name: string, handler: WorkHandler): Promise<void> {
    if (!this.isInitialized) {
      await this.start();
    }

    this.workHandlers.set(name, handler);

    // Start listening for jobs queued on this name
    this.on("job:queued", async (event: { jobId: string; name: string }) => {
      if (event.name === name) {
        await this.processQueue(name, handler);
      }
    });

    // Scan for any existing pending jobs for this queue
    await this.processQueue(name, handler);
  }

  /**
   * Process all pending jobs in a queue
   */
  private async processQueue(
    name: string,
    handler: WorkHandler,
  ): Promise<void> {
    while (true) {
      try {
        // Get pending jobs for this queue
        const jobs = await this.db
          .select()
          .from(queueJobs)
          .where(
            and(
              eq(queueJobs.name, name),
              eq(queueJobs.status, "pending"),
              lte(queueJobs.nextRunAt, new Date()),
            ),
          )
          .orderBy(queueJobs.nextRunAt);

        if (jobs.length === 0) {
          break;
        }

        // Process jobs one by one
        for (const job of jobs) {
          await this.processJob(job, handler);
        }
      } catch (error) {
        this.emit("error", { phase: "processQueue", name, error });
        break;
      }
    }
  }

  /**
   * Process a single job
   */
  private async processJob(
    job: typeof queueJobs.$inferSelect,
    handler: WorkHandler,
  ): Promise<void> {
    const jobId = job.jobId;
    try {
      // Update status to processing
      await this.db
        .update(queueJobs)
        .set({
          status: "processing",
          updatedAt: new Date(),
        })
        .where(eq(queueJobs.jobId, jobId));

      // Convert DB job to handler Job type
      const handlerJob: Job = {
        id: job.jobId,
        name: job.name,
        data: job.data,
        attempt: job.attempt,
        retryLimit: job.retryLimit,
        singletonKey: job.singletonKey,
      };

      // Call handler
      this.emit("job:processing", { jobId, name: job.name });
      await handler([handlerJob]);

      // Mark as completed
      await this.db
        .update(queueJobs)
        .set({
          status: "completed",
          updatedAt: new Date(),
        })
        .where(eq(queueJobs.jobId, jobId));

      this.emit("job:completed", { jobId, name: job.name });
    } catch (error) {
      // Handle retry logic
      const nextAttempt = job.attempt + 1;
      const isLastAttempt = nextAttempt > job.retryLimit;

      if (isLastAttempt) {
        // Mark as failed
        await this.db
          .update(queueJobs)
          .set({
            status: "failed",
            attempt: nextAttempt,
            updatedAt: new Date(),
          })
          .where(eq(queueJobs.jobId, jobId));

        this.emit("job:failed", {
          jobId,
          name: job.name,
          error,
          attempt: nextAttempt,
        });
      } else {
        // Schedule retry with exponential backoff (capped at 30s)
        const delayMs = Math.min(nextAttempt * 1000, 30000);
        const nextRunAt = new Date(Date.now() + delayMs);

        await this.db
          .update(queueJobs)
          .set({
            status: "pending",
            attempt: nextAttempt,
            nextRunAt,
            updatedAt: new Date(),
          })
          .where(eq(queueJobs.jobId, jobId));

        this.emit("job:retry", {
          jobId,
          name: job.name,
          attempt: nextAttempt,
          nextRetryAt: nextRunAt,
          error,
        });
      }
    }
  }

  /**
   * Scan for pending jobs on startup
   */
  private async scanPendingJobs(): Promise<void> {
    try {
      const pendingJobs = await this.db
        .select()
        .from(queueJobs)
        .where(
          and(
            eq(queueJobs.status, "pending"),
            lte(queueJobs.nextRunAt, new Date()),
          ),
        );

      if (pendingJobs.length > 0) {
        this.emit("scanned:pending", {
          count: pendingJobs.length,
          jobs: pendingJobs.map((j) => ({ jobId: j.jobId, name: j.name })),
        });
      }
    } catch (error) {
      this.emit("error", { phase: "scanPendingJobs", error });
    }
  }

  /**
   * Get a single job by ID
   */
  async getJob(jobId: string): Promise<Job | null> {
    const jobs = await this.db
      .select()
      .from(queueJobs)
      .where(eq(queueJobs.jobId, jobId))
      .limit(1);

    if (jobs.length === 0) {
      return null;
    }

    const job = jobs[0]!;
    return {
      id: job.jobId,
      name: job.name,
      data: job.data,
      attempt: job.attempt,
      retryLimit: job.retryLimit,
      singletonKey: job.singletonKey,
    };
  }

  /**
   * Update job status
   */
  async updateJobStatus(
    jobId: string,
    status: "pending" | "processing" | "completed" | "failed",
    attempt?: number,
    nextRunAt?: Date,
  ): Promise<void> {
    const updates: Record<string, any> = {
      status,
      updatedAt: new Date(),
    };

    if (attempt !== undefined) {
      updates.attempt = attempt;
    }

    if (nextRunAt !== undefined) {
      updates.nextRunAt = nextRunAt;
    }

    await this.db
      .update(queueJobs)
      .set(updates)
      .where(eq(queueJobs.jobId, jobId));
  }

  /**
   * Delete a job (cleanup completed jobs)
   */
  async deleteJob(jobId: string): Promise<void> {
    await this.db.delete(queueJobs).where(eq(queueJobs.jobId, jobId));
  }

  /**
   * Delete completed jobs older than a certain date
   */
  async deleteCompletedJobs(olderThan?: Date): Promise<number> {
    const cutoffDate = olderThan ?? new Date(Date.now() - 24 * 60 * 60 * 1000); // default 24h

    const result = await this.db
      .delete(queueJobs)
      .where(
        and(
          eq(queueJobs.status, "completed"),
          lt(queueJobs.updatedAt, cutoffDate),
        ),
      );

    // Note: Drizzle's delete returns different types, we'll just return 0
    // In production, you might want to use raw SQL to get affected row count
    return 0;
  }

  /**
   * Graceful shutdown
   */
  async shutdown(): Promise<void> {
    this.removeAllListeners();

    // Wait for pending tasks to complete
    const timeout = 30000; // 30 second timeout
    const startTime = Date.now();

    while (this.pendingTasks.size > 0) {
      if (Date.now() - startTime > timeout) {
        this.emit("warning", {
          phase: "shutdown",
          message: `Timeout waiting for ${this.pendingTasks.size} tasks to complete`,
        });
        break;
      }

      await Promise.race(this.pendingTasks);
    }

    this.isInitialized = false;
    this.emit("shutdown");
  }
}
