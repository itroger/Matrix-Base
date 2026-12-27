"use client";

import type { CatalogGpuItem } from "@matrix-base/schemas";

import { Input } from "@matrix-base/ui/components/input";
import { Select } from "@matrix-base/ui/components/select";
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table";
import { Search } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { useMemo } from "react";
import { formatMemoryBytes, formatOptional } from "../lib/api";
import {
  formatDataCenterFp4Tops,
  stripLeadingBrand,
} from "../lib/hardware-topics";
import {
  CatalogTable,
  type features,
  useCatalogSorting,
} from "./catalog-table";

interface HardwareRow {
  id: string;
  slug: string;
  name: string;
  displayName: string | undefined;
  manufacturer: string;
  architecture: string;
  memoryBytes: number;
  memoryType: string;
  busWidthBits: number | undefined;
  bandwidthGBps: number | undefined;
  cpuCores: number | undefined;
  cpuCoreBreakdown: string | undefined;
  shaderCores: number | undefined;
  aiTops: number | undefined;
  fp4DensePflops: number | undefined;
  rayTracingCores: number | undefined;
  boardPowerW: number | undefined;
  launchPrice: string | undefined;
  releasedOn: string | undefined;
  sortOrder: number | undefined;
}

const columnHelper = createColumnHelper<typeof features, HardwareRow>();

const CUSTOM_SORT_PARAM = "custom";

