"use client";

import type {
  CatalogBenchmarkItem,
  CatalogBenchmarkResultEntry,
} from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { Card } from "@matrixbase/ui/components/card";
import { Input } from "@matrixbase/ui/components/input";
import { Select } from "@matrixbase/ui/components/select";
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
import { BenchmarkChart } from "./benchmark-chart";

interface BenchmarkResultRow {
  id: string;
  hardwareName: string;
  hardwareSlug: string;
  manufacturerName: string;
  modelName: string | undefined;
  modelSlug: string | undefined;
  variantName: string | undefined;
  value: number;
  scope: string;
  os: string;
  driver: string;
  runtime: string;
  configuration: string;
  observedAt: string;
}

const features = tableFeatures({
  rowSortingFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<typeof features, BenchmarkResultRow>();

function parseSortParam(param: string, higherIsBetter: boolean): SortingState {
  if (!param) return [{ id: "value", desc: higherIsBetter }];
  const [id, dir] = param.split(":");
  if (!id) return [{ id: "value", desc: higherIsBetter }];
  return [{ id, desc: dir === "desc" }];
}

function serializeSortState(state: SortingState): string {
  const first = state[0];
  if (!first) return "value:desc";
  return `${first.id}:${first.desc ? "desc" : "asc"}`;
}

function toRow(entry: CatalogBenchmarkResultEntry): BenchmarkResultRow {
  return {
    id: entry.result.id,
    hardwareName: entry.hardware.name,
    hardwareSlug: entry.hardware.slug,
    manufacturerName: entry.manufacturer.name,
    modelName: entry.model?.name,
    modelSlug: entry.model?.slug,
    variantName: entry.variant?.name,
    value: entry.result.value,
    scope: entry.result.scope,
    os: entry.result.environment.os,
    driver: entry.result.environment.driver,
    runtime: entry.result.environment.runtime,
    configuration: entry.result.environment.configuration,
    observedAt: entry.result.observedAt,
  };
}

export function BenchmarkDetailCatalog({
  item,
}: {
  item: CatalogBenchmarkItem;
}) {
  const t = useTranslations("Benchmarks");
  const { benchmark, results } = item;

  const scopes = useMemo(() => {
    const unique = new Set(results.map((r) => r.result.scope));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [results]);

  const defaultScope = scopes[0] ?? "all";
  const [scope, setScope] = useQueryState(
    "scope",
    parseAsString.withDefault(defaultScope),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [sortParam, setSortParam] = useQueryState(
    "sort",
    parseAsString.withDefault(
      benchmark.higherIsBetter ? "value:desc" : "value:asc",
    ),
  );

  const activeScope =
    scope === "all" || scopes.includes(scope) ? scope : defaultScope;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return results.map(toRow).filter((row) => {
      if (activeScope !== "all" && row.scope !== activeScope) {
        return false;
      }
      if (!q) return true;
      return (
        row.hardwareName.toLowerCase().includes(q) ||
        row.manufacturerName.toLowerCase().includes(q) ||
        (row.modelName?.toLowerCase().includes(q) ?? false) ||
        (row.variantName?.toLowerCase().includes(q) ?? false) ||
        row.runtime.toLowerCase().includes(q) ||
        row.configuration.toLowerCase().includes(q)
      );
    });
  }, [results, activeScope, query]);

  const sorting = useMemo(
    () => parseSortParam(sortParam, benchmark.higherIsBetter),
    [sortParam, benchmark.higherIsBetter],
  );

  const columns = useMemo(
    () =>
      [
        columnHelper.accessor("hardwareName", {
          header: t("colHardware"),
          cell: (info) => (
            <div>
              <Link
                href={`/hardware/${info.row.original.hardwareSlug}`}
                className="font-semibold text-primary hover:underline"
              >
                {info.getValue()}
              </Link>
              <div className="text-xs text-muted-foreground">
                {info.row.original.manufacturerName}
              </div>
            </div>
          ),
        }),
        columnHelper.accessor("variantName", {
          header: t("colModelVariant"),
          sortUndefined: "last",
          cell: (info) => {
            const { modelName, modelSlug } = info.row.original;
            const variantName = info.getValue();
            if (!modelName || !modelSlug) {
              return (
                <span className="text-muted-foreground">
                  {t("hardwareOnly")}
                </span>
              );
            }
            return (
              <div>
                <Link
                  href={`/models/${modelSlug}`}
                  className="font-medium text-primary hover:underline"
                >
                  {modelName}
                </Link>
                {variantName && (
                  <div className="text-xs text-muted-foreground">
                    {variantName}
                  </div>
                )}
              </div>
            );
          },
        }),
        columnHelper.accessor("value", {
          header: `${benchmark.metric} (${benchmark.unit})`,
          cell: (info) => (
            <span className="font-semibold tabular-nums">
              {info.getValue().toLocaleString("en-US")} {benchmark.unit}
            </span>
          ),
        }),
        columnHelper.accessor("scope", {
          header: t("colScope"),
          cell: (info) => <Badge variant="secondary">{info.getValue()}</Badge>,
        }),
        columnHelper.accessor("runtime", {
          header: t("colEnvironment"),
          cell: (info) => (
            <div className="space-y-0.5 text-xs text-muted-foreground">
              <div>
                <span className="font-medium text-foreground">
                  {t("runtimeLabel")}
                </span>{" "}
                {info.row.original.runtime}
              </div>
              <div>
                <span className="font-medium text-foreground">
                  {t("driverLabel")}
                </span>{" "}
                {info.row.original.driver}
              </div>
              <div>
                <span className="font-medium text-foreground">
                  {t("osLabel")}
                </span>{" "}
                {info.row.original.os}
              </div>
              <div>
                <span className="font-medium text-foreground">
                  {t("configLabel")}
                </span>{" "}
                {info.row.original.configuration}
              </div>
            </div>
          ),
        }),
        columnHelper.accessor("observedAt", {
          header: t("colObserved"),
          cell: (info) => (
            <span className="text-xs tabular-nums text-muted-foreground">
              {info.getValue().slice(0, 10)}
            </span>
          ),
        }),
      ] as ColumnDef<typeof features, BenchmarkResultRow, unknown>[],
    [benchmark.metric, benchmark.unit, t],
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

  const chartScope =
    activeScope !== "all"
      ? activeScope
      : scopes.length === 1
        ? scopes[0]
        : null;

  const chartPoints = useMemo(() => {
    if (!chartScope) return [];
    return rows.map((row) => ({
      label: row.variantName
        ? `${row.hardwareName} (${row.variantName})`
        : row.hardwareName,
      value: row.value,
      detail: `${row.runtime} · ${row.driver} · ${row.configuration}`,
    }));
  }, [rows, chartScope]);

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="benchmark-filter" className="relative flex-1 min-w-56">
          <span className="sr-only">{t("filterAria")}</span>
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="benchmark-filter"
            type="search"
            value={query}
            onChange={(e) => void setQuery(e.target.value)}
            placeholder={t("filterPlaceholder")}
            className="bg-card pl-9"
          />
        </label>

        {scopes.length > 0 && (
          <label
            htmlFor="benchmark-scope"
            className="flex items-center gap-2 text-sm"
          >
            <span className="shrink-0 text-muted-foreground">
              {t("scopeLabel")}
            </span>
            <Select
              id="benchmark-scope"
              value={activeScope}
              onChange={(e) => void setScope(e.target.value)}
              className="w-auto min-w-36 bg-card"
            >
              {scopes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              {scopes.length > 1 && (
                <option value="all">{t("allScopes")}</option>
              )}
            </Select>
          </label>
        )}
      </div>

      {chartScope && chartPoints.length > 0 ? (
        <Card className="p-4">
          <BenchmarkChart
            metric={benchmark.metric}
            unit={benchmark.unit}
            higherIsBetter={benchmark.higherIsBetter}
            scope={chartScope}
            points={chartPoints}
          />
        </Card>
      ) : activeScope === "all" && scopes.length > 1 ? (
        <Card className="p-4 text-sm text-muted-foreground">
          {t("singleScopeNotice")}
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <th key={header.id} className="px-4 py-3 font-medium">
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
                      <td key={cell.id} className="px-4 py-3.5 align-top">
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
    </div>
  );
}
