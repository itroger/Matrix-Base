import {
  type CatalogCpuItem,
  type CatalogGpuItem,
  type CatalogModelItem,
  type CatalogMotherboardItem,
  type DomainEntityName,
  type MarketObservation,
  matchesFamily,
  productFamilies,
  SearchHit,
  type SearchQuery,
  SearchResponse,
  type SearchType,
  type Technology,
} from "@matrix-base/schemas";
import { ServiceError } from "../errors";
import type { CatalogService } from "./catalog-service";
import type { EmbeddingCallOptions } from "./embedding-service";

export interface SearchDocument {
  id: string;
  type: SearchType;
  recordId: string;
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  href: string;
  keywords: string[];
}

export interface SearchService {
  search(
    query: SearchQuery,
    options?: EmbeddingCallOptions,
  ): Promise<SearchResponse>;
}

export interface SearchIndexer extends SearchService {
  reindex(): Promise<{
    documents: number;
    byType: Record<SearchType, number>;
  }>;
  syncPublishedRecord(
    entity: DomainEntityName,
    recordId: string,
  ): Promise<void>;
}

const BYTES_PER_GIB = 1024 ** 3;
const BYTES_PER_GB = 1000 ** 3;

export function formatMemoryBytes(bytes: number): string {
  if (bytes % BYTES_PER_GIB === 0) {
    return `${bytes / BYTES_PER_GIB} GiB`;
  }
  if (bytes % BYTES_PER_GB === 0) {
    return `${bytes / BYTES_PER_GB} GB`;
  }
  return `${(bytes / BYTES_PER_GIB).toFixed(2)} GiB`;
}

