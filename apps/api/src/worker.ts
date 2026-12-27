import { createDatabase } from "@matrix-base/database";
import { assertProductionConfig } from "./config";
import { createProductionJobs, createProductionSchedules } from "./jobs";
import { startTelemetry } from "./observability";
import { createCatalogService } from "./services/catalog-service";
import { createEmbeddingProviderFromEnv } from "./services/embedding-service";
import { startJobRuntime } from "./services/job-queue";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";
import { createSemanticService } from "./services/semantic-service";

assertProductionConfig();

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required to start the Matrix-Base worker");
}

const telemetry = startTelemetry({ serviceName: "matrix-base-worker" });
const database = createDatabase(connectionString);
const rawCatalog = createCatalogService(database.db);
const searchIndex = Bun.env.MEILI_URL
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
const semanticIndex = createSemanticService({
  db: database.db,
  catalog: rawCatalog,
  provider: createEmbeddingProviderFromEnv(),
});

const runtime = await startJobRuntime({
  connectionString,
  db: database.db,
  jobs: createProductionJobs({ searchIndex, semanticIndex }),
  schedules: createProductionSchedules({
    searchEnabled: Boolean(searchIndex),
    semanticEnabled: true,
  }),
  ...(Bun.env.PG_BOSS_SCHEMA ? { schema: Bun.env.PG_BOSS_SCHEMA } : {}),
  pollingIntervalSeconds: Number(Bun.env.JOB_POLLING_INTERVAL_SECONDS ?? 2),
});

const schedules = await runtime.getSchedules();
console.log(
  JSON.stringify({
    status: "worker-started",
    queues: ["search-reindex", "semantic-reindex", "ingestion-submit"],
    searchIndexEnabled: Boolean(searchIndex),
    semanticIndexEnabled: true,
    schedules,
  }),
);

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  console.log(`Received ${signal}, stopping Matrix-Base worker…`);
  try {
    await runtime.stop();
  } finally {
    await telemetry.shutdown().catch(() => undefined);
    await database.close();
  }
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
