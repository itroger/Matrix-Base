import assert from "node:assert/strict";
import {
  architectures,
  createDatabase,
  dataRevisions,
  dataSources,
  gpuSpecs,
  hardware,
  inArray,
  manufacturers,
  motherboardSpecs,
} from "@matrix-base/database";
import { SearchResponse } from "@matrix-base/schemas";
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
  throw new Error("DATABASE_URL is required for Search verification");
}
const meiliUrl = Bun.env.MEILI_URL;
if (!meiliUrl) {
  throw new Error("MEILI_URL is required for Search verification");
}

const submitterToken = "verify-search-submitter-token-0001";
const reviewerToken = "verify-search-reviewer-token-0002";
const submitterId = "00000000-0000-4000-8000-000000000801";
const reviewerId = "00000000-0000-4000-8000-000000000802";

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
const cacheNamespace = "matrix-base:verify-search";
const catalog = createCachedCatalogService(rawCatalog, {
  cache,
  namespace: cacheNamespace,
  onPublished: (event) =>
    searchIndex.syncPublishedRecord(event.entity, event.recordId),
});

const app = createApp(database.ready, {
  catalog,
  search: searchIndex,
  rateLimit: { enabled: false },
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
    }),
  ),
});

const manufacturerId = crypto.randomUUID();
const architectureId = crypto.randomUUID();
const gpuId = crypto.randomUUID();
const sourceId = crypto.randomUUID();
const suffix = manufacturerId.slice(0, 8);
const gpuSlug = `verify-search-gpu-${suffix}`;
const gpuName = `Verify Search GPU ${suffix}`;
const motherboardId = crypto.randomUUID();
const motherboardSlug = `verify-search-board-${suffix}`;
const motherboardName = `Verify Search Board ${suffix}`;
const createdRevisionIds: string[] = [];

const source = {
  id: sourceId,
  kind: "official" as const,
  publisher: "Verification Fixture",
  url: "https://example.org/specs/verify-search-gpu",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  locator: "Table 1",
};

