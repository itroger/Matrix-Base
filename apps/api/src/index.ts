import { createDatabase } from "@matrix-base/database";
import { createApp } from "./app";
import {
  type ActorResolver,
  createBearerActorResolver,
  createCompositeActorResolver,
} from "./auth";
import { createBetterAuthActorResolver, createMatrixAuth } from "./better-auth";
import { assertProductionConfig } from "./config";
import { createGracefulShutdown } from "./lifecycle";
import { createRequestLogger, startTelemetry } from "./observability";
import {
  createDistributedRateLimiter,
  createValkeyRateLimitStore,
} from "./rate-limit";
import { createAssistantServiceFromEnv } from "./services/assistant-service";
import {
  createCachedCatalogService,
  createValkeyCache,
} from "./services/cache-service";
import { createCatalogQualityService } from "./services/catalog-quality-service";
import { createCatalogService } from "./services/catalog-service";
import { createEmbeddingProviderFromEnv } from "./services/embedding-service";
import { createMatrixAgentHealthProbe } from "./services/health-service";
import { createJobRunReader } from "./services/job-queue";
import {
  createMatrixAgentClient,
  resolveMatrixAgentConfig,
} from "./services/matrix-agent-client";
import {
  createCatalogSearchService,
  createMeilisearchClient,
  createSearchIndex,
  withSearchFallback,
} from "./services/search-service";
import {
  createSemanticService,
  withSemanticFallback,
} from "./services/semantic-service";

assertProductionConfig();

const port = Number(Bun.env.API_PORT ?? 3080);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_PORT must be a valid TCP port");
}

const database = Bun.env.DATABASE_URL
  ? createDatabase(Bun.env.DATABASE_URL)
  : undefined;

const auth =
  database && Bun.env.BETTER_AUTH_SECRET
    ? createMatrixAuth({
        db: database.db,
        secret: Bun.env.BETTER_AUTH_SECRET,
        baseURL: Bun.env.BETTER_AUTH_URL ?? `http://localhost:${port}`,
        trustedOrigins: Bun.env.BETTER_AUTH_TRUSTED_ORIGINS
          ? Bun.env.BETTER_AUTH_TRUSTED_ORIGINS.split(",").map((s) => s.trim())
          : undefined,
      })
    : undefined;

const resolvers: ActorResolver[] = [];
if (auth) {
  resolvers.push(createBetterAuthActorResolver(auth));
}
resolvers.push(createBearerActorResolver(Bun.env.REVIEWER_TOKENS));

const rawCatalog = database ? createCatalogService(database.db) : undefined;
const meiliClient = Bun.env.MEILI_URL
  ? createMeilisearchClient({
      baseUrl: Bun.env.MEILI_URL,
      ...(Bun.env.MEILI_MASTER_KEY ? { apiKey: Bun.env.MEILI_MASTER_KEY } : {}),
      ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
    })
  : undefined;
const meiliSearch =
  rawCatalog && meiliClient
    ? createSearchIndex({ catalog: rawCatalog, meili: meiliClient })
    : undefined;
const matrixAgentConfig = resolveMatrixAgentConfig();
const matrixAgentClient = matrixAgentConfig
  ? createMatrixAgentClient(matrixAgentConfig)
  : undefined;
const embeddingProvider = createEmbeddingProviderFromEnv(
  Bun.env,
  matrixAgentClient ? { client: matrixAgentClient } : undefined,
);
const semanticSearch =
  rawCatalog && database
    ? createSemanticService({
        db: database.db,
        catalog: rawCatalog,
        provider: embeddingProvider,
      })
    : undefined;
const cacheStore = Bun.env.VALKEY_URL
  ? createValkeyCache(Bun.env.VALKEY_URL)
  : undefined;
const rateLimitMode =
  Bun.env.RATE_LIMIT_STORE ?? (Bun.env.VALKEY_URL ? "valkey" : "memory");
if (rateLimitMode !== "memory" && rateLimitMode !== "valkey") {
  throw new Error('RATE_LIMIT_STORE must be "memory" or "valkey"');
}
if (rateLimitMode === "valkey" && !Bun.env.VALKEY_URL) {
  throw new Error("RATE_LIMIT_STORE=valkey requires VALKEY_URL");
}
const rateLimitStore =
  rateLimitMode === "valkey" && Bun.env.VALKEY_URL
    ? createValkeyRateLimitStore(Bun.env.VALKEY_URL)
    : undefined;
let fallbackSearch: ReturnType<typeof createCatalogSearchService> | undefined;
const catalog = rawCatalog
  ? createCachedCatalogService(rawCatalog, {
      cache: cacheStore,
      onPublished: async (event) => {
        fallbackSearch?.invalidate();
        if (meiliSearch) {
          await meiliSearch.syncPublishedRecord(event.entity, event.recordId);
        }
        if (semanticSearch) {
          await semanticSearch.reindex();
        }
      },
    })
  : undefined;
