import { expect, test } from "bun:test";
import {
  CatalogQualityReport,
  type CreateSubmissionRequest,
  CreateSubmissionResponse,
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
import type {
  AuditService,
  CommentService,
} from "./services/collaboration-service";
import type { EvidenceService } from "./services/evidence-service";
import type { JobRunReader } from "./services/job-queue";
import type { SearchService } from "./services/search-service";
import type { SemanticSearchService } from "./services/semantic-service";
import type { SubmissionService } from "./services/submission-service";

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
  expect(spec.paths["/api/v1/revisions"]).toBeDefined();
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
  expect(spec.paths["/api/v1/catalog/articles"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/articles/{slug}"]).toBeDefined();
  expect(spec.paths["/api/v1/catalog/market-observations"]).toBeDefined();
  expect(
    spec.paths["/api/v1/catalog/market-observations/{slug}"],
  ).toBeDefined();
  expect(spec.paths["/api/v1/search"]).toBeDefined();
  expect(spec.paths["/api/v1/revisions/{id}/evidence"]).toBeDefined();
  expect(spec.paths["/api/v1/evidence/{id}"]).toBeDefined();
  expect(spec.paths["/api/v1/jobs/runs"]).toBeDefined();
  expect(spec.paths["/api/v1/revisions/{id}/comments"]).toBeDefined();
  expect(spec.paths["/api/v1/audit"]).toBeDefined();
  expect(spec.paths["/api/v1/search/semantic"]).toBeDefined();
  expect(spec.paths["/api/v1/assistant"]).toBeDefined();
  expect(spec.components.schemas.CreateRevisionRequest).toBeDefined();
  expect(spec.components.schemas.CatalogQualityReport).toBeDefined();
  expect(spec.components.schemas.CatalogModelListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogBenchmarkListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogArticleListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogTechnologyItem).toBeDefined();
  expect(spec.components.schemas.SearchResponse).toBeDefined();
  expect(spec.components.schemas.EvidenceArtifact).toBeDefined();
  expect(spec.components.schemas.JobRunListResponse).toBeDefined();
  expect(spec.components.schemas.RevisionComment).toBeDefined();
  expect(spec.components.schemas.AuditEventListResponse).toBeDefined();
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

test("write, review and publish endpoints enforce fail-closed authentication and roles", async () => {
  const submitterToken = "submitter-token-123456";
  const reviewerToken = "reviewer-token-1234567";
  const stubCatalog: CatalogService = {
    async submitRevision() {
      throw new Error("not expected");
    },
    async reviewRevision() {
      throw new Error("not expected");
    },
    async publishRecord() {
      throw new Error("not expected");
    },
    async listRevisions() {
      return [];
    },
    async getRevision() {
      throw new Error("not expected");
    },
    async listCatalogGpus() {
      return [];
    },
    async getCatalogGpuBySlug() {
      throw new Error("not expected");
    },
    async listCatalogModels() {
      return [];
    },
    async getCatalogModelBySlug() {
      throw new Error("not expected");
    },
    async listCatalogBenchmarks() {
      return [];
    },
    async getCatalogBenchmarkBySlug() {
      throw new Error("not expected");
    },
    async listCatalogTechnologies() {
      return [];
    },
    async getCatalogTechnologyBySlug() {
      throw new Error("not expected");
    },
    async listCatalogArticles() {
      return [];
    },
    async getCatalogArticleBySlug() {
      throw new Error("not expected");
    },
    async listCatalogMarketObservations() {
      return [];
    },
    async getCatalogMarketObservationBySlug() {
      throw new Error("not expected");
    },
  };

  const authedApp = createApp(async () => true, {
    catalog: stubCatalog,
    resolveActor: createBearerActorResolver(
      JSON.stringify({
        [submitterToken]: { actorId: crypto.randomUUID(), role: "submitter" },
        [reviewerToken]: { actorId: crypto.randomUUID(), role: "reviewer" },
      }),
    ),
  });

  // Unauthenticated requests are rejected with 401
  const unauthSubmit = await authedApp.request("/api/v1/revisions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  expect(unauthSubmit.status).toBe(401);

  const unauthPublish = await authedApp.request("/api/v1/publish", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      entity: "manufacturer",
      recordId: crypto.randomUUID(),
    }),
  });
  expect(unauthPublish.status).toBe(401);

  // Submitter cannot review or publish (403)
  const submitterReview = await authedApp.request(
    `/api/v1/revisions/${crypto.randomUUID()}/review`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "verify" }),
    },
  );
  expect(submitterReview.status).toBe(403);

  const submitterPublish = await authedApp.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      entity: "manufacturer",
      recordId: crypto.randomUUID(),
    }),
  });
  expect(submitterPublish.status).toBe(403);

  // Client attempting to forge review status on submit is rejected with 400
  const forgedStatus = await authedApp.request("/api/v1/revisions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      entity: "manufacturer",
      recordId: crypto.randomUUID(),
      field: "name",
      value: "Fixture",
      rawValue: "Fixture",
      status: "verified",
      source: {
        id: crypto.randomUUID(),
        kind: "official",
        publisher: "Fixture",
        url: "https://example.org",
        retrievedAt: "2026-01-01T00:00:00Z",
        locator: "Header",
      },
    }),
  });
  expect(forgedStatus.status).toBe(400);

  // Public catalog returns honest empty state
  const gpus = await authedApp.request("/api/v1/catalog/gpus");
  expect(gpus.status).toBe(200);
  expect(await gpus.json()).toEqual({ items: [] });

  const models = await authedApp.request("/api/v1/catalog/models");
  expect(models.status).toBe(200);
  expect(await models.json()).toEqual({ items: [] });

  const benchmarks = await authedApp.request("/api/v1/catalog/benchmarks");
  expect(benchmarks.status).toBe(200);
  expect(await benchmarks.json()).toEqual({ items: [] });

  const technologies = await authedApp.request("/api/v1/catalog/technologies");
  expect(technologies.status).toBe(200);
  expect(await technologies.json()).toEqual({ items: [] });

  const articles = await authedApp.request("/api/v1/catalog/articles");
  expect(articles.status).toBe(200);
  expect(await articles.json()).toEqual({ items: [] });

  const observations = await authedApp.request(
    "/api/v1/catalog/market-observations",
  );
  expect(observations.status).toBe(200);
  expect(await observations.json()).toEqual({ items: [] });

  // Invalid slugs rejected with 400
  expect(
    (await authedApp.request("/api/v1/catalog/models/INVALID_SLUG")).status,
  ).toBe(400);
  expect(
    (await authedApp.request("/api/v1/catalog/benchmarks/INVALID_SLUG")).status,
  ).toBe(400);
  expect(
    (await authedApp.request("/api/v1/catalog/articles/INVALID_SLUG")).status,
  ).toBe(400);
  expect(
    (
      await authedApp.request(
        "/api/v1/catalog/market-observations/INVALID_SLUG",
      )
    ).status,
  ).toBe(400);

  // Auth actor introspection endpoint
  const unauthMe = await authedApp.request("/api/v1/auth/me");
  expect(unauthMe.status).toBe(200);
  expect(await unauthMe.json()).toEqual({ authenticated: false });

  const reviewerMe = await authedApp.request("/api/v1/auth/me", {
    headers: { authorization: `Bearer ${reviewerToken}` },
  });
  expect(reviewerMe.status).toBe(200);
  expect(await reviewerMe.json()).toMatchObject({
    authenticated: true,
    actor: { role: "reviewer", authMethod: "bearer" },
  });

  // Unconfigured Better Auth fails closed with 503
  const unconfiguredAuth = await authedApp.request("/api/auth/get-session");
  expect(unconfiguredAuth.status).toBe(503);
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

