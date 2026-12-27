import { expect, test } from "bun:test";
import type {
  CatalogBenchmarkItem,
  CatalogCpuItem,
  CatalogGpuItem,
  CatalogModelItem,
  CatalogMotherboardItem,
  SearchQuery,
} from "@matrix-base/schemas";
import { ServiceError } from "../errors";
import type { CatalogService } from "./catalog-service";
import {
  buildSearchDocuments,
  createCatalogSearchService,
  createMeilisearchClient,
  createSearchIndex,
  type MeilisearchClient,
  withSearchFallback,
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

const motherboardId = crypto.randomUUID();
const motherboard: CatalogMotherboardItem = {
  hardware: {
    id: motherboardId,
    name: "ASUS ROG MAXIMUS Z890 EXTREME",
    slug: "rog-maximus-z890-extreme",
    manufacturerId: manufacturerId,
    kind: "motherboard",
    officialUrl:
      "https://rog.asus.com/motherboards/rog-maximus/rog-maximus-z890-extreme/",
  },
  manufacturer: {
    id: manufacturerId,
    name: "ASUS",
    slug: "asus",
  },
  specs: {
    hardwareId: motherboardId,
    platform: "Intel",
    series: "ROG",
    chipset: "Z890",
    socket: "LGA 1851",
    formFactor: "ATX",
    memory: "4× DDR5, up to 256 GB",
    m2Slots: 4,
    networking: "5GbE + Wi-Fi 7",
  },
};

const genericMotherboardId = crypto.randomUUID();
const genericMotherboard: CatalogMotherboardItem = {
  hardware: {
    ...motherboard.hardware,
    id: genericMotherboardId,
    name: "Generic Board X1",
    slug: "generic-board-x1",
  },
  manufacturer: {
    id: crypto.randomUUID(),
    name: "Generic Corp",
    slug: "generic-corp",
  },
  specs: {
    ...motherboard.specs,
    hardwareId: genericMotherboardId,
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
    listCatalogCpus: async () => [],
    listCatalogMotherboards: async () => [],
    getCatalogMotherboardBySlug: unexpected("getCatalogMotherboardBySlug"),
    listCatalogModels: async () => [model],
    getCatalogModelBySlug: unexpected("getCatalogModelBySlug"),
    listCatalogBenchmarks: async () => [benchmark],
    getCatalogBenchmarkBySlug: unexpected("getCatalogBenchmarkBySlug"),
    listCatalogTechnologies: async () => [],
    getCatalogTechnologyBySlug: unexpected("getCatalogTechnologyBySlug"),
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
  });
  expect(docs).toHaveLength(2);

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
});

test("buildSearchDocuments indexes technologies and market observations", () => {
  const technologyId = crypto.randomUUID();
  const observationId = crypto.randomUUID();
  const docs = buildSearchDocuments({
    gpus: [],
    models: [],
    technologies: [
      {
        id: technologyId,
        name: "High Bandwidth Memory",
        slug: "high-bandwidth-memory",
        category: "Memory",
        summary: "Stacked DRAM for accelerators.",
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
        analyst: "Matrix-Base Analyst",
        observedOn: "2026-02-03",
      },
    ],
  });

  expect(docs).toHaveLength(2);
  const technologyDoc = docs.find((doc) => doc.type === "technology");
  expect(technologyDoc).toMatchObject({
    id: `technology_${technologyId}`,
    recordId: technologyId,
    subtitle: "Memory",
    href: "/technologies/high-bandwidth-memory",
  });
  const observationDoc = docs.find((doc) => doc.type === "marketObservation");
  expect(observationDoc).toMatchObject({
    id: `marketObservation_${observationId}`,
    recordId: observationId,
    href: "/news/accelerator-memory-pricing",
  });
  expect(observationDoc?.keywords).toContain("AI accelerators");
});

test("buildSearchDocuments indexes motherboards with brand or generic detail routes", () => {
  const docs = buildSearchDocuments({
    gpus: [],
    motherboards: [motherboard, genericMotherboard],
    models: [],
  });
  expect(docs).toHaveLength(2);
  const asusDoc = docs.find((doc) => doc.recordId === motherboard.hardware.id);
  expect(asusDoc).toMatchObject({
    id: `hardware_${motherboard.hardware.id}`,
    type: "hardware",
    href: "/hardware/asus/rog-maximus-z890-extreme",
    subtitle: "ASUS · ROG · Z890",
  });
  expect(asusDoc?.summary).toContain("Intel LGA 1851");
  expect(asusDoc?.keywords).toContain("LGA 1851");

  const genericDoc = docs.find(
    (doc) => doc.recordId === genericMotherboard.hardware.id,
  );
  expect(genericDoc?.href).toBe("/hardware/motherboards/generic-board-x1");
});