function compareHardwareNames(
  rowA: { getValue: (columnId: string) => unknown },
  rowB: { getValue: (columnId: string) => unknown },
  columnId: string,
): number {
  const a = String(rowA.getValue(columnId) ?? "");
  const b = String(rowB.getValue(columnId) ?? "");
  if (a === b) return 0;

  const aExtendsB = a.startsWith(b);
  const bExtendsA = b.startsWith(a);
  if (aExtendsB || bExtendsA) {
    const longer = aExtendsB ? a : b;
    const shorter = aExtendsB ? b : a;
    const suffix = longer.slice(shorter.length).trim().toLowerCase();
    const isHigherVariant = suffix === "ti" || suffix.startsWith("ti ");
    if (isHigherVariant) {
      return aExtendsB ? 1 : -1;
    }
    return aExtendsB ? -1 : 1;
  }

  const tokensA = a.toLowerCase().split(/\s+/);
  const tokensB = b.toLowerCase().split(/\s+/);
  let common = 0;
  while (
    common < tokensA.length &&
    common < tokensB.length &&
    tokensA[common] === tokensB[common]
  ) {
    common += 1;
  }
  if (common > 0) {
    const restA = tokensA.slice(common);
    const restB = tokensB.slice(common);
    if (restA.length > 0 && restB.length > 0) {
      const longer = restA.length > restB.length ? restA : restB;
      const shorter = restA.length > restB.length ? restB : restA;
      const suffixMatches =
        longer.length > shorter.length &&
        longer
          .slice(longer.length - shorter.length)
          .every((token, index) => token === shorter[index]);
      if (suffixMatches) {
        const extras = longer.slice(0, longer.length - shorter.length);
        const hasCapacityVariant = extras.some((token) =>
          /^\d+(gb|tb)$/.test(token),
        );
        if (hasCapacityVariant) {
          return restA.length > restB.length ? 1 : -1;
        }
      }
    }
  }

  return a.localeCompare(b, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function HardwareCatalog({
  items,
  showSearch = false,
  showManufacturerFilter = true,
  showManufacturerColumn = true,
  showArchitectureColumn = false,
  showBusWidthColumn = true,
  showBandwidthColumn = true,
  showShaderCoresColumn = true,
  showAiTopsColumn = true,
  showRayTracingColumn = true,
  showBoardPowerColumn = true,
  showLaunchPriceColumn = true,
  showReleasedOnColumn = false,
  aiTopsLabel,
  formatAiTopsAsFp4 = false,
  showCpuCoresColumn = false,
  cpuCoresLabel,
  shaderCoresLabel,
  stripNamePrefix,
  useSortOrder = false,
}: {
  items: CatalogGpuItem[];
  showSearch?: boolean;
  showManufacturerFilter?: boolean;
  showManufacturerColumn?: boolean;
  showArchitectureColumn?: boolean;
  showBusWidthColumn?: boolean;
  showBandwidthColumn?: boolean;
  showShaderCoresColumn?: boolean;
  showAiTopsColumn?: boolean;
  showRayTracingColumn?: boolean;
  showBoardPowerColumn?: boolean;
  showLaunchPriceColumn?: boolean;
  showReleasedOnColumn?: boolean;
  aiTopsLabel?: string;
  formatAiTopsAsFp4?: boolean;
  showCpuCoresColumn?: boolean;
  cpuCoresLabel?: string;
  shaderCoresLabel?: string;
  stripNamePrefix?: string;
  useSortOrder?: boolean;
}) {
  const t = useTranslations("Hardware");
  const tCommon = useTranslations("Common");
  const notPublished = tCommon("notPublished");
  const defaultSortParam = useSortOrder ? CUSTOM_SORT_PARAM : "name:desc";
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [manufacturer, setManufacturer] = useQueryState(
    "manufacturer",
    parseAsString.withDefault("all"),
  );
  const { sorting, onSortingChange, sortParam } =
    useCatalogSorting(defaultSortParam);

  const manufacturers = useMemo(() => {
    const unique = new Set(items.map((item) => item.manufacturer.name));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const rows = useMemo<HardwareRow[]>(() => {
    const flat: HardwareRow[] = items.map(
      ({ hardware, manufacturer: mfr, architecture, specs }) => ({
        id: hardware.id,
        slug: hardware.slug,
        name: hardware.name,
        displayName: hardware.displayName,
        manufacturer: mfr.name,
        architecture: architecture.name,
        memoryBytes: specs.memoryBytes,
        memoryType: specs.memoryType,
        busWidthBits: specs.busWidthBits,
        bandwidthGBps: specs.bandwidthGBps,
        cpuCores: specs.cpuCores,
        cpuCoreBreakdown: specs.cpuCoreBreakdown,
        shaderCores: specs.shaderCores,
        aiTops: specs.aiTops,
        fp4DensePflops: specs.fp4DensePflops,
        rayTracingCores: specs.rayTracingCores,
        boardPowerW: specs.boardPowerW,
        launchPrice: hardware.launchPrice,
        releasedOn: hardware.releasedOn,
        sortOrder: hardware.sortOrder,
      }),
    );

    const q = query.trim().toLowerCase();
    const filtered = flat.filter((row) => {
      if (manufacturer !== "all" && row.manufacturer !== manufacturer) {
        return false;
      }
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.manufacturer.toLowerCase().includes(q) ||
        row.architecture.toLowerCase().includes(q) ||
        row.memoryType.toLowerCase().includes(q)
      );
    });
    if (!useSortOrder || sortParam !== CUSTOM_SORT_PARAM) {
      return filtered;
    }
    return [...filtered].sort((a, b) => {
      const aOrder = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
      const bOrder = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
      return aOrder - bOrder;
    });
  }, [items, query, manufacturer, useSortOrder, sortParam]);

  const columns = useMemo(
    () =>
      [
        columnHelper.accessor("name", {
          header: t("colHardware"),
          sortFn: compareHardwareNames,
          cell: (info) => {
            const label = info.row.original.displayName ?? info.getValue();
            return (
              <Link
                href={`/hardware/${info.row.original.slug}`}
                className="font-semibold text-primary hover:underline"
              >
                {stripNamePrefix
                  ? stripLeadingBrand(label, stripNamePrefix)
                  : label}
              </Link>
            );
          },
        }),
        ...(showManufacturerColumn
          ? [
              columnHelper.accessor("manufacturer", {
                header: t("colManufacturer"),
                cell: (info) => info.getValue(),
              }),
            ]
          : []),
        ...(showArchitectureColumn
          ? [
              columnHelper.accessor("architecture", {
                header: t("colArchitecture"),
                cell: (info) => stripLeadingBrand(info.getValue(), "NVIDIA"),
              }),
            ]
          : []),
        columnHelper.accessor("memoryBytes", {
          header: t("memory"),
          cell: (info) =>
            `${formatMemoryBytes(info.getValue())} ${info.row.original.memoryType}`,
        }),
        ...(showBusWidthColumn
          ? [
              columnHelper.accessor("busWidthBits", {
                header: t("specLabels.busWidth"),
                sortUndefined: "last",
                cell: (info) =>
                  formatOptional(info.getValue(), "bit", notPublished),
              }),
            ]
          : []),
        ...(showBandwidthColumn
          ? [
              columnHelper.accessor("bandwidthGBps", {
                header: t("bandwidth"),
                sortUndefined: "last",
                cell: (info) =>
                  formatOptional(info.getValue(), "GB/s", notPublished),
              }),
            ]
          : []),
        ...(showCpuCoresColumn
          ? [
              columnHelper.accessor("cpuCores", {
                header: cpuCoresLabel ?? t("cpuCores"),
                sortUndefined: "last",
                cell: (info) => {
                  const breakdown = info.row.original.cpuCoreBreakdown;
                  if (breakdown !== undefined) return breakdown;
                  const value = info.getValue();
                  return value !== undefined
                    ? value.toLocaleString("en-US")
                    : notPublished;
                },
              }),
            ]
          : []),
        ...(showShaderCoresColumn
          ? [
              columnHelper.accessor("shaderCores", {
                header: shaderCoresLabel ?? t("cudaCores"),
                sortUndefined: "last",
                cell: (info) =>
                  info.getValue() !== undefined
                    ? info.getValue()?.toLocaleString("en-US")
                    : notPublished,
              }),
            ]
          : []),
        ...(showAiTopsColumn
          ? [
              columnHelper.accessor("aiTops", {
                header: aiTopsLabel ?? t("aiTops"),
                sortUndefined: "last",
                cell: (info) => {
                  const value = info.getValue();
                  if (value === undefined) return notPublished;
                  return formatAiTopsAsFp4
                    ? formatDataCenterFp4Tops(
                        value,
                        info.row.original.fp4DensePflops,
                      )
                    : `${value.toLocaleString("en-US")} AI TOPS`;
                },
              }),
            ]
          : []),
        ...(showRayTracingColumn
          ? [
              columnHelper.accessor("rayTracingCores", {
                header: t("rayTracingCores"),
                sortUndefined: "last",
                cell: (info) =>
                  info.getValue() !== undefined
                    ? `${info.getValue()?.toLocaleString("en-US")} TFLOPS`
                    : notPublished,
              }),
            ]
          : []),
        ...(showBoardPowerColumn
          ? [
              columnHelper.accessor("boardPowerW", {
                header: t("boardPower"),
                sortUndefined: "last",
                cell: (info) =>
                  formatOptional(info.getValue(), "W", notPublished),
              }),
            ]
          : []),
        ...(showLaunchPriceColumn
          ? [
              columnHelper.accessor("launchPrice", {
                header: t("launchPriceColumn"),
                sortUndefined: "last",
                cell: (info) => info.getValue() ?? t("launchPriceUnavailable"),
              }),
            ]
          : []),
        ...(showReleasedOnColumn
          ? [
              columnHelper.accessor("releasedOn", {
                header: t("colReleasedOn"),
                sortUndefined: "last",
                cell: (info) => {
                  const value = info.getValue();
                  return value ? value.slice(0, 7) : notPublished;
                },
              }),
            ]
          : []),
      ] as ColumnDef<typeof features, HardwareRow, unknown>[],
    [
      aiTopsLabel,
      formatAiTopsAsFp4,
      notPublished,
      showArchitectureColumn,
      showBandwidthColumn,
      showBoardPowerColumn,
      showBusWidthColumn,
      showCpuCoresColumn,
      cpuCoresLabel,
      shaderCoresLabel,
      showLaunchPriceColumn,
      showReleasedOnColumn,
      showManufacturerColumn,
      showRayTracingColumn,
      showShaderCoresColumn,
      showAiTopsColumn,
      stripNamePrefix,
      t,
    ],
  );

  return (
    <section aria-label={t("publishedAria")} className="mt-8 space-y-4">
      {showSearch || showManufacturerFilter ? (
        <div className="flex flex-wrap items-center gap-3">
          {showSearch ? (
            <label
              htmlFor="hardware-search"
              className="relative flex-1 min-w-56"
            >
              <span className="sr-only">{t("searchLabel")}</span>
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="hardware-search"
                type="search"
                value={query}
                onChange={(e) => void setQuery(e.target.value)}
                placeholder={t("placeholder")}
                className="bg-card pl-9"
              />
            </label>
          ) : null}

          {showManufacturerFilter ? (
            <label
              htmlFor="hardware-manufacturer"
              className="flex items-center gap-2 text-sm"
            >
              <span className="shrink-0 text-muted-foreground">
                {t("manufacturerLabel")}
              </span>
              <Select
                id="hardware-manufacturer"
                value={manufacturer}
                onChange={(e) => void setManufacturer(e.target.value)}
                className="w-auto min-w-36 bg-card"
              >
                <option value="all">{t("allManufacturers")}</option>
                {manufacturers.map((mfr) => (
                  <option key={mfr} value={mfr}>
                    {mfr}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
        </div>
      ) : null}

      <CatalogTable
        rows={rows}
        columns={columns}
        sorting={sorting}
        onSortingChange={onSortingChange}
        noMatchLabel={t("noMatch")}
        stickyColumn="name"
        descendingFirst
      />
    </section>
  );
}
