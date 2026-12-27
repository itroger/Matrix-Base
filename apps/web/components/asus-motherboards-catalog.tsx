"use client";

import type { CatalogMotherboardItem } from "@matrix-base/schemas";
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

const SERIES_ORDER = ["ROG", "ProArt", "TUF GAMING", "PRIME", "AYW"] as const;
type PlatformFilter = "ALL" | "Intel" | "AMD";

export function AsusMotherboardsCatalog({
  items,
}: {
  items: readonly CatalogMotherboardItem[];
}) {
  const t = useTranslations("Hardware");
  const [selectedSeries, setSelectedSeries] = useState<string>("ALL");
  const [selectedPlatform, setSelectedPlatform] =
    useState<PlatformFilter>("ALL");

  const series = useMemo(() => {
    const present = new Set(items.map((item) => item.specs.series));
    const ordered = SERIES_ORDER.filter((value) => present.has(value));
    const remaining = [...present]
      .filter((value) => !SERIES_ORDER.includes(value as never))
      .sort();
    return [...ordered, ...remaining] as string[];
  }, [items]);

  const platformOptions = useMemo(
    () =>
      (["Intel", "AMD"] as const).map((platform) => {
        const sockets = [
          ...new Set(
            items
              .filter((item) => item.specs.platform === platform)
              .map((item) => item.specs.socket),
          ),
        ].sort((left, right) => left.localeCompare(right));
        return {
          platform,
          label:
            sockets.length > 0
              ? `${platform} (${sockets.join(" / ")})`
              : platform,
        };
      }),
    [items],
  );

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        if (selectedSeries !== "ALL" && item.specs.series !== selectedSeries) {
          return false;
        }
        if (
          selectedPlatform !== "ALL" &&
          item.specs.platform !== selectedPlatform
        ) {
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
          {(["ALL", ...series] as const).map((seriesValue) => {
            const active = selectedSeries === seriesValue;
            return (
              <button
                key={seriesValue}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedSeries(seriesValue)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-xs font-semibold tracking-wide transition-colors",
                  active
                    ? "border-[#006CE1] bg-[#006CE1] text-white"
                    : "border-white/15 bg-[#12161e] text-neutral-300 hover:border-[#006CE1] hover:text-white",
                )}
              >
                {seriesValue === "ALL" ? t("asusAllSeries") : seriesValue}
              </button>
            );
          })}
        </fieldset>

        <fieldset
          className="m-0 flex min-w-0 items-center gap-2 border-0 p-0"
          aria-label={t("asusPlatformColumn")}
        >
          {(
            [
              { platform: "ALL" as const, label: t("asusAllPlatforms") },
              ...platformOptions,
            ] as const
          ).map(({ platform, label }) => {
            const active = selectedPlatform === platform;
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
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-neutral-400"
                  >
                    {t("noMatch")}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((board) => (
                  <TableRow
                    key={board.hardware.id}
                    className="group border-white/10 transition-colors hover:bg-[#006CE1]/10"
                  >
                    <TableCell className="sticky left-0 z-10 whitespace-nowrap bg-[#12161e] font-semibold text-white shadow-[1px_0_0_0_rgba(255,255,255,0.1)] transition-colors group-hover:bg-[#132036]">
                      <Link
                        href={`/hardware/asus/${board.hardware.slug}`}
                        className="inline-flex items-center gap-1 hover:text-[#60a5fa]"
                      >
                        <span>
                          {board.hardware.displayName ?? board.hardware.name}
                        </span>
                        <ArrowUpRight
                          size={13}
                          aria-hidden="true"
                          className="text-[#3b9aff]"
                        />
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex rounded bg-[#006CE1]/20 px-2 py-0.5 text-xs font-semibold text-[#60a5fa]">
                        {board.specs.series}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs text-neutral-200">
                      {board.specs.chipset}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                      {board.specs.socket}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                      {board.specs.formFactor}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                      {board.specs.memory}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs text-neutral-300">
                      {board.specs.m2Slots}× M.2
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-neutral-400">
                      {board.specs.networking}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </section>
  );
}
