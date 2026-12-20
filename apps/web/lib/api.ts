import {
  type CatalogBenchmarkItem,
  CatalogBenchmarkItem as CatalogBenchmarkItemSchema,
  CatalogBenchmarkListResponse,
  type CatalogGpuItem,
  CatalogGpuItem as CatalogGpuItemSchema,
  CatalogGpuListResponse,
  type CatalogModelItem,
  CatalogModelItem as CatalogModelItemSchema,
  CatalogModelListResponse,
  type DataRevision,
  RevisionListResponse,
  type SearchResponse,
  SearchResponse as SearchResponseSchema,
} from "@matrixbase/schemas";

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

export async function fetchSearch(params: {
  q: string;
  type?: "hardware" | "aiModel" | "benchmark" | "all";
  limit?: number;
  offset?: number;
}): Promise<FetchResult<SearchResponse>> {
  const query = new URLSearchParams({
    q: params.q,
    limit: String(params.limit ?? 20),
    offset: String(params.offset ?? 0),
  });
  if (params.type && params.type !== "all") {
    query.set("type", params.type);
  }
  const response = await fetchJson(`/api/v1/search?${query.toString()}`);
  if (!response?.ok) {
    return { status: "unavailable" };
  }
  const parsed = SearchResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: parsed.data };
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
): string {
  if (value === undefined) return "Not published";
  return `${value.toLocaleString("en-US")} ${unit}`;
}

export function formatParameters(count: number | undefined): string {
  if (count === undefined) return "Not published";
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

export function formatContextTokens(tokens: number | undefined): string {
  if (tokens === undefined) return "Not published";
  if (tokens >= 1024 && tokens % 1024 === 0) {
    const k = tokens / 1024;
    if (k >= 1024 && k % 1024 === 0) {
      return `${k / 1024}M (${tokens.toLocaleString("en-US")})`;
    }
    return `${k.toLocaleString("en-US")}K (${tokens.toLocaleString("en-US")})`;
  }
  return `${tokens.toLocaleString("en-US")} tokens`;
}
