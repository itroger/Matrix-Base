import assert from "node:assert/strict";
import {
  articles,
  createDatabase,
  dataRevisions,
  dataSources,
  inArray,
  marketObservations,
  technologies,
} from "@matrixbase/database";
import {
  CatalogArticleItem,
  CatalogMarketObservationItem,
  CatalogTechnologyItem,
  SearchResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import {
  type CacheStore,
  createCachedCatalogService,
  createValkeyCache,
} from "./services/cache-service";
import { createCatalogService } from "./services/catalog-service";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for M9 verification");
}
const meiliUrl = Bun.env.MEILI_URL;
if (!meiliUrl) {
  throw new Error("MEILI_URL is required for M9 verification");
}

const submitterToken = "verify-m9-submitter-token-0001";
const reviewerToken = "verify-m9-reviewer-token-0002";
const submitterId = "00000000-0000-4000-8000-000000000901";
const reviewerId = "00000000-0000-4000-8000-000000000902";

const database = createDatabase(connectionString);
const rawCatalog = createCatalogService(database.db);
const meili = createMeilisearchClient({
  baseUrl: meiliUrl,
  ...(Bun.env.MEILI_MASTER_KEY ? { apiKey: Bun.env.MEILI_MASTER_KEY } : {}),
  ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
});
const searchIndex = createSearchIndex({ catalog: rawCatalog, meili });
const cache: CacheStore | undefined = Bun.env.VALKEY_URL
  ? createValkeyCache(Bun.env.VALKEY_URL)
  : undefined;
const cacheNamespace = "matrixbase:verify-m9";
const catalog = createCachedCatalogService(rawCatalog, {
  cache,
  namespace: cacheNamespace,
  onPublished: (event) =>
    searchIndex.syncPublishedRecord(event.entity, event.recordId),
});

const app = createApp(database.ready, {
  catalog,
  search: searchIndex,
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
    }),
  ),
});

const technologyId = crypto.randomUUID();
const articleId = crypto.randomUUID();
const observationId = crypto.randomUUID();
const sourceId = crypto.randomUUID();
const suffix = technologyId.slice(0, 8);
const technologySlug = `verify-hbm-tech-${suffix}`;
const articleSlug = `verify-hbm-article-${suffix}`;
const observationSlug = `verify-market-observation-${suffix}`;
const createdRevisionIds: string[] = [];

const source = {
  id: sourceId,
  kind: "community" as const,
  publisher: "MatrixBase Verification Fixture",
  url: "https://example.org/editorial/verify-m9",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  locator: "Editorial manuscript snapshot",
};

async function submitField(
  entity: string,
  recordId: string,
  field: string,
  value: unknown,
  rawValue: string,
  options: { supersedesId?: string } = {},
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
      ...(options.supersedesId ? { supersedesId: options.supersedesId } : {}),
      source,
    }),
  });
  assert.equal(
    response.status,
    201,
    `Expected 201 submitting ${entity}.${field}`,
  );
  const body = (await response.json()) as { id: string };
  createdRevisionIds.push(body.id);
  return body.id;
}

