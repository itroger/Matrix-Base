"use client";

import type { CatalogGpuItem } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import {
  type ColumnDef,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  type SortingState,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { useMemo } from "react";
import { formatMemoryBytes, formatOptional } from "../lib/api";

interface HardwareRow {
  id: string;
  slug: string;
  name: string;
  manufacturer: string;
  architecture: string;
  memoryBytes: number;
  memoryType: string;
  bandwidthGBps: number | undefined;
  boostClockMHz: number | undefined;
  boardPowerW: number | undefined;
}

const features = tableFeatures({
  rowSortingFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<typeof features, HardwareRow>();

function parseSortParam(param: string): SortingState {
  const [id, dir] = param.split(":");
  if (!id) return [{ id: "name", desc: false }];
  return [{ id, desc: dir === "desc" }];
}

function serializeSortState(state: SortingState): string {
  const first = state[0];
  if (!first) return "name:asc";
  return `${first.id}:${first.desc ? "desc" : "asc"}`;
}

export function HardwareCatalog({ items }: { items: CatalogGpuItem[] }) {
  const t = useTranslations("Hardware");
  const tCommon = useTranslations("Common");
  const notPublished = tCommon("notPublished");
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [manufacturer, setManufacturer] = useQueryState(
    "manufacturer",
    parseAsString.withDefault("all"),
  );
  const [sortParam, setSortParam] = useQueryState(
    "sort",
    parseAsString.withDefault("name:asc"),
  );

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
        manufacturer: mfr.name,
        architecture: architecture.name,
        memoryBytes: specs.memoryBytes,
        memoryType: specs.memoryType,
        bandwidthGBps: specs.bandwidthGBps,
        boostClockMHz: specs.boostClockMHz,
        boardPowerW: specs.boardPowerW,
      }),
    );

    const q = query.trim().toLowerCase();
    return flat.filter((row) => {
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
  }, [items, query, manufacturer]);

  const sorting = useMemo(() => parseSortParam(sortParam), [sortParam]);

  const columns = useMemo(
    () =>
      [
        columnHelper.accessor("name", {
          header: t("colHardware"),
          cell: (info) => (
            <Link
              href={`/hardware/${info.row.original.slug}`}
              className="font-semibold text-primary hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor("manufacturer", {
          header: t("colManufacturer"),
          cell: (info) => info.getValue(),
        }),
        columnHelper.accessor("architecture", {
          header: t("colArchitecture"),
          cell: (info) => info.getValue(),
        }),
        columnHelper.accessor("memoryBytes", {
          header: t("memory"),
          cell: (info) =>
            `${formatMemoryBytes(info.getValue())} ${info.row.original.memoryType}`,
        }),
        columnHelper.accessor("bandwidthGBps", {
          header: t("bandwidth"),
          sortUndefined: "last",
          cell: (info) => formatOptional(info.getValue(), "GB/s", notPublished),
        }),
        columnHelper.accessor("boostClockMHz", {
          header: t("boostClock"),
          sortUndefined: "last",
          cell: (info) => formatOptional(info.getValue(), "MHz", notPublished),
        }),
        columnHelper.accessor("boardPowerW", {
          header: t("boardPower"),
          sortUndefined: "last",
          cell: (info) => formatOptional(info.getValue(), "W", notPublished),
        }),
      ] as ColumnDef<typeof features, HardwareRow, unknown>[],
    [notPublished, t],
  );

  const table = useTable({
    features,
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      void setSortParam(serializeSortState(next));
    },
  });

  return (
    <section aria-label={t("publishedAria")} className="mt-8 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 min-w-56">
          <span className="sr-only">{t("searchLabel")}</span>
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => void setQuery(e.target.value)}
            placeholder={t("placeholder")}
            className="w-full rounded-lg border border-border bg-card py-2 pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">
            {t("manufacturerLabel")}
          </span>
          <select
            value={manufacturer}
            onChange={(e) => void setManufacturer(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm focus:border-primary focus:outline-none"
          >
            <option value="all">{t("allManufacturers")}</option>
            {manufacturers.map((mfr) => (
              <option key={mfr} value={mfr}>
                {mfr}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        className="whitespace-nowrap px-4 py-3 font-medium"
                      >
                        {header.isPlaceholder ? null : (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1.5 hover:text-foreground"
                          >
                            <table.FlexRender header={header} />
                            {sorted === "asc" ? (
                              <ArrowUp size={14} aria-hidden="true" />
                            ) : sorted === "desc" ? (
                              <ArrowDown size={14} aria-hidden="true" />
                            ) : (
                              <ArrowUpDown
                                size={14}
                                aria-hidden="true"
                                className="opacity-40"
                              />
                            )}
                          </button>
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-border">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    {t("noMatch")}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-muted/20"
                  >
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="whitespace-nowrap px-4 py-3.5 align-top"
                      >
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}
