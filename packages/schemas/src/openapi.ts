import { z } from "zod";
import {
  ApiErrorResponse,
  AssistantAnswer,
  AssistantHistoryMessage,
  AssistantQuestion,
  AuthActorResponse,
  CatalogBenchmarkItem,
  CatalogBenchmarkListResponse,
  CatalogCpuItem,
  CatalogCpuListResponse,
  CatalogGpuItem,
  CatalogGpuListResponse,
  CatalogMarketObservationItem,
  CatalogMarketObservationListResponse,
  CatalogModelItem,
  CatalogModelListResponse,
  CatalogMotherboardItem,
  CatalogMotherboardListResponse,
  CatalogQualityReport,
  CatalogTechnologyItem,
  CatalogTechnologyListResponse,
  CreateRevisionRequest,
  HealthResponse,
  JobRunListResponse,
  JobRunQuery,
  PublishRecordRequest,
  PublishRecordResponse,
  ReviewDecisionRequest,
  RevisionListResponse,
  RevisionQuery,
  SearchQuery,
  SearchResponse,
  SemanticSearchResponse,
  SlugParam,
  SystemStatusResponse,
  UuidParam,
} from "./api";
import {
  DataRevision,
  DataSource,
  domainEntities,
  JsonValue,
  ProductFamily,
} from "./domain";

function toSchema(schema: z.ZodType) {
  const { $schema, ...definition } = z.toJSONSchema(schema, {
    target: "draft-2020-12",
    unrepresentable: "any",
  });
  return definition;
}

function buildComponents() {
  const registry = z.registry<{ id: string }>();
  for (const [id, schema] of Object.entries(contractSchemas))
    registry.add(schema, { id });
  for (const [key, schema] of Object.entries(domainEntities))
    registry.add(schema, { id: key.charAt(0).toUpperCase() + key.slice(1) });
  const { schemas } = z.toJSONSchema(registry, {
    target: "draft-2020-12",
    unrepresentable: "any",
    uri: (id) => `#/components/schemas/${id}`,
  });
  return Object.fromEntries(
    Object.entries(schemas).map(([name, { $schema, $id, ...schema }]) => [
      name,
      schema,
    ]),
  );
}

