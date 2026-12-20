import type { CatalogGpuItem, CatalogModelItem } from "@matrixbase/schemas";

export const MAX_COMPARE_ITEMS = 3;
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Parses a comma-separated URL value into unique, valid, capped comparison slugs. */
export function parseCompareSlugs(value: string | null | undefined): string[] {
  if (!value) return [];
  const result: string[] = [];
  for (const entry of value.split(",")) {
    const slug = entry.trim();
    if (!slug || !SLUG_PATTERN.test(slug) || result.includes(slug)) continue;
    result.push(slug);
    if (result.length >= MAX_COMPARE_ITEMS) break;
  }
  return result;
}

export function serializeCompareSlugs(slugs: string[]): string {
  const unique: string[] = [];
  for (const slug of slugs) {
    if (!SLUG_PATTERN.test(slug) || unique.includes(slug)) continue;
    unique.push(slug);
    if (unique.length >= MAX_COMPARE_ITEMS) break;
  }
  return unique.join(",");
}

export function toggleCompareSlug(
  current: string[],
  slug: string,
  max = MAX_COMPARE_ITEMS,
): string[] {
  if (current.includes(slug)) {
    return current.filter((entry) => entry !== slug);
  }
  if (current.length >= max) return current;
  return [...current, slug];
}

/** True when selected records have at least two distinct values for a row. */
export function valuesDiffer(
  values: (string | number | undefined | null)[],
): boolean {
  if (values.length < 2) return false;
  const normalized = new Set(
    values.map((value) =>
      value === null || value === undefined ? "" : String(value),
    ),
  );
  return normalized.size > 1;
}

export interface ModelSummary {
  variantCount: number;
  maxParameters: number | undefined;
  precisions: string[];
  maxContextTokens: number | undefined;
}

export function summarizeModel(item: CatalogModelItem): ModelSummary {
  let maxParameters: number | undefined;
  let maxContextTokens: number | undefined;
  const precisions = new Set<string>();
  for (const { variant } of item.variants) {
    if (
      variant.parameters !== undefined &&
      (maxParameters === undefined || variant.parameters > maxParameters)
    ) {
      maxParameters = variant.parameters;
    }
    if (
      variant.contextTokens !== undefined &&
      (maxContextTokens === undefined ||
        variant.contextTokens > maxContextTokens)
    ) {
      maxContextTokens = variant.contextTokens;
    }
    if (variant.precision) precisions.add(variant.precision);
  }
  return {
    variantCount: item.variants.length,
    maxParameters,
    precisions: [...precisions].sort((a, b) => a.localeCompare(b)),
    maxContextTokens,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function toComparisonCsv(
  headers: string[],
  rows: { label: string; values: string[] }[],
): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) =>
      [row.label, ...row.values].map(escapeCsvCell).join(","),
    ),
  ];
  return `${lines.join("\r\n")}\r\n`;
}

export function gpusFromSlugs(
  items: CatalogGpuItem[],
  slugs: string[],
): CatalogGpuItem[] {
  const bySlug = new Map(items.map((item) => [item.hardware.slug, item]));
  return slugs
    .map((slug) => bySlug.get(slug))
    .filter((item): item is CatalogGpuItem => item !== undefined);
}

export function modelsFromSlugs(
  items: CatalogModelItem[],
  slugs: string[],
): CatalogModelItem[] {
  const bySlug = new Map(items.map((item) => [item.model.slug, item]));
  return slugs
    .map((slug) => bySlug.get(slug))
    .filter((item): item is CatalogModelItem => item !== undefined);
}
