import { resolve } from "node:path";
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
import { createRequestLogger, startTelemetry } from "./observability";
import { createAssistantServiceFromEnv } from "./services/assistant-service";
import {
  createCachedCatalogService,
  createValkeyCache,
} from "./services/cache-service";
import { createCatalogService } from "./services/catalog-service";
import {
  createAuditService,
  createCommentService,
} from "./services/collaboration-service";
import { createEmbeddingProviderFromEnv } from "./services/embedding-service";
import {
  createEvidenceService,
  createLocalEvidenceStore,
  createS3EvidenceStore,
} from "./services/evidence-service";
import { createJobRunReader } from "./services/job-queue";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";
import { createSemanticService } from "./services/semantic-service";

const port = Number(Bun.env.API_PORT ?? 4000);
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
const search =
  rawCatalog && Bun.env.MEILI_URL
    ? createSearchIndex({
        catalog: rawCatalog,
        meili: createMeilisearchClient({
          baseUrl: Bun.env.MEILI_URL,
          ...(Bun.env.MEILI_MASTER_KEY
            ? { apiKey: Bun.env.MEILI_MASTER_KEY }
            : {}),
          ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
        }),
      })
    : undefined;
const embeddingProvider = createEmbeddingProviderFromEnv();
const semanticSearch =
  rawCatalog && database
    ? createSemanticService({
        db: database.db,
        catalog: rawCatalog,
        provider: embeddingProvider,
      })
    : undefined;
const assistant = search
  ? createAssistantServiceFromEnv({ search })
  : undefined;
const cacheStore = Bun.env.VALKEY_URL
  ? createValkeyCache(Bun.env.VALKEY_URL)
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

const evidenceStore =
  Bun.env.EVIDENCE_S3_BUCKET && Bun.env.EVIDENCE_S3_ENDPOINT
    ? createS3EvidenceStore({
        endpoint: Bun.env.EVIDENCE_S3_ENDPOINT,
        bucket: Bun.env.EVIDENCE_S3_BUCKET,
        ...(Bun.env.EVIDENCE_S3_REGION
          ? { region: Bun.env.EVIDENCE_S3_REGION }
          : {}),
        ...(Bun.env.EVIDENCE_S3_ACCESS_KEY_ID
          ? { accessKeyId: Bun.env.EVIDENCE_S3_ACCESS_KEY_ID }
          : {}),
        ...(Bun.env.EVIDENCE_S3_SECRET_ACCESS_KEY
          ? { secretAccessKey: Bun.env.EVIDENCE_S3_SECRET_ACCESS_KEY }
          : {}),
      })
    : createLocalEvidenceStore(
        Bun.env.EVIDENCE_STORE_DIR ??
          resolve(import.meta.dir, "../../../.matrixbase/evidence"),
      );
const evidence = database
  ? createEvidenceService({ db: database.db, store: evidenceStore })
  : undefined;
const jobRuns = database ? createJobRunReader(database.db) : undefined;
const comments = database ? createCommentService(database.db) : undefined;
const audit = database ? createAuditService(database.db) : undefined;
const telemetry = startTelemetry({ serviceName: "matrixbase-api" });

const app = createApp(database?.ready ?? (async () => false), {
  catalog,
  search,
  semanticSearch,
  assistant,
  evidence,
  comments,
  audit,
  jobRuns,
  resolveActor: createCompositeActorResolver(resolvers),
  authHandler: auth ? (req) => auth.handler(req) : undefined,
  requestLogger: createRequestLogger(),
});
const hostname = Bun.env.API_HOST ?? "127.0.0.1";
const server = Bun.serve({
  port,
  hostname,
  fetch: app.fetch,
});
console.log(`MatrixBase API listening at http://${hostname}:${port}`);

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, stopping MatrixBase API…`);
  server.stop(true);
  await telemetry.shutdown().catch(() => undefined);
  await database?.close();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
