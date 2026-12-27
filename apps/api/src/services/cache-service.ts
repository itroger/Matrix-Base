import {
  CatalogBenchmarkItem,
  CatalogBenchmarkListResponse,
  CatalogCpuListResponse,
  CatalogGpuItem,
  CatalogGpuListResponse,
  CatalogMarketObservationItem,
  CatalogMarketObservationListResponse,
  CatalogModelItem,
  CatalogModelListResponse,
  CatalogMotherboardItem,
  CatalogMotherboardListResponse,
  CatalogTechnologyItem,
  CatalogTechnologyListResponse,
  type DomainEntityName,
} from "@matrix-base/schemas";
import { RedisClient } from "bun";
import type { CatalogService } from "./catalog-service";

export interface CacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<unknown>;
  incr(key: string): Promise<number>;
  ping?(): Promise<boolean>;
  close?(): void;
}

interface SafeParser<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | {
        success: false;
      };
}

export function createValkeyCache(
  url: string,
  options: { connectionTimeoutMs?: number; retryAfterMs?: number } = {},
): CacheStore {
  const connectionTimeoutMs = options.connectionTimeoutMs ?? 750;
  const retryAfterMs = options.retryAfterMs ?? 5_000;
  const client = new RedisClient(url, {
    autoReconnect: true,
    connectionTimeout: connectionTimeoutMs,
    idleTimeout: 30_000,
  });
  let skipUntil = 0;

  async function guard<T>(
    operation: () => Promise<T>,
    fallback: T,
  ): Promise<T> {
    if (Date.now() < skipUntil) return fallback;
    try {
      return await operation();
    } catch {
      skipUntil = Date.now() + retryAfterMs;
      return fallback;
    }
  }

  return {
    get: (key) => guard(() => client.get(key), null),
    set: (key, value, ttlSeconds) =>
      guard(() => client.set(key, value, "EX", ttlSeconds), null),
    incr: (key) => guard(() => client.incr(key), 0),
    ping: async () => {
      try {
        await client.ping();
        return true;
      } catch {
        return false;
      }
    },
    close: () => client.close(),
  };
}

export interface CachedCatalogOptions {
  cache?: CacheStore;
  ttlSeconds?: number;
  namespace?: string;
  onPublished?: (event: {
    entity: DomainEntityName;
    recordId: string;
  }) => Promise<void> | void;
  onHookError?: (message: string, error: unknown) => void;
}