fallbackSearch = catalog ? createCatalogSearchService({ catalog }) : undefined;
const keywordSearch = meiliSearch
  ? withSearchFallback(meiliSearch, fallbackSearch)
  : fallbackSearch;
const retrieval =
  keywordSearch && semanticSearch
    ? withSemanticFallback(
        keywordSearch,
        semanticSearch,
        embeddingProvider.fallbackMinSimilarity,
      )
    : keywordSearch;
const assistant = retrieval
  ? createAssistantServiceFromEnv({
      search: retrieval,
      ...(matrixAgentClient ? { client: matrixAgentClient } : {}),
    })
  : undefined;

const jobRuns = database ? createJobRunReader(database.db) : undefined;
const quality = database
  ? createCatalogQualityService({
      db: database.db,
      ...(meiliClient ? { meili: meiliClient } : {}),
      embeddingProviderName: embeddingProvider.name,
    })
  : undefined;
const telemetry = startTelemetry({ serviceName: "matrix-base-api" });
const databaseProbe = database?.ready ?? (async () => false);
let draining = false;
const readinessProbe = async () => {
  if (draining) return false;
  return databaseProbe();
};
const statusProbeTimeoutMs = Number(Bun.env.STATUS_PROBE_TIMEOUT_MS ?? 2_000);
const trustProxyHeaders = Bun.env.TRUST_PROXY_HEADERS === "true";
let resolveSocketIp: ((request: Request) => string | undefined) | undefined;
const statusDependencies = [
  { name: "postgresql" as const, required: true, check: databaseProbe },
  ...(meiliClient
    ? [
        {
          name: "meilisearch" as const,
          required: false,
          check: () => meiliClient.health(),
        },
      ]
    : []),
  ...(rateLimitStore
    ? [
        {
          name: "valkey" as const,
          required: false,
          check: () => rateLimitStore.ping(),
        },
      ]
    : cacheStore?.ping
      ? [
          {
            name: "valkey" as const,
            required: false,
            check: () => cacheStore.ping?.() ?? Promise.resolve(false),
          },
        ]
      : []),
  ...(matrixAgentClient
    ? [
        createMatrixAgentHealthProbe(matrixAgentClient, {
          timeoutMs: statusProbeTimeoutMs,
        }),
      ]
    : []),
];

const app = createApp(readinessProbe, {
  catalog,
  quality,
  search: retrieval,
  semanticSearch,
  assistant,
  jobRuns,
  dependencies: statusDependencies,
  resolveActor: createCompositeActorResolver(resolvers),
  getClientIp: (c) => {
    if (trustProxyHeaders) {
      const realIp = c.req.header("x-real-ip")?.trim();
      if (realIp) return realIp;
      const forwarded = c.req.header("x-forwarded-for");
      if (!forwarded) return undefined;
      const chain = forwarded
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
      return chain.at(-1);
    }
    return resolveSocketIp?.(c.req.raw);
  },
  authHandler: auth ? (req) => auth.handler(req) : undefined,
  requestLogger: createRequestLogger(),
  ...(rateLimitStore
    ? {
        rateLimit: {
          createLimiter: ({ scope, windowMs, max }) =>
            createDistributedRateLimiter({
              store: rateLimitStore,
              namespace: `matrix-base:ratelimit:v1:${scope}`,
              windowMs,
              max,
            }),
        },
      }
    : {}),
});
const hostname = Bun.env.API_HOST ?? "127.0.0.1";
const assistantTimeoutSec = Math.ceil(
  Number(Bun.env.AI_ASSISTANT_TIMEOUT_MS || 180_000) / 1000,
);
const idleTimeout = Math.min(
  255,
  Math.max(
    60,
    Number.isFinite(assistantTimeoutSec) ? assistantTimeoutSec + 15 : 195,
  ),
);
const server = Bun.serve({
  port,
  hostname,
  idleTimeout,
  fetch: app.fetch,
});
resolveSocketIp = (request) => server.requestIP(request)?.address;
console.log(`Matrix-Base API listening at http://${hostname}:${port}`);

const shutdown = createGracefulShutdown({
  server,
  timeoutMs: Number(Bun.env.SHUTDOWN_TIMEOUT_MS ?? 10_000),
  onDrainStart: () => {
    draining = true;
  },
  resources: [
    { name: "telemetry", close: () => telemetry.shutdown() },
    { name: "rate-limit-store", close: () => rateLimitStore?.close() },
    { name: "cache-store", close: () => cacheStore?.close?.() },
    { name: "database", close: () => database?.close() },
  ],
  exit: (code) => process.exit(code),
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
