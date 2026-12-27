import {
  buildOpenApiDocument,
  CatalogQualityReport,
  contractSchemas,
  HealthResponse,
  routes,
  SlugParam,
  SystemStatusResponse,
  UuidParam,
} from "@matrix-base/schemas";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { Scalar } from "@scalar/hono-api-reference";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { streamSSE } from "hono/streaming";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { type ActorResolver, requireRole } from "./auth";
import { ServiceError } from "./errors";
import { emitJsonLog, type RequestLogEntry } from "./observability";
import { createRateLimiter, type RateLimiter } from "./rate-limit";
import type { AssistantService } from "./services/assistant-service";
import type { CatalogQualityService } from "./services/catalog-quality-service";
import type { CatalogService } from "./services/catalog-service";
import {
  collectSystemStatus,
  type DependencyProbe,
} from "./services/health-service";
import type { JobRunReader } from "./services/job-queue";
import type { SearchService } from "./services/search-service";
import type { SemanticSearchService } from "./services/semantic-service";

export interface AppOptions {
  catalog?: CatalogService;
  quality?: CatalogQualityService;
  search?: SearchService;
  semanticSearch?: SemanticSearchService;
  assistant?: AssistantService;
  jobRuns?: JobRunReader;
  resolveActor?: ActorResolver;
  authHandler?: (request: Request) => Promise<Response>;
  requestLogger?: (entry: RequestLogEntry) => void;
  getClientIp?: (c: Context) => string | undefined;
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

function queryParams(c: Context, shape: Record<string, unknown>) {
  return Object.fromEntries(
    Object.keys(shape).flatMap((key) => {
      const value = c.req.query(key);
      return value === undefined ? [] : [[key, value]];
    }),
  );
}

function parseSlug(c: Context) {
  const slug = SlugParam.safeParse(c.req.param("slug"));
  if (!slug.success)
    throw new ServiceError(400, "VALIDATION_ERROR", "Invalid slug format");
  return slug.data;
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

const MAX_REQUEST_BODY_BYTES = 512 * 1024;

function envInt(name: string, fallback: number): number {
  const raw = Bun.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function envNonNegativeInt(name: string, fallback: number): number {
  const raw = Bun.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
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
  const resolveClientIp = options.getClientIp;
  const openApiDocument = buildOpenApiDocument();
  const tracer = trace.getTracer("matrix-base-api");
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
      : (options.requestTimeoutMs ??
        envNonNegativeInt("REQUEST_TIMEOUT_MS", 30_000));
  const dependencies: DependencyProbe[] = options.dependencies ?? [
    { name: "postgresql", required: true, check: probe },
  ];

  const app = new Hono<{
    Variables: { requestId: string; requestSignal: AbortSignal };
  }>();

  app.use("*", async (c, next) => {
    const path = new URL(c.req.url).pathname;
    const requestId =
      sanitizeRequestId(c.req.header("x-request-id")) ?? crypto.randomUUID();
    const requestController = new AbortController();
    const upstreamSignal = c.req.raw.signal;
    const onUpstreamAbort = () =>
      requestController.abort(upstreamSignal.reason);
    if (upstreamSignal.aborted) {
      requestController.abort(upstreamSignal.reason);
    } else {
      upstreamSignal.addEventListener("abort", onUpstreamAbort, { once: true });
    }
    c.set("requestId", requestId);
    c.set("requestSignal", requestController.signal);
    c.header("x-request-id", requestId);
    c.header("x-content-type-options", "nosniff");
    c.header("x-frame-options", "DENY");
    c.header("referrer-policy", "strict-origin-when-cross-origin");
    c.header("permissions-policy", "camera=(), microphone=(), geolocation=()");
    c.header("cross-origin-resource-policy", "same-site");

    if (
      rateLimitEnabled &&
      path !== routes.health.path &&
      path !== routes.ready.path
    ) {
      const clientKey = resolveClientIp?.(c)?.trim() || "local";
      const limiter =
        path === routes.assistant.path || path === routes.stream.path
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

    const timeoutMs =
      path === routes.assistant.path && options.requestTimeoutMs === undefined
        ? envNonNegativeInt("AI_ASSISTANT_TIMEOUT_MS", requestTimeoutMs)
        : requestTimeoutMs;
    const timeoutApplies =
      timeoutMs > 0 &&
      path !== routes.health.path &&
      path !== routes.ready.path &&
      path !== routes.stream.path;
    const invokeNext = async () => {
      if (!timeoutApplies) {
        try {
          await next();
        } finally {
          upstreamSignal.removeEventListener("abort", onUpstreamAbort);
        }
        return;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const nextPromise = next();
      nextPromise.catch(() => undefined);
      try {
        await Promise.race([
          nextPromise,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              requestController.abort();
              reject(
                new ServiceError(
                  504,
                  "REQUEST_TIMEOUT",
                  "Request exceeded the configured timeout",
                ),
              );
            }, timeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
        upstreamSignal.removeEventListener("abort", onUpstreamAbort);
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
      span.setAttribute("matrix-base.request_id", requestId);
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
        span.setAttribute("matrix-base.error_code", errorCode);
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

  app.use(
    "*",
    bodyLimit({
      maxSize: MAX_REQUEST_BODY_BYTES,
      onError: (c) =>
        c.json(
          {
            error: {
              code: "PAYLOAD_TOO_LARGE",
              message: "Request body exceeds the allowed size",
            },
          },
          413,
        ),
    }),
  );

  app
    .on(routes.ready.method, routes.ready.path, async (c) => {
      try {
        if (await probe()) return c.json({ status: "ready" } as const, 200);
      } catch {
        // Never expose driver details to clients.
      }
      return c.json({ status: "unavailable" } as const, 503);
    })
    .on(routes.health.method, routes.health.path, (c) =>
      c.json(
        HealthResponse.parse({ status: "ok", service: "matrix-base-api" }),
      ),
    )
    .on(routes.status.method, routes.status.path, async (c) => {
      const status = await collectSystemStatus(dependencies, {
        timeoutMs:
          options.statusTimeoutMs ?? envInt("STATUS_PROBE_TIMEOUT_MS", 2_000),
      });
      return c.json(SystemStatusResponse.parse(status), 200);
    })
    .on(routes.version.method, routes.version.path, (c) =>
      c.json({ service: "Matrix-Base", version: "v1" }),
    )
    .on(routes.specification.method, routes.specification.path, (c) =>
      c.json(openApiDocument),
    )
    .on(
      routes.docs.method,
      routes.docs.path,
      Scalar({
        url: routes.specification.path,
        pageTitle: "Matrix-Base API Reference",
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
    .on(routes.me.method, routes.me.path, async (c) => {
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
    .on(routes.revisions.method, routes.revisions.path, async (c) => {
      await requireRole(c, resolveActor, ["reviewer", "admin"]);
      const catalog = requireCatalog(options.catalog);
      const parsed = routes.revisions.query.safeParse(
        queryParams(c, routes.revisions.query.shape),
      );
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
    .on(routes.submitRevision.method, routes.submitRevision.path, async (c) => {
      await requireRole(c, resolveActor, ["submitter", "reviewer", "admin"]);
      const catalog = requireCatalog(options.catalog);
      const body = await parseJsonBody(
        c,
        contractSchemas[routes.submitRevision.body],
      );
      const created = await catalog.submitRevision(body);
      return c.json(created, routes.submitRevision.status ?? 200);
    })
    .on(routes.review.method, routes.review.path, async (c) => {
      const actor = await requireRole(c, resolveActor, ["reviewer", "admin"]);
      const catalog = requireCatalog(options.catalog);
      const parsedId = UuidParam.safeParse(c.req.param("id"));
      if (!parsedId.success) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Revision ID must be a valid UUID",
        );
      }
      const body = await parseJsonBody(c, contractSchemas[routes.review.body]);
      const updated = await catalog.reviewRevision(parsedId.data, body, actor);
      return c.json(updated, 200);
    })
    .on(routes.publish.method, routes.publish.path, async (c) => {
      await requireRole(c, resolveActor, ["reviewer", "admin"]);
      const catalog = requireCatalog(options.catalog);
      const body = await parseJsonBody(c, contractSchemas[routes.publish.body]);
      const published = await catalog.publishRecord(body.entity, body.recordId);
      return c.json(published, 200);
    })
    .on(routes.jobs.method, routes.jobs.path, async (c) => {
      await requireRole(c, resolveActor, ["admin"]);
      if (!options.jobRuns) {
        throw new ServiceError(
          503,
          "JOB_HISTORY_UNAVAILABLE",
          "Job run history storage is not configured",
        );
      }
      const parsed = routes.jobs.query.safeParse(
        queryParams(c, routes.jobs.query.shape),
      );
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
    .on(routes.revision.method, routes.revision.path, async (c) => {
      await requireRole(c, resolveActor, ["submitter", "reviewer", "admin"]);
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
    .on(routes.quality.method, routes.quality.path, async (c) => {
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
    .on(routes.gpus.method, routes.gpus.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogGpus();
      return c.json({ items }, 200);
    })
    .on(routes.gpu.method, routes.gpu.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const item = await catalog.getCatalogGpuBySlug(parseSlug(c));
      return c.json(item, 200);
    })
    .on(routes.cpus.method, routes.cpus.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogCpus();
      return c.json({ items }, 200);
    })
    .on(routes.motherboards.method, routes.motherboards.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogMotherboards();
      return c.json({ items }, 200);
    })
    .on(routes.motherboard.method, routes.motherboard.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const item = await catalog.getCatalogMotherboardBySlug(parseSlug(c));
      return c.json(item, 200);
    })
    .on(routes.models.method, routes.models.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogModels();
      return c.json({ items }, 200);
    })
    .on(routes.model.method, routes.model.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const item = await catalog.getCatalogModelBySlug(parseSlug(c));
      return c.json(item, 200);
    })
    .on(routes.benchmarks.method, routes.benchmarks.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogBenchmarks();
      return c.json({ items }, 200);
    })
    .on(routes.benchmark.method, routes.benchmark.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const item = await catalog.getCatalogBenchmarkBySlug(parseSlug(c));
      return c.json(item, 200);
    })
    .on(routes.technologies.method, routes.technologies.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogTechnologies();
      return c.json({ items }, 200);
    })
    .on(routes.technology.method, routes.technology.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const item = await catalog.getCatalogTechnologyBySlug(parseSlug(c));
      return c.json(item, 200);
    })
    .on(routes.observations.method, routes.observations.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const items = await catalog.listCatalogMarketObservations();
      return c.json({ items }, 200);
    })
    .on(routes.observation.method, routes.observation.path, async (c) => {
      const catalog = requireCatalog(options.catalog);
      const item = await catalog.getCatalogMarketObservationBySlug(
        parseSlug(c),
      );
      return c.json(item, 200);
    })
    .on(routes.semantic.method, routes.semantic.path, async (c) => {
      const parsed = routes.semantic.query.safeParse(
        queryParams(c, routes.semantic.query.shape),
      );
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
      const result = await options.semanticSearch.search(
        parsed.data,
        undefined,
        {
          requestId: c.get("requestId"),
          signal: c.get("requestSignal"),
        },
      );
      return c.json(result, 200);
    })
    .on(routes.assistant.method, routes.assistant.path, async (c) => {
      const body = await parseJsonBody(
        c,
        contractSchemas[routes.assistant.body],
      );
      if (!options.assistant?.configured) {
        throw new ServiceError(
          503,
          "AI_UNAVAILABLE",
          "AI assistant is not configured",
        );
      }
      const answer = await options.assistant.ask(body.question, {
        requestId: c.get("requestId"),
        signal: c.get("requestSignal"),
        ...(body.history ? { history: body.history } : {}),
      });
      return c.json(answer, 200);
    })
    .on(routes.stream.method, routes.stream.path, async (c) => {
      const body = await parseJsonBody(c, contractSchemas[routes.stream.body]);
      if (!options.assistant?.configured) {
        throw new ServiceError(
          503,
          "AI_UNAVAILABLE",
          "AI assistant is not configured",
        );
      }
      const requestId = c.get("requestId");
      const streamTimeoutMs =
        options.requestTimeoutMs === false
          ? 0
          : (options.requestTimeoutMs ??
            envNonNegativeInt("AI_ASSISTANT_TIMEOUT_MS", 180_000));
      const streamController = new AbortController();
      const rawSignal = c.req.raw.signal;
      let timedOut = false;
      const onRawAbort = () => {
        streamController.abort(rawSignal.reason);
      };
      if (rawSignal.aborted) {
        streamController.abort(rawSignal.reason);
      } else {
        rawSignal.addEventListener("abort", onRawAbort, { once: true });
      }

      c.header("Cache-Control", "no-cache, no-transform");
      c.header("Connection", "keep-alive");
      c.header("X-Accel-Buffering", "no");
      c.header("X-Request-Id", requestId);

      const assistant = options.assistant;
      const response = streamSSE(c, async (stream) => {
        stream.onAbort(() => {
          streamController.abort();
        });
        let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
        if (streamTimeoutMs > 0) {
          timeoutTimer = setTimeout(() => {
            timedOut = true;
            streamController.abort();
          }, streamTimeoutMs);
        }
        let streamClosed = false;
        const heartbeat = setInterval(() => {
          if (
            streamClosed ||
            stream.aborted ||
            streamController.signal.aborted
          ) {
            return;
          }
          void stream.write(": keepalive\n\n").catch(() => undefined);
        }, 15_000);

        let baseFirstDeltaForwardMs: number | undefined;
        let sawTerminal = false;
        let ended = false;
        const iterator = assistant
          .askStream(body.question, {
            requestId,
            signal: streamController.signal,
            ...(body.history ? { history: body.history } : {}),
          })
          [Symbol.asyncIterator]();

        try {
          while (true) {
            const next = await iterator.next();
            if (next.done) {
              ended = true;
              break;
            }
            if (stream.aborted) break;
            const event = next.value;
            if (timedOut) {
              sawTerminal = true;
              await stream.writeSSE({
                event: "response.failed",
                data: JSON.stringify({
                  requestId,
                  code: "AI_TIMEOUT",
                  message: "AI assistant request timed out",
                  retryable: true,
                }),
              });
              emitJsonLog("warn", "assistant_stream_metrics", {
                requestId,
                status: "failed",
                code: "AI_TIMEOUT",
                ...(baseFirstDeltaForwardMs !== undefined
                  ? { baseFirstDeltaForwardMs }
                  : {}),
              });
              break;
            }
            if (event.event === "response.output_text.delta") {
              await stream.writeSSE({
                event: event.event,
                data: JSON.stringify(event.data),
              });
              if (
                baseFirstDeltaForwardMs === undefined &&
                event.gatewayReceivedAtMs !== undefined
              ) {
                baseFirstDeltaForwardMs =
                  Math.round(
                    Math.max(0, performance.now() - event.gatewayReceivedAtMs) *
                      100,
                  ) / 100;
              }
            } else if (event.event === "response.completed") {
              sawTerminal = true;
              const metrics = {
                ...event.data.metrics,
                ...(baseFirstDeltaForwardMs !== undefined
                  ? { baseFirstDeltaForwardMs }
                  : {}),
              };
              await stream.writeSSE({
                event: event.event,
                data: JSON.stringify({
                  ...event.data,
                  metrics,
                }),
              });
              emitJsonLog("info", "assistant_stream_metrics", {
                requestId,
                status: "completed",
                ...metrics,
              });
            } else if (event.event === "response.failed") {
              sawTerminal = true;
              await stream.writeSSE({
                event: event.event,
                data: JSON.stringify(event.data),
              });
              emitJsonLog("warn", "assistant_stream_metrics", {
                requestId,
                status: "failed",
                code: event.data.code,
                ...(baseFirstDeltaForwardMs !== undefined
                  ? { baseFirstDeltaForwardMs }
                  : {}),
              });
            } else if (event.event === "response.cancelled") {
              sawTerminal = true;
              await stream.writeSSE({
                event: event.event,
                data: JSON.stringify(event.data),
              });
              emitJsonLog("info", "assistant_stream_metrics", {
                requestId,
                status: "cancelled",
                ...(baseFirstDeltaForwardMs !== undefined
                  ? { baseFirstDeltaForwardMs }
                  : {}),
              });
            } else {
              await stream.writeSSE({
                event: event.event,
                data: JSON.stringify(event.data),
              });
            }
          }

          if (timedOut && !sawTerminal && !stream.aborted) {
            sawTerminal = true;
            await stream.writeSSE({
              event: "response.failed",
              data: JSON.stringify({
                requestId,
                code: "AI_TIMEOUT",
                message: "AI assistant request timed out",
                retryable: true,
              }),
            });
            emitJsonLog("warn", "assistant_stream_metrics", {
              requestId,
              status: "failed",
              code: "AI_TIMEOUT",
              ...(baseFirstDeltaForwardMs !== undefined
                ? { baseFirstDeltaForwardMs }
                : {}),
            });
          }
        } catch (error) {
          if (!stream.aborted && !sawTerminal) {
            sawTerminal = true;
            if (timedOut) {
              await stream.writeSSE({
                event: "response.failed",
                data: JSON.stringify({
                  requestId,
                  code: "AI_TIMEOUT",
                  message: "AI assistant request timed out",
                  retryable: true,
                }),
              });
              emitJsonLog("warn", "assistant_stream_metrics", {
                requestId,
                status: "failed",
                code: "AI_TIMEOUT",
                ...(baseFirstDeltaForwardMs !== undefined
                  ? { baseFirstDeltaForwardMs }
                  : {}),
              });
            } else if (streamController.signal.aborted) {
              await stream.writeSSE({
                event: "response.cancelled",
                data: JSON.stringify({
                  requestId,
                  reason: "cancelled",
                }),
              });
              emitJsonLog("info", "assistant_stream_metrics", {
                requestId,
                status: "cancelled",
                ...(baseFirstDeltaForwardMs !== undefined
                  ? { baseFirstDeltaForwardMs }
                  : {}),
              });
            } else {
              const serviceError =
                error instanceof ServiceError ? error : undefined;
              const code = serviceError?.code ?? "AI_UNAVAILABLE";
              await stream.writeSSE({
                event: "response.failed",
                data: JSON.stringify({
                  requestId,
                  code,
                  message:
                    serviceError?.message ??
                    "AI assistant failed to generate a response",
                  retryable: !serviceError || serviceError.status >= 500,
                }),
              });
              emitJsonLog("warn", "assistant_stream_metrics", {
                requestId,
                status: "failed",
                code,
                ...(baseFirstDeltaForwardMs !== undefined
                  ? { baseFirstDeltaForwardMs }
                  : {}),
              });
            }
          }
        } finally {
          streamClosed = true;
          if (timeoutTimer) clearTimeout(timeoutTimer);
          clearInterval(heartbeat);
          rawSignal.removeEventListener("abort", onRawAbort);
          if (!ended) {
            await iterator.return?.(undefined).catch(() => undefined);
          }
        }
      });
      response.headers.set("Content-Type", "text/event-stream; charset=utf-8");
      response.headers.set("Cache-Control", "no-cache, no-transform");
      response.headers.set("Connection", "keep-alive");
      response.headers.set("X-Accel-Buffering", "no");
      response.headers.set("X-Request-Id", requestId);
      return response;
    })
    .on(routes.search.method, routes.search.path, async (c) => {
      const parsed = routes.search.query.safeParse(
        queryParams(c, routes.search.query.shape),
      );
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
      const result = await options.search.search(parsed.data, {
        requestId: c.get("requestId"),
        signal: c.get("requestSignal"),
      });
      return c.json(result, 200);
    });

  app.onError((err, c) => {
    if (err instanceof ServiceError) {
      if (err.status >= 500) {
        emitJsonLog("error", "request_failed", {
          requestId: c.get("requestId"),
          code: err.code,
          message: err.message,
        });
      }
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            ...(err.details !== undefined ? { details: err.details } : {}),
          },
        },
        err.status as ContentfulStatusCode,
      );
    }
    emitJsonLog("error", "unhandled_error", {
      requestId: c.get("requestId"),
      errorName: err instanceof Error ? err.name : typeof err,
      message: err instanceof Error ? err.message : String(err),
      ...(err instanceof Error && err.stack ? { stack: err.stack } : {}),
    });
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
