import { expect, test } from "bun:test";
import { HealthResponse } from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import type { CatalogService } from "./services/catalog-service";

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
  expect(spec.components.schemas.CreateRevisionRequest).toBeDefined();
  expect(spec.components.schemas.CatalogModelListResponse).toBeDefined();
  expect(spec.components.schemas.CatalogBenchmarkListResponse).toBeDefined();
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

  // Invalid slugs rejected with 400
  expect(
    (await authedApp.request("/api/v1/catalog/models/INVALID_SLUG")).status,
  ).toBe(400);
  expect(
    (await authedApp.request("/api/v1/catalog/benchmarks/INVALID_SLUG")).status,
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
