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
  JobRunListResponse,
  PublishRecordRequest,
  PublishRecordResponse,
  ReviewDecisionRequest,
  RevisionListResponse,
  SearchResponse,
  SemanticSearchResponse,
  SystemStatusResponse,
} from "./api";
import { DataRevision } from "./domain";
import { HealthResponse } from "./index";

function stripInternalDefs(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripInternalDefs);
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.$ref === "string" && record.$ref.startsWith("#/$defs/")) {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (key === "$defs") continue;
    result[key] = stripInternalDefs(entry);
  }
  return result;
}

function toSchema(schema: z.ZodType) {
  return stripInternalDefs(
    z.toJSONSchema(schema, {
      target: "draft-2020-12",
      unrepresentable: "any",
    }),
  );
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
      schemas: {
        HealthResponse: toSchema(HealthResponse),
        ApiErrorResponse: toSchema(ApiErrorResponse),
        AuthActorResponse: toSchema(AuthActorResponse),
        DataRevision: toSchema(DataRevision),
        CreateRevisionRequest: toSchema(CreateRevisionRequest),
        ReviewDecisionRequest: toSchema(ReviewDecisionRequest),
        PublishRecordRequest: toSchema(PublishRecordRequest),
        PublishRecordResponse: toSchema(PublishRecordResponse),
        RevisionListResponse: toSchema(RevisionListResponse),
        CatalogGpuItem: toSchema(CatalogGpuItem),
        CatalogQualityReport: toSchema(CatalogQualityReport),
        CatalogGpuListResponse: toSchema(CatalogGpuListResponse),
        CatalogCpuItem: toSchema(CatalogCpuItem),
        CatalogCpuListResponse: toSchema(CatalogCpuListResponse),
        CatalogMotherboardItem: toSchema(CatalogMotherboardItem),
        CatalogMotherboardListResponse: toSchema(
          CatalogMotherboardListResponse,
        ),
        CatalogModelItem: toSchema(CatalogModelItem),
        CatalogModelListResponse: toSchema(CatalogModelListResponse),
        CatalogBenchmarkItem: toSchema(CatalogBenchmarkItem),
        CatalogBenchmarkListResponse: toSchema(CatalogBenchmarkListResponse),
        CatalogTechnologyItem: toSchema(CatalogTechnologyItem),
        CatalogTechnologyListResponse: toSchema(CatalogTechnologyListResponse),
        CatalogMarketObservationItem: toSchema(CatalogMarketObservationItem),
        CatalogMarketObservationListResponse: toSchema(
          CatalogMarketObservationListResponse,
        ),
        SearchResponse: toSchema(SearchResponse),
        JobRunListResponse: toSchema(JobRunListResponse),
        SemanticSearchResponse: toSchema(SemanticSearchResponse),
        AssistantHistoryMessage: toSchema(AssistantHistoryMessage),
        AssistantQuestion: toSchema(AssistantQuestion),
        AssistantAnswer: toSchema(AssistantAnswer),
        SystemStatusResponse: toSchema(SystemStatusResponse),
      },
    },
    paths: {
      "/health": {
        get: {
          summary: "Process liveness check",
          responses: {
            "200": {
              description: "Process is alive",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/HealthResponse" },
                },
              },
            },
          },
        },
      },
      "/ready": {
        get: {
          summary: "Database and pgvector readiness check",
          responses: {
            "200": { description: "PostgreSQL with pgvector is ready" },
            "503": { description: "Database unavailable" },
          },
        },
      },
      "/api/v1/status": {
        get: {
          summary:
            "Live dependency status for PostgreSQL, Meilisearch, Valkey and Matrix-Agent",
          responses: {
            "200": {
              description:
                "Dependency status snapshot (ok, degraded or unavailable)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SystemStatusResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1": {
        get: {
          summary: "API version metadata",
          responses: {
            "200": { description: "API service and version info" },
          },
        },
      },
      "/api/v1/openapi.json": {
        get: {
          summary: "OpenAPI 3.1 specification",
          responses: {
            "200": { description: "OpenAPI 3.1 JSON document" },
          },
        },
      },
      "/api/v1/docs": {
        get: {
          summary: "Interactive Scalar API reference",
          responses: {
            "200": { description: "Scalar HTML API documentation page" },
          },
        },
      },
      "/api/v1/auth/me": {
        get: {
          summary: "Inspect current authenticated actor identity and role",
          responses: {
            "200": {
              description: "Resolved session or bearer actor identity",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AuthActorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1/revisions": {
        get: {
          summary: "List field revisions (reviewer/admin)",
          security: [{ bearerAuth: [] }, { sessionCookie: [] }],
          parameters: [
            { name: "entity", in: "query", schema: { type: "string" } },
            {
              name: "recordId",
              in: "query",
              schema: { type: "string", format: "uuid" },
            },
            { name: "field", in: "query", schema: { type: "string" } },
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["pending", "verified", "rejected"],
              },
            },
            {
              name: "limit",
              in: "query",
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 200,
                default: 100,
              },
            },
            {
              name: "offset",
              in: "query",
              schema: {
                type: "integer",
                minimum: 0,
                maximum: 10000,
                default: 0,
              },
            },
          ],
          responses: {
            "200": {
              description: "Matching revisions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RevisionListResponse" },
                },
              },
            },
            "400": {
              description: "Invalid query parameters",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "401": {
              description: "Authentication required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "403": {
              description: "Reviewer or admin role required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
          },
        },
        post: {
          summary: "Submit a pending field revision with source provenance",
          security: [{ bearerAuth: [] }, { sessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateRevisionRequest" },
              },
            },
          },
          responses: {
            "201": {
              description: "Pending revision created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DataRevision" },
                },
              },
            },
            "400": {
              description: "Validation error",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "401": {
              description: "Authentication required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "403": {
              description: "Submitter, reviewer or admin role required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "409": {
              description: "Source snapshot or revision conflict",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1/revisions/{id}": {
        get: {
          summary: "Get a single field revision by UUID (authenticated actor)",
          security: [{ bearerAuth: [] }, { sessionCookie: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string", format: "uuid" },
            },
          ],
          responses: {
            "200": {
              description: "Revision details with frozen source",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DataRevision" },
                },
              },
            },
            "400": { description: "Invalid revision ID" },
            "401": { description: "Authentication required" },
            "403": {
              description: "Submitter, reviewer or admin role required",
            },
            "404": { description: "Revision not found" },
          },
        },
      },
      "/api/v1/revisions/{id}/review": {
        post: {
          summary: "Verify or reject a pending field revision (reviewer/admin)",
          security: [{ bearerAuth: [] }, { sessionCookie: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string", format: "uuid" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ReviewDecisionRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Terminal review decision recorded",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DataRevision" },
                },
              },
            },
            "400": {
              description: "Validation error",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "401": {
              description: "Authentication required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "403": {
              description: "Reviewer or admin role required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "404": {
              description: "Revision not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "409": {
              description: "Terminal status, chronology or stale predecessor",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1/publish": {
        post: {
          summary:
            "Atomically publish an entity from verified revision heads (reviewer/admin)",
          security: [{ bearerAuth: [] }, { sessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/PublishRecordRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Record published with field-level provenance",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/PublishRecordResponse",
                  },
                },
              },
            },
            "400": {
              description: "Validation error",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "401": {
              description: "Authentication required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "403": {
              description: "Reviewer or admin role required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "422": {
              description: "Verified evidence is incomplete or invalid",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/quality": {
        get: {
          summary:
            "Published catalog counts, field completeness, provenance coverage, freshness and derived index consistency",
          responses: {
            "200": {
              description: "Catalog data quality and scale report",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CatalogQualityReport" },
                },
              },
            },
            "503": { description: "Catalog quality storage unavailable" },
          },
        },
      },
      "/api/v1/catalog/gpus": {
        get: {
          summary: "List published GPUs",
          responses: {
            "200": {
              description: "Published GPU catalog items",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogGpuListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/gpus/{slug}": {
        get: {
          summary: "Get a published GPU by slug with verified field provenance",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Published GPU record",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CatalogGpuItem" },
                },
              },
            },
            "404": { description: "GPU not found" },
          },
        },
      },
      "/api/v1/catalog/cpus": {
        get: {
          summary: "List published CPUs",
          responses: {
            "200": {
              description: "Published CPU catalog items",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogCpuListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/motherboards": {
        get: {
          summary: "List published motherboards",
          responses: {
            "200": {
              description: "Published motherboard catalog items",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogMotherboardListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/motherboards/{slug}": {
        get: {
          summary:
            "Get a published motherboard by slug with verified field provenance",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Published motherboard record",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogMotherboardItem",
                  },
                },
              },
            },
            "404": { description: "Motherboard not found" },
          },
        },
      },
      "/api/v1/catalog/models": {
        get: {
          summary: "List published AI models and their variants",
          responses: {
            "200": {
              description: "Published AI model catalog items",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogModelListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/models/{slug}": {
        get: {
          summary:
            "Get a published AI model by slug with variants and verified provenance",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Published AI model record",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CatalogModelItem" },
                },
              },
            },
            "404": { description: "AI model not found" },
          },
        },
      },
      "/api/v1/catalog/benchmarks": {
        get: {
          summary: "List published benchmarks and their results",
          responses: {
            "200": {
              description: "Published benchmark catalog items",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogBenchmarkListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/benchmarks/{slug}": {
        get: {
          summary:
            "Get a published benchmark by slug with results and verified provenance",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Published benchmark record",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CatalogBenchmarkItem" },
                },
              },
            },
            "404": { description: "Benchmark not found" },
          },
        },
      },
      "/api/v1/search": {
        get: {
          summary:
            "Full-text search across published hardware, AI models, technologies and news",
          parameters: [
            {
              name: "q",
              in: "query",
              required: true,
              schema: { type: "string", minLength: 1, maxLength: 200 },
            },
            {
              name: "type",
              in: "query",
              schema: {
                type: "string",
                enum: [
                  "hardware",
                  "aiModel",
                  "technology",
                  "marketObservation",
                ],
              },
            },
            {
              name: "limit",
              in: "query",
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 50,
                default: 20,
              },
            },
            {
              name: "offset",
              in: "query",
              schema: {
                type: "integer",
                minimum: 0,
                maximum: 1000,
                default: 0,
              },
            },
          ],
          responses: {
            "200": {
              description: "Search hits ordered by relevance",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SearchResponse" },
                },
              },
            },
            "400": {
              description: "Invalid query parameters",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "503": {
              description: "Search service or index unavailable",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1/jobs/runs": {
        get: {
          summary: "List recent background job run records (admin)",
          security: [{ bearerAuth: [] }, { sessionCookie: [] }],
          parameters: [
            { name: "queue", in: "query", schema: { type: "string" } },
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["running", "succeeded", "failed"],
              },
            },
            {
              name: "limit",
              in: "query",
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 100,
                default: 20,
              },
            },
          ],
          responses: {
            "200": {
              description: "Recent job runs ordered newest first",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/JobRunListResponse" },
                },
              },
            },
            "400": {
              description: "Invalid job run query parameters",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "401": { description: "Authentication required" },
            "403": { description: "Admin role required" },
          },
        },
      },
      "/api/v1/search/semantic": {
        get: {
          summary:
            "Semantic vector search across published records using pgvector embeddings",
          parameters: [
            {
              name: "q",
              in: "query",
              required: true,
              schema: { type: "string", minLength: 1, maxLength: 200 },
            },
            {
              name: "type",
              in: "query",
              schema: {
                type: "string",
                enum: [
                  "hardware",
                  "aiModel",
                  "technology",
                  "marketObservation",
                ],
              },
            },
            {
              name: "limit",
              in: "query",
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 50,
                default: 20,
              },
            },
            {
              name: "offset",
              in: "query",
              schema: {
                type: "integer",
                minimum: 0,
                maximum: 1000,
                default: 0,
              },
            },
          ],
          responses: {
            "200": {
              description: "Semantically similar published records",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/SemanticSearchResponse",
                  },
                },
              },
            },
            "400": { description: "Invalid query parameters" },
            "503": { description: "Semantic search unavailable" },
          },
        },
      },
      "/api/v1/assistant": {
        post: {
          summary:
            "Ask a grounded question answered only from published verified records",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AssistantQuestion" },
              },
            },
          },
          responses: {
            "200": {
              description: "Grounded answer with citations",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AssistantAnswer" },
                },
              },
            },
            "400": { description: "Validation error" },
            "503": { description: "AI assistant unavailable" },
            "504": { description: "AI assistant request timed out" },
          },
        },
      },
      "/api/v1/assistant/stream": {
        post: {
          summary:
            "Stream a grounded assistant answer over Server-Sent Events (SSE)",
          description:
            "Streams response.created, citations, response.output_text.delta, response.completed, response.failed, and response.cancelled events.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AssistantQuestion" },
              },
            },
          },
          responses: {
            "200": {
              description:
                "SSE stream emitting response.created, citations, response.output_text.delta, response.completed, response.failed, and response.cancelled events.",
              content: {
                "text/event-stream": {
                  schema: { type: "string" },
                },
              },
            },
            "400": {
              description: "Validation error",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "429": {
              description: "Rate limited",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
            "503": {
              description: "AI assistant unavailable",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/technologies": {
        get: {
          summary: "List published technologies",
          responses: {
            "200": {
              description: "Published technology records",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogTechnologyListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/technologies/{slug}": {
        get: {
          summary:
            "Get a published technology by slug with verified field provenance",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Published technology record",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogTechnologyItem",
                  },
                },
              },
            },
            "404": { description: "Technology not found" },
          },
        },
      },
      "/api/v1/catalog/market-observations": {
        get: {
          summary: "List published market observations",
          responses: {
            "200": {
              description: "Published market observation records",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogMarketObservationListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/market-observations/{slug}": {
        get: {
          summary: "Get a published market observation by slug with provenance",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Published market observation record",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogMarketObservationItem",
                  },
                },
              },
            },
            "404": { description: "Market observation not found" },
          },
        },
      },
    },
  };
}
