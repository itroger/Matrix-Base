import { expect, test } from "bun:test";
import {
  CatalogQualityReport,
  HealthResponse,
  type SearchQuery,
  SystemStatusResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { ServiceError } from "./errors";
import type { RequestLogEntry } from "./observability";
import type { AssistantService } from "./services/assistant-service";
import type { CatalogService } from "./services/catalog-service";
import type { JobRunReader } from "./services/job-queue";
import type { SearchService } from "./services/search-service";
import type { SemanticSearchService } from "./services/semantic-service";

const app = createApp(async () => false);

test("GET /health returns a valid liveness response", async () => {
  const response = await app.request("/health");
  expect(response.status).toBe(200);
  expect(HealthResponse.safeParse(await response.json()).success).toBe(true);
});

test("GET /api/v1 exposes the API version", async () => {
  const response = await app.request("/api/v1");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    service: "MatrixBase",
    version: "v1",
  });
});

test("GET /api/v1/openapi.json exposes OpenAPI 3.1 contract", async () => {
  const response = await app.request("/api/v1/openapi.json");
  expect(response.status).toBe(200);
  const spec = (await response.json()) as {
    openapi: string;
    paths: Record<string, unknown>;
    components: { schemas: Record<string, unknown> };
  };
  expect(spec.openapi).toBe("3.1.0");
  expect(spec.paths["/api/v1/docs"]).toBeDefined();
  expect(spec.paths["/api/v1/auth/me"]).toBeDefined();
  expect(spec.paths["/api/v1/revisions"]).toMatchObject({
    get: expect.any(Object),
    post: expect.any(Object),
  });
  expect(spec.paths["/api/v1/revisions/{id}/review"]).toBeDefined();
  expect(spec.paths["/api/v1/publish"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/quality"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/gpus"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/models"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/models/{slug}"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/benchmarks"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/benchmarks/{slug}"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/technologies"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/technologies/{slug}"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/articles"]).toBeUndefined();
  expect(spec.paths["/api/v1/catalog/articles/{slug}"]).toBeUndefined();
  expect(spec.paths["/api/v1/catalog/market-observations"]).toBeDefined();
  expect(
    spec.paths["/api/v1/catalog/market-observations/{slug}"],
  ).toBeDefined();
  expect(spec.paths["/api/v1/search"]).toBeDefined();
  expect(spec.paths["/api/v1/revisions/{id}/evidence"]).toBeUndefined();
  expect(spec.paths["/api/v1/evidence/{id}"]).toBeUndefined();
  expect(spec.paths["/api/v1/jobs/runs"]).toBeDefined();
  expect(spec.paths["/api/v1/revisions/{id}/comments"]).toBeUndefined();
  expect(spec.paths["/api/v1/audit"]).toBeUndefined();
  expect(spec.paths["/api/v1/submissions"]).toBeUndefined();
  expect(spec.paths["/api/v1/search/semantic"]).toBeDefined();
  expect(spec.paths["/api/v1/assistant"]).toBeDefined();
  expect(spec.components.schemas.CreateRevisionRequest).toBeDefined();
  expect(spec.components.schemas.ReviewDecisionRequest).toBeDefined();
  expect(spec.components.schemas.PublishRecordRequest).toBeDefined();
  expect(spec.components.schemas.PublishRecordResponse).toBeDefined();
  expect(spec.components.schemas.CatalogBenchmarkListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogBenchmarkItem).toBeDefined();
  expect(spec.components.schemas.CatalogQualityReport).toBeDefined();
  expect(spec.components.schemas.CatalogModelListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogTechnologyItem).toBeDefined();
  expect(spec.components.schemas.SearchResponse).toBeDefined();
  expect(spec.components.schemas.JobRunListResponse).toBeDefined();
  expect(spec.components.schemas.SemanticSearchResponse).toBeDefined();
  expect(spec.components.schemas.AssistantAnswer).toBeDefined();
});

test("GET /api/v1/docs serves interactive Scalar API reference HTML", async () => {
  const response = await app.request("/api/v1/docs");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/html");
  const html = await response.text();
  expect(html).toContain("MatrixBase API Reference");
  expect(html).toContain("/api/v1/openapi.json");
});

test("unknown route returns a JSON 404", async () => {
  const response = await app.request("/missing");
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
});

test("removed catalog and workflow endpoints are not exposed", async () => {
  for (const path of [
    "/api/v1/catalog/articles",
    "/api/v1/catalog/articles/fixture",
  ]) {
    expect((await app.request(path)).status).toBe(404);
  }
  for (const [method, path] of [
    ["POST", "/api/v1/submissions"],
    ["GET", "/api/v1/audit"],
    ["GET", "/api/v1/revisions/fixture/evidence"],
    ["POST", "/api/v1/revisions/fixture/evidence"],
    ["GET", "/api/v1/evidence/fixture"],
    ["GET", "/api/v1/revisions/fixture/comments"],
    ["POST", "/api/v1/revisions/fixture/comments"],
  ] as const) {
    expect((await app.request(path, { method })).status).toBe(404);
  }
});

test("governance and benchmark endpoints enforce RBAC, validation and error mapping", async () => {
  const submitterToken = "gov-submitter-token-123456";
  const reviewerToken = "gov-reviewer-token-1234567";
  const revisionId = crypto.randomUUID();
  const recordId = crypto.randomUUID();
  const source = {
    id: crypto.randomUUID(),
    kind: "official" as const,
    publisher: "Fixture Vendor",
    url: "https://example.org/specs",
    retrievedAt: "2026-01-01T00:00:00.000Z",
    locator: "Table 1",
  };
  const pendingRevision = {
    id: revisionId,
    entity: "manufacturer" as const,
    recordId,
    field: "name",
    value: "Fixture Corp",
    source,
    rawValue: "Fixture Corp",
    review: { status: "pending" as const },
  };
  let failReviewConflict = false;
  let failPublishIncomplete = false;
  const catalog = {
    async submitRevision() {
      return pendingRevision;
    },
    async reviewRevision(
      _id: string,
      decision: { decision: "verify" | "reject"; reason?: string },
      reviewer: { actorId: string },
    ) {
      if (failReviewConflict) {
        throw new ServiceError(409, "TERMINAL_STATUS", "Already reviewed");
      }
      return {
        ...pendingRevision,
        review:
          decision.decision === "verify"
            ? {
                status: "verified" as const,
                reviewerId: reviewer.actorId,
                verifiedAt: "2026-01-02T00:00:00.000Z",
              }
            : {
                status: "rejected" as const,
                reviewerId: reviewer.actorId,
                rejectedAt: "2026-01-02T00:00:00.000Z",
                reason: decision.reason ?? "Rejected",
              },
      };
    },
    async publishRecord(entity: string, id: string) {
      if (failPublishIncomplete) {
        throw new ServiceError(
          422,
          "INCOMPLETE_EVIDENCE",
          "Missing verified fields",
        );
      }
      return {
        entity,
        recordId: id,
        record: { id, name: "Fixture Corp", slug: "fixture-corp" },
        provenance: { name: revisionId },
      };
    },
    async listCatalogBenchmarks() {
      return [];
    },
    async getCatalogBenchmarkBySlug(slug: string) {
      throw new ServiceError(
        404,
        "BENCHMARK_NOT_FOUND",
        `Benchmark ${slug} not found`,
      );
    },
  } as unknown as CatalogService;

  const govApp = createApp(async () => true, {
    catalog,
    rateLimit: { enabled: false },
    resolveActor: createBearerActorResolver(
      JSON.stringify({
        [submitterToken]: { actorId: crypto.randomUUID(), role: "submitter" },
        [reviewerToken]: { actorId: crypto.randomUUID(), role: "reviewer" },
      }),
    ),
  });

  // Unauthenticated writes fail closed
  expect(
    (await govApp.request("/api/v1/revisions", { method: "POST" })).status,
  ).toBe(401);
  expect(
    (
      await govApp.request(`/api/v1/revisions/${revisionId}/review`, {
        method: "POST",
      })
    ).status,
  ).toBe(401);
  expect(
    (await govApp.request("/api/v1/publish", { method: "POST" })).status,
  ).toBe(401);

  // Submitter can submit pending revisions, but cannot review or publish
  const createRes = await govApp.request("/api/v1/revisions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: revisionId,
      entity: "manufacturer",
      recordId,
      field: "name",
      value: "Fixture Corp",
      rawValue: "Fixture Corp",
      source,
    }),
  });
  expect(createRes.status).toBe(201);
  expect(await createRes.json()).toMatchObject({
    id: revisionId,
    review: { status: "pending" },
  });

  expect(
    (
      await govApp.request(`/api/v1/revisions/${revisionId}/review`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${submitterToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ decision: "verify" }),
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await govApp.request("/api/v1/publish", {
        method: "POST",
        headers: {
          authorization: `Bearer ${submitterToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ entity: "manufacturer", recordId }),
      })
    ).status,
  ).toBe(403);

  // Validation errors return 400
  expect(
    (
      await govApp.request("/api/v1/revisions/not-a-uuid/review", {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ decision: "verify" }),
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await govApp.request("/api/v1/catalog/benchmarks/Bad_Slug", {
        method: "GET",
      })
    ).status,
  ).toBe(400);

  // Reviewer verify and publish succeed
  const verifyRes = await govApp.request(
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
  expect(verifyRes.status).toBe(200);
  expect(await verifyRes.json()).toMatchObject({
    id: revisionId,
    review: { status: "verified" },
  });

  const publishRes = await govApp.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity: "manufacturer", recordId }),
  });
  expect(publishRes.status).toBe(200);
  expect(await publishRes.json()).toMatchObject({
    entity: "manufacturer",
    recordId,
    provenance: { name: revisionId },
  });

  // ServiceError status mapping (409 / 422 / 404)
  failReviewConflict = true;
  expect(
    (
      await govApp.request(`/api/v1/revisions/${revisionId}/review`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ decision: "reject", reason: "late" }),
      })
    ).status,
  ).toBe(409);

  failPublishIncomplete = true;
  expect(
    (
      await govApp.request("/api/v1/publish", {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ entity: "manufacturer", recordId }),
      })
    ).status,
  ).toBe(422);

  // Public benchmark catalog endpoints
  const benchList = await govApp.request("/api/v1/catalog/benchmarks");
  expect(benchList.status).toBe(200);
  expect(await benchList.json()).toEqual({ items: [] });

  const benchMissing = await govApp.request(
    "/api/v1/catalog/benchmarks/missing-bench",
  );
  expect(benchMissing.status).toBe(404);
});

test("readiness requires a successful database probe", async () => {
  expect((await app.request("/ready")).status).toBe(503);
  const healthy = createApp(async () => true);
  expect((await healthy.request("/ready")).status).toBe(200);
  const broken = createApp(async () => {
    throw new Error("private");
  });
  const response = await broken.request("/ready");
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: "unavailable" });
});

test("request IDs, structured logging and security headers are applied", async () => {
  const entries: RequestLogEntry[] = [];
  const loggedApp = createApp(async () => false, {
    requestLogger: (entry) => entries.push(entry),
  });
  const response = await loggedApp.request("/health", {
    headers: { "x-request-id": "req-12345678" },
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("x-request-id")).toBe("req-12345678");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("x-frame-options")).toBe("DENY");
  expect(response.headers.get("referrer-policy")).toBe(
    "strict-origin-when-cross-origin",
  );
  expect(response.headers.get("permissions-policy")).toContain("camera=()");
  expect(response.headers.get("cross-origin-resource-policy")).toBe(
    "same-site",
  );
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({
    requestId: "req-12345678",
    method: "GET",
    path: "/health",
    status: 200,
  });
  expect((entries[0]?.durationMs ?? -1) >= 0).toBe(true);

  const generated = await loggedApp.request("/api/v1", {
    headers: { "x-request-id": "bad id with spaces" },
  });
  const generatedId = generated.headers.get("x-request-id");
  expect(generatedId).toBeTruthy();
  expect(generatedId).not.toBe("bad id with spaces");
});

test("rate limiting rejects excess requests with retry headers", async () => {
  const limitedApp = createApp(async () => true, {
    rateLimit: { windowMs: 60_000, globalMax: 2, writeMax: 2, authMax: 2 },
  });
  expect((await limitedApp.request("/api/v1")).status).toBe(200);
  expect((await limitedApp.request("/api/v1")).status).toBe(200);
  const limited = await limitedApp.request("/api/v1");
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBeTruthy();
  expect(limited.headers.get("x-ratelimit-limit")).toBe("2");
  expect(limited.headers.get("x-ratelimit-remaining")).toBe("0");
  expect(await limited.json()).toMatchObject({
    error: { code: "RATE_LIMITED" },
  });
  const otherClient = await limitedApp.request("/api/v1", {
    headers: { "x-forwarded-for": "203.0.113.10" },
  });
  expect(otherClient.status).toBe(200);
});

test("job run endpoints enforce roles and validation", async () => {
  const adminToken = "evidence-admin-token-12345678";
  const submitterToken = "evidence-submitter-token-1234";
  const runQueries: unknown[] = [];
  const jobRuns: JobRunReader = {
    async list(query) {
      runQueries.push(query);
      return [];
    },
  };
  const authedApp = createApp(async () => true, {
    jobRuns,
    resolveActor: createBearerActorResolver(
      JSON.stringify({
        [submitterToken]: { actorId: crypto.randomUUID(), role: "submitter" },
        [adminToken]: { actorId: crypto.randomUUID(), role: "admin" },
      }),
    ),
  });
  expect((await authedApp.request("/api/v1/jobs/runs")).status).toBe(401);
  expect(
    (
      await authedApp.request("/api/v1/jobs/runs", {
        headers: { authorization: `Bearer ${submitterToken}` },
      })
    ).status,
  ).toBe(403);
  const runs = await authedApp.request(
    "/api/v1/jobs/runs?queue=search-reindex&status=succeeded&limit=5",
    { headers: { authorization: `Bearer ${adminToken}` } },
  );
  expect(runs.status).toBe(200);
  expect(await runs.json()).toEqual({ items: [] });
  expect(runQueries).toEqual([
    { queue: "search-reindex", status: "succeeded", limit: 5 },
  ]);
  expect(
    (
      await authedApp.request("/api/v1/jobs/runs?status=unknown", {
        headers: { authorization: `Bearer ${adminToken}` },
      })
    ).status,
  ).toBe(400);
});

test("semantic search and assistant endpoints validate and delegate", async () => {
  const semanticQueries: unknown[] = [];
  const semanticSearch: SemanticSearchService = {
    async search(query) {
      semanticQueries.push(query);
      return {
        query: query.q,
        items: [
          {
            type: "technology",
            recordId: crypto.randomUUID(),
            slug: "high-bandwidth-memory",
            title: "High Bandwidth Memory",
            subtitle: "Memory",
            summary: "Stacked DRAM for accelerators.",
            href: "/technologies/high-bandwidth-memory",
            similarity: 0.82,
          },
        ],
        total: 1,
        limit: query.limit,
        offset: query.offset,
      };
    },
  };
  const questions: string[] = [];
  const assistant: AssistantService = {
    async ask(question) {
      questions.push(question);
      return {
        answer: "Grounded answer [1]",
        citations: [
          {
            type: "technology",
            recordId: crypto.randomUUID(),
            slug: "high-bandwidth-memory",
            title: "High Bandwidth Memory",
            subtitle: "Memory",
            summary: "Stacked DRAM for accelerators.",
            href: "/technologies/high-bandwidth-memory",
          },
        ],
        grounded: true,
      };
    },
  };
  const aiApp = createApp(async () => true, { semanticSearch, assistant });

  const semantic = await aiApp.request(
    "/api/v1/search/semantic?q=hbm&type=technology&limit=5",
  );
  expect(semantic.status).toBe(200);
  expect(await semantic.json()).toMatchObject({
    query: "hbm",
    total: 1,
    items: [{ type: "technology", similarity: 0.82 }],
  });
  expect(semanticQueries).toEqual([
    { q: "hbm", type: "technology", limit: 5, offset: 0 },
  ]);
  expect((await aiApp.request("/api/v1/search/semantic")).status).toBe(400);

  const answer = await aiApp.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "  What is HBM?  " }),
  });
  expect(answer.status).toBe(200);
  expect(await answer.json()).toMatchObject({
    answer: "Grounded answer [1]",
    grounded: true,
  });
  expect(questions).toEqual(["What is HBM?"]);

  expect(
    (
      await aiApp.request("/api/v1/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "x" }),
      })
    ).status,
  ).toBe(400);
  expect((await app.request("/api/v1/search/semantic?q=hbm")).status).toBe(503);
  expect(
    (
      await app.request("/api/v1/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "What is HBM?" }),
      })
    ).status,
  ).toBe(503);
});

test("search endpoint validates query parameters and delegates to the search service", async () => {
  const calls: SearchQuery[] = [];
  const search: SearchService = {
    async search(query) {
      calls.push(query);
      return {
        query: query.q,
        items: [
          {
            type: "hardware",
            recordId: crypto.randomUUID(),
            slug: "fixture-gpu",
            title: "Fixture GPU",
            subtitle: "Fixture Corp · Fixture Arch",
            summary: "24 GiB GDDR6X",
            href: "/hardware/fixture-gpu",
          },
        ],
        total: 1,
        limit: query.limit,
        offset: query.offset,
        processingTimeMs: 0,
      };
    },
  };
  const searchApp = createApp(async () => true, { search });

  const ok = await searchApp.request(
    "/api/v1/search?q=rtx&type=hardware&limit=5&offset=2",
  );
  expect(ok.status).toBe(200);
  expect(await ok.json()).toMatchObject({
    query: "rtx",
    total: 1,
    limit: 5,
    offset: 2,
  });
  expect(calls).toEqual([{ q: "rtx", type: "hardware", limit: 5, offset: 2 }]);

  expect((await searchApp.request("/api/v1/search")).status).toBe(400);
  expect(
    (await searchApp.request("/api/v1/search?q=rtx&type=cpu")).status,
  ).toBe(400);
  expect(
    (await searchApp.request("/api/v1/search?q=rtx&limit=500")).status,
  ).toBe(400);

  const unconfigured = await app.request("/api/v1/search?q=rtx");
  expect(unconfigured.status).toBe(503);
  expect(await unconfigured.json()).toMatchObject({
    error: { code: "SEARCH_UNAVAILABLE" },
  });
});

test("GET /api/v1/status reports dependency health without leaking errors", async () => {
  const healthy = createApp(async () => true, {
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      { name: "meilisearch", required: false, check: async () => true },
      { name: "valkey", required: false, check: async () => true },
    ],
  });
  const okResponse = await healthy.request("/api/v1/status");
  expect(okResponse.status).toBe(200);
  const okBody = await okResponse.json();
  expect(okBody).toMatchObject({ status: "ok" });
  expect(SystemStatusResponse.safeParse(okBody).success).toBe(true);

  const degraded = createApp(async () => true, {
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      {
        name: "meilisearch",
        required: false,
        check: async () => {
          throw new Error("private meili detail");
        },
      },
    ],
  });
  const degradedBody = await (await degraded.request("/api/v1/status")).json();
  expect(degradedBody).toMatchObject({ status: "degraded" });
  expect(JSON.stringify(degradedBody)).not.toContain("private meili detail");

  const unavailable = createApp(async () => true, {
    dependencies: [
      { name: "postgresql", required: true, check: async () => false },
    ],
  });
  expect(
    await (await unavailable.request("/api/v1/status")).json(),
  ).toMatchObject({ status: "unavailable" });
});

test("OpenAPI documents the status endpoint", async () => {
  const response = await app.request("/api/v1/openapi.json");
  const spec = (await response.json()) as {
    paths: Record<string, unknown>;
    components: { schemas: Record<string, unknown> };
  };
  expect(spec.paths["/api/v1/status"]).toBeDefined();
  expect(spec.components.schemas.SystemStatusResponse).toBeDefined();
});

test("requests exceeding the configured timeout fail with 504", async () => {
  const entries: RequestLogEntry[] = [];
  const hanging = createApp(async () => true, {
    search: {
      search: () => new Promise(() => {}),
    },
    requestTimeoutMs: 25,
    rateLimit: { enabled: false },
    requestLogger: (entry) => entries.push(entry),
  });
  const response = await hanging.request("/api/v1/search?q=timeout");
  expect(response.status).toBe(504);
  expect(await response.json()).toMatchObject({
    error: { code: "REQUEST_TIMEOUT" },
  });
  expect(entries.at(-1)).toMatchObject({
    path: "/api/v1/search",
    status: 504,
    errorCode: "REQUEST_TIMEOUT",
  });
});

test("request timeout aborts downstream signal cleanly without unhandled rejections", async () => {
  let downstreamAborted = false;
  let unhandledCount = 0;
  const onUnhandled = () => {
    unhandledCount += 1;
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    const timedApp = createApp(async () => true, {
      search: {
        search: (_query, opts) =>
          new Promise((_, reject) => {
            opts?.signal?.addEventListener("abort", () => {
              downstreamAborted = true;
              reject(new Error("aborted downstream"));
            });
          }),
      },
      requestTimeoutMs: 25,
      rateLimit: { enabled: false },
    });
    const response = await timedApp.request("/api/v1/search?q=abort-test");
    expect(response.status).toBe(504);
    await Bun.sleep(25);
    expect(downstreamAborted).toBe(true);
    expect(unhandledCount).toBe(0);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("async rate limiters injected through createLimiter enforce shared quotas", async () => {
  let count = 0;
  const asyncApp = createApp(async () => true, {
    rateLimit: {
      windowMs: 60_000,
      globalMax: 1,
      createLimiter: ({ max }) => ({
        async check() {
          count += 1;
          return {
            allowed: count <= max,
            limit: max,
            remaining: Math.max(0, max - count),
            resetAt: Date.now() + 60_000,
            retryAfterSeconds: 1,
          };
        },
      }),
    },
  });
  expect((await asyncApp.request("/api/v1")).status).toBe(200);
  expect((await asyncApp.request("/api/v1")).status).toBe(429);
});

test("catalog quality endpoint fails closed when unconfigured and returns a validated report", async () => {
  const unavailable = await app.request("/api/v1/catalog/quality");
  expect(unavailable.status).toBe(503);
  expect(await unavailable.json()).toMatchObject({
    error: { code: "QUALITY_UNAVAILABLE" },
  });

  const report = {
    generatedAt: "2026-01-01T00:00:00.000Z",
    published: {
      gpus: 1,
      aiModels: 0,
      modelVariants: 0,
      benchmarks: 0,
      benchmarkResults: 0,
      technologies: 0,
      articles: 0,
      marketObservations: 0,
    },
    completeness: [
      {
        entity: "gpuSpecs",
        records: 1,
        optionalFields: 1,
        populatedOptionalFields: 1,
        optionalCoverage: 1,
        fields: [
          { field: "busWidthBits", optional: true, present: 1, coverage: 1 },
        ],
      },
    ],
    provenance: {
      publishedFields: 1,
      fieldsWithVerifiedProvenance: 1,
      coverage: 1,
      recordsWithFullProvenance: 1,
      recordsChecked: 1,
      activeVerifiedRevisions: 1,
      sources: {
        total: 1,
        official: 1,
        independent: 0,
        aggregator: 0,
        community: 0,
        referencedByActiveRevisions: 1,
      },
    },
    freshness: {
      latestPublishedAt: "2026-01-01T00:00:00.000Z",
      latestVerifiedAt: "2026-01-01T00:00:00.000Z",
      latestSourceRetrievedAt: "2026-01-01T00:00:00.000Z",
      byEntity: [
        { entity: "gpuSpecs", latestPublishedAt: "2026-01-01T00:00:00.000Z" },
      ],
    },
  };
  const qualityApp = createApp(async () => true, {
    quality: {
      async getReport() {
        return report;
      },
    },
  });
  const response = await qualityApp.request("/api/v1/catalog/quality");
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(CatalogQualityReport.safeParse(body).success).toBe(true);
  expect(body).toMatchObject({ published: { gpus: 1 } });
});
