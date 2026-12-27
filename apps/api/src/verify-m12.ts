import assert from "node:assert/strict";
import { createDatabase, semanticDocuments } from "@matrixbase/database";
import { AssistantAnswer, SemanticSearchResponse } from "@matrixbase/schemas";
import { createApp } from "./app";
import {
  createAssistantService,
  createAssistantServiceFromEnv,
} from "./services/assistant-service";
import { createCatalogService } from "./services/catalog-service";
import {
  createEmbeddingProviderFromEnv,
  EMBEDDING_DIMENSIONS,
} from "./services/embedding-service";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";
import { createSemanticService } from "./services/semantic-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for M12 verification");
}
const meiliUrl = Bun.env.MEILI_URL;
if (!meiliUrl) {
  throw new Error("MEILI_URL is required for M12 verification");
}

const database = createDatabase(connectionString);
const rawCatalog = createCatalogService(database.db);
const searchIndex = createSearchIndex({
  catalog: rawCatalog,
  meili: createMeilisearchClient({
    baseUrl: meiliUrl,
    ...(Bun.env.MEILI_MASTER_KEY ? { apiKey: Bun.env.MEILI_MASTER_KEY } : {}),
    ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
  }),
});
const embeddingProvider = createEmbeddingProviderFromEnv();
const semanticService = createSemanticService({
  db: database.db,
  catalog: rawCatalog,
  provider: embeddingProvider,
});

try {
  const existingModels = await database.db
    .selectDistinct({ embeddingModel: semanticDocuments.embeddingModel })
    .from(semanticDocuments);
  const nonLocalModels = existingModels
    .map((row) => row.embeddingModel)
    .filter((model) => !model.startsWith("local-hash-"));
  if (
    !embeddingProvider.productionReady &&
    nonLocalModels.length > 0 &&
    !process.argv.includes("--force-local")
  ) {
    throw new Error(
      `Refusing to overwrite non-local semantic_documents (${nonLocalModels.join(", ")}) with ${embeddingProvider.name}. Set EMBEDDING_PROVIDER=matrix-agent, use an isolated database, or pass --force-local.`,
    );
  }

  // 1. Reindex published records with the configured embedding provider.
  const firstReindex = await semanticService.reindex();
  assert.ok(
    firstReindex.documents > 0,
    "Expected at least one published document to embed",
  );
  const secondReindex = await semanticService.reindex();
  assert.equal(secondReindex.embedded, 0, "Second reindex must be idempotent");
  assert.equal(secondReindex.skipped, firstReindex.documents);

  // 2. Semantic search returns schema-valid ranked results.
  let generatorCalls = 0;
  let mockAnswer = "NVIDIA B200 SXM uses 180 GB HBM3e [1].";
  const assistant = createAssistantService({
    search: searchIndex,
    generate: async () => {
      generatorCalls += 1;
      return mockAnswer;
    },
  });
  const app = createApp(database.ready, {
    catalog: rawCatalog,
    search: searchIndex,
    semanticSearch: semanticService,
    assistant,
  });

  const semanticRes = await app.request(
    "/api/v1/search/semantic?q=NVIDIA+B200&limit=5",
  );
  assert.equal(semanticRes.status, 200);
  const semanticBody = SemanticSearchResponse.parse(await semanticRes.json());
  assert.ok(semanticBody.items.length > 0, "Expected semantic search hits");
  assert.equal(
    embeddingProvider.dimensions,
    EMBEDDING_DIMENSIONS,
    "Expected provider dimensions to match schema",
  );

  // 3. Grounded assistant returns cited answer.
  const groundedRes = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "NVIDIA B200 SXM" }),
  });
  assert.equal(groundedRes.status, 200);
  const groundedBody = AssistantAnswer.parse(await groundedRes.json());
  assert.equal(groundedBody.grounded, true);
  assert.ok(groundedBody.citations.length > 0);
  assert.equal(generatorCalls, 1);

  // 4. Uncited / out-of-range citation fails closed with 503 AI_CITATIONS_INVALID.
  mockAnswer = "Uncited answer claiming [99].";
  const invalidCitRes = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "NVIDIA B200 SXM" }),
  });
  assert.equal(invalidCitRes.status, 503);
  const invalidCitBody = (await invalidCitRes.json()) as {
    error: { code: string };
  };
  assert.equal(invalidCitBody.error.code, "AI_CITATIONS_INVALID");
  assert.equal(generatorCalls, 2);

  // 5. No-record question answers honestly without invoking the model.
  const noRecordRes = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question: "zxqvwk non-existent mars weather forecast 99999",
    }),
  });
  assert.equal(noRecordRes.status, 200);
  const noRecordBody = AssistantAnswer.parse(await noRecordRes.json());
  assert.equal(noRecordBody.grounded, false);
  assert.equal(noRecordBody.citations.length, 0);
  assert.equal(generatorCalls, 2, "Model must not be called without records");

  // 6. Unconfigured assistant fails closed with 503 AI_UNAVAILABLE.
  const unconfigured = createAssistantServiceFromEnv({
    search: searchIndex,
    env: {},
  });
  const unavailable = await unconfigured
    .ask("NVIDIA B200 SXM")
    .catch((error: unknown) => error);
  assert.ok(
    typeof unavailable === "object" &&
      unavailable !== null &&
      "code" in unavailable &&
      unavailable.code === "AI_UNAVAILABLE",
  );

  const appWithoutAi = createApp(database.ready, {
    catalog: rawCatalog,
    search: searchIndex,
    semanticSearch: semanticService,
  });
  const unconfiguredRes = await appWithoutAi.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "NVIDIA B200 SXM" }),
  });
  assert.equal(unconfiguredRes.status, 503);

  console.log(
    `M12 semantic search & assistant verified (${firstReindex.documents} docs, ${embeddingProvider.name}, ${EMBEDDING_DIMENSIONS} dims)`,
  );
} finally {
  await database.close();
}
