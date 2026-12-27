"use client";

import type { CatalogModelItem } from "@matrix-base/schemas";
import { Badge } from "@matrix-base/ui/components/badge";
import { Card } from "@matrix-base/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@matrix-base/ui/components/table";
import { cn } from "@matrix-base/ui/lib/utils";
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
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  AudioLines,
  Box,
  Image as ImageIcon,
  Type,
  Video,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { useMemo } from "react";
import { formatContextTokens, formatParameters } from "../lib/api";
import {
  getModelVariantArchitecture,
  getModelVariantModalities,
  getModelVariantReleaseDate,
  isModelVariantOpenSource,
  type ModelArchitecture,
  type ModelModality,
} from "../lib/model-topic-catalog";

interface ModelVariantRow {
  modelSlug: string;
  modelName: string;
  developer: string;
  variantName: string;
  architecture: ModelArchitecture | undefined;
  inputModalities: readonly ModelModality[];
  outputModalities: readonly ModelModality[];
  parameters: number | undefined;
  precision: string | undefined;
  contextTokens: number | undefined;
  releasedAt: string | undefined;
  openSource: boolean;
}

const features = tableFeatures({
  rowSortingFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<typeof features, ModelVariantRow>();

function parseSortParam(param: string): SortingState {
  const [id, dir] = param.split(":");
  if (!id) return [{ id: "releasedAt", desc: true }];
  return [{ id, desc: dir === "desc" }];
}

function serializeSortState(state: SortingState): string {
  const first = state[0];
  if (!first) return "releasedAt:desc";
  return `${first.id}:${first.desc ? "desc" : "asc"}`;
}

const MODALITY_ICONS: Record<ModelModality, typeof Type> = {
  text: Type,
  image: ImageIcon,
  audio: AudioLines,
  video: Video,
  "3d": Box,
};

function ModalityIcons({
  modalities,
  getLabel,
}: {
  modalities: readonly ModelModality[];
  getLabel: (modality: ModelModality) => string;
}) {
  return (
    <div className="inline-flex items-center gap-2 text-muted-foreground">
      {modalities.map((modality) => {
        const Icon = MODALITY_ICONS[modality];
        const label = getLabel(modality);
        return (
          <span
            key={modality}
            title={label}
            className="inline-flex items-center justify-center text-foreground/80"
          >
            <Icon size={15} aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </span>
        );
      })}
    </div>
  );
}

function ModelsCatalogTable({
  title,
  rows,
  columns,
  sorting,
  onSortingChange,
  noMatchLabel,
}: {
  title?: string;
  rows: ModelVariantRow[];
  columns: ColumnDef<typeof features, ModelVariantRow, unknown>[];
  sorting: SortingState;
  onSortingChange: (
    updater: SortingState | ((prev: SortingState) => SortingState),
  ) => void;
  noMatchLabel: string;
}) {
  const table = useTable({
    features,
    data: rows,
    columns,
    state: { sorting },
    onSortingChange,
  });

  const tableRows = table.getRowModel().rows;

  return (
    <section className="space-y-3">
      {title && (
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <Badge variant="secondary" className="tabular-nums">
            {rows.length}
          </Badge>
        </div>
      )}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <TableHead key={header.id} className="whitespace-nowrap">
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
              {tableRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="py-10 text-center text-muted-foreground"
                  >
                    {noMatchLabel}
                  </TableCell>
                </TableRow>
              ) : (
                tableRows.map((row, rowIndex) => {
                  const prevRow = rowIndex > 0 ? tableRows[rowIndex - 1] : null;
                  const isSameAsPrev =
                    prevRow?.original.modelSlug === row.original.modelSlug;

                  let modelRowSpan = 1;
                  if (!isSameAsPrev) {
                    while (
                      rowIndex + modelRowSpan < tableRows.length &&
                      tableRows[rowIndex + modelRowSpan]?.original.modelSlug ===
                        row.original.modelSlug
                    ) {
                      modelRowSpan += 1;
                    }
                  }

                  return (
                    <TableRow key={row.id}>
                      {row.getAllCells().map((cell) => {
                        if (cell.column.id === "modelName") {
                          if (isSameAsPrev) return null;
                          return (
                            <TableCell
                              key={cell.id}
                              rowSpan={
                                modelRowSpan > 1 ? modelRowSpan : undefined
                              }
                              className={cn(
                                "whitespace-nowrap tabular-nums",
                                modelRowSpan > 1 &&
                                  "border-r border-border/50 align-middle",
                              )}
                            >
                              <table.FlexRender cell={cell} />
                            </TableCell>
                          );
                        }

                        return (
                          <TableCell
                            key={cell.id}
                            className="whitespace-nowrap tabular-nums"
                          >
                            <table.FlexRender cell={cell} />
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </section>
  );
}

export function ModelsCatalog({ items }: { items: CatalogModelItem[] }) {
  const t = useTranslations("Models");
  const tCommon = useTranslations("Common");
  const notPublished = tCommon("notPublished");
  const [sortParam, setSortParam] = useQueryState(
    "sort",
    parseAsString.withDefault("releasedAt:desc"),
  );
  const [modelType, setModelType] = useQueryState(
    "type",
    parseAsString.withDefault("closed"),
  );

  const { closedSourceRows, openSourceRows } = useMemo(() => {
    const closed: ModelVariantRow[] = [];
    const open: ModelVariantRow[] = [];

    for (const item of items) {
      if (item.variants.length === 0) {
        closed.push({
          modelSlug: item.model.slug,
          modelName: item.model.name,
          developer: item.model.developer,
          variantName: "—",
          architecture: undefined,
          inputModalities: ["text"],
          outputModalities: ["text"],
          parameters: undefined,
          precision: undefined,
          contextTokens: undefined,
          releasedAt: undefined,
          openSource: false,
        });
      } else {
        for (const { variant } of item.variants) {
          const openSource = isModelVariantOpenSource(variant.slug);
          const modalities = getModelVariantModalities(variant.slug);
          const row: ModelVariantRow = {
            modelSlug: item.model.slug,
            modelName: item.model.name,
            developer: item.model.developer,
            variantName: variant.name,
            architecture: openSource
              ? getModelVariantArchitecture(variant.slug)
              : undefined,
            inputModalities: modalities.input,
            outputModalities: modalities.output,
            parameters: variant.parameters,
            precision: variant.precision,
            contextTokens: variant.contextTokens,
            releasedAt: getModelVariantReleaseDate(variant.slug),
            openSource,
          };
          if (openSource) {
            open.push(row);
          } else {
            closed.push(row);
          }
        }
      }
    }

    return { closedSourceRows: closed, openSourceRows: open };
  }, [items]);

  const sorting = useMemo(() => parseSortParam(sortParam), [sortParam]);

  const openSourceColumns = useMemo(
    () =>
      [
        columnHelper.accessor("modelName", {
          header: t("colModel"),
          cell: (info) => (
            <span className="font-semibold">{info.getValue()}</span>
          ),
        }),
        columnHelper.accessor("variantName", {
          header: t("colVariant"),
          cell: (info) => (
            <span className="font-medium">{info.getValue()}</span>
          ),
        }),
        columnHelper.accessor("architecture", {
          header: t("colArchitecture"),
          sortUndefined: "last",
          cell: (info) => {
            const value = info.getValue();
            if (!value) return notPublished;
            return (
              <Badge variant={value === "MoE" ? "secondary" : "outline"}>
                {value}
              </Badge>
            );
          },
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
        columnHelper.accessor(
          (row) =>
            row.inputModalities.map((m) => t(`modality.${m}`)).join(" / "),
          {
            id: "inputModalities",
            header: t("colInput"),
            cell: (info) => (
              <ModalityIcons
                modalities={info.row.original.inputModalities}
                getLabel={(m) => t(`modality.${m}`)}
              />
            ),
          },
        ),
        columnHelper.accessor(
          (row) =>
            row.outputModalities.map((m) => t(`modality.${m}`)).join(" / "),
          {
            id: "outputModalities",
            header: t("colOutput"),
            cell: (info) => (
              <ModalityIcons
                modalities={info.row.original.outputModalities}
                getLabel={(m) => t(`modality.${m}`)}
              />
            ),
          },
        ),
        columnHelper.accessor("releasedAt", {
          header: t("colReleaseDate"),
          sortUndefined: "last",
          cell: (info) => info.getValue() ?? notPublished,
        }),
      ] as ColumnDef<typeof features, ModelVariantRow, unknown>[],
    [notPublished, t],
  );

  const closedSourceColumns = useMemo(
    () =>
      openSourceColumns.filter(
        (col) =>
          !("accessorKey" in col) ||
          (col.accessorKey !== "architecture" &&
            col.accessorKey !== "parameters" &&
            col.accessorKey !== "precision"),
      ),
    [openSourceColumns],
  );

  const handleSortingChange = (
    updater: SortingState | ((prev: SortingState) => SortingState),
  ) => {
    const next = typeof updater === "function" ? updater(sorting) : updater;
    void setSortParam(serializeSortState(next));
  };

  const hasBoth = closedSourceRows.length > 0 && openSourceRows.length > 0;
  const activeType = modelType === "open" ? "open" : "closed";

  if (hasBoth) {
    return (
      <div className="mt-8 space-y-4">
        <div
          role="tablist"
          className="inline-flex items-center gap-1 rounded-xl border border-border/80 bg-secondary/70 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeType === "closed"}
            onClick={() => void setModelType("closed")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition-all",
              activeType === "closed"
                ? "bg-foreground text-background shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span>{t("closedSourceModels")}</span>
            <Badge
              variant="secondary"
              className={cn(
                "tabular-nums",
                activeType === "closed" &&
                  "border-transparent bg-background/15 text-background",
              )}
            >
              {closedSourceRows.length}
            </Badge>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeType === "open"}
            onClick={() => void setModelType("open")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition-all",
              activeType === "open"
                ? "bg-foreground text-background shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span>{t("openSourceModels")}</span>
            <Badge
              variant="secondary"
              className={cn(
                "tabular-nums",
                activeType === "open" &&
                  "border-transparent bg-background/15 text-background",
              )}
            >
              {openSourceRows.length}
            </Badge>
          </button>
        </div>

        {activeType === "closed" ? (
          <ModelsCatalogTable
            rows={closedSourceRows}
            columns={closedSourceColumns}
            sorting={sorting}
            onSortingChange={handleSortingChange}
            noMatchLabel={t("noMatch")}
          />
        ) : (
          <ModelsCatalogTable
            rows={openSourceRows}
            columns={openSourceColumns}
            sorting={sorting}
            onSortingChange={handleSortingChange}
            noMatchLabel={t("noMatch")}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-8">
      {closedSourceRows.length > 0 && (
        <ModelsCatalogTable
          title={t("closedSourceModels")}
          rows={closedSourceRows}
          columns={closedSourceColumns}
          sorting={sorting}
          onSortingChange={handleSortingChange}
          noMatchLabel={t("noMatch")}
        />
      )}
      {openSourceRows.length > 0 && (
        <ModelsCatalogTable
          title={t("openSourceModels")}
          rows={openSourceRows}
          columns={openSourceColumns}
          sorting={sorting}
          onSortingChange={handleSortingChange}
          noMatchLabel={t("noMatch")}
        />
      )}
    </div>
  );
}
