import { expect, test } from "bun:test";
import { HealthResponse, type SearchQuery } from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { ServiceError } from "./errors";
import type { CatalogService } from "./services/catalog-service";
import type { EvidenceService } from "./services/evidence-service";
import type { JobRunReader } from "./services/job-queue";
import type { SearchService } from "./services/search-service";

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
  expect(spec.components.schemas.CreateRevisionRequest).toBeDefined();
  expect(spec.components.schemas.CatalogModelListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogBenchmarkListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogArticleListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogTechnologyItem).toBeDefined();
  expect(spec.components.schemas.SearchResponse).toBeDefined();
  expect(spec.components.schemas.EvidenceArtifact).toBeDefined();
  expect(spec.components.schemas.JobRunListResponse).toBeDefined();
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
