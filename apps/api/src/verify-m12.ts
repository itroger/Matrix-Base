import assert from "node:assert/strict";
import {
  articles,
  createDatabase,
  dataRevisions,
  dataSources,
  inArray,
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
import { createLocalHashEmbeddingProvider } from "./services/embedding-service";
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

const submitterToken = "verify-m12-submitter-token-0001";
const reviewerToken = "verify-m12-reviewer-token-0002";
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
const embeddingProvider = createLocalHashEmbeddingProvider();
const semanticService = createSemanticService({
  db: database.db,
  catalog: rawCatalog,
  provider: embeddingProvider,
});

const capturedPrompts: { system: string; prompt: string }[] = [];
let generatorCalls = 0;
const assistant = createAssistantService({
  search: searchIndex,
  generate: async (input) => {
    generatorCalls += 1;
    capturedPrompts.push(input);
    return `Grounded fixture answer [1]`;
  },
});

const app = createApp(database.ready, {
  catalog: rawCatalog,
  search: searchIndex,
  semanticSearch: semanticService,
  assistant,
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
    }),
  ),
});

const suffix = crypto.randomUUID().slice(0, 8);
const technologyId = crypto.randomUUID();
const articleId = crypto.randomUUID();
const sourceId = crypto.randomUUID();
const technologySlug = `verify-m12-tech-${suffix}`;
const articleSlug = `verify-m12-article-${suffix}`;
const technologyName = `Verify M12 Semantic ${suffix}`;
const articleTitle = `Verify M12 HBM Article ${suffix}`;
const createdRevisionIds: string[] = [];

const source = {
  id: sourceId,
  kind: "official" as const,
  publisher: "Verification Fixture",
  url: "https://example.org/specs/verify-m12",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  locator: "Table 12",
};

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

try {
  await verifyAndPublish("technology", technologyId, [
    ["name", technologyName, technologyName],
    ["slug", technologySlug, technologySlug],
    ["category", "Memory", "Memory"],
    [
      "summary",
      "Stacked HBM semantic fixture for accelerator memory.",
      "Stacked HBM semantic fixture for accelerator memory.",
    ],
  ]);
  const articleBody = `## Semantic Fixture ${suffix}\n\nHBM stacks DRAM dies for high bandwidth accelerator memory.`;
  await verifyAndPublish("article", articleId, [
    ["title", articleTitle, articleTitle],
    ["slug", articleSlug, articleSlug],
    [
      "summary",
      "Semantic retrieval explains HBM stacked memory for accelerators.",
      "Semantic retrieval explains HBM stacked memory for accelerators.",
    ],
    ["body", articleBody, articleBody],
    ["author", "Verification Fixture", "Verification Fixture"],
    ["publishedOn", "2026-03-01", "2026-03-01"],
    ["technologyId", technologyId, technologyId],
  ]);

  // 1. Semantic index rebuild, deterministic skip, and pgvector similarity search.
  const firstReindex = await semanticService.reindex();
  assert.ok(firstReindex.documents >= 2);
  assert.ok(firstReindex.embedded >= 2);
  assert.ok(firstReindex.byType.technology >= 1);
  assert.ok(firstReindex.byType.article >= 1);

  const secondReindex = await semanticService.reindex();
  assert.equal(secondReindex.embedded, 0);
  assert.ok(secondReindex.skipped >= 2);

  const semanticResponse = await semanticService.search({
    q: "stacked HBM memory accelerators",
    limit: 10,
    offset: 0,
  });
  const articleHit = semanticResponse.items.find(
    (item) => item.recordId === articleId,
  );
  assert.ok(articleHit, "Expected fixture article in semantic results");
  assert.equal(articleHit?.type, "article");
  assert.equal(articleHit?.href, `/articles/${articleSlug}`);
  assert.ok((articleHit?.similarity ?? 0) > 0);

  const filtered = await semanticService.search({
    q: "stacked HBM memory accelerators",
    type: "technology",
    limit: 10,
    offset: 0,
  });
  assert.ok(filtered.items.every((item) => item.type === "technology"));
  assert.ok(filtered.items.some((item) => item.recordId === technologyId));

  // 2. Semantic search HTTP contract.
  const semanticApiResponse = await app.request(
    `/api/v1/search/semantic?q=${encodeURIComponent(`HBM stacked memory ${suffix}`)}&type=article&limit=5&offset=0`,
  );
  assert.equal(semanticApiResponse.status, 200);
  const semanticApi = SemanticSearchResponse.parse(
    await semanticApiResponse.json(),
  );
  assert.equal(semanticApi.limit, 5);
  assert.ok(
    semanticApi.items.some(
      (item) => item.type === "article" && item.recordId === articleId,
    ),
  );
  assert.equal((await app.request("/api/v1/search/semantic")).status, 400);

  // 3. Assistant grounding, citations and fail-closed behavior.
  await searchIndex.reindex();
  const answerResponse = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: articleTitle }),
  });
  assert.equal(answerResponse.status, 200);
  const answer = AssistantAnswer.parse(await answerResponse.json());
  assert.equal(answer.grounded, true);
  assert.equal(answer.answer, "Grounded fixture answer [1]");
  assert.ok(
    answer.citations.some(
      (citation) =>
        citation.type === "article" && citation.recordId === articleId,
    ),
  );
  assert.equal(generatorCalls, 1);
  assert.equal(capturedPrompts.length, 1);
  assert.match(
    capturedPrompts[0]?.system ?? "",
    /Use ONLY the verified published records/,
  );
  assert.match(capturedPrompts[0]?.prompt ?? "", new RegExp(articleTitle));
  assert.match(
    capturedPrompts[0]?.prompt ?? "",
    /\/articles\/verify-m12-article-/,
  );

  const noRecordsResponse = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question: `unmatchedtoken${suffix}${suffix}`,
    }),
  });
  assert.equal(noRecordsResponse.status, 200);
  const noRecords = AssistantAnswer.parse(await noRecordsResponse.json());
  assert.equal(noRecords.grounded, false);
  assert.equal(noRecords.citations.length, 0);
  assert.equal(generatorCalls, 1, "Model must not be called without records");

  assert.equal(
    (
      await app.request("/api/v1/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "x" }),
      })
    ).status,
    400,
  );

  const unconfigured = createAssistantServiceFromEnv({
    search: searchIndex,
    env: {},
  });
  const unavailable = await unconfigured
    .ask("What is published?")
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
  assert.equal(
    (
      await appWithoutAi.request("/api/v1/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "What is published?" }),
      })
    ).status,
    503,
  );

  console.log(
    "M12 pgvector semantic search, embedding reuse, grounded assistant and citations OK",
  );
} finally {
  await database.db.delete(articles).where(inArray(articles.id, [articleId]));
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
  try {
    await searchIndex.reindex();
    await semanticService.reindex();
  } catch (error) {
    console.error("Failed to restore derived indexes after cleanup", error);
  }
  await database.close();
}