test("revision comments and audit query endpoints enforce roles and validation", async () => {
  const submitterToken = "comment-submitter-token-1234";
  const reviewerToken = "comment-reviewer-token-1234";
  const submitterId = crypto.randomUUID();
  const reviewerId = crypto.randomUUID();
  const revisionId = crypto.randomUUID();
  const comment = {
    id: crypto.randomUUID(),
    revisionId,
    authorId: submitterId,
    authorRole: "submitter" as const,
    body: "Please check the table footer",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const auditInputs: Parameters<AuditService["append"]>[0][] = [];
  const comments: CommentService = {
    async listByRevision(id) {
      return id === revisionId ? [comment] : [];
    },
    async create(id, body, author) {
      return { ...comment, revisionId: id, body, authorId: author.actorId };
    },
  };
  const audit: AuditService = {
    async append(input) {
      auditInputs.push(input);
      return {
        id: crypto.randomUUID(),
        ...input,
        createdAt: "2026-01-01T00:00:00.000Z",
      };
    },
    async list(query) {
      return [
        {
          id: crypto.randomUUID(),
          actorId: reviewerId,
          actorRole: "reviewer",
          action: query.action ?? "record.publish",
          targetType: "technology",
          targetId: query.targetId ?? revisionId,
          summary: "Published technology",
          createdAt: "2026-01-02T00:00:00.000Z",
        },
      ];
    },
  };
  const collabApp = createApp(async () => true, {
    comments,
    audit,
    resolveActor: createBearerActorResolver(
      JSON.stringify({
        [submitterToken]: { actorId: submitterId, role: "submitter" },
        [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
      }),
    ),
  });

  const publicList = await collabApp.request(
    `/api/v1/revisions/${revisionId}/comments`,
  );
  expect(publicList.status).toBe(200);
  expect(await publicList.json()).toEqual({ items: [comment] });

  expect(
    (
      await collabApp.request(`/api/v1/revisions/${revisionId}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: "hello" }),
      })
    ).status,
  ).toBe(401);

  const created = await collabApp.request(
    `/api/v1/revisions/${revisionId}/comments`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ body: "  Please check the table footer  " }),
    },
  );
  expect(created.status).toBe(201);
  expect(await created.json()).toMatchObject({
    body: "Please check the table footer",
  });
  expect(auditInputs[0]).toMatchObject({
    actorId: submitterId,
    actorRole: "submitter",
    action: "comment.create",
    targetType: "revision",
    targetId: revisionId,
  });

  expect(
    (
      await collabApp.request(`/api/v1/revisions/${revisionId}/comments`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${submitterToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ body: "   " }),
      })
    ).status,
  ).toBe(400);

  expect((await collabApp.request("/api/v1/audit")).status).toBe(401);
  expect(
    (
      await collabApp.request("/api/v1/audit", {
        headers: { authorization: `Bearer ${submitterToken}` },
      })
    ).status,
  ).toBe(403);
  const auditResponse = await collabApp.request(
    "/api/v1/audit?action=record.publish&limit=5",
    { headers: { authorization: `Bearer ${reviewerToken}` } },
  );
  expect(auditResponse.status).toBe(200);
  expect(await auditResponse.json()).toMatchObject({
    items: [{ action: "record.publish", actorId: reviewerId }],
  });
  expect(
    (
      await collabApp.request("/api/v1/audit?limit=500", {
        headers: { authorization: `Bearer ${reviewerToken}` },
      })
    ).status,
  ).toBe(400);
});

test("evidence and job run endpoints enforce roles and response headers", async () => {
  const submitterToken = "evidence-submitter-token-1234";
  const adminToken = "evidence-admin-token-12345678";
  const revisionId = crypto.randomUUID();
  const artifact = {
    id: crypto.randomUUID(),
    revisionId,
    sha256: "a".repeat(64),
    byteSize: 5,
    mediaType: "text/plain",
    originalFilename: "note.txt",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const uploads: {
    revisionId: string;
    mediaType: string;
    filename?: string;
  }[] = [];
  const evidence: EvidenceService = {
    async upload(id, input) {
      uploads.push({
        revisionId: id,
        mediaType: input.mediaType,
        ...(input.filename ? { filename: input.filename } : {}),
      });
      return artifact;
    },
    async listByRevision(id) {
      return id === revisionId ? [artifact] : [];
    },
    async get(id) {
      if (id !== artifact.id) {
        throw new ServiceError(404, "EVIDENCE_NOT_FOUND", "Not found");
      }
      return { artifact, bytes: new TextEncoder().encode("hello") };
    },
  };
  const runQueries: unknown[] = [];
  const jobRuns: JobRunReader = {
    async list(query) {
      runQueries.push(query);
      return [];
    },
  };
  const authedApp = createApp(async () => true, {
    evidence,
    jobRuns,
    resolveActor: createBearerActorResolver(
      JSON.stringify({
        [submitterToken]: { actorId: crypto.randomUUID(), role: "submitter" },
        [adminToken]: { actorId: crypto.randomUUID(), role: "admin" },
      }),
    ),
  });

  expect(
    (
      await authedApp.request(`/api/v1/revisions/${revisionId}/evidence`, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "hello",
      })
    ).status,
  ).toBe(401);

  const uploaded = await authedApp.request(
    `/api/v1/revisions/${revisionId}/evidence?filename=note.txt`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "text/plain; charset=utf-8",
        "content-length": "5",
      },
      body: "hello",
    },
  );
  expect(uploaded.status).toBe(201);
  expect(await uploaded.json()).toEqual(artifact);
  expect(uploads).toEqual([
    { revisionId, mediaType: "text/plain", filename: "note.txt" },
  ]);

  const list = await authedApp.request(
    `/api/v1/revisions/${revisionId}/evidence`,
  );
  expect(list.status).toBe(200);
  expect(await list.json()).toEqual({ items: [artifact] });

  const download = await authedApp.request(`/api/v1/evidence/${artifact.id}`);
  expect(download.status).toBe(200);
  expect(download.headers.get("content-type")).toBe("text/plain");
  expect(download.headers.get("x-content-type-options")).toBe("nosniff");
  expect(download.headers.get("content-disposition")).toContain("note.txt");
  expect(await download.text()).toBe("hello");

  expect((await authedApp.request("/api/v1/evidence/not-a-uuid")).status).toBe(
    400,
  );
  expect(
    (await authedApp.request(`/api/v1/evidence/${crypto.randomUUID()}`)).status,
  ).toBe(404);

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

  const unconfigured = createApp(async () => true);
  expect(
    (await unconfigured.request(`/api/v1/evidence/${artifact.id}`)).status,
  ).toBe(503);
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

test("batch submission endpoint enforces auth, validation and status codes", async () => {
  const submitterToken = "submission-submitter-token-1234";
  const submitterId = crypto.randomUUID();
  const source = {
    id: crypto.randomUUID(),
    kind: "official" as const,
    publisher: "Fixture Publisher",
    url: "https://example.org/fixture",
    retrievedAt: "2026-01-01T00:00:00.000Z",
    locator: "Table 1",
  };
  const validBody = {
    idempotencyKey: "submission-test-key-0001",
    entity: "technology" as const,
    fields: [
      { field: "name", value: "Fixture Tech" },
      { field: "slug", value: "fixture-tech" },
      { field: "category", value: "Interconnect" },
      { field: "summary", value: "Fixture summary" },
    ],
    source,
  };
  const submittedInputs: CreateSubmissionRequest[] = [];
  let replay = false;
  const submissions: SubmissionService = {
    async submit(input) {
      submittedInputs.push(input);
      const recordId = crypto.randomUUID();
      return {
        submissionId: crypto.randomUUID(),
        idempotencyKey: input.idempotencyKey,
        entity: input.entity,
        recordId,
        sourceId: input.source.id,
        revisions: input.fields.map((entry) => ({
          id: crypto.randomUUID(),
          entity: input.entity,
          recordId,
          field: entry.field,
          value: entry.value,
          source,
          rawValue: entry.rawValue ?? String(entry.value),
          review: { status: "pending" as const },
        })),
        replayed: replay,
      };
    },
  };
  const resolveActor = createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
    }),
  );
  const submissionApp = createApp(async () => true, {
    submissions,
    resolveActor,
  });

  const unauthenticated = await submissionApp.request("/api/v1/submissions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(validBody),
  });
  expect(unauthenticated.status).toBe(401);

  const unavailable = await createApp(async () => true, {
    resolveActor,
  }).request("/api/v1/submissions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(validBody),
  });
  expect(unavailable.status).toBe(503);
  expect(await unavailable.json()).toMatchObject({
    error: { code: "SUBMISSIONS_UNAVAILABLE" },
  });

  const invalid = await submissionApp.request("/api/v1/submissions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      ...validBody,
      fields: [
        { field: "name", value: "Fixture Tech" },
        { field: "name", value: "Duplicate" },
      ],
    }),
  });
  expect(invalid.status).toBe(400);

  const created = await submissionApp.request("/api/v1/submissions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(validBody),
  });
  expect(created.status).toBe(201);
  expect(CreateSubmissionResponse.safeParse(await created.json()).success).toBe(
    true,
  );
  expect(submittedInputs).toHaveLength(1);
  expect(submittedInputs[0]?.fields.map((entry) => entry.field)).toEqual([
    "name",
    "slug",
    "category",
    "summary",
  ]);

  replay = true;
  const replayed = await submissionApp.request("/api/v1/submissions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(validBody),
  });
  expect(replayed.status).toBe(200);
  const replayedBody = CreateSubmissionResponse.parse(await replayed.json());
  expect(replayedBody.replayed).toBe(true);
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
