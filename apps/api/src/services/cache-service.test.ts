import { expect, test } from "bun:test";
import type { CatalogGpuItem, DomainEntityName } from "@matrix-base/schemas";
import type { CacheStore } from "./cache-service";
import { createCachedCatalogService } from "./cache-service";
import type { CatalogService } from "./catalog-service";

class MemoryCache implements CacheStore {
  readonly values = new Map<string, string>();
  readonly sets: { key: string; ttl: number }[] = [];
  failGets = false;
  failSets = false;
  failIncr = false;

  async get(key: string): Promise<string | null> {
    if (this.failGets) throw new Error("cache get failed");
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<unknown> {
    if (this.failSets) throw new Error("cache set failed");
    this.sets.push({ key, ttl: ttlSeconds });
    this.values.set(key, value);
    return "OK";
  }

  async incr(key: string): Promise<number> {
    if (this.failIncr) throw new Error("cache incr failed");
    const next = Number(this.values.get(key) ?? "0") + 1;
    this.values.set(key, String(next));
    return next;
  }
}

const gpu: CatalogGpuItem = {
  hardware: {
    id: crypto.randomUUID(),
    name: "Fixture GPU",
    slug: "fixture-gpu",
    manufacturerId: crypto.randomUUID(),
    kind: "gpu",
  },
  manufacturer: {
    id: crypto.randomUUID(),
    name: "Fixture Corp",
    slug: "fixture-corp",
  },
  architecture: {
    id: crypto.randomUUID(),
    name: "Fixture Arch",
    slug: "fixture-arch",
    manufacturerId: crypto.randomUUID(),
  },
  specs: {
    hardwareId: crypto.randomUUID(),
    architectureId: crypto.randomUUID(),
    memoryBytes: 1024,
    memoryType: "HBM",
  },
};

function makeInner() {
  const calls = { listGpus: 0, publish: 0, getGpu: 0 };
  const inner: CatalogService = {
    async submitRevision() {
      throw new Error("not expected");
    },
    async reviewRevision() {
      throw new Error("not expected");
    },
    async publishRecord(entity: DomainEntityName, recordId: string) {
      calls.publish += 1;
      return { entity, recordId, record: {}, provenance: {} };
    },
    async listRevisions() {
      return [];
    },
    async getRevision() {
      throw new Error("not expected");
    },
    async listCatalogGpus() {
      calls.listGpus += 1;
      return [gpu];
    },
    async getCatalogGpuBySlug() {
      calls.getGpu += 1;
      return gpu;
    },
    async listCatalogCpus() {
      return [];
    },
    async listCatalogMotherboards() {
      return [];
    },
    async getCatalogMotherboardBySlug() {
      throw new Error("not expected");
    },
    async listCatalogModels() {
      return [];
    },
    async getCatalogModelBySlug() {
      throw new Error("not expected");
    },
    async listCatalogBenchmarks() {
      return [];
    },
    async getCatalogBenchmarkBySlug() {
      throw new Error("not expected");
    },
    async listCatalogTechnologies() {
      return [];
    },
    async getCatalogTechnologyBySlug() {
      throw new Error("not expected");
    },
    async listCatalogMarketObservations() {
      return [];
    },
    async getCatalogMarketObservationBySlug() {
      throw new Error("not expected");
    },
  };
  return { inner, calls };
}

test("cached catalog service serves repeated reads from cache with TTL", async () => {
  const cache = new MemoryCache();
  const { inner, calls } = makeInner();
  const catalog = createCachedCatalogService(inner, {
    cache,
    ttlSeconds: 30,
    namespace: "test",
  });

  const first = await catalog.listCatalogGpus();
  const second = await catalog.listCatalogGpus();
  expect(first).toEqual([gpu]);
  expect(second).toEqual([gpu]);
  expect(calls.listGpus).toBe(1);
  expect(cache.sets).toEqual([{ key: "test:g0:gpus", ttl: 30 }]);

  const detail = await catalog.getCatalogGpuBySlug("fixture-gpu");
  const detailAgain = await catalog.getCatalogGpuBySlug("fixture-gpu");
  expect(detailAgain).toEqual(detail);
  expect(calls.getGpu).toBe(1);
});

test("publish invalidates cached reads by bumping namespace generation and runs the hook", async () => {
  const cache = new MemoryCache();
  const { inner, calls } = makeInner();
  const events: { entity: DomainEntityName; recordId: string }[] = [];
  const publishOrder: string[] = [];
  const originalIncr = cache.incr.bind(cache);
  cache.incr = async (key) => {
    publishOrder.push("invalidate");
    return originalIncr(key);
  };
  const catalog = createCachedCatalogService(inner, {
    cache,
    namespace: "test",
    onPublished: async (event) => {
      publishOrder.push("hook");
      events.push(event);
    },
  });

  await catalog.listCatalogGpus();
  expect(calls.listGpus).toBe(1);

  const recordId = crypto.randomUUID();
  const published = await catalog.publishRecord("hardware", recordId);
  expect(published.recordId).toBe(recordId);
  expect(events).toEqual([{ entity: "hardware", recordId }]);
  expect(publishOrder).toEqual(["invalidate", "hook"]);

  await catalog.listCatalogGpus();
  expect(calls.listGpus).toBe(2);
  expect(cache.values.get("test:gen")).toBe("1");
});

test("post-publish hook failures are isolated from publication", async () => {
  const cache = new MemoryCache();
  const { inner } = makeInner();
  const errors: string[] = [];
  const catalog = createCachedCatalogService(inner, {
    cache,
    namespace: "test",
    onPublished: async () => {
      throw new Error("search down");
    },
    onHookError: (message) => {
      errors.push(message);
    },
  });

  const recordId = crypto.randomUUID();
  await expect(
    catalog.publishRecord("hardware", recordId),
  ).resolves.toMatchObject({ recordId });
  expect(errors).toEqual(["Post-publish hook failed"]);
});

test("catalog reads stay available when cache operations or entries fail", async () => {
  const cache = new MemoryCache();
  const { inner, calls } = makeInner();
  cache.values.set("test:g0:gpus", "{not valid json");
  const corrupted = createCachedCatalogService(inner, {
    cache,
    namespace: "test",
  });
  expect(await corrupted.listCatalogGpus()).toEqual([gpu]);
  expect(calls.listGpus).toBe(1);

  cache.failGets = true;
  cache.failSets = true;
  cache.failIncr = true;
  const failing = createCachedCatalogService(inner, {
    cache,
    namespace: "test",
  });
  expect(await failing.listCatalogGpus()).toEqual([gpu]);
  expect(calls.listGpus).toBe(2);
  const recordId = crypto.randomUUID();
  await expect(
    failing.publishRecord("hardware", recordId),
  ).resolves.toMatchObject({ recordId });
});
