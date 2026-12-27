"use client";

import type { CatalogCpuItem } from "@matrix-base/schemas";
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
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

type SortKey =
  | "model"
  | "totalCores"
  | "maxTurboGhz"
  | "l3CacheMb"
  | "basePowerW"
  | "launchPriceUsd";

export function AmdCpuCatalog({ cpus }: { cpus: readonly CatalogCpuItem[] }) {
  const t = useTranslations("Hardware");
  const [series, setSeries] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDesc, setSortDesc] = useState(true);

  const seriesFilters = useMemo(() => {
    const unique: string[] = [];
    for (const cpu of cpus) {
      if (!unique.includes(cpu.specs.series)) {
        unique.push(cpu.specs.series);
      }
    }
    return ["all", ...unique];
  }, [cpus]);

  const filtered = useMemo(() => {
    const base =
      series === "all"
        ? [...cpus]
        : cpus.filter((cpu) => cpu.specs.series === series);

    if (!sortKey) return base;

    return base.sort((a, b) => {
      const av = sortKey === "model" ? a.hardware.name : a.specs[sortKey];
      const bv = sortKey === "model" ? b.hardware.name : b.specs[sortKey];
      const cmp =
        typeof av === "string" && typeof bv === "string"
          ? av.localeCompare(bv, undefined, { numeric: true })
          : Number(av ?? -1) - Number(bv ?? -1);
      return sortDesc ? -cmp : cmp;
    });
  }, [cpus, series, sortKey, sortDesc]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  }

  function renderSortIcon(key: SortKey) {
    if (sortKey !== key) {
      return (
        <ArrowUpDown
          size={13}
          className="text-neutral-500"
          aria-hidden="true"
        />
      );
    }
    return sortDesc ? (
      <ArrowDown size={13} className="text-[#ED1C24]" aria-hidden="true" />
    ) : (
      <ArrowUp size={13} className="text-[#ED1C24]" aria-hidden="true" />
    );
  }

  return (
    <div className="mt-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label={t("amdSeriesFilter")}
        >
          {seriesFilters.map((item) => {
            const active = series === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSeries(item)}
                className={cn(
                  "rounded-sm border px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-colors",
                  active
                    ? "border-[#ED1C24] bg-[#ED1C24] text-white shadow-[0_0_20px_-6px_rgba(237,28,36,0.75)]"
                    : "border-white/10 bg-[#161616] text-neutral-300 hover:border-[#ED1C24]/70 hover:text-white",
                )}
              >
                {item === "all" ? t("amdAllSeries") : item}
              </button>
            );
          })}
        </div>
        <Badge
          variant="secondary"
          className="rounded-sm border border-[#ED1C24]/40 bg-[#161616] px-3 py-1 text-xs font-semibold tabular-nums text-[#ED1C24]"
        >
          {t("amdCpuCount", { count: filtered.length })}
        </Badge>
      </div>

      <Card className="overflow-hidden rounded-sm border-white/10 bg-[#161616] shadow-[0_16px_40px_-24px_rgba(237,28,36,0.45)]">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-white/10 bg-[#0d0d0d] hover:bg-[#0d0d0d]">
                <TableHead className="sticky left-0 z-20 whitespace-nowrap bg-[#0d0d0d] text-xs font-bold uppercase tracking-wider text-neutral-300 shadow-[1px_0_0_0_rgba(255,255,255,0.1)]">
                  <button
                    type="button"
                    onClick={() => toggleSort("model")}
                    className="inline-flex items-center gap-1.5 hover:text-[#ED1C24]"
                  >
                    {t("colHardware")}
                    {renderSortIcon("model")}
                  </button>
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  <button
                    type="button"
                    onClick={() => toggleSort("totalCores")}
                    className="inline-flex items-center gap-1.5 hover:text-[#ED1C24]"
                  >
                    {t("amdCols.coresThreads")}
                    {renderSortIcon("totalCores")}
                  </button>
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  <button
                    type="button"
                    onClick={() => toggleSort("maxTurboGhz")}
                    className="inline-flex items-center gap-1.5 hover:text-[#ED1C24]"
                  >
                    {t("amdCols.clocks")}
                    {renderSortIcon("maxTurboGhz")}
                  </button>
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  <button
                    type="button"
                    onClick={() => toggleSort("l3CacheMb")}
                    className="inline-flex items-center gap-1.5 hover:text-[#ED1C24]"
                  >
                    {t("amdCols.l3Cache")}
                    {renderSortIcon("l3CacheMb")}
                  </button>
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("amdCols.igpu")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  <button
                    type="button"
                    onClick={() => toggleSort("basePowerW")}
                    className="inline-flex items-center gap-1.5 hover:text-[#ED1C24]"
                  >
                    {t("amdCols.power")}
                    {renderSortIcon("basePowerW")}
                  </button>
                </TableHead>
                <TableHead className="whitespace-nowrap text-right text-xs font-bold uppercase tracking-wider text-neutral-300">
                  <button
                    type="button"
                    onClick={() => toggleSort("launchPriceUsd")}
                    className="inline-flex items-center gap-1.5 hover:text-[#ED1C24]"
                  >
                    {t("launchPriceColumn")}
                    {renderSortIcon("launchPriceUsd")}
                  </button>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((cpu) => {
                const isX3d = cpu.hardware.name.toUpperCase().includes("X3D");
                return (
                  <TableRow
                    key={cpu.hardware.slug}
                    className="group border-b border-white/10 transition-colors hover:bg-[#ED1C24]/10"
                  >
                    <TableCell className="sticky left-0 z-10 whitespace-nowrap bg-[#161616] font-semibold text-white shadow-[1px_0_0_0_rgba(255,255,255,0.08)] transition-colors group-hover:bg-[#231314]">
                      {cpu.hardware.name}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-neutral-200">
                      <span className="font-semibold text-white">
                        {cpu.specs.totalCores}C / {cpu.specs.threads}T
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-neutral-200">
                      <span className="font-semibold text-[#ff5a60]">
                        {cpu.specs.maxTurboGhz.toFixed(1)} GHz
                      </span>
                      <span className="mx-1 text-neutral-500">/</span>
                      <span className="text-neutral-400">
                        {cpu.specs.baseClockGhz.toFixed(1)} GHz
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-neutral-200">
                      <span className={cn(isX3d && "font-semibold text-white")}>
                        {cpu.specs.l3CacheMb} MB
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-neutral-300">
                      {cpu.specs.integratedGpu ?? (
                        <span className="text-neutral-500">—</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-neutral-200">
                      <span>{cpu.specs.basePowerW} W</span>
                      <span className="mx-1 text-neutral-500">/</span>
                      <span className="text-neutral-400">
                        {cpu.specs.maxTurboPowerW} W
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-white">
                      {cpu.specs.launchPriceUsd !== null &&
                      cpu.specs.launchPriceUsd !== undefined ? (
                        `$${cpu.specs.launchPriceUsd}`
                      ) : (
                        <span className="text-neutral-500">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
