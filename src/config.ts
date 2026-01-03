export interface SqliteWorldConfig {
  connectionString: string;
  jobPrefix?: string;
  queueConcurrency?: number;
}
