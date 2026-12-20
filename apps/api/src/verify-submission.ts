import assert from "node:assert/strict";
import {
  auditEvents,
  contentSubmissions,
  createDatabase,
  dataRevisions,
  dataSources,
  eq,
  inArray,
} from "@matrixbase/database";
import {
  type CreateSubmissionRequest,
  CreateSubmissionResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createAuditService } from "./services/collaboration-service";
import { createSubmissionService } from "./services/submission-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for submission verification");
}

const database = createDatabase(connectionString);
const submitterToken = "verify-submission-token-0001";
const submitterId = "00000000-0000-4000-8000-000000001701";
const generator = createSubmissionService(database.db);
const audit = createAuditService(database.db);
const app = createApp(database.ready, {
  submissions: generator,
  audit,
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
    }),
  ),
});

const recordIds: string[] = [];
const sourceIds: string[] = [];
const idempotencyKeys: string[] = [];
const suffix = crypto.randomUUID().slice(0, 8);

function makeSource(index: number) {
  const id = crypto.randomUUID();
  sourceIds.push(id);
  return {
    id,
    kind: "official" as const,
    publisher: "Submission Verification Fixture",
    url: `https://example.org/verify-submission/${suffix}/${index}`,
    retrievedAt: "2026-01-01T00:00:00.000Z",
    locator: `Section ${index}`,
  };
}

function makeBody(
  key: string,
  source: ReturnType<typeof makeSource>,
  summary: string,
): CreateSubmissionRequest {
  idempotencyKeys.push(key);
  return {
    idempotencyKey: key,
    entity: "technology",
    fields: [
      { field: "name", value: `Verify Submission Tech ${suffix}` },
      { field: "slug", value: `verify-submission-tech-${suffix}` },
      { field: "category", value: "Interconnect" },
      { field: "summary", value: summary },
    ],
    source,
  };
}

