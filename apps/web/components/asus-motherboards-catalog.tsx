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
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  ASUS_MOTHERBOARD_SERIES,
  type AsusMotherboard,
  type AsusMotherboardPlatform,
  type AsusMotherboardSeries,
} from "../lib/asus-motherboards";

export function AsusMotherboardsCatalog({
  items,
}: {
  items: readonly AsusMotherboard[];
}) {
  const t = useTranslations("Hardware");
  const [selectedSeries, setSelectedSeries] = useState<
    "ALL" | AsusMotherboardSeries
  >("ALL");
  const [selectedPlatform, setSelectedPlatform] = useState<
    "ALL" | AsusMotherboardPlatform
  >("ALL");

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        if (selectedSeries !== "ALL" && item.series !== selectedSeries) {
          return false;
        }
        if (selectedPlatform !== "ALL" && item.platform !== selectedPlatform) {
          return false;
        }
        return true;
      }),
    [items, selectedSeries, selectedPlatform],
  );

  return (
    <section className="mt-8 space-y-5" aria-label={t("asusMotherboardsTitle")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset
          className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0"
          aria-label={t("asusSeriesColumn")}
        >
          {(["ALL", ...ASUS_MOTHERBOARD_SERIES] as const).map((series) => {
            const active = selectedSeries === series;
            return (
              <button
                key={series}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedSeries(series)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-xs font-semibold tracking-wide transition-colors",
                  active
                    ? "border-[#006CE1] bg-[#006CE1] text-white"
                    : "border-white/15 bg-[#12161e] text-neutral-300 hover:border-[#006CE1] hover:text-white",
                )}
              >
                {series === "ALL" ? t("asusAllSeries") : series}
              </button>
            );
          })}
        </fieldset>

        <fieldset
          className="m-0 flex min-w-0 items-center gap-2 border-0 p-0"
          aria-label={t("asusPlatformColumn")}
        >
          {(["ALL", "Intel", "AMD"] as const).map((platform) => {
            const active = selectedPlatform === platform;
            const label =
              platform === "ALL"
                ? t("asusAllPlatforms")
                : platform === "Intel"
                  ? "Intel 15代 (LGA 1851)"
                  : "AMD Ryzen 9000 (AM5)";
            return (
              <button
                key={platform}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedPlatform(platform)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-[#006CE1] bg-[#006CE1]/20 text-[#60a5fa]"
                    : "border-white/15 bg-[#12161e] text-neutral-300 hover:border-[#006CE1] hover:text-white",
                )}
              >
                {label}
              </button>
            );
          })}
        </fieldset>
      </div>

      <Card className="overflow-hidden rounded-sm border-white/10 bg-[#12161e] text-white">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-white/10 bg-[#0d1017] hover:bg-[#0d1017]">
                <TableHead className="sticky left-0 z-20 whitespace-nowrap bg-[#0d1017] text-xs font-bold uppercase tracking-wider text-neutral-300 shadow-[1px_0_0_0_rgba(255,255,255,0.1)]">
                  {t("asusModelColumn")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("asusSeriesColumn")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("asusChipsetColumn")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("asusSocketColumn")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("asusFormFactorColumn")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("asusMemoryColumn")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("asusM2Column")}
                </TableHead>
                <TableHead className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {t("asusNetworkingColumn")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((board) => (
                <TableRow
                  key={board.slug}
                  className="group border-white/10 transition-colors hover:bg-[#006CE1]/10"
                >
                  <TableCell className="sticky left-0 z-10 whitespace-nowrap bg-[#12161e] font-semibold text-white shadow-[1px_0_0_0_rgba(255,255,255,0.1)] transition-colors group-hover:bg-[#132036]">
                    <Link
                      href={`/hardware/asus/${board.slug}`}
                      className="inline-flex items-center gap-1 hover:text-[#60a5fa]"
                    >
                      <span>{board.model}</span>
                      <ArrowUpRight
                        size={13}
                        aria-hidden="true"
                        className="text-[#3b9aff]"
                      />
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="inline-flex rounded bg-[#006CE1]/20 px-2 py-0.5 text-xs font-semibold text-[#60a5fa]">
                      {board.series}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs text-neutral-200">
                    {board.chipset}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                    {board.socket}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                    {board.formFactor}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                    {board.memory}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs text-neutral-300">
                    {board.m2Slots}× M.2
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                    {board.networking}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </section>
  );
}