export const contractSchemas = {
  JsonValue,
  ProductFamily,
  DataSource,
  HealthResponse,
  ApiErrorResponse,
  AuthActorResponse,
  DataRevision,
  CreateRevisionRequest,
  ReviewDecisionRequest,
  PublishRecordRequest,
  PublishRecordResponse,
  RevisionListResponse,
  CatalogGpuItem,
  CatalogQualityReport,
  CatalogGpuListResponse,
  CatalogCpuItem,
  CatalogCpuListResponse,
  CatalogMotherboardItem,
  CatalogMotherboardListResponse,
  CatalogModelItem,
  CatalogModelListResponse,
  CatalogBenchmarkItem,
  CatalogBenchmarkListResponse,
  CatalogTechnologyItem,
  CatalogTechnologyListResponse,
  CatalogMarketObservationItem,
  CatalogMarketObservationListResponse,
  SearchResponse,
  JobRunListResponse,
  SemanticSearchResponse,
  AssistantHistoryMessage,
  AssistantQuestion,
  AssistantAnswer,
  SystemStatusResponse,
};
type SchemaName = keyof typeof contractSchemas;
const params = { id: UuidParam, slug: SlugParam };
type Route = {
  method: "GET" | "POST";
  path: string;
  summary: string;
  response?: SchemaName;
  description?: string;
  body?: SchemaName;
  query?: z.ZodObject;
  auth?: boolean;
  errors?: readonly number[];
  status?: 201;
  stream?: boolean;
};
export const routes = {
  health: {
    method: "GET",
    path: "/health",
    summary: "Process liveness check",
    response: "HealthResponse",
  },
  ready: {
    method: "GET",
    path: "/ready",
    summary: "Database and pgvector readiness check",
    errors: [503],
  },
  status: {
    method: "GET",
    path: "/api/v1/status",
    summary:
      "Live dependency status for PostgreSQL, Meilisearch, Valkey and Matrix-Agent",
    response: "SystemStatusResponse",
  },
  version: { method: "GET", path: "/api/v1", summary: "API version metadata" },
  specification: {
    method: "GET",
    path: "/api/v1/openapi.json",
    summary: "OpenAPI 3.1 specification",
  },
  docs: {
    method: "GET",
    path: "/api/v1/docs",
    summary: "Interactive Scalar API reference",
  },
  me: {
    method: "GET",
    path: "/api/v1/auth/me",
    summary: "Inspect current authenticated actor identity and role",
    response: "AuthActorResponse",
  },
  revisions: {
    method: "GET",
    path: "/api/v1/revisions",
    summary: "List field revisions (reviewer/admin)",
    auth: true,
    response: "RevisionListResponse",
    errors: [400, 401, 403],
    query: RevisionQuery,
  },
  submitRevision: {
    method: "POST",
    path: "/api/v1/revisions",
    summary: "Submit a pending field revision with source provenance",
    status: 201,
    auth: true,
    body: "CreateRevisionRequest",
    response: "DataRevision",
    errors: [400, 401, 403, 409],
  },
  revision: {
    method: "GET",
    path: "/api/v1/revisions/:id",
    summary: "Get a single field revision by UUID (authenticated actor)",
    auth: true,
    response: "DataRevision",
    errors: [400, 401, 403, 404],
  },
  review: {
    method: "POST",
    path: "/api/v1/revisions/:id/review",
    summary: "Verify or reject a pending field revision (reviewer/admin)",
    auth: true,
    body: "ReviewDecisionRequest",
    response: "DataRevision",
    errors: [400, 401, 403, 404, 409],
  },
  publish: {
    method: "POST",
    path: "/api/v1/publish",
    summary:
      "Atomically publish an entity from verified revision heads (reviewer/admin)",
    auth: true,
    body: "PublishRecordRequest",
    response: "PublishRecordResponse",
    errors: [400, 401, 403, 422],
  },
  quality: {
    method: "GET",
    path: "/api/v1/catalog/quality",
    summary:
      "Published catalog counts, field completeness, provenance coverage, freshness and derived index consistency",
    response: "CatalogQualityReport",
    errors: [503],
  },
  gpus: {
    method: "GET",
    path: "/api/v1/catalog/gpus",
    summary: "List published GPUs",
    response: "CatalogGpuListResponse",
  },
  gpu: {
    method: "GET",
    path: "/api/v1/catalog/gpus/:slug",
    summary: "Get a published GPU by slug with verified field provenance",
    response: "CatalogGpuItem",
    errors: [400, 404],
  },
  cpus: {
    method: "GET",
    path: "/api/v1/catalog/cpus",
    summary: "List published CPUs",
    response: "CatalogCpuListResponse",
  },
  motherboards: {
    method: "GET",
    path: "/api/v1/catalog/motherboards",
    summary: "List published motherboards",
    response: "CatalogMotherboardListResponse",
  },
  motherboard: {
    method: "GET",
    path: "/api/v1/catalog/motherboards/:slug",
    summary:
      "Get a published motherboard by slug with verified field provenance",
    response: "CatalogMotherboardItem",
    errors: [400, 404],
  },
  models: {
    method: "GET",
    path: "/api/v1/catalog/models",
    summary: "List published AI models and their variants",
    response: "CatalogModelListResponse",
  },
  model: {
    method: "GET",
    path: "/api/v1/catalog/models/:slug",
    summary:
      "Get a published AI model by slug with variants and verified provenance",
    response: "CatalogModelItem",
    errors: [400, 404],
  },
  benchmarks: {
    method: "GET",
    path: "/api/v1/catalog/benchmarks",
    summary: "List published benchmarks and their results",
    response: "CatalogBenchmarkListResponse",
  },
  benchmark: {
    method: "GET",
    path: "/api/v1/catalog/benchmarks/:slug",
    summary:
      "Get a published benchmark by slug with results and verified provenance",
    response: "CatalogBenchmarkItem",
    errors: [400, 404],
  },
  search: {
    method: "GET",
    path: "/api/v1/search",
    summary:
      "Full-text search across published hardware, AI models, technologies and news",
    response: "SearchResponse",
    errors: [400, 503],
    query: SearchQuery,
  },
  jobs: {
    method: "GET",
    path: "/api/v1/jobs/runs",
    summary: "List recent background job run records (admin)",
    auth: true,
    response: "JobRunListResponse",
    errors: [400, 401, 403],
    query: JobRunQuery,
  },
  semantic: {
    method: "GET",
    path: "/api/v1/search/semantic",
    summary:
      "Semantic vector search across published records using pgvector embeddings",
    response: "SemanticSearchResponse",
    errors: [400, 503],
    query: SearchQuery,
  },
  assistant: {
    method: "POST",
    path: "/api/v1/assistant",
    summary:
      "Ask a grounded question answered only from published verified records",
    body: "AssistantQuestion",
    response: "AssistantAnswer",
    errors: [400, 503, 504],
  },
  stream: {
    method: "POST",
    path: "/api/v1/assistant/stream",
    summary: "Stream a grounded assistant answer over Server-Sent Events (SSE)",
    body: "AssistantQuestion",
    stream: true,
    description:
      "Streams response.created, citations, response.output_text.delta, response.completed, response.failed, and response.cancelled events.",
    errors: [400, 429, 503],
  },
  technologies: {
    method: "GET",
    path: "/api/v1/catalog/technologies",
    summary: "List published technologies",
    response: "CatalogTechnologyListResponse",
  },
  technology: {
    method: "GET",
    path: "/api/v1/catalog/technologies/:slug",
    summary:
      "Get a published technology by slug with verified field provenance",
    response: "CatalogTechnologyItem",
    errors: [400, 404],
  },
  observations: {
    method: "GET",
    path: "/api/v1/catalog/market-observations",
    summary: "List published market observations",
    response: "CatalogMarketObservationListResponse",
  },
  observation: {
    method: "GET",
    path: "/api/v1/catalog/market-observations/:slug",
    summary: "Get a published market observation by slug with provenance",
    response: "CatalogMarketObservationItem",
    errors: [400, 404],
  },
} as const satisfies Record<string, Route>;

