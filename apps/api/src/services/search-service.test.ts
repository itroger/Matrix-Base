import { expect, test } from "bun:test";
import type {
  CatalogBenchmarkItem,
  CatalogGpuItem,
  CatalogModelItem,
  SearchQuery,
} from "@matrixbase/schemas";
import { ServiceError } from "../errors";
import type { CatalogService } from "./catalog-service";
import {
  buildSearchDocuments,
  createMeilisearchClient,
  createSearchIndex,
  type MeilisearchClient,
} from "./search-service";

const manufacturerId = crypto.randomUUID();
const architectureId = crypto.randomUUID();
const getGpuId = crypto.randomUUID();

const gpu: CatalogGpuItem = {
  hardware: {
    id: getGpuId,
    name: "Fixture RTX 9090",
    slug: "fixture-rtx-9090",
    manufacturerId,
    kind: "gpu",
    releasedOn: "2026-01-01",
  },
  manufacturer: {
    id: manufacturerId,
    name: "Fixture Corp",
    slug: "fixture-corp",
  },
  architecture: {
    id: architectureId,
    name: "Fixture Arch",
    slug: "fixture-arch",
    manufacturerId,
  },
  specs: {
    hardwareId: getGpuId,
    architectureId,
    memoryBytes: 24 * 1024 ** 3,
    memoryType: "GDDR6X",
    bandwidthGBps: 1008,
    boardPowerW: 450,
  },
};

const modelId = crypto.randomUUID();
const variantId = crypto.randomUUID();

const model: CatalogModelItem = {
  model: {
    id: modelId,
    name: "Fixture Llama",
    slug: "fixture-llama",
    developer: "Fixture AI",
  },
  variants: [
    {
      variant: {
        id: variantId,
        name: "Fixture Llama 8B Instruct",
        slug: "fixture-llama-8b-instruct",
        modelId,
        parameters: 8_030_261_248,
        precision: "bfloat16",
        contextTokens: 131_072,
      },
    },
  ],
};

const benchmarkId = crypto.randomUUID();
const resultId = crypto.randomUUID();

const benchmark: CatalogBenchmarkItem = {
  benchmark: {
    id: benchmarkId,
    name: "Fixture Throughput",
    slug: "fixture-throughput",
    version: "1.0",
    metric: "tokens per second",
    unit: "tok/s",
    higherIsBetter: true,
  },
  results: [
    {
      result: {
        id: resultId,
        benchmarkId,
        hardwareId: getGpuId,
        variantId,
        value: 1234,
        scope: "Single GPU FP16",
        environment: {
          os: "Linux 6.8",
          driver: "550.54",
          runtime: "CUDA 12.4",
          configuration: "batch 1",
        },
        observedAt: "2026-01-02T00:00:00.000Z",
      },
      hardware: gpu.hardware,
      manufacturer: gpu.manufacturer,
      variant: model.variants[0]?.variant,
      model: model.model,
    },
  ],
};

function makeCatalog(overrides: Partial<CatalogService> = {}): CatalogService {
  const unexpected = (name: string) => async () => {
    throw new Error(`Unexpected catalog call: ${name}`);
  };
  return {
    submitRevision: unexpected("submitRevision"),
    reviewRevision: unexpected("reviewRevision"),
    publishRecord: unexpected("publishRecord"),
    listRevisions: unexpected("listRevisions"),
    getRevision: unexpected("getRevision"),
    listCatalogGpus: async () => [gpu],
    getCatalogGpuBySlug: unexpected("getCatalogGpuBySlug"),
    listCatalogModels: async () => [model],
    getCatalogModelBySlug: unexpected("getCatalogModelBySlug"),
    listCatalogBenchmarks: async () => [benchmark],
    getCatalogBenchmarkBySlug: unexpected("getCatalogBenchmarkBySlug"),
    listCatalogTechnologies: async () => [],
    getCatalogTechnologyBySlug: unexpected("getCatalogTechnologyBySlug"),
    listCatalogArticles: async () => [],
    getCatalogArticleBySlug: unexpected("getCatalogArticleBySlug"),
    listCatalogMarketObservations: async () => [],
    getCatalogMarketObservationBySlug: unexpected(
      "getCatalogMarketObservationBySlug",
    ),
    ...overrides,
  };
}

