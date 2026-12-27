import { expect, test } from "bun:test";
import {
  CatalogQualityReport,
  HealthResponse,
  routes,
  type SearchQuery,
  SystemStatusResponse,
} from "@matrix-base/schemas";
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
    service: "Matrix-Base",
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
  expect(spec.paths["/api/v1/catalog/market-observations"]).toBeDefined();
  expect(
    spec.paths["/api/v1/catalog/market-observations/{slug}"],
  ).toBeDefined();
  expect(spec.paths["/api/v1/search"]).toBeDefined();
  expect(spec.paths["/api/v1/jobs/runs"]).toBeDefined();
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

test("every declared API route is registered on the app", async () => {
  for (const route of Object.values(routes)) {
    const path = route.path.replace(/:(\w+)/g, crypto.randomUUID());
    const response = await app.request(path, { method: route.method });
    expect(response.status).not.toBe(404);
  }
});

test("GET /api/v1/docs serves interactive Scalar API reference HTML", async () => {
  const response = await app.request("/api/v1/docs");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/html");
  const html = await response.text();
  expect(html).toContain("Matrix-Base API Reference");
  expect(html).toContain("/api/v1/openapi.json");
});

test("unknown route returns a JSON 404", async () => {
  const response = await app.request("/missing");
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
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

  // Unauthenticated and unauthorized revision reads/writes fail closed
  expect((await govApp.request("/api/v1/revisions")).status).toBe(401);
  expect((await govApp.request(`/api/v1/revisions/${revisionId}`)).status).toBe(
    401,
  );
  expect(
    (
      await govApp.request("/api/v1/revisions", {
        method: "POST",
      })
    ).status,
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

test("rate limiting rejects excess requests and ignores spoofed forwarded headers", async () => {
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
  const spoofed = await limitedApp.request("/api/v1", {
    headers: { "x-forwarded-for": "203.0.113.10" },
  });
  expect(spoofed.status).toBe(429);

  const keyedApp = createApp(async () => true, {
    rateLimit: { windowMs: 60_000, globalMax: 2, writeMax: 2, authMax: 2 },
    getClientIp: (c) => c.req.header("x-forwarded-for")?.split(",")[0]?.trim(),
  });
  const otherClient = await keyedApp.request("/api/v1", {
    headers: { "x-forwarded-for": "203.0.113.10" },
  });
  expect(otherClient.status).toBe(200);
});

test("request bodies above the configured size limit return 413", async () => {
  const limitedBodyApp = createApp(async () => true, {
    rateLimit: { enabled: false },
  });
  const response = await limitedBodyApp.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "x".repeat(600_000) }),
  });
  expect(response.status).toBe(413);
  expect(await response.json()).toMatchObject({
    error: { code: "PAYLOAD_TOO_LARGE" },
  });
});

test("job run endpoints enforce roles and validation", async () => {
  const adminToken = "jobs-admin-token-1234567890";
  const submitterToken = "jobs-submitter-token-123456";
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
    configured: true,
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
    async *askStream() {
      yield {
        event: "response.completed",
        data: {
          id: "resp-1",
          requestId: "req-1",
          answer: "Grounded answer [1]",
          citations: [],
          grounded: true,
          metrics: { retrievalMs: 1, totalDurationMs: 2 },
        },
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
      motherboards: 0,
      aiModels: 0,
      modelVariants: 0,
      benchmarks: 0,
      benchmarkResults: 0,
      technologies: 0,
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

function parseSseFrames(raw: string): Array<{ event: string; data: unknown }> {
  const frames: Array<{ event: string; data: unknown }> = [];
  for (const block of raw.split("\n\n")) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    let event = "message";
    const dataLines: string[] = [];
    for (const line of trimmed.split("\n")) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length > 0) {
      frames.push({ event, data: JSON.parse(dataLines.join("\n")) });
    }
  }
  return frames;
}

test("POST /api/v1/assistant/stream emits SSE events, anti-buffering headers, metrics, and pre-stream errors", async () => {
  const hit = {
    type: "hardware" as const,
    recordId: crypto.randomUUID(),
    slug: "nvidia-b200-sxm",
    title: "NVIDIA B200 SXM",
    subtitle: "NVIDIA · Blackwell",
    summary: "180 GB HBM3e",
    href: "/hardware/nvidia-b200-sxm",
  };
  let receivedHistoryLen = -1;
  const streamApp = createApp(async () => true, {
    rateLimit: { enabled: false },
    assistant: {
      configured: true,
      async ask() {
        throw new Error("not used");
      },
      async *askStream(_question, opts) {
        receivedHistoryLen = opts?.history?.length ?? 0;
        const reqId = opts?.requestId ?? "req-sse";
        yield {
          event: "response.created",
          data: {
            id: "resp-sse",
            requestId: reqId,
            model: "mlx-vlm:gemma",
            createdAt: new Date().toISOString(),
          },
        };
        yield {
          event: "citations",
          data: {
            requestId: reqId,
            citations: [hit],
            grounded: true,
            validated: false,
          },
        };
        yield {
          event: "response.output_text.delta",
          data: { id: "resp-sse", requestId: reqId, delta: "180 GB " },
          gatewayReceivedAtMs: performance.now(),
        };
        yield {
          event: "response.output_text.delta",
          data: { id: "resp-sse", requestId: reqId, delta: "HBM3e [1]." },
          gatewayReceivedAtMs: performance.now(),
        };
        yield {
          event: "citations",
          data: {
            requestId: reqId,
            citations: [hit],
            grounded: true,
            validated: true,
            referenced: [1],
          },
        };
        yield {
          event: "response.completed",
          data: {
            id: "resp-sse",
            requestId: reqId,
            answer: "180 GB HBM3e [1].",
            citations: [hit],
            grounded: true,
            citationValidation: { valid: true, referenced: [1], invalid: [] },
            metrics: {
              retrievalMs: 5,
              modelFirstTokenMs: 42,
              totalDurationMs: 65,
            },
          },
        };
      },
    },
  });

  // OpenAPI includes /api/v1/assistant/stream
  const spec = (await (
    await streamApp.request("/api/v1/openapi.json")
  ).json()) as {
    paths: Record<string, unknown>;
  };
  expect(spec.paths["/api/v1/assistant/stream"]).toBeDefined();

  // Pre-stream 400 / 503
  expect(
    (
      await streamApp.request("/api/v1/assistant/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "x" }),
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await app.request("/api/v1/assistant/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "What is B200?" }),
      })
    ).status,
  ).toBe(503);

  const res = await streamApp.request("/api/v1/assistant/stream", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-request-id": "req-stream-test-1",
    },
    body: JSON.stringify({
      question: "What memory does B200 have?",
      history: [{ role: "user", content: "Tell me about B200" }],
    }),
  });
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("text/event-stream");
  expect(res.headers.get("cache-control")).toBe("no-cache, no-transform");
  expect(res.headers.get("x-accel-buffering")).toBe("no");
  expect(res.headers.get("x-request-id")).toBe("req-stream-test-1");
  expect(receivedHistoryLen).toBe(1);

  const frames = parseSseFrames(await res.text());
  expect(frames.map((f) => f.event)).toEqual([
    "response.created",
    "citations",
    "response.output_text.delta",
    "response.output_text.delta",
    "citations",
    "response.completed",
  ]);
  const completed = frames.at(-1)?.data as {
    metrics: { baseFirstDeltaForwardMs?: number; modelFirstTokenMs?: number };
  };
  expect(completed.metrics.modelFirstTokenMs).toBe(42);
  expect(typeof completed.metrics.baseFirstDeltaForwardMs).toBe("number");
  expect(completed.metrics.baseFirstDeltaForwardMs ?? 999).toBeLessThan(100);
});

