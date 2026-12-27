"use client";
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
  createSortedRowModel,
  rowSortingFeature,
  type SortingState,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { parseAsString, useQueryState } from "nuqs";
import { useMemo } from "react";

export const features = tableFeatures({
  rowSortingFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
});
type SortChange = (
  updater: SortingState | ((prev: SortingState) => SortingState),
) => void;

function parseSortValue(value: string): SortingState | null {
  if (value === "custom") return [];
  const [id, dir] = value.split(":");
  return id && (dir === "asc" || dir === "desc")
    ? [{ id, desc: dir === "desc" }]
    : null;
}

export function parseCatalogSort(
  param: string | null | undefined,
  defaultSort: string,
): SortingState {
  return (
    (param ? parseSortValue(param) : null) ?? parseSortValue(defaultSort) ?? []
  );
}

export function serializeCatalogSort(
  state: SortingState,
  defaultSort: string,
): string {
  const first = state[0];
  return first ? `${first.id}:${first.desc ? "desc" : "asc"}` : defaultSort;
}

export function useCatalogSorting(defaultSort: string) {
  const [sortParam, setSortParam] = useQueryState(
    "sort",
    parseAsString.withDefault(defaultSort),
  );
  const sorting = useMemo<SortingState>(
    () => parseCatalogSort(sortParam, defaultSort),
    [sortParam, defaultSort],
  );
  const onSortingChange: SortChange = (updater) => {
    const next = typeof updater === "function" ? updater(sorting) : updater;
    void setSortParam(serializeCatalogSort(next, defaultSort));
  };
  return { sortParam, sorting, onSortingChange };
}

export function CatalogTable<T extends object>({
  rows,
  columns,
  sorting,
  onSortingChange,
  noMatchLabel,
  stickyColumn,
  descendingFirst,
  group,
}: {
  rows: T[];
  columns: ColumnDef<typeof features, T, unknown>[];
  sorting: SortingState;
  onSortingChange: SortChange;
  noMatchLabel: string;
  stickyColumn?: string;
  descendingFirst?: boolean;
  group?: { column: string; key: (row: T) => string };
}) {
  const table = useTable({
    features,
    data: rows,
    columns,
    state: { sorting },
    onSortingChange,
    ...(descendingFirst
      ? { sortDescFirst: true, enableSortingRemoval: false }
      : {}),
  });
  const visible = table.getRowModel().rows;
  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headers) => (
            <TableRow key={headers.id} className="hover:bg-transparent">
              {headers.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const Icon =
                  sorted === "asc"
                    ? ArrowUp
                    : sorted === "desc"
                      ? ArrowDown
                      : ArrowUpDown;
                return (
                  <TableHead
                    key={header.id}
                    aria-sort={
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : "none"
                    }
                    className={cn(
                      "whitespace-nowrap",
                      header.column.id === stickyColumn &&
                        "sticky left-0 z-20 bg-muted shadow-[1px_0_0_var(--border)]",
                    )}
                  >
                    {header.isPlaceholder ? null : (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex cursor-pointer items-center gap-1.5 hover:text-foreground"
                      >
                        <table.FlexRender header={header} />
                        <Icon
                          size={14}
                          aria-hidden="true"
                          className={sorted ? undefined : "opacity-40"}
                        />
                      </button>
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {visible.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="py-10 text-center text-muted-foreground"
              >
                {noMatchLabel}
              </TableCell>
            </TableRow>
          ) : (
            visible.map((row, index) => (
              <TableRow key={row.id} className="group">
                {row.getAllCells().map((cell) => {
                  let span = 1;
                  if (group && cell.column.id === group.column) {
                    const key = group.key(row.original);
                    const previous = visible[index - 1];
                    if (previous && group.key(previous.original) === key)
                      return null;
                    for (
                      let offset = index + 1;
                      offset < visible.length;
                      offset++
                    ) {
                      const next = visible[offset];
                      if (!next) break;
                      if (group.key(next.original) !== key) break;
                      span++;
                    }
                  }
                  return (
                    <TableCell
                      key={cell.id}
                      rowSpan={span > 1 ? span : undefined}
                      className={cn(
                        "whitespace-nowrap tabular-nums",
                        span > 1 && "border-r border-border/50 align-middle",
                        cell.column.id === stickyColumn &&
                          "sticky left-0 z-10 bg-card shadow-[1px_0_0_var(--border)] transition-colors group-hover:bg-muted",
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Card>
  );
}
