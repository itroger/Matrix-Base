import { createDatabase } from "@matrixbase/database";
import { createApp } from "./app";
import {
  type ActorResolver,
  createBearerActorResolver,
  createCompositeActorResolver,
} from "./auth";
import {
  createBetterAuthActorResolver,
  createMatrixBaseAuth,
} from "./better-auth";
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
import { createJobRunReader } from "./services/job-queue";
import {
  createMatrixAgentClient,
  resolveMatrixAgentConfig,
} from "./services/matrix-agent-client";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";
import {
  createSemanticService,
  withSemanticFallback,
} from "./services/semantic-service";

const port = Number(Bun.env.API_PORT ?? 3080);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_PORT must be a valid TCP port");
}

const database = Bun.env.DATABASE_URL
  ? createDatabase(Bun.env.DATABASE_URL)
  : undefined;

const auth =
  database && Bun.env.BETTER_AUTH_SECRET
    ? createMatrixBaseAuth({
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
const search =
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
const retrieval =
  search && semanticSearch
    ? withSemanticFallback(
        search,
        semanticSearch,
        embeddingProvider.fallbackMinSimilarity,
      )
    : search;
const assistant = retrieval
  ? createAssistantServiceFromEnv({
      search: retrieval,
      ...(matrixAgentClient ? { client: matrixAgentClient } : {}),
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
const catalog = rawCatalog
  ? createCachedCatalogService(rawCatalog, {
      cache: cacheStore,
      onPublished:
        search || semanticSearch
          ? async (event) => {
              if (search) {
                await search.syncPublishedRecord(event.entity, event.recordId);
              }
              if (semanticSearch) {
                await semanticSearch.reindex();
              }
            }
          : undefined,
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
const telemetry = startTelemetry({ serviceName: "matrixbase-api" });
const databaseProbe = database?.ready ?? (async () => false);
let draining = false;
const readinessProbe = async () => {
  if (draining) return false;
  return databaseProbe();
};
const statusProbeTimeoutMs = Number(Bun.env.STATUS_PROBE_TIMEOUT_MS ?? 2_000);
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
        {
          name: "matrix-agent" as const,
          required: false,
          check: async () => {
            const status = await matrixAgentClient.health({
              timeoutMs:
                Number.isFinite(statusProbeTimeoutMs) &&
                statusProbeTimeoutMs > 0
                  ? statusProbeTimeoutMs
                  : 2_000,
            });
            return status.ok && status.gatewayEnabled;
          },
        },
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
  authHandler: auth ? (req) => auth.handler(req) : undefined,
  requestLogger: createRequestLogger(),
  ...(rateLimitStore
    ? {
        rateLimit: {
          createLimiter: ({ scope, windowMs, max }) =>
            createDistributedRateLimiter({
              store: rateLimitStore,
              namespace: `matrixbase:ratelimit:v1:${scope}`,
              windowMs,
              max,
            }),
        },
      }
    : {}),
});
const hostname = Bun.env.API_HOST ?? "127.0.0.1";
const server = Bun.serve({
  port,
  hostname,
  fetch: app.fetch,
});
console.log(`MatrixBase API listening at http://${hostname}:${port}`);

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