test("POST /api/v1/assistant/stream propagates disconnect abort, enforces timeout, and shares assistant rate limit", async () => {
  let upstreamAborted = false;
  const liveApp = createApp(async () => true, {
    rateLimit: { enabled: false },
    assistant: {
      configured: true,
      async ask() {
        throw new Error("not used");
      },
      async *askStream(_question, opts) {
        opts?.signal?.addEventListener("abort", () => {
          upstreamAborted = true;
        });
        yield {
          event: "response.output_text.delta",
          data: { id: "d1", requestId: opts?.requestId ?? "d1", delta: "hi " },
          gatewayReceivedAtMs: performance.now(),
        };
        await Bun.sleep(5_000);
      },
    },
  });

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: liveApp.fetch,
  });
  try {
    const controller = new AbortController();
    const res = await fetch(`${server.url.href}api/v1/assistant/stream`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: "Wait forever please?" }),
      signal: controller.signal,
    });
    expect(res.status).toBe(200);
    const reader = res.body?.getReader();
    expect(reader).toBeDefined();
    await reader?.read();
    const abortStart = performance.now();
    controller.abort();
    await reader?.cancel().catch(() => undefined);
    await Bun.sleep(80);
    expect(upstreamAborted).toBe(true);
    expect(performance.now() - abortStart).toBeLessThan(1_000);
  } finally {
    server.stop(true);
  }

  // Stream timeout emits response.failed with AI_TIMEOUT
  const timeoutApp = createApp(async () => true, {
    requestTimeoutMs: 40,
    rateLimit: { enabled: false },
    assistant: {
      configured: true,
      async ask() {
        throw new Error("not used");
      },
      async *askStream(_question, opts) {
        yield {
          event: "response.output_text.delta",
          data: {
            id: "t1",
            requestId: opts?.requestId ?? "t1",
            delta: "start",
          },
          gatewayReceivedAtMs: performance.now(),
        };
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 2_000);
          opts?.signal?.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              resolve(undefined);
            },
            { once: true },
          );
        });
      },
    },
  });
  const timeoutRes = await timeoutApp.request("/api/v1/assistant/stream", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "Timeout test question" }),
  });
  const timeoutFrames = parseSseFrames(await timeoutRes.text());
  expect(timeoutFrames.at(-1)).toMatchObject({
    event: "response.failed",
    data: { code: "AI_TIMEOUT", retryable: true },
  });

  // Rate limit applies assistantLimiter to /api/v1/assistant/stream
  const limitedApp = createApp(async () => true, {
    rateLimit: { enabled: true, assistantMax: 1, globalMax: 10 },
    assistant: {
      configured: true,
      async ask() {
        throw new Error("not used");
      },
      async *askStream(_question, opts) {
        yield {
          event: "response.completed",
          data: {
            id: "rl1",
            requestId: opts?.requestId ?? "rl1",
            answer: "ok [1]",
            citations: [],
            grounded: true,
            metrics: { retrievalMs: 0, totalDurationMs: 1 },
          },
        };
      },
    },
  });
  const first = await limitedApp.request("/api/v1/assistant/stream", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "First question" }),
  });
  expect(first.status).toBe(200);
  await first.text();
  const second = await limitedApp.request("/api/v1/assistant/stream", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "Second question" }),
  });
  expect(second.status).toBe(429);
});