async function submitField(
  entity: string,
  recordId: string,
  field: string,
  value: unknown,
  rawValue: string,
  options: { rawUnit?: string; supersedesId?: string } = {},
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
      ...(options.rawUnit ? { rawUnit: options.rawUnit } : {}),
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
): Promise<string[]> {
  const revisionIds: string[] = [];
  for (const [field, value, raw] of fields) {
    const revisionId = await submitField(entity, recordId, field, value, raw);
    revisionIds.push(revisionId);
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
  return revisionIds;
}

async function search(query: string) {
  const response = await app.request(`/api/v1/search?${query}`);
  assert.equal(response.status, 200, `Expected 200 searching ${query}`);
  return SearchResponse.parse(await response.json());
}

try {
  // Publish a synthetic fixture through the normal review workflow.
  await verifyAndPublish("manufacturer", manufacturerId, [
    ["name", "Verify Search Corp", "Verify Search Corp"],
    ["slug", `verify-search-corp-${suffix}`, `verify-search-corp-${suffix}`],
  ]);
  await verifyAndPublish("architecture", architectureId, [
    ["name", "Verify Search Arch", "Verify Search Arch"],
    ["slug", `verify-search-arch-${suffix}`, `verify-search-arch-${suffix}`],
    ["manufacturerId", manufacturerId, manufacturerId],
  ]);
  await verifyAndPublish("hardware", gpuId, [
    ["name", gpuName, gpuName],
    ["slug", gpuSlug, gpuSlug],
    ["manufacturerId", manufacturerId, manufacturerId],
    ["kind", "gpu", "gpu"],
  ]);
  const gpuRevisionIds = await verifyAndPublish("gpuSpecs", gpuId, [
    ["architectureId", architectureId, architectureId],
    ["memoryBytes", 24 * 1024 ** 3, "24"],
    ["memoryType", "GDDR6X", "GDDR6X"],
    ["bandwidthGBps", 1008, "1008"],
    ["boardPowerW", 450, "450"],
  ]);
  const initialPowerRevisionId = gpuRevisionIds.at(-1);
  assert.ok(initialPowerRevisionId);

  // Full rebuild is derived from authoritative published records only.
  const rebuilt = await searchIndex.reindex();
  assert.ok(rebuilt.byType.hardware >= 1, "Expected at least one GPU document");
  const rebuiltResponse = await search(`q=${encodeURIComponent(gpuSlug)}`);
  const hit = rebuiltResponse.items.find(
    (item) => item.recordId === gpuId && item.type === "hardware",
  );
  assert.ok(hit, "Expected fixture GPU to be searchable after reindex");
  assert.equal(hit.href, `/hardware/${gpuSlug}`);
  assert.equal(hit.title, gpuName);
  assert.match(hit.summary, /24 GiB GDDR6X/);

  // Type filter isolates hardware hits from other record types.
  const filtered = await search(
    `q=${encodeURIComponent(gpuSlug)}&type=hardware&limit=5&offset=0`,
  );
  assert.equal(filtered.limit, 5);
  assert.ok(filtered.items.every((item) => item.type === "hardware"));
  assert.ok(filtered.items.some((item) => item.recordId === gpuId));

  const wrongType = await search(
    `q=${encodeURIComponent(gpuSlug)}&type=aiModel`,
  );
  assert.ok(
    wrongType.items.every((item) => item.recordId !== gpuId),
    "Type filter must exclude fixture from AI model results",
  );

  const invalid = await app.request("/api/v1/search");
  assert.equal(invalid.status, 400);
  const invalidType = await app.request("/api/v1/search?q=rtx&type=cpu");
  assert.equal(invalidType.status, 400);

  // Publishing a superseding revision incrementally updates the indexed hit.
  const powerRevision = await submitField(
    "gpuSpecs",
    gpuId,
    "boardPowerW",
    455,
    "455",
    { rawUnit: "W", supersedesId: initialPowerRevisionId },
  );
  const verifyUpdate = await app.request(
    `/api/v1/revisions/${powerRevision}/review`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "verify" }),
    },
  );
  assert.equal(verifyUpdate.status, 200);
  const republish = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity: "gpuSpecs", recordId: gpuId }),
  });
  assert.equal(republish.status, 200);

  const updated = await search(`q=${encodeURIComponent(gpuSlug)}`);
  const updatedHit = updated.items.find((item) => item.recordId === gpuId);
  assert.ok(
    updatedHit,
    "Expected incremental publish to keep document searchable",
  );
  assert.match(updatedHit.summary, /455 W board power/);

  // Publishing a motherboard incrementally upserts its search document.
  await verifyAndPublish("hardware", motherboardId, [
    ["name", motherboardName, motherboardName],
    ["slug", motherboardSlug, motherboardSlug],
    ["manufacturerId", manufacturerId, manufacturerId],
    ["kind", "motherboard", "motherboard"],
  ]);
  const boardSpecRevisions = await verifyAndPublish(
    "motherboardSpecs",
    motherboardId,
    [
      ["platform", "Intel", "Intel"],
      ["series", "ROG", "ROG"],
      ["chipset", "Z890", "Z890"],
      ["socket", "LGA 1851", "LGA 1851"],
      ["formFactor", "ATX", "ATX"],
      ["memory", "4x DDR5", "4x DDR5"],
      ["m2Slots", 4, "4"],
      ["networking", "2.5GbE + Wi-Fi 7", "2.5GbE + Wi-Fi 7"],
    ],
  );
  const boardHit = await search(`q=${encodeURIComponent(motherboardSlug)}`);
  const motherboardFound = boardHit.items.find(
    (item) => item.recordId === motherboardId && item.type === "hardware",
  );
  assert.ok(
    motherboardFound,
    "Expected incremental motherboard publish to index its document",
  );
  assert.equal(
    motherboardFound.href,
    `/hardware/motherboards/${motherboardSlug}`,
  );
  assert.match(motherboardFound.summary, /2\.5GbE \+ Wi-Fi 7/);

  const networkingRevisionId = boardSpecRevisions.at(-1);
  assert.ok(networkingRevisionId);
  const updatedNetworking = await submitField(
    "motherboardSpecs",
    motherboardId,
    "networking",
    "5GbE + Wi-Fi 7",
    "5GbE + Wi-Fi 7",
    { supersedesId: networkingRevisionId },
  );
  const verifyNetworking = await app.request(
    `/api/v1/revisions/${updatedNetworking}/review`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "verify" }),
    },
  );
  assert.equal(verifyNetworking.status, 200);
  const republishBoard = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      entity: "motherboardSpecs",
      recordId: motherboardId,
    }),
  });
  assert.equal(republishBoard.status, 200);
  const updatedBoardHit = await search(
    `q=${encodeURIComponent(motherboardSlug)}`,
  );
  const updatedMotherboard = updatedBoardHit.items.find(
    (item) => item.recordId === motherboardId,
  );
  assert.ok(
    updatedMotherboard,
    "Expected motherboard spec update to keep document searchable",
  );
  assert.match(updatedMotherboard.summary, /5GbE \+ Wi-Fi 7/);

  // Hot catalog reads populate Valkey and are invalidated by publication.
  if (cache) {
    await app.request("/api/v1/catalog/gpus");
    const generation = (await cache.get(`${cacheNamespace}:gen`)) ?? "0";
    const cachedEntry = await cache.get(
      `${cacheNamespace}:g${generation}:gpus`,
    );
    assert.ok(
      cachedEntry,
      "Expected GPU catalog list to populate Valkey cache",
    );
    const beforeGen = generation;

    const anotherPower = await submitField(
      "gpuSpecs",
      gpuId,
      "boardPowerW",
      460,
      "460",
      { rawUnit: "W", supersedesId: powerRevision },
    );
    const verifyAnother = await app.request(
      `/api/v1/revisions/${anotherPower}/review`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ decision: "verify" }),
      },
    );
    assert.equal(verifyAnother.status, 200);
    const republishAnother = await app.request("/api/v1/publish", {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ entity: "gpuSpecs", recordId: gpuId }),
    });
    assert.equal(republishAnother.status, 200);
    const nextGeneration = (await cache.get(`${cacheNamespace}:gen`)) ?? "0";
    assert.notEqual(
      nextGeneration,
      beforeGen,
      "Publishing must bump catalog cache generation",
    );
  }

  console.log(
    "Search indexing, type filters, incremental publish sync and Valkey cache OK",
  );
} finally {
  await database.db
    .delete(motherboardSpecs)
    .where(inArray(motherboardSpecs.hardwareId, [motherboardId]));
  await database.db
    .delete(gpuSpecs)
    .where(inArray(gpuSpecs.hardwareId, [gpuId]));
  await database.db
    .delete(hardware)
    .where(inArray(hardware.id, [gpuId, motherboardId]));
  await database.db
    .delete(architectures)
    .where(inArray(architectures.id, [architectureId]));
  await database.db
    .delete(manufacturers)
    .where(inArray(manufacturers.id, [manufacturerId]));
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