test("buildSearchDocuments derives honest searchable metadata from published records", () => {
  const docs = buildSearchDocuments({
    gpus: [gpu],
    models: [model],
    benchmarks: [benchmark],
  });
  expect(docs).toHaveLength(3);

  const gpuDoc = docs.find((doc) => doc.type === "hardware");
  expect(gpuDoc).toMatchObject({
    id: `hardware_${getGpuId}`,
    recordId: getGpuId,
    slug: "fixture-rtx-9090",
    title: "Fixture RTX 9090",
    subtitle: "Fixture Corp · Fixture Arch",
    href: "/hardware/fixture-rtx-9090",
  });
  expect(gpuDoc?.summary).toBe(
    "24 GiB GDDR6X · 1008 GB/s bandwidth · 450 W board power",
  );
  expect(gpuDoc?.keywords).toContain("Fixture Corp");
  expect(gpuDoc?.keywords).toContain("GDDR6X");

  const modelDoc = docs.find((doc) => doc.type === "aiModel");
  expect(modelDoc).toMatchObject({
    id: `aiModel_${modelId}`,
    recordId: modelId,
    title: "Fixture Llama",
    subtitle: "Fixture AI",
    href: "/models/fixture-llama",
  });
  expect(modelDoc?.summary).toContain("Fixture Llama 8B Instruct");
  expect(modelDoc?.summary).toContain("bfloat16");
  expect(modelDoc?.keywords).toContain("fixture-llama-8b-instruct");

  const benchmarkDoc = docs.find((doc) => doc.type === "benchmark");
  expect(benchmarkDoc).toMatchObject({
    id: `benchmark_${benchmarkId}`,
    recordId: benchmarkId,
    title: "Fixture Throughput",
    subtitle: "Version 1.0 · tokens per second (tok/s)",
    href: "/benchmarks/fixture-throughput",
  });
  expect(benchmarkDoc?.summary).toBe("1 verified result across 1 scope");
  expect(benchmarkDoc?.keywords).toContain("Fixture RTX 9090");
  expect(benchmarkDoc?.keywords).toContain("Single GPU FP16");
});

test("buildSearchDocuments indexes reviewed technologies, articles, and market observations", () => {
  const technologyId = crypto.randomUUID();
  const articleId = crypto.randomUUID();
  const observationId = crypto.randomUUID();
  const docs = buildSearchDocuments({
    gpus: [],
    models: [],
    benchmarks: [],
    technologies: [
      {
        id: technologyId,
        name: "High Bandwidth Memory",
        slug: "high-bandwidth-memory",
        category: "Memory",
        summary: "Stacked DRAM for accelerators.",
      },
    ],
    articles: [
      {
        id: articleId,
        title: "Understanding HBM",
        slug: "understanding-hbm",
        summary: "How stacked DRAM changes accelerator design.",
        body: "## Stacking\n\nHBM uses **stacked DRAM**.",
        author: "MatrixBase Editorial",
        publishedOn: "2026-02-01",
        technologyId,
      },
    ],
    marketObservations: [
      {
        id: observationId,
        title: "Accelerator Memory Pricing",
        slug: "accelerator-memory-pricing",
        topic: "AI accelerators",
        summary: "Dated analyst note on memory supply.",
        body: "- Supply remains concentrated",
        analyst: "MatrixBase Analyst",
        observedOn: "2026-02-03",
      },
    ],
  });

  expect(docs).toHaveLength(3);
  const technologyDoc = docs.find((doc) => doc.type === "technology");
  expect(technologyDoc).toMatchObject({
    id: `technology_${technologyId}`,
    recordId: technologyId,
    subtitle: "Memory",
    href: "/technologies/high-bandwidth-memory",
  });
  const articleDoc = docs.find((doc) => doc.type === "article");
  expect(articleDoc).toMatchObject({
    id: `article_${articleId}`,
    recordId: articleId,
    href: "/articles/understanding-hbm",
    subtitle: "MatrixBase Editorial · 2026-02-01",
  });
  expect(
    articleDoc?.keywords?.some((keyword) => keyword.includes("stacked DRAM")),
  ).toBe(true);
  const observationDoc = docs.find((doc) => doc.type === "marketObservation");
  expect(observationDoc).toMatchObject({
    id: `marketObservation_${observationId}`,
    recordId: observationId,
    href: "/market-observations/accelerator-memory-pricing",
  });
  expect(observationDoc?.keywords).toContain("AI accelerators");
});