test("catalog search fallback supports keyword ranking, type filters and pagination", async () => {
  const amdId = crypto.randomUUID();
  const cpuArchitectureId = crypto.randomUUID();
  const cpuId = crypto.randomUUID();
  const cpu: CatalogCpuItem = {
    hardware: {
      id: cpuId,
      name: "AMD Ryzen 9 9950X",
      slug: "ryzen-9-9950x",
      manufacturerId: amdId,
      kind: "cpu",
      productFamily: "ryzen-9000",
    },
    manufacturer: { id: amdId, name: "AMD", slug: "amd" },
    architecture: {
      id: cpuArchitectureId,
      name: "Zen 5",
      slug: "zen-5",
      manufacturerId: amdId,
    },
    specs: {
      hardwareId: cpuId,
      architectureId: cpuArchitectureId,
      series: "Ryzen 9000",
      socket: "AM5",
      processNode: "4nm",
      memorySupport: "DDR5",
      totalCores: 16,
      pCores: 16,
      eCores: 0,
      threads: 32,
      baseClockGhz: 4.3,
      maxTurboGhz: 5.7,
      l3CacheMb: 64,
      npuTops: 0,
      basePowerW: 170,
      maxTurboPowerW: 230,
    },
  };
  const catalog = makeCatalog({
    listCatalogCpus: async () => [cpu],
    listCatalogMotherboards: async () => [motherboard],
  });
  const search = createCatalogSearchService({ catalog });

  const board = await search.search({
    q: "ROG MAXIMUS",
    limit: 5,
    offset: 0,
  });
  expect(board.total).toBe(1);
  expect(board.items[0]).toMatchObject({
    type: "hardware",
    recordId: motherboard.hardware.id,
    href: "/hardware/asus/rog-maximus-z890-extreme",
  });

  const modelsOnly = await search.search({
    q: "Fixture",
    type: "aiModel",
    limit: 5,
    offset: 0,
  });
  expect(modelsOnly.items.map((item) => item.type)).toEqual(["aiModel"]);

  const firstPage = await search.search({
    q: "Fixture",
    limit: 1,
    offset: 0,
  });
  const secondPage = await search.search({
    q: "Fixture",
    limit: 1,
    offset: 1,
  });
  expect(firstPage.total).toBe(2);
  expect(firstPage.items).toHaveLength(1);
  expect(secondPage.items).toHaveLength(1);
  expect(secondPage.items[0]?.recordId).not.toBe(firstPage.items[0]?.recordId);

  const cpuHit = await search.search({
    q: "Ryzen 9 9950X",
    type: "hardware",
    limit: 5,
    offset: 0,
  });
  expect(cpuHit.items[0]).toMatchObject({
    recordId: cpuId,
    href: "/hardware/amd/ryzen-9000",
    title: "AMD Ryzen 9 9950X",
  });

  const missing = await search.search({
    q: "does-not-exist",
    limit: 5,
    offset: 0,
  });
  expect(missing.total).toBe(0);
});

test("catalog search snapshot caches and invalidates on publication", async () => {
  let name = "Fixture RTX 9090";
  const catalog = makeCatalog({
    listCatalogGpus: async () => [
      { ...gpu, hardware: { ...gpu.hardware, name } },
    ],
  });
  const search = createCatalogSearchService({
    catalog,
    cacheTtlMs: 60_000,
  });
  expect(
    (await search.search({ q: "Fixture RTX 9090", limit: 5, offset: 0 }))
      .items[0]?.title,
  ).toBe("Fixture RTX 9090");
  name = "Fixture RTX 9090 Ti";
  expect(
    (await search.search({ q: "Fixture RTX 9090 Ti", limit: 5, offset: 0 }))
      .total,
  ).toBe(0);
  search.invalidate();
  expect(
    (await search.search({ q: "Fixture RTX 9090 Ti", limit: 5, offset: 0 }))
      .items[0]?.title,
  ).toBe("Fixture RTX 9090 Ti");
});