async function verifyAndPublish(
  entity: string,
  recordId: string,
  fields: readonly (readonly [string, unknown, string])[],
): Promise<Record<string, string>> {
  const revisionsByField: Record<string, string> = {};
  for (const [field, value, raw] of fields) {
    const revisionId = await submitField(entity, recordId, field, value, raw);
    revisionsByField[field] = revisionId;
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
  return revisionsByField;
}

async function search(query: string) {
  const response = await app.request(`/api/v1/search?${query}`);
  assert.equal(response.status, 200, `Expected 200 searching ${query}`);
  return SearchResponse.parse(await response.json());
}

const articleBody = [
  "## Verified MDX Heading",
  "",
  "This article uses **verified MDX** content with a GFM table.",
  "",
  "| Feature | Detail |",
  "| --- | --- |",
  `| Stacking | ${suffix} |`,
].join("\n");

try {
  await verifyAndPublish("technology", technologyId, [
    [
      "name",
      `Verify HBM Technology ${suffix}`,
      `Verify HBM Technology ${suffix}`,
    ],
    ["slug", technologySlug, technologySlug],
    ["category", "Memory", "Memory"],
    [
      "summary",
      "Verified stacked memory fixture.",
      "Verified stacked memory fixture.",
    ],
  ]);

  const articleRevisions = await verifyAndPublish("article", articleId, [
    ["title", `Verify HBM Article ${suffix}`, `Verify HBM Article ${suffix}`],
    ["slug", articleSlug, articleSlug],
    [
      "summary",
      "Verified MDX article fixture.",
      "Verified MDX article fixture.",
    ],
    ["body", articleBody, articleBody],
    ["author", "Verification Fixture", "Verification Fixture"],
    ["publishedOn", "2026-02-01", "2026-02-01"],
    ["technologyId", technologyId, technologyId],
  ]);

  await verifyAndPublish("marketObservation", observationId, [
    [
      "title",
      `Verify Market Observation ${suffix}`,
      `Verify Market Observation ${suffix}`,
    ],
    ["slug", observationSlug, observationSlug],
    ["topic", "AI accelerators", "AI accelerators"],
    [
      "summary",
      "Verified market observation fixture.",
      "Verified market observation fixture.",
    ],
    [
      "body",
      "### Observation Note\n\n- Point one\n- Point two",
      "### Observation Note\n\n- Point one\n- Point two",
    ],
    ["analyst", "Verification Analyst", "Verification Analyst"],
    ["observedOn", "2026-02-03", "2026-02-03"],
  ]);

  // 1. Catalog content API: technologies list/detail with related articles.
  const techListResponse = await app.request("/api/v1/catalog/technologies");
  assert.equal(techListResponse.status, 200);
  const techList = (await techListResponse.json()) as {
    items: { id: string }[];
  };
  assert.ok(techList.items.some((item) => item.id === technologyId));

  const techDetailResponse = await app.request(
    `/api/v1/catalog/technologies/${technologySlug}`,
  );
  assert.equal(techDetailResponse.status, 200);
  const techDetail = CatalogTechnologyItem.parse(
    await techDetailResponse.json(),
  );
  assert.equal(techDetail.technology.id, technologyId);
  assert.ok(techDetail.articles.some((article) => article.id === articleId));
  assert.ok(techDetail.provenance?.name);

  // 2. Articles list/detail with exact MDX body and linked technology.
  const articleListResponse = await app.request("/api/v1/catalog/articles");
  assert.equal(articleListResponse.status, 200);
  const articleList = (await articleListResponse.json()) as {
    items: { id: string; body: string }[];
  };
  assert.ok(
    articleList.items.some(
      (item) => item.id === articleId && item.body === articleBody,
    ),
  );

  const articleDetailResponse = await app.request(
    `/api/v1/catalog/articles/${articleSlug}`,
  );
  assert.equal(articleDetailResponse.status, 200);
  const articleDetail = CatalogArticleItem.parse(
    await articleDetailResponse.json(),
  );
  assert.equal(articleDetail.article.body, articleBody);
  assert.equal(articleDetail.technology?.id, technologyId);
  assert.ok(articleDetail.provenance?.body);

  // 3. Market observations list/detail with provenance.
  const observationListResponse = await app.request(
    "/api/v1/catalog/market-observations",
  );
  assert.equal(observationListResponse.status, 200);
  const observationList = (await observationListResponse.json()) as {
    items: { id: string }[];
  };
  assert.ok(observationList.items.some((item) => item.id === observationId));

  const observationDetailResponse = await app.request(
    `/api/v1/catalog/market-observations/${observationSlug}`,
  );
  assert.equal(observationDetailResponse.status, 200);
  const observationDetail = CatalogMarketObservationItem.parse(
    await observationDetailResponse.json(),
  );
  assert.equal(observationDetail.observation.id, observationId);
  assert.ok(observationDetail.provenance?.body);

  // 4. Search index includes reviewed content and type filters isolate it.
  await searchIndex.reindex();
  const articleSearch = await search(
    `q=${encodeURIComponent(articleSlug)}&type=article`,
  );
  const articleHit = articleSearch.items.find(
    (item) => item.recordId === articleId,
  );
  assert.ok(articleHit, "Expected article hit after reindex");
  assert.equal(articleHit.href, `/articles/${articleSlug}`);

  const observationSearch = await search(
    `q=${encodeURIComponent(observationSlug)}&type=marketObservation`,
  );
  const observationHit = observationSearch.items.find(
    (item) => item.recordId === observationId,
  );
  assert.ok(observationHit, "Expected market observation hit after reindex");
  assert.equal(observationHit.href, `/market-observations/${observationSlug}`);

  const technologySearch = await search(
    `q=${encodeURIComponent(technologySlug)}&type=technology`,
  );
  const technologyHit = technologySearch.items.find(
    (item) => item.recordId === technologyId,
  );
  assert.ok(technologyHit, "Expected technology hit after reindex");
  assert.equal(technologyHit.href, `/technologies/${technologySlug}`);

  // 5. Superseding the MDX body incrementally updates searchable content.
  const updatedBody = `${articleBody}\nIncremental token: verify-m9-${suffix}.`;
  const updatedBodyRevision = await submitField(
    "article",
    articleId,
    "body",
    updatedBody,
    updatedBody,
    { supersedesId: articleRevisions.body },
  );
  const verifyBody = await app.request(
    `/api/v1/revisions/${updatedBodyRevision}/review`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "verify" }),
    },
  );
  assert.equal(verifyBody.status, 200);
  const republishArticle = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity: "article", recordId: articleId }),
  });
  assert.equal(republishArticle.status, 200);

  const updatedSearch = await search(
    `q=${encodeURIComponent(`verify-m9-${suffix}`)}&type=article`,
  );
  assert.ok(
    updatedSearch.items.some((item) => item.recordId === articleId),
    "Expected incremental publish to refresh indexed article body",
  );
  const updatedArticleResponse = await app.request(
    `/api/v1/catalog/articles/${articleSlug}`,
  );
  const updatedArticle = CatalogArticleItem.parse(
    await updatedArticleResponse.json(),
  );
  assert.equal(updatedArticle.article.body, updatedBody);
  assert.equal(updatedArticle.provenance?.body, updatedBodyRevision);

  // 6. Cached content catalog reads populate Valkey.
  if (cache) {
    await app.request("/api/v1/catalog/articles");
    const generation = (await cache.get(`${cacheNamespace}:gen`)) ?? "0";
    const cachedEntry = await cache.get(
      `${cacheNamespace}:g${generation}:articles`,
    );
    assert.ok(
      cachedEntry,
      "Expected article catalog list to populate Valkey cache",
    );
  }

  console.log(
    "M9 content domains, MDX catalog API, provenance, search sync and cache OK",
  );
} finally {
  await database.db.delete(articles).where(inArray(articles.id, [articleId]));
  await database.db
    .delete(marketObservations)
    .where(inArray(marketObservations.id, [observationId]));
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
  } catch (error) {
    console.error("Failed to restore search index after cleanup", error);
  }
  cache?.close?.();
  await database.close();
}
