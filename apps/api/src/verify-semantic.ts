import assert from "node:assert/strict";
import {
  createDatabase,
  dataRevisions,
  dataSources,
  inArray,
  semanticDocuments,
  technologies,
} from "@matrixbase/database";
import {
  AssistantAnswer,
  DataRevision,
  SemanticSearchResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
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
  throw new Error("DATABASE_URL is required for Semantic verification");
}
const meiliUrl = Bun.env.MEILI_URL;
if (!meiliUrl) {
  throw new Error("MEILI_URL is required for Semantic verification");
}

const submitterToken = "verify-semantic-submitter-token-0001";
const reviewerToken = "verify-semantic-reviewer-token-0002";
const submitterId = "00000000-0000-4000-8000-000000001201";
const reviewerId = "00000000-0000-4000-8000-000000001202";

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

const suffix = crypto.randomUUID().slice(0, 8);
const technologyId = crypto.randomUUID();
const sourceId = crypto.randomUUID();
const technologySlug = `verify-semantic-tech-${suffix}`;
const technologyName = `Verify Semantic Semantic ${suffix}`;
const createdRevisionIds: string[] = [];

const source = {
  id: sourceId,
  kind: "official" as const,
  publisher: "Verification Fixture",
  url: "https://example.org/specs/verify-semantic",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  locator: "Table 12",
};

let generatorCalls = 0;
let mockAnswer = `Grounded answer for ${technologyName} [1].`;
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
  rateLimit: { enabled: false },
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
    }),
  ),
});

async function submitField(
  entity: string,
  recordId: string,
  field: string,
  value: unknown,
  rawValue: string,
): Promise<string> {
  const response = await app.request("/api/v1/revisions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      entity,
      recordId,
      field,
      value,
      rawValue,
      source,
    }),
  });
  assert.equal(
    response.status,
    201,
    `Expected 201 submitting ${entity}.${field}`,
  );
  const created = DataRevision.parse(await response.json());
  createdRevisionIds.push(created.id);
  return created.id;
}

async function verifyAndPublish(
  entity: string,
  recordId: string,
  fields: readonly (readonly [string, unknown, string])[],
) {
  for (const [field, value, raw] of fields) {
    const revisionId = await submitField(entity, recordId, field, value, raw);
    const review = await app.request(`/api/v1/revisions/${revisionId}/review`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "verify" }),
    });
    assert.equal(
      review.status,
      200,
      `Expected 200 verifying ${entity}.${field}`,
    );
  }
  const publish = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity, recordId }),
  });
  assert.equal(publish.status, 200, `Expected 200 publishing ${entity}`);
}

let touchedIndexes = false;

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

  // 1. Seed a self-contained technology fixture so empty databases pass cleanly.
  touchedIndexes = true;
  await verifyAndPublish("technology", technologyId, [
    ["name", technologyName, technologyName],
    ["slug", technologySlug, technologySlug],
    ["category", "Memory", "Memory"],
    [
      "summary",
      `Verified semantic search fixture ${technologySlug} with stacked HBM memory.`,
      `Verified semantic search fixture ${technologySlug} with stacked HBM memory.`,
    ],
  ]);

  // 2. Reindex published records with the configured embedding provider.
  await searchIndex.reindex();
  const firstReindex = await semanticService.reindex();
  assert.ok(
    firstReindex.documents > 0,
    "Expected at least one published document to embed",
  );
  const secondReindex = await semanticService.reindex();
  assert.equal(secondReindex.embedded, 0, "Second reindex must be idempotent");
  assert.equal(secondReindex.skipped, firstReindex.documents);

  // 3. Semantic search returns schema-valid ranked results containing our fixture.
  const semanticRes = await app.request(
    `/api/v1/search/semantic?q=${encodeURIComponent(technologyName)}&type=technology&limit=5`,
  );
  assert.equal(semanticRes.status, 200);
  const semanticBody = SemanticSearchResponse.parse(await semanticRes.json());
  assert.ok(semanticBody.items.length > 0, "Expected semantic search hits");
  assert.ok(
    semanticBody.items.some((item) => item.recordId === technologyId),
    "Expected semantic search results to include the published fixture",
  );
  assert.equal(
    embeddingProvider.dimensions,
    EMBEDDING_DIMENSIONS,
    "Expected provider dimensions to match schema",
  );

  // 4. Grounded assistant returns cited answer.
  const groundedRes = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: technologyName }),
  });
  assert.equal(groundedRes.status, 200);
  const groundedBody = AssistantAnswer.parse(await groundedRes.json());
  assert.equal(groundedBody.grounded, true);
  assert.ok(groundedBody.citations.length > 0);
  assert.equal(generatorCalls, 1);

  // 5. Uncited / out-of-range citation fails closed with 503 AI_CITATIONS_INVALID.
  mockAnswer = "Uncited answer claiming [99].";
  const invalidCitRes = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: technologyName }),
  });
  assert.equal(invalidCitRes.status, 503);
  const invalidCitBody = (await invalidCitRes.json()) as {
    error: { code: string };
  };
  assert.equal(invalidCitBody.error.code, "AI_CITATIONS_INVALID");
  assert.equal(generatorCalls, 2);

  // 6. No-record question answers honestly without invoking the model.
  const noRecordRes = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question: `unmatchedtoken${suffix}${suffix}`,
    }),
  });
  assert.equal(noRecordRes.status, 200);
  const noRecordBody = AssistantAnswer.parse(await noRecordRes.json());
  assert.equal(noRecordBody.grounded, false);
  assert.equal(noRecordBody.citations.length, 0);
  assert.equal(generatorCalls, 2, "Model must not be called without records");

  // 7. Unconfigured assistant fails closed with 503 AI_UNAVAILABLE.
  const unconfigured = createAssistantServiceFromEnv({
    search: searchIndex,
    env: {},
  });
  const unavailable = await unconfigured
    .ask(technologyName)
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
    rateLimit: { enabled: false },
  });
  const unconfiguredRes = await appWithoutAi.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: technologyName }),
  });
  assert.equal(unconfiguredRes.status, 503);

  console.log(
    `Semantic semantic search & assistant verified (${firstReindex.documents} docs, ${embeddingProvider.name}, ${EMBEDDING_DIMENSIONS} dims)`,
  );
} finally {
  await database.db
    .delete(technologies)
    .where(inArray(technologies.id, [technologyId]));
  if (createdRevisionIds.length > 0) {
    for (const revisionId of [...createdRevisionIds].reverse()) {
      await database.db
        .delete(dataRevisions)
        .where(inArray(dataRevisions.id, [revisionId]));
    }
  }
  await database.db
    .delete(dataSources)
    .where(inArray(dataSources.id, [sourceId]));
  if (touchedIndexes) {
    try {
      await searchIndex.reindex();
      await semanticService.reindex();
    } catch (error) {
      console.error("Failed to restore derived indexes after cleanup", error);
    }
  }
  await database.close();
}