export function createCachedCatalogService(
  inner: CatalogService,
  options: CachedCatalogOptions = {},
): CatalogService {
  const cache = options.cache;
  const ttlSeconds = options.ttlSeconds ?? 60;
  const namespace = options.namespace ?? "matrix-base:catalog:v1";
  const generationKey = `${namespace}:gen`;
  const reportHookError =
    options.onHookError ??
    ((message: string, error: unknown) => console.error(message, error));

  async function currentGeneration(): Promise<string> {
    if (!cache) return "0";
    try {
      const raw = await cache.get(generationKey);
      return raw !== null && /^\d+$/.test(raw) ? raw : "0";
    } catch {
      return "0";
    }
  }

  async function readThrough<T>(
    suffix: string,
    decode: (raw: string) => T | undefined,
    encode: (value: T) => unknown,
    load: () => Promise<T>,
  ): Promise<T> {
    if (!cache) return load();
    const generation = await currentGeneration();
    const key = `${namespace}:g${generation}:${suffix}`;
    let raw: string | null = null;
    try {
      raw = await cache.get(key);
    } catch {
      raw = null;
    }
    if (raw !== null) {
      const decoded = decode(raw);
      if (decoded !== undefined) return decoded;
    }
    const value = await load();
    try {
      await cache.set(key, JSON.stringify(encode(value)), ttlSeconds);
    } catch {
      // Cache writes are best-effort; catalog reads stay authoritative.
    }
    return value;
  }

  function decodeWithSchema<T>(schema: SafeParser<T>) {
    return (raw: string): T | undefined => {
      try {
        const parsed = schema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : undefined;
      } catch {
        return undefined;
      }
    };
  }

  function cachedList<T>(
    suffix: string,
    schema: SafeParser<{ items: T[] }>,
    load: () => Promise<T[]>,
  ): Promise<T[]> {
    const decode = (raw: string): T[] | undefined => {
      try {
        const parsed = schema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data.items : undefined;
      } catch {
        return undefined;
      }
    };
    return readThrough(suffix, decode, (items) => ({ items }), load);
  }

  return {
    submitRevision: (input) => inner.submitRevision(input),
    reviewRevision: (revisionId, decision, reviewer) =>
      inner.reviewRevision(revisionId, decision, reviewer),

    async publishRecord(entity, recordId) {
      const result = await inner.publishRecord(entity, recordId);
      if (cache) {
        try {
          await cache.incr(generationKey);
        } catch {
          // Bounded by TTL; stale reads expire without blocking publication.
        }
      }
      if (options.onPublished) {
        try {
          await options.onPublished({ entity, recordId });
        } catch (error) {
          reportHookError("Post-publish hook failed", error);
        }
      }
      return result;
    },

    listRevisions: (query) => inner.listRevisions(query),
    getRevision: (revisionId) => inner.getRevision(revisionId),

    listCatalogGpus: () =>
      cachedList("gpus", CatalogGpuListResponse, () => inner.listCatalogGpus()),
    getCatalogGpuBySlug: (slug) =>
      readThrough(
        `gpu:${slug}`,
        decodeWithSchema(CatalogGpuItem),
        (item) => item,
        () => inner.getCatalogGpuBySlug(slug),
      ),
    listCatalogCpus: () =>
      cachedList("cpus", CatalogCpuListResponse, () => inner.listCatalogCpus()),

    listCatalogMotherboards: () =>
      cachedList("motherboards", CatalogMotherboardListResponse, () =>
        inner.listCatalogMotherboards(),
      ),
    getCatalogMotherboardBySlug: (slug) =>
      readThrough(
        `motherboard:${slug}`,
        decodeWithSchema(CatalogMotherboardItem),
        (item) => item,
        () => inner.getCatalogMotherboardBySlug(slug),
      ),

    listCatalogModels: () =>
      cachedList("models", CatalogModelListResponse, () =>
        inner.listCatalogModels(),
      ),
    getCatalogModelBySlug: (slug) =>
      readThrough(
        `model:${slug}`,
        decodeWithSchema(CatalogModelItem),
        (item) => item,
        () => inner.getCatalogModelBySlug(slug),
      ),

    listCatalogBenchmarks: () =>
      cachedList("benchmarks", CatalogBenchmarkListResponse, () =>
        inner.listCatalogBenchmarks(),
      ),
    getCatalogBenchmarkBySlug: (slug) =>
      readThrough(
        `benchmark:${slug}`,
        decodeWithSchema(CatalogBenchmarkItem),
        (item) => item,
        () => inner.getCatalogBenchmarkBySlug(slug),
      ),

    listCatalogTechnologies: () =>
      cachedList("technologies", CatalogTechnologyListResponse, () =>
        inner.listCatalogTechnologies(),
      ),
    getCatalogTechnologyBySlug: (slug) =>
      readThrough(
        `technology:${slug}`,
        decodeWithSchema(CatalogTechnologyItem),
        (item) => item,
        () => inner.getCatalogTechnologyBySlug(slug),
      ),

    listCatalogMarketObservations: () =>
      cachedList(
        "market-observations",
        CatalogMarketObservationListResponse,
        () => inner.listCatalogMarketObservations(),
      ),
    getCatalogMarketObservationBySlug: (slug) =>
      readThrough(
        `market-observation:${slug}`,
        decodeWithSchema(CatalogMarketObservationItem),
        (item) => item,
        () => inner.getCatalogMarketObservationBySlug(slug),
      ),
  };
}
