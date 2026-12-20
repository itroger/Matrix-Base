import {
  type Article,
  type CatalogArticleItem,
  CatalogArticleItem as CatalogArticleItemSchema,
  CatalogArticleListResponse,
  type CatalogBenchmarkItem,
  CatalogBenchmarkItem as CatalogBenchmarkItemSchema,
  CatalogBenchmarkListResponse,
  type CatalogGpuItem,
  CatalogGpuItem as CatalogGpuItemSchema,
  CatalogGpuListResponse,
  type CatalogMarketObservationItem,
  CatalogMarketObservationItem as CatalogMarketObservationItemSchema,
  CatalogMarketObservationListResponse,
  type CatalogModelItem,
  CatalogModelItem as CatalogModelItemSchema,
  CatalogModelListResponse,
  type CatalogTechnologyItem,
  CatalogTechnologyItem as CatalogTechnologyItemSchema,
  CatalogTechnologyListResponse,
  type DataRevision,
  type MarketObservation,
  RevisionListResponse,
  type SearchResponse,
  SearchResponse as SearchResponseSchema,
  type SearchType,
  type SemanticSearchResponse,
  SemanticSearchResponse as SemanticSearchResponseSchema,
  type Technology,
} from "@matrixbase/schemas";
import { getApiV1Search, getApiV1SearchSemantic } from "./generated/api";

function getApiBaseUrl(): string {
  const key = "API_BASE_URL";
  return process.env[key] ?? "http://127.0.0.1:4000";
}

export type FetchResult<T> =
  | { status: "ok"; data: T }
  | { status: "not_found" }
  | { status: "unavailable" };

async function fetchJson(path: string): Promise<Response | null> {
  try {
    return await fetch(new URL(path, getApiBaseUrl()), {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    return null;
  }
}

export async function fetchCatalogGpus(): Promise<
  FetchResult<CatalogGpuItem[]>
> {
  const response = await fetchJson("/api/v1/catalog/gpus");
  if (!response || response.status >= 500) {
    return { status: "unavailable" };
  }
  if (!response.ok) {
    return { status: "unavailable" };
  }
  const parsed = CatalogGpuListResponse.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data.items };
}

export async function fetchCatalogGpuBySlug(
  slug: string,
): Promise<FetchResult<CatalogGpuItem>> {
  const response = await fetchJson(
    `/api/v1/catalog/gpus/${encodeURIComponent(slug)}`,
  );
  if (!response || response.status >= 500) {
    return { status: "unavailable" };
  }
  if (response.status === 404) {
    return { status: "not_found" };
  }
  if (!response.ok) {
    return { status: "unavailable" };
  }
  const parsed = CatalogGpuItemSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data };
}

export async function fetchCatalogModels(): Promise<
  FetchResult<CatalogModelItem[]>
> {
  const response = await fetchJson("/api/v1/catalog/models");
  if (!response || response.status >= 500 || !response.ok) {
    return { status: "unavailable" };
  }
  const parsed = CatalogModelListResponse.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data.items };
}

export async function fetchCatalogModelBySlug(
  slug: string,
): Promise<FetchResult<CatalogModelItem>> {
  const response = await fetchJson(
    `/api/v1/catalog/models/${encodeURIComponent(slug)}`,
  );
  if (!response || response.status >= 500) {
    return { status: "unavailable" };
  }
  if (response.status === 404) {
    return { status: "not_found" };
  }
  if (!response.ok) {
    return { status: "unavailable" };
  }
  const parsed = CatalogModelItemSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data };
}

export async function fetchCatalogBenchmarks(): Promise<
  FetchResult<CatalogBenchmarkItem[]>
> {
  const response = await fetchJson("/api/v1/catalog/benchmarks");
  if (!response || response.status >= 500 || !response.ok) {
    return { status: "unavailable" };
  }
  const parsed = CatalogBenchmarkListResponse.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data.items };
}

