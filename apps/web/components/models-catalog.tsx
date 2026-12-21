"use client";

import type { CatalogModelItem } from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { Card } from "@matrixbase/ui/components/card";
import { Input } from "@matrixbase/ui/components/input";
import { Select } from "@matrixbase/ui/components/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@matrixbase/ui/components/table";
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
import { formatContextTokens, formatParameters } from "../lib/api";

interface ModelVariantRow {
  modelSlug: string;
  modelName: string;
  developer: string;
  variantName: string;
  parameters: number | undefined;
  precision: string | undefined;
  contextTokens: number | undefined;
}

const features = tableFeatures({
  rowSortingFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<typeof features, ModelVariantRow>();

function parseSortParam(param: string): SortingState {
  const [id, dir] = param.split(":");
  if (!id) return [{ id: "modelName", desc: false }];
  return [{ id, desc: dir === "desc" }];
}

function serializeSortState(state: SortingState): string {
  const first = state[0];
  if (!first) return "modelName:asc";
  return `${first.id}:${first.desc ? "desc" : "asc"}`;
}

export function ModelsCatalog({ items }: { items: CatalogModelItem[] }) {
  const t = useTranslations("Models");
  const tCommon = useTranslations("Common");
  const notPublished = tCommon("notPublished");
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [developer, setDeveloper] = useQueryState(
    "developer",
    parseAsString.withDefault("all"),
  );
  const [sortParam, setSortParam] = useQueryState(
    "sort",
    parseAsString.withDefault("modelName:asc"),
  );

  const developers = useMemo(() => {
    const unique = new Set(items.map((item) => item.model.developer));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const rows = useMemo<ModelVariantRow[]>(() => {
    const flat: ModelVariantRow[] = [];
    for (const item of items) {
      if (item.variants.length === 0) {
        flat.push({
          modelSlug: item.model.slug,
          modelName: item.model.name,
          developer: item.model.developer,
          variantName: "—",
          parameters: undefined,
          precision: undefined,
          contextTokens: undefined,
        });
      } else {
        for (const { variant } of item.variants) {
          flat.push({
            modelSlug: item.model.slug,
            modelName: item.model.name,
            developer: item.model.developer,
            variantName: variant.name,
            parameters: variant.parameters,
            precision: variant.precision,
            contextTokens: variant.contextTokens,
          });
        }
      }
    }

    const q = query.trim().toLowerCase();
    return flat.filter((row) => {
      if (developer !== "all" && row.developer !== developer) {
        return false;
      }
      if (!q) return true;
      return (
        row.modelName.toLowerCase().includes(q) ||
        row.developer.toLowerCase().includes(q) ||
        row.variantName.toLowerCase().includes(q) ||
        (row.precision?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, query, developer]);

  const sorting = useMemo(() => parseSortParam(sortParam), [sortParam]);

  const columns = useMemo(
    () =>
      [
        columnHelper.accessor("modelName", {
          header: t("colModel"),
          cell: (info) => (
            <Link
              href={`/models/${info.row.original.modelSlug}`}
              className="font-semibold text-primary hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor("developer", {
          header: t("colDeveloper"),
          cell: (info) => info.getValue(),
        }),
        columnHelper.accessor("variantName", {
          header: t("colVariant"),
          cell: (info) => (
            <span className="font-medium">{info.getValue()}</span>
          ),
        }),
        columnHelper.accessor("parameters", {
          header: t("colParameters"),
          sortUndefined: "last",
          cell: (info) => formatParameters(info.getValue(), notPublished),
        }),
        columnHelper.accessor("precision", {
          header: t("colPrecision"),
          sortUndefined: "last",
          cell: (info) =>
            info.getValue() ? (
              <Badge variant="outline">{info.getValue()}</Badge>
            ) : (
              notPublished
            ),
        }),
        columnHelper.accessor("contextTokens", {
          header: t("colContextWindow"),
          sortUndefined: "last",
          cell: (info) => formatContextTokens(info.getValue(), notPublished),
        }),
      ] as ColumnDef<typeof features, ModelVariantRow, unknown>[],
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
    <div className="mt-8 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="models-search" className="relative flex-1 min-w-56">
          <span className="sr-only">{t("searchLabel")}</span>
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="models-search"
            type="search"
            value={query}
            onChange={(e) => void setQuery(e.target.value)}
            placeholder={t("placeholder")}
            className="bg-card pl-9"
          />
        </label>

        <label
          htmlFor="models-developer"
          className="flex items-center gap-2 text-sm"
        >
          <span className="shrink-0 text-muted-foreground">
            {t("developerLabel")}
          </span>
          <Select
            id="models-developer"
            value={developer}
            onChange={(e) => void setDeveloper(e.target.value)}
            className="w-auto min-w-36 bg-card"
          >
            <option value="all">{t("allDevelopers")}</option>
            {developers.map((dev) => (
              <option key={dev} value={dev}>
                {dev}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead key={header.id}>
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex cursor-pointer items-center gap-1.5 hover:text-foreground"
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
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="py-10 text-center text-muted-foreground"
                >
                  {t("noMatch")}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id} className="tabular-nums">
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