function uniqueKeywords(values: (string | undefined | null)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function buildSearchDocuments(input: {
  gpus: CatalogGpuItem[];
  cpus?: CatalogCpuItem[];
  motherboards?: CatalogMotherboardItem[];
  models: CatalogModelItem[];
  technologies?: Technology[];
  marketObservations?: MarketObservation[];
}): SearchDocument[] {
  const documents: SearchDocument[] = [];

  for (const { hardware, manufacturer, architecture, specs } of input.gpus) {
    const details = [
      `${formatMemoryBytes(specs.memoryBytes)} ${specs.memoryType}`,
    ];
    if (specs.bandwidthGBps !== undefined) {
      details.push(`${specs.bandwidthGBps} GB/s bandwidth`);
    }
    if (specs.boardPowerW !== undefined) {
      details.push(`${specs.boardPowerW} W board power`);
    }
    documents.push({
      id: `hardware_${hardware.id}`,
      type: "hardware",
      recordId: hardware.id,
      slug: hardware.slug,
      title: hardware.name,
      subtitle: `${manufacturer.name} · ${architecture.name}`,
      summary: details.join(" · "),
      href: `/hardware/${hardware.slug}`,
      keywords: uniqueKeywords([
        hardware.name,
        hardware.slug,
        manufacturer.name,
        manufacturer.slug,
        architecture.name,
        architecture.slug,
        specs.memoryType,
        hardware.releasedOn,
      ]),
    });
  }

  for (const { hardware, manufacturer, architecture, specs } of input.cpus ??
    []) {
    const brand = manufacturer.slug;
    const family = hardware.productFamily;
    const href =
      family &&
      matchesFamily(brand, "cpu", family) &&
      Object.hasOwn(productFamilies, brand)
        ? `/hardware/${brand}/${family}`
        : Object.hasOwn(productFamilies, brand)
          ? `/hardware/${brand}`
          : "/hardware";
    documents.push({
      id: `hardware_${hardware.id}`,
      type: "hardware",
      recordId: hardware.id,
      slug: hardware.slug,
      title: hardware.name,
      subtitle: `${manufacturer.name} · ${architecture.name}`,
      summary: `${specs.series} · ${specs.totalCores}C / ${specs.threads}T · ${specs.maxTurboGhz} GHz · ${specs.socket} · ${specs.basePowerW} W`,
      href,
      keywords: uniqueKeywords([
        hardware.name,
        hardware.displayName,
        hardware.slug,
        manufacturer.name,
        manufacturer.slug,
        architecture.name,
        architecture.slug,
        specs.series,
        specs.socket,
        specs.processNode,
        specs.memorySupport,
        specs.integratedGpu,
        hardware.productFamily,
      ]),
    });
  }

  for (const { hardware, manufacturer, specs } of input.motherboards ?? []) {
    const manufacturerSlug = manufacturer.slug.trim().toLowerCase();
    const href =
      manufacturerSlug === "asus"
        ? `/hardware/asus/${hardware.slug}`
        : `/hardware/motherboards/${hardware.slug}`;
    documents.push({
      id: `hardware_${hardware.id}`,
      type: "hardware",
      recordId: hardware.id,
      slug: hardware.slug,
      title: hardware.name,
      subtitle: `${manufacturer.name} · ${specs.series} · ${specs.chipset}`,
      summary: `${specs.platform} ${specs.socket} · ${specs.formFactor} · ${specs.memory} · ${specs.networking}`,
      href,
      keywords: uniqueKeywords([
        hardware.name,
        hardware.displayName,
        hardware.slug,
        manufacturer.name,
        specs.series,
        specs.chipset,
        specs.socket,
        specs.platform,
        specs.formFactor,
        specs.memory,
        specs.networking,
      ]),
    });
  }

  for (const { model, variants } of input.models) {
    const variantSummaries = variants.map(({ variant }) => {
      const qualifiers = [
        variant.precision,
        variant.parameters !== undefined
          ? `${variant.parameters.toLocaleString("en-US")} parameters`
          : undefined,
        variant.contextTokens !== undefined
          ? `${variant.contextTokens.toLocaleString("en-US")} context tokens`
          : undefined,
      ].filter((value): value is string => Boolean(value));
      return qualifiers.length > 0
        ? `${variant.name} (${qualifiers.join(", ")})`
        : variant.name;
    });
    const summary =
      variantSummaries.length > 0
        ? `Variants: ${variantSummaries.join("; ")}`
        : "No published variants";
    documents.push({
      id: `aiModel_${model.id}`,
      type: "aiModel",
      recordId: model.id,
      slug: model.slug,
      title: model.name,
      subtitle: model.developer,
      summary,
      href: `/models/${model.slug}`,
      keywords: uniqueKeywords([
        model.name,
        model.slug,
        model.developer,
        ...variants.flatMap(({ variant }) => [
          variant.name,
          variant.slug,
          variant.precision,
          variant.parameters !== undefined
            ? variant.parameters.toLocaleString("en-US")
            : undefined,
        ]),
      ]),
    });
  }

  for (const technology of input.technologies ?? []) {
    documents.push({
      id: `technology_${technology.id}`,
      type: "technology",
      recordId: technology.id,
      slug: technology.slug,
      title: technology.name,
      subtitle: technology.category,
      summary: technology.summary,
      href: `/technologies/${technology.slug}`,
      keywords: uniqueKeywords([
        technology.name,
        technology.slug,
        technology.category,
        technology.summary,
      ]),
    });
  }

  for (const observation of input.marketObservations ?? []) {
    documents.push({
      id: `marketObservation_${observation.id}`,
      type: "marketObservation",
      recordId: observation.id,
      slug: observation.slug,
      title: observation.title,
      subtitle: `${observation.topic} · ${observation.analyst} · ${observation.observedOn}`,
      summary: observation.summary,
      href: `/news/${observation.slug}`,
      keywords: uniqueKeywords([
        observation.title,
        observation.slug,
        observation.topic,
        observation.analyst,
        observation.observedOn,
        observation.body,
      ]),
    });
  }

  return documents;
}

export type SearchFetch = (url: string, init: RequestInit) => Promise<Response>;

export async function collectPublishedSearchDocuments(
  catalog: CatalogService,
): Promise<SearchDocument[]> {
  const [gpus, cpus, motherboards, models, technologies, marketObservations] =
    await Promise.all([
      catalog.listCatalogGpus(),
      catalog.listCatalogCpus(),
      catalog.listCatalogMotherboards(),
      catalog.listCatalogModels(),
      catalog.listCatalogTechnologies(),
      catalog.listCatalogMarketObservations(),
    ]);
  return buildSearchDocuments({
    gpus,
    cpus,
    motherboards,
    models,
    technologies,
    marketObservations,
  });
}

function normalizeSearchText(value: string): string {
  return value.normalize("NFKC").toLowerCase();
}

interface IndexedSearchDocument {
  document: SearchDocument;
  title: string;
  subtitle: string;
  summary: string;
  slug: string;
  keywords: string;
  haystack: string;
}

function indexSearchDocument(document: SearchDocument): IndexedSearchDocument {
  const title = normalizeSearchText(document.title);
  const subtitle = normalizeSearchText(document.subtitle);
  const summary = normalizeSearchText(document.summary);
  const slug = normalizeSearchText(document.slug);
  const keywords = normalizeSearchText(document.keywords.join(" "));
  return {
    document,
    title,
    subtitle,
    summary,
    slug,
    keywords,
    haystack: [title, subtitle, summary, slug, keywords].join(" "),
  };
}

function scoreSearchDocument(
  document: IndexedSearchDocument,
  normalizedQuery: string,
  terms: readonly string[],
): number {
  const { title, subtitle, summary, slug, keywords, haystack } = document;
  if (!terms.every((term) => haystack.includes(term))) return -1;

  let score = 0;
  if (title === normalizedQuery) score += 1000;
  else if (title.includes(normalizedQuery)) score += 300;
  if (subtitle.includes(normalizedQuery)) score += 100;
  if (summary.includes(normalizedQuery)) score += 50;
  for (const term of terms) {
    if (title.startsWith(term)) score += 40;
    else if (title.includes(term)) score += 25;
    if (subtitle.includes(term)) score += 10;
    if (summary.includes(term)) score += 5;
    if (slug.includes(term)) score += 3;
    if (keywords.includes(term)) score += 2;
  }
  return score;
}

export interface CatalogSearchService extends SearchService {
  invalidate(): void;
}

function searchAbortError(signal: AbortSignal): ServiceError {
  const message =
    signal.reason instanceof Error && signal.reason.message
      ? signal.reason.message
      : "Search request was aborted";
  return new ServiceError(499, "REQUEST_ABORTED", message);
}

function assertSearchNotAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw searchAbortError(signal);
}

