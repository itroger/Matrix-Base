import assert from "node:assert/strict";
import { createDatabase, inArray, jobRuns, sql } from "@matrixbase/database";
import { JobRunListResponse } from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createProductionJobs } from "./jobs";
import { createCatalogService } from "./services/catalog-service";
import { createJobRunReader, startJobRuntime } from "./services/job-queue";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for M10 verification");
}
const meiliUrl = Bun.env.MEILI_URL;
if (!meiliUrl) {
  throw new Error("MEILI_URL is required for M10 verification");
}

const submitterToken = "verify-m10-submitter-token-0001";
const reviewerToken = "verify-m10-reviewer-token-0002";
const adminToken = "verify-m10-admin-token-0003";
const submitterId = "00000000-0000-4000-8000-000000001001";
const reviewerId = "00000000-0000-4000-8000-000000001002";
const adminId = "00000000-0000-4000-8000-000000001003";

const database = createDatabase(connectionString);
const rawCatalog = createCatalogService(database.db);
const searchIndex = createSearchIndex({
  catalog: rawCatalog,
  meili: createMeilisearchClient({
    baseUrl: meiliUrl,
    ...(Bun.env.MEILI_MASTER_KEY ? { apiKey: Bun.env.MEILI_MASTER_KEY } : {}),
    ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
  }),
});
const jobRunReader = createJobRunReader(database.db);

const app = createApp(database.ready, {
  catalog: rawCatalog,
  search: searchIndex,
  jobRuns: jobRunReader,
  rateLimit: { enabled: false },
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
      [adminToken]: { actorId: adminId, role: "admin" },
    }),
  ),
});

const suffix = crypto.randomUUID().slice(0, 8);
const schema = `pgboss_verify_m10_${suffix}`;
assert.match(schema, /^[a-z0-9_]+$/);
const retryQueue = `verify-retry-${suffix}`;
const dlqQueue = `verify-dlq-${suffix}`;
const jobIds: string[] = [];
let runtime: Awaited<ReturnType<typeof startJobRuntime>> | undefined;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor<T>(
  probe: () => Promise<T | null | undefined>,
  label: string,
  timeoutMs = 20_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value) return value;
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

try {
  // 1. Formally removed evidence HTTP routes return 404.
  assert.equal(
    (
      await app.request(`/api/v1/revisions/${crypto.randomUUID()}/evidence`, {
        method: "GET",
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await app.request(`/api/v1/evidence/${crypto.randomUUID()}`, {
        method: "GET",
      })
    ).status,
    404,
  );

  // 2. pg-boss background jobs: retries, dead-letter queue, schedules, run log.
  let retryAttempts = 0;
  runtime = await startJobRuntime({
    connectionString,
    db: database.db,
    schema,
    pollingIntervalSeconds: 0.5,
    onError: () => undefined,
    jobs: [
      ...createProductionJobs({ searchIndex }),
      {
        name: retryQueue,
        options: {
          retryLimit: 2,
          retryDelay: 1,
          retryBackoff: false,
          expireInSeconds: 30,
        },
        async handler() {
          retryAttempts += 1;
          if (retryAttempts === 1) {
            throw new Error("first attempt fails");
          }
          return { ok: true, attempt: retryAttempts };
        },
      },
      {
        name: dlqQueue,
        options: {
          retryLimit: 1,
          retryDelay: 1,
          retryBackoff: false,
          expireInSeconds: 30,
        },
        async handler() {
          throw new Error("intentional dead-letter failure");
        },
      },
    ],
    schedules: [{ queue: retryQueue, cron: "0 0 1 1 *" }],
  });

  const schedules = await runtime.getSchedules();
  assert.ok(
    schedules.some(
      (entry) => entry.name === retryQueue && entry.cron === "0 0 1 1 *",
    ),
    "Expected pg-boss schedule registration",
  );

  const reindexJobId = await runtime.enqueue("search-reindex", {});
  assert.ok(reindexJobId);
  jobIds.push(reindexJobId);
  const reindexRun = await waitFor(async () => {
    const runs = await jobRunReader.list({
      queue: "search-reindex",
      limit: 100,
    });
    return runs.find(
      (run) => run.jobId === reindexJobId && run.status === "succeeded",
    );
  }, "search-reindex job success");
  assert.equal(reindexRun.attempt, 1);
  assert.ok(
    typeof reindexRun.result === "object" &&
      reindexRun.result !== null &&
      "documents" in reindexRun.result,
    "Expected search-reindex result payload",
  );

  const retryJobId = await runtime.enqueue(retryQueue, { marker: "retry" });
  assert.ok(retryJobId);
  jobIds.push(retryJobId);
  await waitFor(async () => {
    const runs = await jobRunReader.list({ queue: retryQueue, limit: 100 });
    return runs.find(
      (run) => run.jobId === retryJobId && run.status === "succeeded",
    );
  }, "retry job success on second attempt");
  const retryRuns = (await jobRunReader.list({ queue: retryQueue, limit: 100 }))
    .filter((run) => run.jobId === retryJobId)
    .sort((a, b) => a.attempt - b.attempt);
  assert.deepEqual(
    retryRuns.map((run) => ({ attempt: run.attempt, status: run.status })),
    [
      { attempt: 1, status: "failed" },
      { attempt: 2, status: "succeeded" },
    ],
  );
  assert.equal(retryAttempts, 2);

  const dlqJobId = await runtime.enqueue(dlqQueue, {
    marker: "dead-letter-test",
  });
  assert.ok(dlqJobId);
  jobIds.push(dlqJobId);
  await waitFor(async () => {
    const runs = await jobRunReader.list({ queue: dlqQueue, limit: 100 });
    const matching = runs.filter(
      (run) => run.jobId === dlqJobId && run.status === "failed",
    );
    return matching.length >= 2 ? matching : null;
  }, "dead-letter job failed attempts");
  const deadLetterQueue = `${dlqQueue}.dead-letter`;
  const deadLetterJob = await waitFor(async () => {
    const jobs = await runtime?.boss.fetch<{ marker?: string }>(
      deadLetterQueue,
    );
    return jobs?.[0] ?? null;
  }, "dead-letter queue job");
  assert.equal(deadLetterJob.data.marker, "dead-letter-test");

  const runsApi = await app.request(
    "/api/v1/jobs/runs?queue=search-reindex&status=succeeded&limit=50",
    { headers: { authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(runsApi.status, 200);
  const runsPayload = JobRunListResponse.parse(await runsApi.json());
  assert.ok(runsPayload.items.some((run) => run.id === reindexRun.id));

  console.log(
    "M10 pg-boss worker retries, dead-letter queue, schedules and job_runs audit OK",
  );
} finally {
  if (runtime) {
    await runtime.stop().catch(() => undefined);
  }
  if (jobIds.length > 0) {
    await database.db.delete(jobRuns).where(inArray(jobRuns.jobId, jobIds));
  }
  await database.db.execute(
    sql.raw(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`),
  );
  await database.close();
}