test("search sends filter, pagination and retrieves hit fields from Meilisearch", async () => {
  const requests: {
    url: string;
    method: string;
    body?: unknown;
    headers: Headers;
  }[] = [];
  const fakeFetch = async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    requests.push({
      url,
      method: init.method ?? "GET",
      ...(typeof init.body === "string" ? { body: JSON.parse(init.body) } : {}),
      headers,
    });
    if (url.endsWith("/indexes/test_idx/search")) {
      return Response.json({
        hits: [
          {
            type: "hardware",
            recordId: getGpuId,
            slug: "fixture-rtx-9090",
            title: "Fixture RTX 9090",
            subtitle: "Fixture Corp · Fixture Arch",
            summary: "24 GiB GDDR6X",
            href: "/hardware/fixture-rtx-9090",
            id: "hardware_ignored",
            keywords: ["ignored"],
          },
        ],
        estimatedTotalHits: 7,
        processingTimeMs: 1.5,
      });
    }
    return Response.json({ message: "not found" }, { status: 404 });
  };

  const index = createSearchIndex({
    catalog: makeCatalog(),
    meili: createMeilisearchClient({
      baseUrl: "http://meili.test/",
      apiKey: "test-key",
      indexUid: "test_idx",
      fetchImpl: fakeFetch,
    }),
  });
  const query: SearchQuery = {
    q: "rtx",
    type: "hardware",
    limit: 5,
    offset: 10,
  };
  const response = await index.search(query);

  expect(requests).toHaveLength(1);
  expect(requests[0]?.url).toBe("http://meili.test/indexes/test_idx/search");
  expect(requests[0]?.headers.get("authorization")).toBe("Bearer test-key");
  expect(requests[0]?.body).toMatchObject({
    q: "rtx",
    filter: 'type = "hardware"',
    limit: 5,
    offset: 10,
  });
  expect(response).toEqual({
    query: "rtx",
    items: [
      {
        type: "hardware",
        recordId: getGpuId,
        slug: "fixture-rtx-9090",
        title: "Fixture RTX 9090",
        subtitle: "Fixture Corp · Fixture Arch",
        summary: "24 GiB GDDR6X",
        href: "/hardware/fixture-rtx-9090",
      },
    ],
    total: 7,
    limit: 5,
    offset: 10,
    processingTimeMs: 1.5,
  });
});

test("search reports a not-ready index and unreachable Meilisearch cleanly", async () => {
  const notReadyIndex = createSearchIndex({
    catalog: makeCatalog(),
    meili: createMeilisearchClient({
      baseUrl: "http://meili.test",
      indexUid: "missing",
      fetchImpl: async () =>
        Response.json({ code: "index_not_found" }, { status: 404 }),
    }),
  });
  const notReady = await notReadyIndex
    .search({ q: "rtx", limit: 20, offset: 0 })
    .catch((error: unknown) => error);
  expect(notReady).toBeInstanceOf(ServiceError);
  expect((notReady as ServiceError).status).toBe(503);
  expect((notReady as ServiceError).code).toBe("SEARCH_INDEX_NOT_READY");

  const offlineIndex = createSearchIndex({
    catalog: makeCatalog(),
    meili: createMeilisearchClient({
      baseUrl: "http://meili.test",
      fetchImpl: async () => {
        throw new Error("connection refused");
      },
    }),
  });
  const offline = await offlineIndex
    .search({ q: "rtx", limit: 20, offset: 0 })
    .catch((error: unknown) => error);
  expect(offline).toBeInstanceOf(ServiceError);
  expect((offline as ServiceError).code).toBe("SEARCH_UNAVAILABLE");
});