/**
 * PostgreSQL-backed keyword search used when Meilisearch is not configured
 * or unavailable. It ranks the same search documents derived from published
 * catalog records, so results remain consistent across both engines. The
 * normalized document snapshot is cached and invalidated on publication.
 */
export function createCatalogSearchService(options: {
  catalog: CatalogService;
  cacheTtlMs?: number;
  now?: () => number;
}): CatalogSearchService {
  const { catalog } = options;
  const cacheTtlMs = options.cacheTtlMs ?? 5_000;
  const now = options.now ?? (() => Date.now());
  let cached:
    | { expiresAt: number; documents: IndexedSearchDocument[] }
    | undefined;
  let pending: Promise<IndexedSearchDocument[]> | undefined;

  async function loadDocuments(): Promise<IndexedSearchDocument[]> {
    const documents = await collectPublishedSearchDocuments(catalog);
    return documents.map(indexSearchDocument);
  }

  async function getDocuments(): Promise<IndexedSearchDocument[]> {
    const currentTime = now();
    if (cached && cached.expiresAt > currentTime) return cached.documents;
    if (cacheTtlMs <= 0) return loadDocuments();
    if (!pending) {
      pending = loadDocuments()
        .then((documents) => {
          cached = { expiresAt: now() + cacheTtlMs, documents };
          return documents;
        })
        .finally(() => {
          pending = undefined;
        });
    }
    return pending;
  }

  return {
    invalidate() {
      cached = undefined;
      pending = undefined;
    },

    async search(query, callOptions) {
      assertSearchNotAborted(callOptions?.signal);
      const startedAt = performance.now();
      const documents = await getDocuments();
      assertSearchNotAborted(callOptions?.signal);
      const normalizedQuery = normalizeSearchText(query.q.trim());
      const terms = normalizedQuery.split(/\s+/).filter(Boolean);
      const ranked = documents
        .map((document, index) => ({
          document,
          index,
          score: scoreSearchDocument(document, normalizedQuery, terms),
        }))
        .filter(
          ({ document, score }) =>
            score >= 0 &&
            (!query.type || document.document.type === query.type),
        )
        .sort(
          (left, right) => right.score - left.score || left.index - right.index,
        );
      const hits = ranked
        .slice(query.offset, query.offset + query.limit)
        .map(({ document }) => ({
          type: document.document.type,
          recordId: document.document.recordId,
          slug: document.document.slug,
          title: document.document.title,
          subtitle: document.document.subtitle,
          summary: document.document.summary,
          href: document.document.href,
        }));
      return toSearchResponse(query, {
        hits,
        total: ranked.length,
        processingTimeMs: Math.round(performance.now() - startedAt),
      });
    },
  };
}

