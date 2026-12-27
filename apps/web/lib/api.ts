import {
  type CatalogCpuItem,
  CatalogCpuListResponse,
  type CatalogGpuItem,
  CatalogGpuItem as CatalogGpuItemSchema,
  CatalogGpuListResponse,
  type CatalogMarketObservationItem,
  CatalogMarketObservationItem as CatalogMarketObservationItemSchema,
  CatalogMarketObservationListResponse,
  type CatalogModelItem,
  CatalogModelListResponse,
  type CatalogMotherboardItem,
  CatalogMotherboardItem as CatalogMotherboardItemSchema,
  CatalogMotherboardListResponse,
  type CatalogTechnologyItem,
  CatalogTechnologyItem as CatalogTechnologyItemSchema,
  CatalogTechnologyListResponse,
  type MarketObservation,
  type Technology,
} from "@matrix-base/schemas";
import { ApiClientError } from "./api-mutator";
import {
  getApiV1CatalogCpus,
  getApiV1CatalogGpus,
  getApiV1CatalogGpusSlug,
  getApiV1CatalogMarketObservations,
  getApiV1CatalogMarketObservationsSlug,
  getApiV1CatalogModels,
  getApiV1CatalogMotherboards,
  getApiV1CatalogMotherboardsSlug,
  getApiV1CatalogTechnologies,
  getApiV1CatalogTechnologiesSlug,
} from "./generated/api";

export type FetchResult<T> =
  | { status: "ok"; data: T }
  | { status: "not_found" }
  | { status: "unavailable" };

interface SafeParser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
}

async function parseResult<T>(
  load: () => Promise<unknown>,
  schema: SafeParser<T>,
): Promise<FetchResult<T>> {
  try {
    const parsed = schema.safeParse(await load());
    if (!parsed.success) return { status: "unavailable" };
    return { status: "ok", data: parsed.data };
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) {
      return { status: "not_found" };
    }
    return { status: "unavailable" };
  }
}

async function fetchList<T>(
  load: () => Promise<unknown>,
  schema: SafeParser<{ items: T[] }>,
): Promise<FetchResult<T[]>> {
  const result = await parseResult(load, schema);
  if (result.status !== "ok") return result;
  return { status: "ok", data: result.data.items };
}

export async function fetchCatalogGpus(): Promise<
  FetchResult<CatalogGpuItem[]>
> {
  return fetchList(() => getApiV1CatalogGpus(), CatalogGpuListResponse);
}

export async function fetchCatalogGpuBySlug(
  slug: string,
): Promise<FetchResult<CatalogGpuItem>> {
  return parseResult(
    () => getApiV1CatalogGpusSlug(encodeURIComponent(slug)),
    CatalogGpuItemSchema,
  );
}

export async function fetchCatalogCpus(): Promise<
  FetchResult<CatalogCpuItem[]>
> {
  return fetchList(() => getApiV1CatalogCpus(), CatalogCpuListResponse);
}

export async function fetchCatalogMotherboards(): Promise<
  FetchResult<CatalogMotherboardItem[]>
> {
  return fetchList(
    () => getApiV1CatalogMotherboards(),
    CatalogMotherboardListResponse,
  );
}

export async function fetchCatalogMotherboardBySlug(
  slug: string,
): Promise<FetchResult<CatalogMotherboardItem>> {
  return parseResult(
    () => getApiV1CatalogMotherboardsSlug(encodeURIComponent(slug)),
    CatalogMotherboardItemSchema,
  );
}

export async function fetchCatalogModels(): Promise<
  FetchResult<CatalogModelItem[]>
> {
  return fetchList(() => getApiV1CatalogModels(), CatalogModelListResponse);
}

export async function fetchCatalogTechnologies(): Promise<
  FetchResult<Technology[]>
> {
  return fetchList(
    () => getApiV1CatalogTechnologies(),
    CatalogTechnologyListResponse,
  );
}

export async function fetchCatalogTechnologyBySlug(
  slug: string,
): Promise<FetchResult<CatalogTechnologyItem>> {
  return parseResult(
    () => getApiV1CatalogTechnologiesSlug(encodeURIComponent(slug)),
    CatalogTechnologyItemSchema,
  );
}

export async function fetchNews(): Promise<FetchResult<MarketObservation[]>> {
  return fetchList(
    () => getApiV1CatalogMarketObservations(),
    CatalogMarketObservationListResponse,
  );
}

export async function fetchNewsBySlug(
  slug: string,
): Promise<FetchResult<CatalogMarketObservationItem>> {
  return parseResult(
    () => getApiV1CatalogMarketObservationsSlug(encodeURIComponent(slug)),
    CatalogMarketObservationItemSchema,
  );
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
    return `${formatted}B`;
  }
  if (count >= 1_000_000) {
    const millions = count / 1_000_000;
    const formatted = Number.isInteger(millions)
      ? millions.toFixed(0)
      : millions.toFixed(2).replace(/\.?0+$/, "");
    return `${formatted}M`;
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
      return `${k / 1024}M`;
    }
    return `${k.toLocaleString("en-US")}K`;
  }
  return `${tokens.toLocaleString("en-US")} tokens`;
}