test("reindex configures the index, replaces documents, and reports counts", async () => {
  const calls: string[] = [];
  const upserted: unknown[] = [];
  const fakeFetch = async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    const path = new URL(url).pathname;
    if (path.startsWith("/tasks/")) {
      return Response.json({ status: "succeeded" });
    }
    if (method === "GET" && path === "/indexes/test_idx") {
      return Response.json({ uid: "test_idx", primaryKey: "id" });
    }
    if (method === "PATCH" && path === "/indexes/test_idx/settings") {
      calls.push("settings");
      const body = JSON.parse(String(init.body)) as {
        searchableAttributes: string[];
        filterableAttributes: string[];
      };
      expect(body.searchableAttributes[0]).toBe("title");
      expect(body.filterableAttributes).toEqual(["type"]);
      return Response.json({ taskUid: 1 });
    }
    if (method === "DELETE" && path === "/indexes/test_idx/documents") {
      calls.push("delete-all");
      return Response.json({ taskUid: 2 });
    }
    if (method === "POST" && path === "/indexes/test_idx/documents") {
      calls.push("upsert");
      upserted.push(...(JSON.parse(String(init.body)) as unknown[]));
      return Response.json({ taskUid: 3 });
    }
    return Response.json({ message: "unexpected" }, { status: 404 });
  };

  const index = createSearchIndex({
    catalog: makeCatalog(),
    meili: createMeilisearchClient({
      baseUrl: "http://meili.test",
      indexUid: "test_idx",
      fetchImpl: fakeFetch,
      pollIntervalMs: 1,
    }),
  });
  const result = await index.reindex();
  expect(calls).toEqual(["settings", "delete-all", "upsert"]);
  expect(upserted).toHaveLength(3);
  expect(result).toEqual({
    documents: 3,
    byType: {
      hardware: 1,
      aiModel: 1,
      benchmark: 1,
      technology: 0,
      article: 0,
      marketObservation: 0,
    },
  });
});

test("syncPublishedRecord updates or removes only affected documents", async () => {
  const mutations: { method: string; path: string; body?: unknown }[] = [];
  const fakeFetch = async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    const path = new URL(url).pathname;
    if (path.startsWith("/tasks/")) {
      return Response.json({ status: "succeeded" });
    }
    if (path.includes("/documents")) {
      mutations.push({
        method,
        path,
        ...(typeof init.body === "string"
          ? { body: JSON.parse(init.body) }
          : {}),
      });
      return Response.json({ taskUid: 1 });
    }
    return Response.json({ message: "unexpected" }, { status: 404 });
  };

  const meili: MeilisearchClient = createMeilisearchClient({
    baseUrl: "http://meili.test",
    indexUid: "test_idx",
    fetchImpl: fakeFetch,
    pollIntervalMs: 1,
  });

  let gpuName = "Fixture RTX 9090";
  const catalog = makeCatalog({
    listCatalogGpus: async () => [
      {
        ...gpu,
        hardware: { ...gpu.hardware, name: gpuName },
      },
    ],
  });
  const index = createSearchIndex({ catalog, meili });

  await index.syncPublishedRecord("gpuSpecs", getGpuId);
  expect(mutations).toHaveLength(1);
  expect(mutations[0]?.method).toBe("POST");
  expect(Array.isArray(mutations[0]?.body)).toBe(true);
  const firstBatch = mutations[0]?.body as { id: string; title: string }[];
  expect(firstBatch[0]?.id).toBe(`hardware_${getGpuId}`);
  expect(firstBatch[0]?.title).toBe(gpuName);

  mutations.length = 0;
  gpuName = "Fixture RTX 9090 Ti";
  await index.syncPublishedRecord("modelVariant", variantId);
  expect(mutations).toHaveLength(1);
  const variantBatch = mutations[0]?.body as { id: string }[];
  expect(variantBatch[0]?.id).toBe(`aiModel_${modelId}`);

  mutations.length = 0;
  const missingId = crypto.randomUUID();
  await index.syncPublishedRecord("hardware", missingId);
  expect(mutations).toHaveLength(1);
  expect(mutations[0]?.method).toBe("DELETE");
  expect(mutations[0]?.path).toBe(
    `/indexes/test_idx/documents/hardware_${missingId}`,
  );

  mutations.length = 0;
  await index.syncPublishedRecord("benchmarkResult", resultId);
  expect(mutations).toHaveLength(1);
  const benchmarkBatch = mutations[0]?.body as { id: string }[];
  expect(benchmarkBatch[0]?.id).toBe(`benchmark_${benchmarkId}`);
});