export function withSearchFallback(
  primary: SearchService,
  fallback: SearchService | undefined,
): SearchService {
  if (!fallback) return primary;
  return {
    async search(query, options) {
      try {
        return await primary.search(query, options);
      } catch (error) {
        if (
          options?.signal?.aborted ||
          (error instanceof ServiceError && error.status === 499)
        ) {
          throw error;
        }
        if (
          error instanceof ServiceError &&
          (error.code === "SEARCH_UNAVAILABLE" ||
            error.code === "SEARCH_INDEX_NOT_READY")
        ) {
          return fallback.search(query, options);
        }
        throw error;
      }
    },
  };
}

export interface MeilisearchOptions {
  baseUrl: string;
  apiKey?: string;
  indexUid?: string;
  fetchImpl?: SearchFetch;
  pollIntervalMs?: number;
  timeoutMs?: number;
}

export interface MeilisearchIndexSnapshot {
  exists: boolean;
  documents: Record<string, unknown>[];
}

export interface MeilisearchClient {
  readonly indexUid: string;
  search(
    query: SearchQuery,
    options?: EmbeddingCallOptions,
  ): Promise<{
    hits: unknown[];
    total: number;
    processingTimeMs?: number;
  }>;
  ensureIndex(): Promise<void>;
  setSettings(): Promise<void>;
  deleteAllDocuments(): Promise<void>;
  upsertDocuments(documents: SearchDocument[]): Promise<void>;
  deleteDocument(documentId: string): Promise<void>;
  health(): Promise<boolean>;
  inspectIndex(): Promise<MeilisearchIndexSnapshot>;
}

interface MeilisearchTask {
  taskUid?: number;
  status?: string;
  error?: { message?: string } | null;
}