export async function fetchCatalogBenchmarkBySlug(
  slug: string,
): Promise<FetchResult<CatalogBenchmarkItem>> {
  const response = await fetchJson(
    `/api/v1/catalog/benchmarks/${encodeURIComponent(slug)}`,
  );
  if (!response || response.status >= 500) {
    return { status: "unavailable" };
  }
  if (response.status === 404) {
    return { status: "not_found" };
  }
  if (!response.ok) {
    return { status: "unavailable" };
  }
  const parsed = CatalogBenchmarkItemSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data };
}

export async function fetchCatalogTechnologies(): Promise<
  FetchResult<Technology[]>
> {
  const response = await fetchJson("/api/v1/catalog/technologies");
  if (!response?.ok) return { status: "unavailable" };
  const parsed = CatalogTechnologyListResponse.safeParse(await response.json());
  if (!parsed.success) return { status: "unavailable" };
  return { status: "ok", data: parsed.data.items };
}

export async function fetchCatalogTechnologyBySlug(
  slug: string,
): Promise<FetchResult<CatalogTechnologyItem>> {
  const response = await fetchJson(
    `/api/v1/catalog/technologies/${encodeURIComponent(slug)}`,
  );
  if (!response || response.status >= 500) return { status: "unavailable" };
  if (response.status === 404) return { status: "not_found" };
  if (!response.ok) return { status: "unavailable" };
  const parsed = CatalogTechnologyItemSchema.safeParse(await response.json());
  if (!parsed.success) return { status: "unavailable" };
  return { status: "ok", data: parsed.data };
}

export async function fetchCatalogArticles(): Promise<FetchResult<Article[]>> {
  const response = await fetchJson("/api/v1/catalog/articles");
  if (!response?.ok) return { status: "unavailable" };
  const parsed = CatalogArticleListResponse.safeParse(await response.json());
  if (!parsed.success) return { status: "unavailable" };
  return { status: "ok", data: parsed.data.items };
}

export async function fetchCatalogArticleBySlug(
  slug: string,
): Promise<FetchResult<CatalogArticleItem>> {
  const response = await fetchJson(
    `/api/v1/catalog/articles/${encodeURIComponent(slug)}`,
  );
  if (!response || response.status >= 500) return { status: "unavailable" };
  if (response.status === 404) return { status: "not_found" };
  if (!response.ok) return { status: "unavailable" };
  const parsed = CatalogArticleItemSchema.safeParse(await response.json());
  if (!parsed.success) return { status: "unavailable" };
  return { status: "ok", data: parsed.data };
}

export async function fetchMarketObservations(): Promise<
  FetchResult<MarketObservation[]>
> {
  const response = await fetchJson("/api/v1/catalog/market-observations");
  if (!response?.ok) return { status: "unavailable" };
  const parsed = CatalogMarketObservationListResponse.safeParse(
    await response.json(),
  );
  if (!parsed.success) return { status: "unavailable" };
  return { status: "ok", data: parsed.data.items };
}

export async function fetchMarketObservationBySlug(
  slug: string,
): Promise<FetchResult<CatalogMarketObservationItem>> {
  const response = await fetchJson(
    `/api/v1/catalog/market-observations/${encodeURIComponent(slug)}`,
  );
  if (!response || response.status >= 500) return { status: "unavailable" };
  if (response.status === 404) return { status: "not_found" };
  if (!response.ok) return { status: "unavailable" };
  const parsed = CatalogMarketObservationItemSchema.safeParse(
    await response.json(),
  );
  if (!parsed.success) return { status: "unavailable" };
  return { status: "ok", data: parsed.data };
}

function buildSearchQuery(params: {
  q: string;
  type?: SearchType | "all";
  limit?: number;
  offset?: number;
}): string {
  const query = new URLSearchParams({
    q: params.q,
    limit: String(params.limit ?? 20),
    offset: String(params.offset ?? 0),
  });
  if (params.type && params.type !== "all") {
    query.set("type", params.type);
  }
  return query.toString();
}

export async function fetchSearch(params: {
  q: string;
  type?: SearchType | "all";
  limit?: number;
  offset?: number;
}): Promise<FetchResult<SearchResponse>> {
  const response = await fetchJson(
    `/api/v1/search?${buildSearchQuery(params)}`,
  );
  if (!response?.ok) {
    return { status: "unavailable" };
  }
  const parsed = SearchResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data };
}

