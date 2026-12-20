import {
  buildOpenApiDocument,
  CreateRevisionRequest,
  HealthResponse,
  PublishRecordRequest,
  ReviewDecisionRequest,
  RevisionQuery,
  SearchQuery,
  SlugParam,
  UuidParam,
} from "@matrixbase/schemas";
import { Scalar } from "@scalar/hono-api-reference";
import { type Context, Hono } from "hono";
import { type ActorResolver, requireRole } from "./auth";
import { ServiceError } from "./errors";
import type { CatalogService } from "./services/catalog-service";
import type { SearchService } from "./services/search-service";

export interface AppOptions {
  catalog?: CatalogService;
  search?: SearchService;
  resolveActor?: ActorResolver;
  authHandler?: (request: Request) => Promise<Response>;
}

interface SafeParser<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | {
        success: false;
        error: { issues: { path: PropertyKey[]; message: string }[] };
      };
}

async function parseJsonBody<T>(c: Context, schema: SafeParser<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ServiceError(
      400,
      "INVALID_JSON",
      "Request body must be valid JSON",
    );
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ServiceError(
      400,
      "VALIDATION_ERROR",
      "Request payload failed validation",
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return parsed.data;
}

function requireCatalog(catalog: CatalogService | undefined): CatalogService {
  if (!catalog) {
    throw new ServiceError(
      503,
      "SERVICE_UNAVAILABLE",
      "Catalog storage is not configured",
    );
  }
  return catalog;
}

export function createApp(
  probe: () => Promise<boolean>,
  options: AppOptions = {},
) {
  const resolveActor: ActorResolver = options.resolveActor ?? (() => null);
  const openApiDocument = buildOpenApiDocument();

  const app = new Hono()
    .get("/ready", async (c) => {
      try {
        if (await probe()) return c.json({ status: "ready" } as const, 200);
      } catch {
        // Never expose driver details to clients.
      }
      return c.json({ status: "unavailable" } as const, 503);
    })
    .get("/health", (c) =>
      c.json(HealthResponse.parse({ status: "ok", service: "matrixbase-api" })),
    )
    .get("/api/v1", (c) => c.json({ service: "MatrixBase", version: "v1" }))
    .get("/api/v1/openapi.json", (c) => c.json(openApiDocument))
    .get(
      "/api/v1/docs",
      Scalar({
        url: "/api/v1/openapi.json",
        pageTitle: "MatrixBase API Reference",
      }),
    )
    .on(["GET", "POST"], "/api/auth/*", async (c) => {
      if (!options.authHandler) {
        throw new ServiceError(
          503,
          "AUTH_UNAVAILABLE",
          "Better Auth service is not configured",
        );
      }
      return options.authHandler(c.req.raw);
    })
    .get("/api/v1/auth/me", async (c) => {
      const actor = await resolveActor(c);
      if (!actor) {
        return c.json({ authenticated: false } as const, 200);
      }
      return c.json(
        {
          authenticated: true,
          actor: {
            actorId: actor.actorId,
            role: actor.role,
            authMethod: actor.authMethod ?? "bearer",
            ...(actor.email ? { email: actor.email } : {}),
            ...(actor.name ? { name: actor.name } : {}),
          },
        } as const,
        200,
      );
    })
    .get("/api/v1/revisions", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const rawQuery = {
        ...(c.req.query("entity") ? { entity: c.req.query("entity") } : {}),
        ...(c.req.query("recordId")
          ? { recordId: c.req.query("recordId") }
          : {}),
        ...(c.req.query("field") ? { field: c.req.query("field") } : {}),
        ...(c.req.query("status") ? { status: c.req.query("status") } : {}),
      };
      const parsed = RevisionQuery.safeParse(rawQuery);
      if (!parsed.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid query parameters",
        );
      }
      const items = await catalog.listRevisions(parsed.data);
      return c.json({ items }, 200);
    })
    .post("/api/v1/revisions", async (c) => {
      await requireRole(c, resolveActor, ["submitter", "reviewer", "admin"]);
      const catalog = requireCatalog(options.catalog);
      const body = await parseJsonBody(c, CreateRevisionRequest);
      const created = await catalog.submitRevision(body);
      return c.json(created, 201);
    })
    .get("/api/v1/revisions/:id", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Revision ID must be a valid UUID",
        );
      }
      const revision = await catalog.getRevision(parsedId.data);
      return c.json(revision, 200);
    })
    .post("/api/v1/revisions/:id/review", async (c) => {
      const reviewer = await requireRole(c, resolveActor, [
        "reviewer",
        "admin",
      ]);
      const catalog = requireCatalog(options.catalog);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Revision ID must be a valid UUID",
        );
      }
      const decision = await parseJsonBody(c, ReviewDecisionRequest);
      const updated = await catalog.reviewRevision(
        parsedId.data,
        decision,
        reviewer,
      );
      return c.json(updated, 200);
    })
    .post("/api/v1/publish", async (c) => {
      await requireRole(c, resolveActor, ["reviewer", "admin"]);
      const catalog = requireCatalog(options.catalog);
      const body = await parseJsonBody(c, PublishRecordRequest);
      const published = await catalog.publishRecord(body.entity, body.recordId);
      return c.json(published, 200);
    })
    .get("/api/v1/catalog/gpus", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogGpus();
      return c.json({ items }, 200);
    })
    .get("/api/v1/catalog/gpus/:slug", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const parsedSlug = SlugParam.safeParse(c.req.param("slug"));
      if (!parsedSlug.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid GPU slug format",
        );
      }
      const item = await catalog.getCatalogGpuBySlug(parsedSlug.data);
      return c.json(item, 200);
    })
    .get("/api/v1/catalog/models", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogModels();
      return c.json({ items }, 200);
    })
    .get("/api/v1/catalog/models/:slug", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const parsedSlug = SlugParam.safeParse(c.req.param("slug"));
      if (!parsedSlug.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid AI model slug format",
        );
      }
      const item = await catalog.getCatalogModelBySlug(parsedSlug.data);
      return c.json(item, 200);
    })
    .get("/api/v1/catalog/benchmarks", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogBenchmarks();
      return c.json({ items }, 200);
    })
    .get("/api/v1/catalog/benchmarks/:slug", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const parsedSlug = SlugParam.safeParse(c.req.param("slug"));
      if (!parsedSlug.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid benchmark slug format",
        );
      }
      const item = await catalog.getCatalogBenchmarkBySlug(parsedSlug.data);
      return c.json(item, 200);
    })
    .get("/api/v1/catalog/technologies", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogTechnologies();
      return c.json({ items }, 200);
    })
    .get("/api/v1/catalog/technologies/:slug", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const parsedSlug = SlugParam.safeParse(c.req.param("slug"));
      if (!parsedSlug.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid technology slug format",
        );
      }
      const item = await catalog.getCatalogTechnologyBySlug(parsedSlug.data);
      return c.json(item, 200);
    })
    .get("/api/v1/catalog/articles", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogArticles();
      return c.json({ items }, 200);
    })
    .get("/api/v1/catalog/articles/:slug", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const parsedSlug = SlugParam.safeParse(c.req.param("slug"));
      if (!parsedSlug.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid article slug format",
        );
      }
      const item = await catalog.getCatalogArticleBySlug(parsedSlug.data);
      return c.json(item, 200);
    })
    .get("/api/v1/catalog/market-observations", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogMarketObservations();
      return c.json({ items }, 200);
    })
    .get("/api/v1/catalog/market-observations/:slug", async (c) => {
      const catalog = requireCatalog(options.catalog);
      const parsedSlug = SlugParam.safeParse(c.req.param("slug"));
      if (!parsedSlug.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid market observation slug format",
        );
      }
      const item = await catalog.getCatalogMarketObservationBySlug(
        parsedSlug.data,
      );
      return c.json(item, 200);
    })
    .get("/api/v1/search", async (c) => {
      const rawQuery = {
        ...(c.req.query("q") !== undefined ? { q: c.req.query("q") } : {}),
        ...(c.req.query("type") !== undefined
          ? { type: c.req.query("type") }
          : {}),
        ...(c.req.query("limit") !== undefined
          ? { limit: c.req.query("limit") }
          : {}),
        ...(c.req.query("offset") !== undefined
          ? { offset: c.req.query("offset") }
          : {}),
      };
      const parsed = SearchQuery.safeParse(rawQuery);
      if (!parsed.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid search query parameters",
        );
      }
      if (!options.search) {
        throw new ServiceError(
          503,
          "SEARCH_UNAVAILABLE",
          "Search service is not configured",
        );
      }
      const result = await options.search.search(parsed.data);
      return c.json(result, 200);
    });

  app.onError((err, c) => {
    if (err instanceof ServiceError) {
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            ...(err.details !== undefined ? { details: err.details } : {}),
          },
        },
        err.status,
      );
    }
    return c.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected server error occurred",
        },
      },
      500,
    );
  });

  app.notFound((c) =>
    c.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404),
  );

  return app;
}
export type AppType = ReturnType<typeof createApp>;