export function createMeilisearchClient(
  options: MeilisearchOptions,
): MeilisearchClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const indexUid = options.indexUid ?? "matrix-base_catalog";
  const fetchImpl: SearchFetch =
    options.fetchImpl ?? ((url, init) => fetch(url, init));
  const pollIntervalMs = options.pollIntervalMs ?? 100;
  const timeoutMs = options.timeoutMs ?? 20_000;

  async function request(
    path: string,
    init: RequestInit = {},
    allowNotFound = false,
  ): Promise<Response | null> {
    const headers = new Headers(init.headers);
    if (init.body !== undefined && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    if (options.apiKey) {
      headers.set("authorization", `Bearer ${options.apiKey}`);
    }
    let response: Response;
    const { signal: callerSignal, ...requestInit } = init;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = callerSignal
      ? AbortSignal.any([timeoutSignal, callerSignal])
      : timeoutSignal;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        ...requestInit,
        headers,
        signal,
      });
    } catch (error) {
      if (callerSignal?.aborted) throw searchAbortError(callerSignal);
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new ServiceError(
          503,
          "SEARCH_UNAVAILABLE",
          "Search service request timed out",
        );
      }
      throw new ServiceError(
        503,
        "SEARCH_UNAVAILABLE",
        "Search service is unreachable",
      );
    }
    if (allowNotFound && response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new ServiceError(
        503,
        "SEARCH_UNAVAILABLE",
        "Search service request failed",
      );
    }
    return response;
  }

  async function waitForTask(taskUid: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const response = await request(`/tasks/${taskUid}`);
      const task = (await response?.json()) as MeilisearchTask | undefined;
      if (task?.status === "succeeded") return;
      if (task?.status === "failed") {
        throw new ServiceError(
          503,
          "SEARCH_UNAVAILABLE",
          task.error?.message
            ? `Search indexing failed: ${task.error.message}`
            : "Search indexing task failed",
        );
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new ServiceError(
      503,
      "SEARCH_UNAVAILABLE",
      "Timed out waiting for search indexing task",
    );
  }

  async function awaitMutation(response: Response | null): Promise<void> {
    if (!response) {
      throw new ServiceError(
        503,
        "SEARCH_UNAVAILABLE",
        "Search service request failed",
      );
    }
    const payload = (await response.json()) as MeilisearchTask;
    if (typeof payload.taskUid !== "number") {
      throw new ServiceError(
        503,
        "SEARCH_UNAVAILABLE",
        "Search service did not return a task identifier",
      );
    }
    await waitForTask(payload.taskUid);
  }

  return {
    indexUid,

    async search(query, callOptions) {
      const body: Record<string, unknown> = {
        q: query.q,
        limit: query.limit,
        offset: query.offset,
        attributesToRetrieve: [
          "type",
          "recordId",
          "slug",
          "title",
          "subtitle",
          "summary",
          "href",
        ],
      };
      if (query.type) {
        body.filter = `type = "${query.type}"`;
      }
      const response = await request(
        `/indexes/${indexUid}/search`,
        {
          method: "POST",
          body: JSON.stringify(body),
          ...(callOptions?.signal ? { signal: callOptions.signal } : {}),
        },
        true,
      );
      if (!response) {
        throw new ServiceError(
          503,
          "SEARCH_INDEX_NOT_READY",
          "Search index is not ready; run bun run search:reindex",
        );
      }
      const payload = (await response.json()) as {
        hits?: unknown[];
        estimatedTotalHits?: number;
        totalHits?: number;
        processingTimeMs?: number;
      };
      return {
        hits: payload.hits ?? [],
        total: payload.estimatedTotalHits ?? payload.totalHits ?? 0,
        ...(typeof payload.processingTimeMs === "number"
          ? { processingTimeMs: payload.processingTimeMs }
          : {}),
      };
    },

    async ensureIndex() {
      const existing = await request(
        `/indexes/${indexUid}`,
        { method: "GET" },
        true,
      );
      if (existing) return;
      const response = await request("/indexes", {
        method: "POST",
        body: JSON.stringify({ uid: indexUid, primaryKey: "id" }),
      });
      await awaitMutation(response);
    },

    async setSettings() {
      const response = await request(`/indexes/${indexUid}/settings`, {
        method: "PATCH",
        body: JSON.stringify({
          searchableAttributes: ["title", "subtitle", "summary", "keywords"],
          filterableAttributes: ["type"],
        }),
      });
      await awaitMutation(response);
    },

    async deleteAllDocuments() {
      const response = await request(`/indexes/${indexUid}/documents`, {
        method: "DELETE",
      });
      await awaitMutation(response);
    },

    async upsertDocuments(documents) {
      if (documents.length === 0) return;
      for (let start = 0; start < documents.length; start += 500) {
        const batch = documents.slice(start, start + 500);
        const response = await request(
          `/indexes/${indexUid}/documents?primaryKey=id`,
          { method: "POST", body: JSON.stringify(batch) },
        );
        await awaitMutation(response);
      }
    },

    async inspectIndex() {
      const existing = await request(
        `/indexes/${indexUid}`,
        { method: "GET" },
        true,
      );
      if (!existing) return { exists: false, documents: [] };
      const documents: Record<string, unknown>[] = [];
      const pageSize = 1_000;
      for (let offset = 0; offset < 100_000; offset += pageSize) {
        const response = await request(
          `/indexes/${indexUid}/documents?limit=${pageSize}&offset=${offset}&fields=id,type,recordId,slug,title,subtitle,summary,href,keywords`,
          { method: "GET" },
          true,
        );
        if (!response) break;
        const payload = (await response.json()) as {
          results?: unknown[];
        };
        const results = Array.isArray(payload.results) ? payload.results : [];
        for (const result of results) {
          if (typeof result === "object" && result !== null) {
            documents.push(result as Record<string, unknown>);
          }
        }
        if (results.length < pageSize) break;
      }
      return { exists: true, documents };
    },

    async health() {
      try {
        const response = await request("/health", { method: "GET" });
        if (!response) return false;
        const payload = (await response.json()) as { status?: string };
        return payload.status === "available";
      } catch {
        return false;
      }
    },

    async deleteDocument(documentId) {
      const response = await request(
        `/indexes/${indexUid}/documents/${encodeURIComponent(documentId)}`,
        { method: "DELETE" },
        true,
      );
      if (!response) return;
      await awaitMutation(response);
    },
  };
}

function toSearchResponse(
  query: SearchQuery,
  payload: {
    hits: unknown[];
    total: number;
    processingTimeMs?: number;
  },
): SearchResponse {
  const allowedTypes = new Set([
    "hardware",
    "aiModel",
    "technology",
    "marketObservation",
  ]);
  const items = payload.hits
    .map((raw) => {
      const hit = (raw ?? {}) as Record<string, unknown>;
      return {
        type: hit.type,
        recordId: hit.recordId,
        slug: hit.slug,
        title: hit.title,
        subtitle: hit.subtitle,
        summary: hit.summary,
        href: hit.href,
      };
    })
    .filter((item) => allowedTypes.has(String(item.type)));
  const parsed = SearchResponse.safeParse({
    query: query.q,
    items,
    total: payload.total,
    limit: query.limit,
    offset: query.offset,
    ...(payload.processingTimeMs !== undefined
      ? { processingTimeMs: payload.processingTimeMs }
      : {}),
  });
  if (!parsed.success) {
    throw new ServiceError(
      503,
      "SEARCH_UNAVAILABLE",
      "Search index returned an unexpected document shape",
    );
  }
  const validItems = parsed.data.items.filter(
    (item) => SearchHit.safeParse(item).success,
  );
  return { ...parsed.data, items: validItems };
}