function jsonContent(name: SchemaName) {
  return {
    "application/json": { schema: { $ref: `#/components/schemas/${name}` } },
  };
}

function operation(route: Route) {
  const parameters: unknown[] = [];
  for (const [, key] of route.path.matchAll(/:(\w+)/g)) {
    if (key !== "slug" && key !== "id")
      throw new Error(`Unknown route parameter: ${key}`);
    parameters.push({
      name: key,
      in: "path",
      required: true,
      schema: toSchema(params[key]),
    });
  }
  if (route.query) {
    const shape: Record<string, z.ZodType> = route.query.shape;
    for (const [name, field] of Object.entries(shape)) {
      parameters.push({
        name,
        in: "query",
        required: !field.isOptional(),
        schema: toSchema(field),
      });
    }
  }
  const responses: Record<string, unknown> = {
    [route.status ?? 200]: {
      description: route.description ?? route.summary,
      ...(route.stream
        ? { content: { "text/event-stream": { schema: { type: "string" } } } }
        : route.response
          ? { content: jsonContent(route.response) }
          : {}),
    },
  };
  for (const status of route.errors ?? []) {
    responses[status] = {
      description: statusText[status] ?? "Request failed",
      ...(route.path === routes.ready.path
        ? {}
        : { content: jsonContent("ApiErrorResponse") }),
    };
  }
  return {
    summary: route.summary,
    ...(route.description ? { description: route.description } : {}),
    ...(route.auth
      ? { security: [{ bearerAuth: [] }, { sessionCookie: [] }] }
      : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(route.body
      ? { requestBody: { required: true, content: jsonContent(route.body) } }
      : {}),
    responses,
  };
}

const statusText: Record<number, string> = {
  400: "Invalid request",
  401: "Authentication required",
  403: "Permission denied",
  404: "Record not found",
  409: "Conflicting submission or review",
  422: "Incomplete or invalid evidence",
  429: "Rate limited",
  503: "Service unavailable",
  504: "Request timed out",
};

function buildPaths() {
  const paths: Record<
    string,
    Record<string, ReturnType<typeof operation>>
  > = {};
  for (const route of Object.values(routes)) {
    const path = route.path.replace(/:(\w+)/g, "{$1}");
    const method = route.method.toLowerCase();
    paths[path] ??= {};
    const entry = paths[path];
    if (entry[method]) throw new Error(`Duplicate route: ${method} ${path}`);
    entry[method] = operation(route);
  }
  return paths;
}
export function buildOpenApiDocument() {
  return {
    openapi: "3.1.0",
    info: {
      title: "Matrix-Base API",
      version: "0.1.0",
      description:
        "Data-driven hardware, AI model, and technology catalog API with field-level provenance.",
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description:
            "Server-issued bearer token mapped to a verified actor identity and role.",
        },
        sessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "better-auth.session_token",
          description:
            "Better Auth HTTP-only session cookie bound to a user session.",
        },
      },
      schemas: buildComponents(),
    },
    paths: buildPaths(),
  };
}
