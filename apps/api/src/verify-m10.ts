import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createDatabase,
  dataRevisions,
  dataSources,
  inArray,
  jobRuns,
  sql,
} from "@matrixbase/database";
import {
  EvidenceArtifact,
  EvidenceArtifactListResponse,
  JobRunListResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { ServiceError } from "./errors";
import { createProductionJobs } from "./jobs";
import { createCatalogService } from "./services/catalog-service";
import {
  createEvidenceService,
  createLocalEvidenceStore,
} from "./services/evidence-service";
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
const evidenceDir = await mkdtemp(join(tmpdir(), "matrixbase-evidence-m10-"));
const evidenceStore = createLocalEvidenceStore(evidenceDir);
const evidence = createEvidenceService({
  db: database.db,
  store: evidenceStore,
});
const jobRunReader = createJobRunReader(database.db);

const app = createApp(database.ready, {
  catalog: rawCatalog,
  search: searchIndex,
  evidence,
  jobRuns: jobRunReader,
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
const sourceId = crypto.randomUUID();
let storedRevisionId: string | null = null;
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
  // 1. Evidence artifacts: authenticated upload, public list/download, hashing.
  const source = {
    id: sourceId,
    kind: "official",
    publisher: "Verification Fixture",
    url: "https://example.org/specs/verify-m10",
    retrievedAt: "2026-01-01T00:00:00.000Z",
    locator: "Evidence fixture",
  };
  const revisionResponse = await app.request("/api/v1/revisions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      entity: "manufacturer",
      recordId: crypto.randomUUID(),
      field: "name",
      value: "Verify M10 Corp",
      rawValue: "Verify M10 Corp",
      source,
    }),
  });
  assert.equal(revisionResponse.status, 201);
  const createdRevision = (await revisionResponse.json()) as { id: string };
  assert.equal(createdRevision.id.length, 36);
  storedRevisionId = createdRevision.id;

  const payload = new TextEncoder().encode("verified raw evidence snapshot\n");
  const expectedSha = new Bun.CryptoHasher("sha256")
    .update(payload)
    .digest("hex");

  const unauthUpload = await app.request(
    `/api/v1/revisions/${storedRevisionId}/evidence`,
    {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: payload,
    },
  );
  assert.equal(unauthUpload.status, 401);

  const upload = await app.request(
    `/api/v1/revisions/${storedRevisionId}/evidence?filename=snapshot.txt`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "text/plain; charset=utf-8",
      },
      body: payload,
    },
  );
  assert.equal(upload.status, 201);
  const artifact = EvidenceArtifact.parse(await upload.json());
  assert.equal(artifact.revisionId, storedRevisionId);
  assert.equal(artifact.sha256, expectedSha);
  assert.equal(artifact.byteSize, payload.byteLength);
  assert.equal(artifact.mediaType, "text/plain");
  assert.equal(artifact.originalFilename, "snapshot.txt");

  const missingRevisionUpload = await app.request(
    `/api/v1/revisions/${crypto.randomUUID()}/evidence`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "text/plain",
      },
      body: "hello",
    },
  );
  assert.equal(missingRevisionUpload.status, 404);

  const listResponse = await app.request(
    `/api/v1/revisions/${storedRevisionId}/evidence`,
  );
  assert.equal(listResponse.status, 200);
  const listed = EvidenceArtifactListResponse.parse(await listResponse.json());
  assert.equal(listed.items.length, 1);
  assert.equal(listed.items[0]?.id, artifact.id);

  const download = await app.request(`/api/v1/evidence/${artifact.id}`);
  assert.equal(download.status, 200);
  assert.equal(download.headers.get("content-type"), "text/plain");
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
  assert.match(
    download.headers.get("content-disposition") ?? "",
    /snapshot\.txt/,
  );
  assert.deepEqual(
    new Uint8Array(await download.arrayBuffer()),
    new Uint8Array(payload),
  );

  // Size limit is enforced fail-closed before storage writes.
  const tinyEvidence = createEvidenceService({
    db: database.db,
    store: evidenceStore,
    maxBytes: 4,
  });
  const oversize = await tinyEvidence
    .upload(storedRevisionId, {
      bytes: payload,
      mediaType: "text/plain",
    })
    .catch((error: unknown) => error);
  assert.ok(oversize instanceof ServiceError);
  assert.equal(oversize.status, 413);
  assert.equal(oversize.code, "EVIDENCE_TOO_LARGE");

  console.log("M10 evidence object storage, hashing and API download OK");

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
  if (storedRevisionId) {
    await database.db
      .delete(dataRevisions)
      .where(inArray(dataRevisions.id, [storedRevisionId]));
  }
  await database.db
    .delete(dataSources)
    .where(inArray(dataSources.id, [sourceId]));
  await rm(evidenceDir, { recursive: true, force: true });
  await database.close();
}