export function createSearchIndex(options: {
  catalog: CatalogService;
  meili: MeilisearchClient;
}): SearchIndexer {
  const { catalog, meili } = options;

  async function documentsFor(kind: SearchType) {
    if (kind === "hardware") {
      const [gpus, cpus, motherboards] = await Promise.all([
        catalog.listCatalogGpus(),
        catalog.listCatalogCpus(),
        catalog.listCatalogMotherboards(),
      ]);
      return buildSearchDocuments({
        gpus,
        cpus,
        motherboards,
        models: [],
      });
    }
    if (kind === "aiModel") {
      return buildSearchDocuments({
        gpus: [],
        models: await catalog.listCatalogModels(),
      });
    }
    if (kind === "technology") {
      return buildSearchDocuments({
        gpus: [],
        models: [],
        technologies: await catalog.listCatalogTechnologies(),
      });
    }
    return buildSearchDocuments({
      gpus: [],
      models: [],
      marketObservations: await catalog.listCatalogMarketObservations(),
    });
  }

  return {
    async search(query, options) {
      const payload = await meili.search(query, options);
      return toSearchResponse(query, payload);
    },

    async reindex() {
      await meili.ensureIndex();
      await meili.setSettings();
      const documents = await collectPublishedSearchDocuments(catalog);
      const existing = await meili.inspectIndex();
      const keepIds = new Set(documents.map((document) => document.id));
      const staleIds = existing.documents
        .map((document) =>
          typeof document.id === "string" ? document.id : null,
        )
        .filter((id): id is string => id !== null && !keepIds.has(id));
      if (documents.length > 0) {
        // Upsert before removing stale documents so readers never see an empty index.
        await meili.upsertDocuments(documents);
        for (const staleId of staleIds) {
          await meili.deleteDocument(staleId);
        }
      } else if (existing.exists) {
        await meili.deleteAllDocuments();
      }
      const byType: Record<SearchType, number> = {
        hardware: 0,
        aiModel: 0,
        technology: 0,
        marketObservation: 0,
      };
      for (const document of documents) {
        byType[document.type] += 1;
      }
      return { documents: documents.length, byType };
    },

    async syncPublishedRecord(entity, recordId) {
      if (
        entity === "hardware" ||
        entity === "gpuSpecs" ||
        entity === "cpuSpecs" ||
        entity === "motherboardSpecs"
      ) {
        const documents = await documentsFor("hardware");
        const doc = documents.find((entry) => entry.recordId === recordId);
        if (doc) {
          await meili.upsertDocuments([doc]);
        } else {
          await meili.deleteDocument(`hardware_${recordId}`);
        }
        return;
      }

      if (entity === "aiModel" || entity === "modelVariant") {
        const models = await catalog.listCatalogModels();
        const documents = buildSearchDocuments({
          gpus: [],
          models,
        });
        if (entity === "aiModel") {
          const doc = documents.find((entry) => entry.recordId === recordId);
          if (doc) {
            await meili.upsertDocuments([doc]);
          } else {
            await meili.deleteDocument(`aiModel_${recordId}`);
          }
          return;
        }
        const parent = models.find((model) =>
          model.variants.some((entry) => entry.variant.id === recordId),
        );
        if (!parent) return;
        const doc = documents.find(
          (entry) => entry.recordId === parent.model.id,
        );
        if (doc) await meili.upsertDocuments([doc]);
        return;
      }

      if (entity === "technology" || entity === "marketObservation") {
        const kind: SearchType =
          entity === "technology" ? "technology" : "marketObservation";
        const documents = await documentsFor(kind);
        const doc = documents.find((entry) => entry.recordId === recordId);
        if (doc) {
          await meili.upsertDocuments([doc]);
        } else {
          await meili.deleteDocument(`${kind}_${recordId}`);
        }
        return;
      }

      // Manufacturer and architecture names are embedded in GPU documents.
      if (entity === "manufacturer" || entity === "architecture") {
        const documents = await documentsFor("hardware");
        await meili.upsertDocuments(documents);
      }
    },
  };
}
