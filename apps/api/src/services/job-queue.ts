import {
  and,
  type Database,
  desc,
  eq,
  jobRuns,
  sql,
} from "@matrixbase/database";
import type { JobRun, JobRunQuery, JobRunStatus } from "@matrixbase/schemas";
import PgBoss from "pg-boss";

export interface RuntimeJob {
  id: string;
  name: string;
  data: Record<string, unknown>;
  retryCount: number;
  attempt: number;
}

export interface JobQueueOptions {
  retryLimit?: number;
  retryDelay?: number;
  retryBackoff?: boolean;
  expireInSeconds?: number;
  deadLetter?: string;
  policy?: "standard" | "short" | "singleton" | "stately";
}

export interface JobDefinition {
  name: string;
  options?: JobQueueOptions;
  handler: (job: RuntimeJob) => Promise<unknown> | unknown;
}

export interface ScheduledJobDefinition {
  queue: string;
  cron: string;
  data?: Record<string, unknown>;
}

export interface JobRuntimeOptions {
  connectionString: string;
  db: Database;
  jobs: readonly JobDefinition[];
  schedules?: readonly ScheduledJobDefinition[];
  schema?: string;
  pollingIntervalSeconds?: number;
  onError?: (message: string, error?: unknown) => void;
}

export interface EnqueueOptions {
  retryLimit?: number;
  retryDelay?: number;
  retryBackoff?: boolean;
  expireInSeconds?: number;
  singletonKey?: string;
  singletonSeconds?: number;
  startAfter?: Date | string | number;
}

export interface JobRuntime {
  boss: PgBoss;
  enqueue(
    name: string,
    data?: Record<string, unknown>,
    options?: EnqueueOptions,
  ): Promise<string | null>;
  getSchedules(): Promise<{ name: string; cron: string }[]>;
  stop(): Promise<void>;
}

type JobRunRow = typeof jobRuns.$inferSelect;

function toDomainJobRun(row: JobRunRow): JobRun {
  return {
    id: row.id,
    queue: row.queue,
    jobId: row.jobId,
    status: row.status as JobRunStatus,
    attempt: row.attempt,
    payload: row.payload as JobRun["payload"],
    ...(row.result !== null ? { result: row.result as JobRun["result"] } : {}),
    ...(row.error !== null ? { error: row.error } : {}),
    startedAt: row.startedAt.toISOString(),
    ...(row.finishedAt !== null
      ? { finishedAt: row.finishedAt.toISOString() }
      : {}),
  };
}

function normalizePayload(data: unknown): Record<string, unknown> {
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    return data as Record<string, unknown>;
  }
  return {};
}

function normalizeResult(result: unknown): JobRun["result"] {
  if (result === undefined) return null as JobRun["result"];
  try {
    return JSON.parse(JSON.stringify(result)) as JobRun["result"];
  } catch {
    return { serialized: String(result) } as JobRun["result"];
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.trim() || error.name;
  }
  const text = String(error).trim();
  return text || "Job failed";
}

export async function startJobRuntime(
  options: JobRuntimeOptions,
): Promise<JobRuntime> {
  const reportError =
    options.onError ??
    ((message: string, error?: unknown) => console.error(message, error));
  const boss = new PgBoss({
    connectionString: options.connectionString,
    ...(options.schema ? { schema: options.schema } : {}),
  });
  boss.on("error", (error) => reportError("pg-boss error", error));

  await boss.start();
  try {
    for (const definition of options.jobs) {
      const deadLetter =
        definition.options?.deadLetter ?? `${definition.name}.dead-letter`;
      const deadLetterOptions: JobQueueOptions = {
        policy: "standard",
        retryLimit: 0,
        expireInSeconds: definition.options?.expireInSeconds ?? 300,
      };
      await boss.createQueue(deadLetter, {
        ...deadLetterOptions,
        name: deadLetter,
      });
      await boss.updateQueue(deadLetter, {
        ...deadLetterOptions,
        name: deadLetter,
      });

      const queueOptions: JobQueueOptions = {
        policy: definition.options?.policy ?? "standard",
        retryLimit: definition.options?.retryLimit ?? 3,
        retryDelay: definition.options?.retryDelay ?? 5,
        retryBackoff: definition.options?.retryBackoff ?? true,
        expireInSeconds: definition.options?.expireInSeconds ?? 300,
        deadLetter,
      };
      await boss.createQueue(definition.name, {
        ...queueOptions,
        name: definition.name,
      });
      await boss.updateQueue(definition.name, {
        ...queueOptions,
        name: definition.name,
      });

      await boss.work(
        definition.name,
        {
          includeMetadata: true,
          pollingIntervalSeconds: options.pollingIntervalSeconds ?? 1,
        },
        async (jobs) => {
          for (const job of jobs) {
            const attempt = (job.retryCount ?? 0) + 1;
            const payload = normalizePayload(job.data);
            const [run] = await options.db
              .insert(jobRuns)
              .values({
                id: crypto.randomUUID(),
                queue: job.name,
                jobId: job.id,
                status: "running",
                attempt,
                payload: sql`${JSON.stringify(payload)}::text::jsonb`,
                startedAt: new Date(),
              })
              .returning();
            if (!run) {
              throw new Error(`Failed to record job run for ${job.name}`);
            }
            try {
              const result = await definition.handler({
                id: job.id,
                name: job.name,
                data: payload,
                retryCount: job.retryCount ?? 0,
                attempt,
              });
              await options.db
                .update(jobRuns)
                .set({
                  status: "succeeded",
                  result: sql`${JSON.stringify(normalizeResult(result))}::text::jsonb`,
                  error: null,
                  finishedAt: new Date(),
                })
                .where(eq(jobRuns.id, run.id));
            } catch (error) {
              const message = errorMessage(error);
              await options.db
                .update(jobRuns)
                .set({
                  status: "failed",
                  error: message,
                  finishedAt: new Date(),
                })
                .where(eq(jobRuns.id, run.id));
              throw error;
            }
          }
        },
      );
    }

    for (const schedule of options.schedules ?? []) {
      await boss.schedule(schedule.queue, schedule.cron, schedule.data ?? {});
    }

    return {
      boss,
      async enqueue(name, data = {}, sendOptions) {
        return boss.send(name, data, sendOptions ?? {});
      },
      async getSchedules() {
        const schedules = await boss.getSchedules();
        return schedules.map((schedule) => ({
          name: schedule.name,
          cron: schedule.cron,
        }));
      },
      async stop() {
        await boss.stop({ graceful: true });
      },
    };
  } catch (error) {
    await boss.stop({ graceful: false }).catch(() => undefined);
    throw error;
  }
}

export interface JobRunReader {
  list(query: JobRunQuery): Promise<JobRun[]>;
}

export function createJobRunReader(db: Database): JobRunReader {
  return {
    async list(query) {
      const conditions = [];
      if (query.queue) conditions.push(eq(jobRuns.queue, query.queue));
      if (query.status) conditions.push(eq(jobRuns.status, query.status));
      const rows = await db
        .select()
        .from(jobRuns)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(jobRuns.startedAt), desc(jobRuns.id))
        .limit(query.limit);
      return rows.map(toDomainJobRun);
    },
  };
}
