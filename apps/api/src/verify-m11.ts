import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  auditEvents,
  createDatabase,
  dataRevisions,
  dataSources,
  inArray,
  technologies,
} from "@matrixbase/database";
import {
  AuditEventListResponse,
  DataRevision,
  RevisionCommentListResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import type { RequestLogEntry } from "./observability";
import { createCatalogService } from "./services/catalog-service";
import {
  createAuditService,
  createCommentService,
} from "./services/collaboration-service";
import {
  createEvidenceService,
  createLocalEvidenceStore,
} from "./services/evidence-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for M11 verification");
}

const submitterToken = "verify-m11-submitter-token-0001";
const reviewerToken = "verify-m11-reviewer-token-0002";
const submitterId = "00000000-0000-4000-8000-000000001101";
const reviewerId = "00000000-0000-4000-8000-000000001102";

const database = createDatabase(connectionString);
const evidenceDir = await mkdtemp(join(tmpdir(), "matrixbase-evidence-m11-"));
const evidenceStore = createLocalEvidenceStore(evidenceDir);
const evidence = createEvidenceService({
  db: database.db,
  store: evidenceStore,
});
const comments = createCommentService(database.db);
const audit = createAuditService(database.db);
const logEntries: RequestLogEntry[] = [];

const app = createApp(database.ready, {
  catalog: createCatalogService(database.db),
  evidence,
  comments,
  audit,
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
    }),
  ),
  requestLogger: (entry) => {
    logEntries.push(entry);
  },
});

const suffix = crypto.randomUUID().slice(0, 8);
const technologyId = crypto.randomUUID();
const sourceId = crypto.randomUUID();
const slug = `verify-m11-tech-${suffix}`;
const name = `Verify M11 Technology ${suffix}`;
const revisionIds: string[] = [];
let artifactId: string | null = null;

const source = {
  id: sourceId,
  kind: "official" as const,
  publisher: "Verification Fixture",
  url: "https://example.org/specs/verify-m11",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  locator: "Table 1",
};