export async function fetchSemanticSearch(params: {
  q: string;
  type?: SearchType | "all";
  limit?: number;
  offset?: number;
}): Promise<FetchResult<SemanticSearchResponse>> {
  const response = await fetchJson(
    `/api/v1/search/semantic?${buildSearchQuery(params)}`,
  );
  if (!response?.ok) {
    return { status: "unavailable" };
  }
  const parsed = SemanticSearchResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data };
}

export async function fetchSearchClient(params: {
  q: string;
  type?: SearchType | "all";
  signal?: AbortSignal;
}): Promise<SearchResponse> {
  const body = await getApiV1Search(
    {
      q: params.q,
      limit: 20,
      offset: 0,
      ...(params.type && params.type !== "all" ? { type: params.type } : {}),
    },
    params.signal ? { signal: params.signal } : undefined,
  );
  const parsed = SearchResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("Unexpected search response");
  }
  return parsed.data;
}

export async function fetchSemanticSearchClient(params: {
  q: string;
  type?: SearchType | "all";
  signal?: AbortSignal;
}): Promise<SemanticSearchResponse> {
  const body = await getApiV1SearchSemantic(
    {
      q: params.q,
      limit: 20,
      offset: 0,
      ...(params.type && params.type !== "all" ? { type: params.type } : {}),
    },
    params.signal ? { signal: params.signal } : undefined,
  );
  const parsed = SemanticSearchResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("Unexpected semantic search response");
  }
  return parsed.data;
}

export async function fetchVerifiedRevisions(
  entity: string,
  recordId: string,
): Promise<DataRevision[]> {
  const params = new URLSearchParams({
    entity,
    recordId,
    status: "verified",
  });
  const response = await fetchJson(`/api/v1/revisions?${params.toString()}`);
  if (!response?.ok) {
    return [];
  }
  const parsed = RevisionListResponse.safeParse(await response.json());
  if (!parsed.success) {
    return [];
  }
  return parsed.data.items;
}

export async function fetchAllRevisions(): Promise<
  FetchResult<DataRevision[]>
> {
  const response = await fetchJson("/api/v1/revisions");
  if (!response || response.status >= 500 || !response.ok) {
    return { status: "unavailable" };
  }
  const parsed = RevisionListResponse.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data.items };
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
  const gib = bytes / BYTES_PER_GIB;
  return `${gib.toFixed(2)} GiB`;
}

export function formatOptional(
  value: number | undefined,
  unit: string,
  fallback = "Not published",
): string {
  if (value === undefined) return fallback;
  return `${value.toLocaleString("en-US")} ${unit}`;
}

export function formatParameters(
  count: number | undefined,
  fallback = "Not published",
): string {
  if (count === undefined) return fallback;
  if (count >= 1_000_000_000) {
    const billions = count / 1_000_000_000;
    const formatted = Number.isInteger(billions)
      ? billions.toFixed(0)
      : billions.toFixed(2).replace(/\.?0+$/, "");
    return `${formatted}B (${count.toLocaleString("en-US")})`;
  }
  if (count >= 1_000_000) {
    const millions = count / 1_000_000;
    const formatted = Number.isInteger(millions)
      ? millions.toFixed(0)
      : millions.toFixed(2).replace(/\.?0+$/, "");
    return `${formatted}M (${count.toLocaleString("en-US")})`;
  }
  return count.toLocaleString("en-US");
}

export function formatContextTokens(
  tokens: number | undefined,
  fallback = "Not published",
): string {
  if (tokens === undefined) return fallback;
  if (tokens >= 1024 && tokens % 1024 === 0) {
    const k = tokens / 1024;
    if (k >= 1024 && k % 1024 === 0) {
      return `${k / 1024}M (${tokens.toLocaleString("en-US")})`;
    }
    return `${k.toLocaleString("en-US")}K (${tokens.toLocaleString("en-US")})`;
  }
  return `${tokens.toLocaleString("en-US")} tokens`;
}