test("search cancellation propagates as 499 and does not trigger fallback", async () => {
  const controller = new AbortController();
  const fallback = createCatalogSearchService({
    catalog: makeCatalog(),
  });
  let fallbackCalls = 0;
  const meili = createMeilisearchClient({
    baseUrl: "http://meili.test",
    timeoutMs: 5_000,
    fetchImpl: async (_url, init) => {
      if (init.signal?.aborted) throw init.signal.reason;
      return await new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason ?? new Error("aborted"));
        });
      });
    },
  });
  const wrapped = withSearchFallback(
    createSearchIndex({ catalog: makeCatalog(), meili }),
    {
      async search(query, options) {
        fallbackCalls++;
        return fallback.search(query, options);
      },
    },
  );
  const pending = wrapped.search(
    { q: "Fixture", limit: 5, offset: 0 },
    { signal: controller.signal },
  );
  controller.abort();
  await expect(pending).rejects.toMatchObject({
    status: 499,
    code: "REQUEST_ABORTED",
  });
  expect(fallbackCalls).toBe(0);
});

test("withSearchFallback switches to catalog search only when Meilisearch is unavailable", async () => {
  const fallback = {
    async search(query: SearchQuery) {
      return {
        query: query.q,
        items: [],
        total: 0,
        limit: query.limit,
        offset: query.offset,
      };
    },
  };
  const query: SearchQuery = { q: "RTX", limit: 10, offset: 0 };
  for (const code of ["SEARCH_UNAVAILABLE", "SEARCH_INDEX_NOT_READY"]) {
    const wrapped = withSearchFallback(
      {
        async search() {
          throw new ServiceError(503, code, "offline");
        },
      },
      fallback,
    );
    expect((await wrapped.search(query)).total).toBe(0);
  }

  const original = new ServiceError(409, "OTHER", "unexpected");
  const wrapped = withSearchFallback(
    {
      async search() {
        throw original;
      },
    },
    fallback,
  );
  await expect(wrapped.search(query)).rejects.toBe(original);
  expect(withSearchFallback(fallback, undefined)).toBe(fallback);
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
    if (method === "GET" && path === "/indexes/test_idx/documents") {
      return Response.json({ results: [{ id: "stale-document" }] });
    }
    if (method === "DELETE" && path === "/indexes/test_idx/documents") {
      calls.push("delete-all");
      return Response.json({ taskUid: 2 });
    }
    if (
      method === "DELETE" &&
      path === "/indexes/test_idx/documents/stale-document"
    ) {
      calls.push("delete-stale");
      return Response.json({ taskUid: 4 });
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
  expect(calls).toEqual(["settings", "upsert", "delete-stale"]);
  expect(upserted).toHaveLength(2);
  expect(result).toEqual({
    documents: 2,
    byType: {
      hardware: 1,
      aiModel: 1,
      technology: 0,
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
});

test("syncPublishedRecord keeps motherboard documents indexed on hardware and spec updates", async () => {
  const mutations: { method: string; path: string; body?: unknown }[] = [];
  const meili: MeilisearchClient = createMeilisearchClient({
    baseUrl: "http://meili.test",
    indexUid: "test_idx",
    pollIntervalMs: 1,
    fetchImpl: async (url, init) => {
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
    },
  });
  const catalog = makeCatalog({
    listCatalogMotherboards: async () => [motherboard],
  });
  const index = createSearchIndex({ catalog, meili });

  await index.syncPublishedRecord("hardware", motherboard.hardware.id);
  expect(mutations).toHaveLength(1);
  expect(mutations[0]?.method).toBe("POST");
  const hardwareBatch = mutations[0]?.body as { id: string }[];
  expect(hardwareBatch[0]?.id).toBe(`hardware_${motherboard.hardware.id}`);

  mutations.length = 0;
  await index.syncPublishedRecord("motherboardSpecs", motherboard.hardware.id);
  expect(mutations).toHaveLength(1);
  expect(mutations[0]?.method).toBe("POST");
  const specBatch = mutations[0]?.body as { id: string }[];
  expect(specBatch[0]?.id).toBe(`hardware_${motherboard.hardware.id}`);
});