try {
  const fields: [string, string][] = [
    ["name", name],
    ["slug", slug],
    ["category", "Interconnect"],
    ["summary", "Verified M11 collaboration fixture."],
  ];
  for (const [field, value] of fields) {
    const response = await app.request("/api/v1/revisions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "application/json",
        "x-request-id": `verify-m11-${suffix}-${field}`,
      },
      body: JSON.stringify({
        entity: "technology",
        recordId: technologyId,
        field,
        value,
        rawValue: value,
        source,
      }),
    });
    assert.equal(response.status, 201, `Expected 201 submitting ${field}`);
    assert.equal(
      response.headers.get("x-request-id"),
      `verify-m11-${suffix}-${field}`,
    );
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    const created = DataRevision.parse(await response.json());
    revisionIds.push(created.id);
  }
  const primaryRevisionId = revisionIds[0];
  assert.ok(primaryRevisionId);

  // 1. Revision discussion comments (public list, authenticated create).
  const commentResponse = await app.request(
    `/api/v1/revisions/${primaryRevisionId}/comments`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        body: "  Source table aligns with the manuscript.  ",
      }),
    },
  );
  assert.equal(commentResponse.status, 201);
  const comment = (await commentResponse.json()) as {
    body: string;
    authorId: string;
  };
  assert.equal(comment.body, "Source table aligns with the manuscript.");
  assert.equal(comment.authorId, submitterId);
  const commentsList = await app.request(
    `/api/v1/revisions/${primaryRevisionId}/comments`,
  );
  assert.equal(commentsList.status, 200);
  const listedComments = RevisionCommentListResponse.parse(
    await commentsList.json(),
  );
  assert.ok(listedComments.items.some((item) => item.authorId === submitterId));

  // 2. Evidence upload audited with SHA-256 metadata.
  const payload = new TextEncoder().encode("M11 evidence fixture\n");
  const uploadResponse = await app.request(
    `/api/v1/revisions/${primaryRevisionId}/evidence?filename=m11.txt`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "text/plain",
      },
      body: payload,
    },
  );
  assert.equal(uploadResponse.status, 201);
  const artifact = (await uploadResponse.json()) as {
    id: string;
    sha256: string;
  };
  artifactId = artifact.id;
  assert.equal(
    artifact.sha256,
    new Bun.CryptoHasher("sha256").update(payload).digest("hex"),
  );

  // 3. Reviewer verifies every field and publishes the technology atomically.
  for (const revisionId of revisionIds) {
    const verifyResponse = await app.request(
      `/api/v1/revisions/${revisionId}/review`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ decision: "verify" }),
      },
    );
    assert.equal(verifyResponse.status, 200, `Failed verifying ${revisionId}`);
  }
  const publishResponse = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity: "technology", recordId: technologyId }),
  });
  assert.equal(publishResponse.status, 200);

  // 4. Audit query API: role-gated, filterable, and records each action.
  const forbidden = await app.request("/api/v1/audit", {
    headers: { authorization: `Bearer ${submitterToken}` },
  });
  assert.equal(forbidden.status, 403);

  const allAuditResponse = await app.request("/api/v1/audit?limit=50", {
    headers: { authorization: `Bearer ${reviewerToken}` },
  });
  assert.equal(allAuditResponse.status, 200);
  const allAudit = AuditEventListResponse.parse(await allAuditResponse.json());
  const relevant = allAudit.items.filter(
    (event) => event.actorId === submitterId || event.actorId === reviewerId,
  );
  const actions = new Set(relevant.map((event) => event.action));
  for (const expectedAction of [
    "comment.create",
    "evidence.upload",
    "revision.verify",
    "record.publish",
  ]) {
    assert.ok(
      actions.has(expectedAction),
      `Expected audit action ${expectedAction}`,
    );
  }

  const publishAuditResponse = await app.request(
    `/api/v1/audit?action=record.publish&targetId=${technologyId}&limit=10`,
    { headers: { authorization: `Bearer ${reviewerToken}` } },
  );
  assert.equal(publishAuditResponse.status, 200);
  const publishAudit = AuditEventListResponse.parse(
    await publishAuditResponse.json(),
  );
  assert.equal(publishAudit.items.length, 1);
  assert.equal(publishAudit.items[0]?.actorId, reviewerId);
  assert.equal(publishAudit.items[0]?.targetType, "technology");
  const publishDetails = publishAudit.items[0]?.details as {
    entity: string;
    recordId: string;
    fields: string[];
  };
  assert.equal(publishDetails.entity, "technology");
  assert.equal(publishDetails.recordId, technologyId);
  assert.deepEqual([...publishDetails.fields].sort(), [
    "category",
    "name",
    "slug",
    "summary",
  ]);

  const commentAudit = await audit.list({
    action: "comment.create",
    targetId: primaryRevisionId,
    limit: 10,
  });
  assert.equal(commentAudit.length, 1);
  assert.equal(commentAudit[0]?.actorRole, "submitter");

  // 5. Structured request logs include status, duration, and trace id field.
  assert.ok(logEntries.length >= 8);
  const reviewLog = logEntries.find(
    (entry) => entry.path === `/api/v1/revisions/${primaryRevisionId}/review`,
  );
  assert.ok(reviewLog);
  assert.equal(reviewLog?.method, "POST");
  assert.equal(reviewLog?.status, 200);
  assert.ok((reviewLog?.durationMs ?? -1) >= 0);
  assert.equal(typeof reviewLog?.traceId, "string");

  console.log(
    "M11 comments, audit log, request ID/security headers, structured logging OK",
  );
} finally {
  const auditTargets = [
    technologyId,
    ...revisionIds,
    ...(artifactId ? [artifactId] : []),
  ];
  await database.db
    .delete(auditEvents)
    .where(inArray(auditEvents.targetId, auditTargets));
  await database.db
    .delete(technologies)
    .where(inArray(technologies.id, [technologyId]));
  if (revisionIds.length > 0) {
    await database.db
      .delete(dataRevisions)
      .where(inArray(dataRevisions.id, revisionIds));
  }
  await database.db
    .delete(dataSources)
    .where(inArray(dataSources.id, [sourceId]));
  await rm(evidenceDir, { recursive: true, force: true });
  await database.close();
}
