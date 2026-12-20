import {
  AssistantQuestion,
  AuditQuery,
  buildOpenApiDocument,
  CatalogQualityReport,
  CreateRevisionCommentRequest,
  CreateRevisionRequest,
  CreateSubmissionRequest,
  CreateSubmissionResponse,
  HealthResponse,
  JobRunQuery,
  PublishRecordRequest,
  ReviewDecisionRequest,
  RevisionQuery,
  SearchQuery,
  SlugParam,
  SystemStatusResponse,
  UuidParam,
} from "@matrixbase/schemas";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { Scalar } from "@scalar/hono-api-reference";
import { type Context, Hono } from "hono";
import { type ActorResolver, requireRole } from "./auth";
import { ServiceError } from "./errors";
import type { RequestLogEntry } from "./observability";
import { createRateLimiter, type RateLimiter } from "./rate-limit";
import type { AssistantService } from "./services/assistant-service";
import type { CatalogQualityService } from "./services/catalog-quality-service";
import type { CatalogService } from "./services/catalog-service";
import type {
  AuditService,
  CommentService,
} from "./services/collaboration-service";
import type { EvidenceService } from "./services/evidence-service";
import {
  collectSystemStatus,
  type DependencyProbe,
} from "./services/health-service";
import type { JobRunReader } from "./services/job-queue";
import type { SearchService } from "./services/search-service";
import type { SemanticSearchService } from "./services/semantic-service";
import type { SubmissionService } from "./services/submission-service";