async function postSubmission(body: CreateSubmissionRequest) {
  return app.request("/api/v1/submissions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

try {
  // 1. First submission creates all pending revisions atomically.
  const source = makeSource(1);
  const body = makeBody(
    `verify-sub-key-${suffix}-01`,
    source,
    "Initial summary",
  );
  const first = await postSubmission(body);
  assert.equal(first.status, 201, "Expected first submission to return 201");
  const firstResult = CreateSubmissionResponse.parse(await first.json());
  recordIds.push(firstResult.recordId);
  assert.equal(firstResult.replayed, false);
  assert.equal(firstResult.entity, "technology");
  assert.equal(firstResult.revisions.length, 4);
  assert.ok(
    firstResult.revisions.every(
      (revision) =>
        revision.recordId === firstResult.recordId &&
        revision.review.status === "pending" &&
        revision.source.id === source.id,
    ),
  );
  assert.equal(
    new Set(firstResult.revisions.map((revision) => revision.field)).size,
    4,
  );
  const auditAfterCreate = await database.db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(eq(auditEvents.targetId, firstResult.recordId));
  assert.equal(auditAfterCreate.length, 1);

  // 2. Exact retry replays the committed submission without duplicates.
  const retry = await postSubmission(body);
  assert.equal(retry.status, 200, "Expected idempotent retry to return 200");
  const retryResult = CreateSubmissionResponse.parse(await retry.json());
  assert.equal(retryResult.replayed, true);
  assert.equal(retryResult.submissionId, firstResult.submissionId);
  assert.equal(retryResult.recordId, firstResult.recordId);
  assert.deepEqual(
    retryResult.revisions.map((revision) => revision.id),
    firstResult.revisions.map((revision) => revision.id),
  );
  const persistedRevisions = await database.db
    .select({ id: dataRevisions.id })
    .from(dataRevisions)
    .where(eq(dataRevisions.recordId, firstResult.recordId));
  assert.equal(persistedRevisions.length, 4);
  const submissionsForRecord = await database.db
    .select({ id: contentSubmissions.id })
    .from(contentSubmissions)
    .where(eq(contentSubmissions.recordId, firstResult.recordId));
  assert.equal(submissionsForRecord.length, 1);
  const auditAfterRetry = await database.db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(eq(auditEvents.targetId, firstResult.recordId));
  assert.equal(auditAfterRetry.length, 1, "Replay must not duplicate audit");

  // 3. Reusing a key with a different payload fails closed without writes.
  const conflict = await postSubmission(
    makeBody(
      body.idempotencyKey,
      source,
      "Different payload for the same idempotency key",
    ),
  );
  assert.equal(conflict.status, 409);
  const conflictBody = (await conflict.json()) as {
    error?: { code?: string };
  };
  assert.equal(conflictBody.error?.code, "IDEMPOTENCY_CONFLICT");
  const revisionsAfterConflict = await database.db
    .select({ id: dataRevisions.id })
    .from(dataRevisions)
    .where(eq(dataRevisions.recordId, firstResult.recordId));
  assert.equal(revisionsAfterConflict.length, 4);

  // 4. Concurrent identical retries serialize on the advisory lock: one
  //    creates, the other replays, and exactly one set of revisions exists.
  const concurrentSource = makeSource(2);
  const concurrentBody = makeBody(
    `verify-sub-key-${suffix}-02`,
    concurrentSource,
    "Concurrent summary",
  );
  const [concurrentA, concurrentB] = await Promise.all([
    postSubmission(concurrentBody),
    postSubmission(concurrentBody),
  ]);
  assert.deepEqual([concurrentA.status, concurrentB.status].sort(), [200, 201]);
  const parsedConcurrent = await Promise.all(
    [concurrentA, concurrentB].map(async (response) =>
      CreateSubmissionResponse.parse(await response.json()),
    ),
  );
  const concurrentRecordId = parsedConcurrent[0]?.recordId;
  assert.ok(concurrentRecordId);
  recordIds.push(concurrentRecordId);
  assert.equal(parsedConcurrent[1]?.recordId, concurrentRecordId);
  assert.equal(
    parsedConcurrent[0]?.submissionId,
    parsedConcurrent[1]?.submissionId,
  );
  assert.deepEqual(
    parsedConcurrent[0]?.revisions.map((revision) => revision.id),
    parsedConcurrent[1]?.revisions.map((revision) => revision.id),
  );
  assert.equal(parsedConcurrent.filter((result) => result.replayed).length, 1);
  const concurrentRevisions = await database.db
    .select({ id: dataRevisions.id })
    .from(dataRevisions)
    .where(eq(dataRevisions.recordId, concurrentRecordId));
  assert.equal(concurrentRevisions.length, 4);

  // 5. A mid-transaction database error rolls back source, revisions and
  //    idempotency record together (no partial submission persists).
  const rollbackSource = makeSource(3);
  const rollbackKey = `verify-sub-key-${suffix}-03`;
  idempotencyKeys.push(rollbackKey);
  const duplicateRevisionId = "00000000-0000-4000-8000-00000000bad1";
  const failingService = createSubmissionService(database.db, {
    idFactory: (kind) =>
      kind === "revision" ? duplicateRevisionId : crypto.randomUUID(),
  });
  let failed = false;
  try {
    await failingService.submit(
      makeBody(rollbackKey, rollbackSource, "Rollback summary"),
    );
  } catch {
    failed = true;
  }
  assert.equal(failed, true, "Expected injected duplicate revision to fail");
  const rollbackSources = await database.db
    .select({ id: dataSources.id })
    .from(dataSources)
    .where(eq(dataSources.id, rollbackSource.id));
  assert.equal(rollbackSources.length, 0);
  const rollbackRevisions = await database.db
    .select({ id: dataRevisions.id })
    .from(dataRevisions)
    .where(eq(dataRevisions.sourceId, rollbackSource.id));
  assert.equal(rollbackRevisions.length, 0);
  const rollbackSubmission = await database.db
    .select({ id: contentSubmissions.id })
    .from(contentSubmissions)
    .where(eq(contentSubmissions.idempotencyKey, rollbackKey));
  assert.equal(rollbackSubmission.length, 0);

  console.log(
    "Batch content submission transaction, idempotency replay, conflict detection, concurrency and rollback OK",
  );
} finally {
  try {
    if (recordIds.length > 0) {
      await database.db
        .delete(auditEvents)
        .where(inArray(auditEvents.targetId, recordIds));
      await database.db
        .delete(dataRevisions)
        .where(inArray(dataRevisions.recordId, recordIds));
    }
    if (idempotencyKeys.length > 0) {
      await database.db
        .delete(contentSubmissions)
        .where(inArray(contentSubmissions.idempotencyKey, idempotencyKeys));
    }
    if (sourceIds.length > 0) {
      await database.db
        .delete(dataSources)
        .where(inArray(dataSources.id, sourceIds));
    }
  } finally {
    await database.close();
  }
}
