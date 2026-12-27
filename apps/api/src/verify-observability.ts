import assert from "node:assert/strict";
import {
  createDatabase,
  dataRevisions,
  dataSources,
  inArray,
  technologies,
} from "@matrixbase/database";
import { CatalogTechnologyItem, DataRevision } from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import type { RequestLogEntry } from "./observability";
import { createCatalogService } from "./services/catalog-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for observability verification");
}

const submitterToken = "verify-obs-submitter-token-0001";
const reviewerToken = "verify-obs-reviewer-token-0002";
const submitterId = "00000000-0000-4000-8000-000000001101";
const reviewerId = "00000000-0000-4000-8000-000000001102";

const database = createDatabase(connectionString);
const logEntries: RequestLogEntry[] = [];

const app = createApp(database.ready, {
  catalog: createCatalogService(database.db),
  rateLimit: { enabled: false },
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
const slug = `verify-obs-tech-${suffix}`;
const name = `Verify Observability Technology ${suffix}`;
const revisionIds: string[] = [];

const source = {
  id: sourceId,
  kind: "official" as const,
  publisher: "Verification Fixture",
  url: "https://example.org/specs/verify-observability",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  locator: "Table 1",
};

function assertSecurityHeaders(response: Response, expectedRequestId: string) {
  assert.equal(response.headers.get("x-request-id"), expectedRequestId);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(
    response.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
  assert.ok(response.headers.get("permissions-policy")?.includes("camera=()"));
  assert.equal(
    response.headers.get("cross-origin-resource-policy"),
    "same-site",
  );
}

try {
  // 1. Submit, verify, publish and read a technology while checking headers and logs.
  const fields: [string, string][] = [
    ["name", name],
    ["slug", slug],
    ["category", "Interconnect"],
    ["summary", "Verified observability fixture."],
  ];
  for (const [field, value] of fields) {
    const requestId = `verify-obs-${suffix}-${field}`;
    const response = await app.request("/api/v1/revisions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "application/json",
        "x-request-id": requestId,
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
    assertSecurityHeaders(response, requestId);
    const created = DataRevision.parse(await response.json());
    revisionIds.push(created.id);
  }

  const primaryRevisionId = revisionIds[0];
  assert.ok(primaryRevisionId);

  for (const revisionId of revisionIds) {
    const requestId = `verify-obs-review-${revisionId.slice(0, 8)}`;
    const verifyResponse = await app.request(
      `/api/v1/revisions/${revisionId}/review`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
          "x-request-id": requestId,
        },
        body: JSON.stringify({ decision: "verify" }),
      },
    );
    assert.equal(verifyResponse.status, 200, `Failed verifying ${revisionId}`);
    assertSecurityHeaders(verifyResponse, requestId);
  }

  const publishRequestId = `verify-obs-publish-${suffix}`;
  const publishResponse = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
      "x-request-id": publishRequestId,
    },
    body: JSON.stringify({ entity: "technology", recordId: technologyId }),
  });
  assert.equal(publishResponse.status, 200);
  assertSecurityHeaders(publishResponse, publishRequestId);

  const readRequestId = `verify-obs-read-${suffix}`;
  const readResponse = await app.request(
    `/api/v1/catalog/technologies/${slug}`,
    {
      headers: { "x-request-id": readRequestId },
    },
  );
  assert.equal(readResponse.status, 200);
  assertSecurityHeaders(readResponse, readRequestId);
  const detail = CatalogTechnologyItem.parse(await readResponse.json());
  assert.equal(detail.technology.id, technologyId);

  // 2. Formally removed workflow endpoints must return 404 NOT_FOUND.
  for (const [method, path] of [
    ["GET", "/api/v1/audit"],
    ["POST", "/api/v1/submissions"],
    ["GET", `/api/v1/revisions/${primaryRevisionId}/comments`],
    ["POST", `/api/v1/revisions/${primaryRevisionId}/comments`],
    ["GET", `/api/v1/revisions/${primaryRevisionId}/evidence`],
    ["POST", `/api/v1/revisions/${primaryRevisionId}/evidence`],
    ["GET", `/api/v1/evidence/${crypto.randomUUID()}`],
  ] as const) {
    const res = await app.request(path, { method });
    assert.equal(res.status, 404, `Expected 404 for ${method} ${path}`);
  }

  // 3. Structured request logs include method, path, status, durationMs and traceId.
  const reviewLog = logEntries.find(
    (entry) => entry.path === `/api/v1/revisions/${primaryRevisionId}/review`,
  );
  assert.ok(reviewLog, "Expected structured log entry for review request");
  assert.equal(reviewLog.method, "POST");
  assert.equal(reviewLog.status, 200);
  assert.ok(reviewLog.durationMs >= 0);
  assert.equal(typeof reviewLog.traceId, "string");

  const publishLog = logEntries.find(
    (entry) => entry.requestId === publishRequestId,
  );
  assert.ok(publishLog, "Expected structured log entry for publish request");
  assert.equal(publishLog.status, 200);

  const readLog = logEntries.find((entry) => entry.requestId === readRequestId);
  assert.ok(readLog, "Expected structured log entry for catalog read");
  assert.equal(readLog.status, 200);

  console.log(
    "Observability verification OK: request IDs, security headers, structured logs and removed-route 404s",
  );
} finally {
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
  await database.close();
}