export interface AppOptions {
  catalog?: CatalogService;
  quality?: CatalogQualityService;
  submissions?: SubmissionService;
  search?: SearchService;
  semanticSearch?: SemanticSearchService;
  assistant?: AssistantService;
  evidence?: EvidenceService;
  comments?: CommentService;
  audit?: AuditService;
  jobRuns?: JobRunReader;
  resolveActor?: ActorResolver;
  authHandler?: (request: Request) => Promise<Response>;
  requestLogger?: (entry: RequestLogEntry) => void;
  dependencies?: DependencyProbe[];
  statusTimeoutMs?: number;
  requestTimeoutMs?: number | false;
  rateLimit?: {
    enabled?: boolean;
    windowMs?: number;
    globalMax?: number;
    authMax?: number;
    writeMax?: number;
    assistantMax?: number;
    createLimiter?: (options: {
      scope: "global" | "auth" | "write" | "assistant";
      windowMs: number;
      max: number;
    }) => RateLimiter;
  };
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

function requireEvidence(
  evidence: EvidenceService | undefined,
): EvidenceService {
  if (!evidence) {
    throw new ServiceError(
      503,
      "EVIDENCE_UNAVAILABLE",
      "Evidence storage is not configured",
    );
  }
  return evidence;
}

function safeFilenameHeader(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function requireComments(comments: CommentService | undefined): CommentService {
  if (!comments) {
    throw new ServiceError(
      503,
      "COMMENTS_UNAVAILABLE",
      "Revision comment storage is not configured",
    );
  }
  return comments;
}

function requireAudit(audit: AuditService | undefined): AuditService {
  if (!audit) {
    throw new ServiceError(
      503,
      "AUDIT_UNAVAILABLE",
      "Audit log storage is not configured",
    );
  }
  return audit;
}

async function recordAudit(
  audit: AuditService | undefined,
  input: Parameters<AuditService["append"]>[0],
): Promise<void> {
  if (!audit) return;
  try {
    await audit.append(input);
  } catch (error) {
    console.error("Failed to write audit event", error);
  }
}

function envInt(name: string, fallback: number): number {
  const raw = Bun.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function sanitizeRequestId(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^[a-zA-Z0-9._-]{8,128}$/.test(trimmed) ? trimmed : null;
}

export function createApp(
  probe: () => Promise<boolean>,
  options: AppOptions = {},
) {
  const resolveActor: ActorResolver = options.resolveActor ?? (() => null);
  const openApiDocument = buildOpenApiDocument();
  const tracer = trace.getTracer("matrixbase-api");
  const rateLimitEnabled = options.rateLimit?.enabled ?? true;
  const rateLimitWindowMs = options.rateLimit?.windowMs ?? 60_000;
  const createLimiter =
    options.rateLimit?.createLimiter ??
    ((limiterOptions: {
      scope: "global" | "auth" | "write" | "assistant";
      windowMs: number;
      max: number;
    }) =>
      createRateLimiter({
        windowMs: limiterOptions.windowMs,
        max: limiterOptions.max,
      }));
  const globalLimiter = createLimiter({
    scope: "global",
    windowMs: rateLimitWindowMs,
    max: options.rateLimit?.globalMax ?? envInt("RATE_LIMIT_MAX_REQUESTS", 600),
  });
  const authLimiter = createLimiter({
    scope: "auth",
    windowMs: rateLimitWindowMs,
    max: options.rateLimit?.authMax ?? envInt("RATE_LIMIT_AUTH_MAX", 30),
  });
  const writeLimiter = createLimiter({
    scope: "write",
    windowMs: rateLimitWindowMs,
    max: options.rateLimit?.writeMax ?? envInt("RATE_LIMIT_WRITE_MAX", 120),
  });
  const assistantLimiter = createLimiter({
    scope: "assistant",
    windowMs: rateLimitWindowMs,
    max:
      options.rateLimit?.assistantMax ?? envInt("RATE_LIMIT_ASSISTANT_MAX", 20),
  });
  const requestTimeoutMs =
    options.requestTimeoutMs === false
      ? 0
      : (options.requestTimeoutMs ?? envInt("REQUEST_TIMEOUT_MS", 30_000));
  const dependencies: DependencyProbe[] = options.dependencies ?? [
    { name: "postgresql", required: true, check: probe },
  ];

  const app = new Hono();

  app.use("*", async (c, next) => {
    const path = new URL(c.req.url).pathname;
    const requestId =
      sanitizeRequestId(c.req.header("x-request-id")) ?? crypto.randomUUID();
    c.header("x-request-id", requestId);
    c.header("x-content-type-options", "nosniff");
    c.header("x-frame-options", "DENY");
    c.header("referrer-policy", "strict-origin-when-cross-origin");
    c.header("permissions-policy", "camera=(), microphone=(), geolocation=()");
    c.header("cross-origin-resource-policy", "same-site");

    if (rateLimitEnabled && path !== "/health" && path !== "/ready") {
      const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
      const clientKey =
        forwarded || c.req.header("x-real-ip")?.trim() || "local";
      const limiter =
        path === "/api/v1/assistant"
          ? assistantLimiter
          : path.startsWith("/api/auth/")
            ? authLimiter
            : c.req.method !== "GET" && c.req.method !== "HEAD"
              ? writeLimiter
              : globalLimiter;
      const result = await limiter.check(clientKey);
      c.header("x-ratelimit-limit", String(result.limit));
      c.header("x-ratelimit-remaining", String(result.remaining));
      c.header("x-ratelimit-reset", String(Math.ceil(result.resetAt / 1000)));
      if (!result.allowed) {
        c.header("retry-after", String(result.retryAfterSeconds));
        return c.json(
          {
            error: {
              code: "RATE_LIMITED",
              message: "Too many requests; retry later",
              details: {
                retryAfterSeconds: result.retryAfterSeconds,
              },
            },
          },
          429,
        );
      }
    }

    const timeoutApplies =
      requestTimeoutMs > 0 && path !== "/health" && path !== "/ready";
    const invokeNext = async () => {
      if (!timeoutApplies) {
        await next();
        return;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          next(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              reject(
                new ServiceError(
                  504,
                  "REQUEST_TIMEOUT",
                  "Request exceeded the configured timeout",
                ),
              );
            }, requestTimeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    if (!options.requestLogger) {
      await invokeNext();
      return;
    }

    const startedAt = performance.now();
    return tracer.startActiveSpan(`${c.req.method} ${path}`, async (span) => {
      const spanContext = span.spanContext();
      span.setAttribute("http.request.method", c.req.method);
      span.setAttribute("url.path", path);
      span.setAttribute("matrixbase.request_id", requestId);
      try {
        await invokeNext();
        const status = c.res.status;
        const durationMs =
          Math.round((performance.now() - startedAt) * 100) / 100;
        span.setAttribute("http.response.status_code", status);
        if (status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
        span.end();
        options.requestLogger?.({
          requestId,
          method: c.req.method,
          path,
          status,
          durationMs,
          traceId: spanContext.traceId,
        });
      } catch (error) {
        const status = error instanceof ServiceError ? error.status : 500;
        const errorCode =
          error instanceof ServiceError ? error.code : "INTERNAL_ERROR";
        const durationMs =
          Math.round((performance.now() - startedAt) * 100) / 100;
        span.setAttribute("http.response.status_code", status);
        span.setAttribute("matrixbase.error_code", errorCode);
        if (status >= 500) {
          span.recordException(error as Error);
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: error instanceof Error ? error.message : undefined,
          });
        }
        span.end();
        options.requestLogger?.({
          requestId,
          method: c.req.method,
          path,
          status,
          durationMs,
          errorCode,
          traceId: spanContext.traceId,
        });
        throw error;
      }
    });
  });

  app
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
    .get("/api/v1/status", async (c) => {
      const status = await collectSystemStatus(dependencies, {
        timeoutMs:
          options.statusTimeoutMs ?? envInt("STATUS_PROBE_TIMEOUT_MS", 2_000),
      });
      return c.json(SystemStatusResponse.parse(status), 200);
    })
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
    .post("/api/v1/submissions", async (c) => {
      const actor = await requireRole(c, resolveActor, [
        "submitter",
        "reviewer",
        "admin",
      ]);
      if (!options.submissions) {
        throw new ServiceError(
          503,
          "SUBMISSIONS_UNAVAILABLE",
          "Submission storage is not configured",
        );
      }
      const body = await parseJsonBody(c, CreateSubmissionRequest);
      const result = await options.submissions.submit(body);
      if (!result.replayed) {
        await recordAudit(options.audit, {
          actorId: actor.actorId,
          actorRole: actor.role,
          action: "submission.create",
          targetType: body.entity,
          targetId: result.recordId,
          summary: `Submitted ${body.entity} draft (${result.revisions.length} pending field revisions)`,
          details: {
            submissionId: result.submissionId,
            recordId: result.recordId,
            entity: body.entity,
            sourceId: result.sourceId,
            fields: body.fields.map((entry) => entry.field),
          },
        });
      }
      return c.json(
        CreateSubmissionResponse.parse(result),
        result.replayed ? 200 : 201,
      );
    })
    .get("/api/v1/revisions/:id/evidence", async (c) => {
      const evidence = requireEvidence(options.evidence);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Revision ID must be a valid UUID",
        );
      }
      const items = await evidence.listByRevision(parsedId.data);
      return c.json({ items }, 200);
    })
    .post("/api/v1/revisions/:id/evidence", async (c) => {
      const actor = await requireRole(c, resolveActor, [
        "submitter",
        "reviewer",
        "admin",
      ]);
      const evidence = requireEvidence(options.evidence);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Revision ID must be a valid UUID",
        );
      }
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      const rawContentType = c.req.header("content-type");
      const mediaType =
        rawContentType?.split(";")[0]?.trim() || "application/octet-stream";
      const filename = c.req.query("filename");
      const artifact = await evidence.upload(parsedId.data, {
        bytes,
        mediaType,
        ...(filename !== undefined ? { filename } : {}),
      });
      await recordAudit(options.audit, {
        actorId: actor.actorId,
        actorRole: actor.role,
        action: "evidence.upload",
        targetType: "evidence",
        targetId: artifact.id,
        summary: `Uploaded evidence for revision ${parsedId.data.slice(0, 8)}…`,
        details: {
          revisionId: parsedId.data,
          sha256: artifact.sha256,
          byteSize: artifact.byteSize,
          mediaType: artifact.mediaType,
        },
      });
      return c.json(artifact, 201);
    })
    .get("/api/v1/evidence/:id", async (c) => {
      const evidence = requireEvidence(options.evidence);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Evidence ID must be a valid UUID",
        );
      }
      const { artifact, bytes } = await evidence.get(parsedId.data);
      return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
          "content-type": artifact.mediaType,
          "content-disposition": safeFilenameHeader(
            artifact.originalFilename ?? `${artifact.id}.bin`,
          ),
          "x-content-type-options": "nosniff",
          "cache-control": "private, max-age=0, must-revalidate",
        },
      });
    })
    .get("/api/v1/jobs/runs", async (c) => {
      await requireRole(c, resolveActor, ["admin"]);
      if (!options.jobRuns) {
        throw new ServiceError(
          503,
          "JOB_HISTORY_UNAVAILABLE",
          "Job run history storage is not configured",
        );
      }
      const rawQuery = {
        ...(c.req.query("queue") ? { queue: c.req.query("queue") } : {}),
        ...(c.req.query("status") ? { status: c.req.query("status") } : {}),
        ...(c.req.query("limit") ? { limit: c.req.query("limit") } : {}),
      };
      const parsed = JobRunQuery.safeParse(rawQuery);
      if (!parsed.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid job run query parameters",
        );
      }
      const items = await options.jobRuns.list(parsed.data);
      return c.json({ items }, 200);
    })
    .get("/api/v1/revisions/:id/comments", async (c) => {
      const comments = requireComments(options.comments);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Revision ID must be a valid UUID",
        );
      }
      const items = await comments.listByRevision(parsedId.data);
      return c.json({ items }, 200);
    })
    .post("/api/v1/revisions/:id/comments", async (c) => {
      const actor = await requireRole(c, resolveActor, [
        "submitter",
        "reviewer",
        "admin",
      ]);
      const comments = requireComments(options.comments);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Revision ID must be a valid UUID",
        );
      }
      const body = await parseJsonBody(c, CreateRevisionCommentRequest);
      const comment = await comments.create(parsedId.data, body.body, actor);
      await recordAudit(options.audit, {
        actorId: actor.actorId,
        actorRole: actor.role,
        action: "comment.create",
        targetType: "revision",
        targetId: parsedId.data,
        summary: `Comment added on revision ${parsedId.data.slice(0, 8)}…`,
        details: { commentId: comment.id },
      });
      return c.json(comment, 201);
    })
    .get("/api/v1/audit", async (c) => {
      await requireRole(c, resolveActor, ["reviewer", "admin"]);
      const audit = requireAudit(options.audit);
      const rawQuery = {
        ...(c.req.query("action") ? { action: c.req.query("action") } : {}),
        ...(c.req.query("targetId")
          ? { targetId: c.req.query("targetId") }
          : {}),
        ...(c.req.query("limit") ? { limit: c.req.query("limit") } : {}),
      };
      const parsed = AuditQuery.safeParse(rawQuery);
      if (!parsed.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Invalid audit query parameters",
        );
      }
      const items = await audit.list(parsed.data);
      return c.json({ items }, 200);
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
      await recordAudit(options.audit, {
        actorId: reviewer.actorId,
        actorRole: reviewer.role,
        action: `revision.${decision.decision}`,
        targetType: "revision",
        targetId: parsedId.data,
        summary:
          decision.decision === "verify"
            ? `Verified revision ${parsedId.data.slice(0, 8)}… (${updated.entity}.${updated.field})`
            : `Rejected revision ${parsedId.data.slice(0, 8)}… (${updated.entity}.${updated.field})`,
        details: {
          entity: updated.entity,
          recordId: updated.recordId,
          field: updated.field,
          ...(decision.decision === "reject"
            ? { reason: decision.reason }
            : {}),
        },
      });
      return c.json(updated, 200);
    })
    .post("/api/v1/publish", async (c) => {
      const actor = await requireRole(c, resolveActor, ["reviewer", "admin"]);
      const catalog = requireCatalog(options.catalog);
      const body = await parseJsonBody(c, PublishRecordRequest);
      const published = await catalog.publishRecord(body.entity, body.recordId);
      await recordAudit(options.audit, {
        actorId: actor.actorId,
        actorRole: actor.role,
        action: "record.publish",
        targetType: body.entity,
        targetId: body.recordId,
        summary: `Published ${body.entity} ${body.recordId.slice(0, 8)}…`,
        details: {
          entity: body.entity,
          recordId: body.recordId,
          fields: Object.keys(published.provenance),
        },
      });
      return c.json(published, 200);
    })
    .get("/api/v1/catalog/quality", async (c) => {
      if (!options.quality) {
        throw new ServiceError(
          503,
          "QUALITY_UNAVAILABLE",
          "Catalog quality reporting is not configured",
        );
      }
      const report = await options.quality.getReport();
      return c.json(CatalogQualityReport.parse(report), 200);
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
    .get("/api/v1/search/semantic", async (c) => {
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
          "Invalid semantic search query parameters",
        );
      }
      if (!options.semanticSearch) {
        throw new ServiceError(
          503,
          "SEMANTIC_UNAVAILABLE",
          "Semantic search service is not configured",
        );
      }
      const result = await options.semanticSearch.search(parsed.data);
      return c.json(result, 200);
    })
    .post("/api/v1/assistant", async (c) => {
      const body = await parseJsonBody(c, AssistantQuestion);
      if (!options.assistant) {
        throw new ServiceError(
          503,
          "AI_UNAVAILABLE",
          "AI assistant is not configured",
        );
      }
      const answer = await options.assistant.ask(body.question);
      return c.json(answer, 200);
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
