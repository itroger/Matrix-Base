import { z } from "zod";
import {
  ApiErrorResponse,
  AssistantAnswer,
  AssistantQuestion,
  AuditEventListResponse,
  AuthActorResponse,
  CatalogArticleItem,
  CatalogArticleListResponse,
  CatalogBenchmarkItem,
  CatalogBenchmarkListResponse,
  CatalogGpuItem,
  CatalogGpuListResponse,
  CatalogMarketObservationItem,
  CatalogMarketObservationListResponse,
  CatalogModelItem,
  CatalogModelListResponse,
  CatalogQualityReport,
  CatalogTechnologyItem,
  CatalogTechnologyListResponse,
  CreateRevisionRequest,
  CreateSubmissionRequest,
  CreateSubmissionResponse,
  EvidenceArtifact,
  EvidenceArtifactListResponse,
  JobRunListResponse,
  PublishRecordRequest,
  PublishRecordResponse,
  ReviewDecisionRequest,
  RevisionComment,
  RevisionCommentListResponse,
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
      title: "MatrixBase API",
      version: "0.1.0",
      description:
        "Data-driven hardware, AI model, and benchmark catalog API with field-level provenance and review workflows.",
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description:
            "Server-issued bearer token mapped to a verified actor identity and role (submitter, reviewer, admin).",
        },
        sessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "better-auth.session_token",
          description:
            "Better Auth HTTP-only session cookie bound to an auth_users record and role.",
        },
      },
      schemas: {
        HealthResponse: toSchema(HealthResponse),
        ApiErrorResponse: toSchema(ApiErrorResponse),
        AuthActorResponse: toSchema(AuthActorResponse),
        DataRevision: toSchema(DataRevision),
        CreateRevisionRequest: toSchema(CreateRevisionRequest),
        CreateSubmissionRequest: toSchema(CreateSubmissionRequest),
        CreateSubmissionResponse: toSchema(CreateSubmissionResponse),
        ReviewDecisionRequest: toSchema(ReviewDecisionRequest),
        PublishRecordRequest: toSchema(PublishRecordRequest),
        PublishRecordResponse: toSchema(PublishRecordResponse),
        RevisionListResponse: toSchema(RevisionListResponse),
        CatalogGpuItem: toSchema(CatalogGpuItem),
        CatalogQualityReport: toSchema(CatalogQualityReport),
        CatalogGpuListResponse: toSchema(CatalogGpuListResponse),
        CatalogModelItem: toSchema(CatalogModelItem),
        CatalogModelListResponse: toSchema(CatalogModelListResponse),
        CatalogBenchmarkItem: toSchema(CatalogBenchmarkItem),
        CatalogBenchmarkListResponse: toSchema(CatalogBenchmarkListResponse),
        CatalogTechnologyItem: toSchema(CatalogTechnologyItem),
        CatalogTechnologyListResponse: toSchema(CatalogTechnologyListResponse),
        CatalogArticleItem: toSchema(CatalogArticleItem),
        CatalogArticleListResponse: toSchema(CatalogArticleListResponse),
        CatalogMarketObservationItem: toSchema(CatalogMarketObservationItem),
        CatalogMarketObservationListResponse: toSchema(
          CatalogMarketObservationListResponse,
        ),
        SearchResponse: toSchema(SearchResponse),
        EvidenceArtifact: toSchema(EvidenceArtifact),
        EvidenceArtifactListResponse: toSchema(EvidenceArtifactListResponse),
        JobRunListResponse: toSchema(JobRunListResponse),
        RevisionComment: toSchema(RevisionComment),
        RevisionCommentListResponse: toSchema(RevisionCommentListResponse),
        AuditEventListResponse: toSchema(AuditEventListResponse),
        SemanticSearchResponse: toSchema(SemanticSearchResponse),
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
            "Live dependency status for PostgreSQL, Meilisearch and Valkey",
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
          summary: "List field revisions",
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
          },
        },
        post: {
          summary: "Submit a new pending field revision",
          security: [{ bearerAuth: [] }],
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
              description: "Revision stored as pending",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DataRevision" },
                },
              },
            },
            "400": { description: "Validation error" },
            "401": { description: "Authentication required" },
            "403": { description: "Insufficient permissions" },
            "409": { description: "Source snapshot or predecessor conflict" },
          },
        },
      },
      "/api/v1/submissions": {
        post: {
          summary:
            "Atomically submit all pending field revisions for a new content record with idempotency",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CreateSubmissionRequest",
                },
              },
            },
          },
          responses: {
            "201": {
              description:
                "All pending field revisions created atomically for the new record",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CreateSubmissionResponse",
                  },
                },
              },
            },
            "200": {
              description:
                "Idempotent replay of an already committed submission",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CreateSubmissionResponse",
                  },
                },
              },
            },
            "400": { description: "Validation error" },
            "401": { description: "Authentication required" },
            "403": { description: "Submitter role required" },
            "409": {
              description:
                "Idempotency conflict, source snapshot conflict, or database conflict; no partial writes persist",
            },
          },
        },
      },
      "/api/v1/revisions/{id}": {
        get: {
          summary: "Get a single field revision by UUID",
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
            "404": { description: "Revision not found" },
          },
        },
      },
      "/api/v1/revisions/{id}/review": {
        post: {
          summary: "Verify or reject a pending field revision (terminal)",
          security: [{ bearerAuth: [] }],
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
              description: "Revision transitioned to verified or rejected",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DataRevision" },
                },
              },
            },
            "400": { description: "Validation error" },
            "401": { description: "Authentication required" },
            "403": { description: "Reviewer role required" },
            "404": { description: "Revision not found" },
            "409": {
              description:
                "Terminal status, chronology error, or stale predecessor",
            },
          },
        },
      },
      "/api/v1/publish": {
        post: {
          summary: "Atomically publish verified field revisions for a record",
          security: [{ bearerAuth: [] }],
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
              description: "Record published from verified revisions",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/PublishRecordResponse",
                  },
                },
              },
            },
            "401": { description: "Authentication required" },
            "403": { description: "Reviewer role required" },
            "409": { description: "Unique constraint conflict" },
            "422": {
              description: "Incomplete verified evidence or invalid reference",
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
          summary: "List published benchmarks and their verified results",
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
      "/api/v1/search": {
        get: {
          summary:
            "Full-text search across published hardware, AI models and benchmarks",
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
                  "benchmark",
                  "technology",
                  "article",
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
      "/api/v1/revisions/{id}/evidence": {
        get: {
          summary: "List archived raw evidence artifacts for a revision",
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
              description: "Evidence artifact metadata",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/EvidenceArtifactListResponse",
                  },
                },
              },
            },
          },
        },
        post: {
          summary:
            "Upload a raw evidence snapshot (bytes) for a revision into object storage",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string", format: "uuid" },
            },
            {
              name: "filename",
              in: "query",
              schema: { type: "string", maxLength: 255 },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/octet-stream": {
                schema: { type: "string", format: "binary" },
              },
            },
          },
          responses: {
            "201": {
              description: "Evidence artifact stored and hashed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/EvidenceArtifact" },
                },
              },
            },
            "400": { description: "Invalid revision ID or empty payload" },
            "401": { description: "Authentication required" },
            "403": { description: "Insufficient permissions" },
            "404": { description: "Revision not found" },
            "413": { description: "Evidence payload exceeds maximum size" },
            "503": { description: "Evidence storage unavailable" },
          },
        },
      },
      "/api/v1/evidence/{id}": {
        get: {
          summary: "Download a raw evidence artifact by UUID",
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
              description: "Raw evidence bytes",
              content: {
                "application/octet-stream": {
                  schema: { type: "string", format: "binary" },
                },
              },
            },
            "404": { description: "Evidence artifact not found" },
            "503": { description: "Evidence storage unavailable" },
          },
        },
      },
      "/api/v1/revisions/{id}/comments": {
        get: {
          summary: "List review discussion comments for a revision",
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
              description: "Revision comments ordered oldest first",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/RevisionCommentListResponse",
                  },
                },
              },
            },
            "400": { description: "Invalid revision ID" },
          },
        },
        post: {
          summary: "Add a review discussion comment to a revision",
          security: [{ bearerAuth: [] }],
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
                schema: {
                  type: "object",
                  required: ["body"],
                  properties: {
                    body: { type: "string", minLength: 1, maxLength: 4000 },
                  },
                },
              },
            },
          },
          responses: {
            "201": {
              description: "Comment created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RevisionComment" },
                },
              },
            },
            "400": { description: "Validation error" },
            "401": { description: "Authentication required" },
            "403": { description: "Insufficient permissions" },
            "404": { description: "Revision not found" },
          },
        },
      },
      "/api/v1/audit": {
        get: {
          summary: "Query audit events (reviewer/admin)",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "action", in: "query", schema: { type: "string" } },
            { name: "targetId", in: "query", schema: { type: "string" } },
            {
              name: "limit",
              in: "query",
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 100,
                default: 50,
              },
            },
          ],
          responses: {
            "200": {
              description: "Audit events ordered newest first",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/AuditEventListResponse",
                  },
                },
              },
            },
            "400": { description: "Invalid query parameters" },
            "401": { description: "Authentication required" },
            "403": { description: "Reviewer or admin role required" },
          },
        },
      },
      "/api/v1/jobs/runs": {
        get: {
          summary: "List recent background job run records (admin)",
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Recent job runs ordered newest first",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/JobRunListResponse" },
                },
              },
            },
            "401": { description: "Authentication required" },
            "403": { description: "Admin role required" },
          },
        },
      },
      "/api/v1/catalog/benchmarks/{slug}": {
        get: {
          summary:
            "Get a published benchmark by slug with verified results and provenance",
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
                  "benchmark",
                  "technology",
                  "article",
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
            "Get a published technology by slug with related articles and provenance",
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
      "/api/v1/catalog/articles": {
        get: {
          summary: "List published MDX technical articles",
          responses: {
            "200": {
              description: "Published article records",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CatalogArticleListResponse",
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/catalog/articles/{slug}": {
        get: {
          summary:
            "Get a published article by slug with optional technology and provenance",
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
              description: "Published article record",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CatalogArticleItem" },
                },
              },
            },
            "404": { description: "Article not found" },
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
