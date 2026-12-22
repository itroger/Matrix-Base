import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { Skeleton } from "@matrixbase/ui/components/skeleton";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogGpus, formatMemoryBytes } from "../lib/api";
import {
  APPLE_TOPICS,
  type AppleTopic,
  filterGpusByAppleTopic,
} from "../lib/hardware-topics";
import { HardwareCatalog } from "./hardware-catalog";

export const APPLE_CPU_CORE_BREAKDOWN: Record<string, string> = {
  "apple-a19-pro": "2+4",
  "apple-a19": "2+4",
  "apple-a18-pro": "2+4",
  "apple-a18": "2+4",
  "apple-a17-pro": "2+4",
  "apple-a16-bionic": "2+4",
  "apple-a15-bionic": "2+4",
  "apple-a14-bionic": "2+4",
  "apple-a13-bionic": "2+4",
  "apple-a12z-bionic": "4+4",
  "apple-a12x-bionic": "4+4",
  "apple-a12-bionic": "2+4",
  "apple-a11-bionic": "2+4",
  "apple-a10x-fusion": "3+3",
  "apple-a10-fusion": "2+2",
  "apple-m6": "2+4+6",
  "apple-m5-max": "6+12",
  "apple-m5-pro": "6+12",
  "apple-m5": "4+6",
  "apple-m4-max": "12+4",
  "apple-m4-pro": "10+4",
  "apple-m4": "4+6",
  "apple-m3-ultra": "24+8",
  "apple-m3-max": "12+4",
  "apple-m3-pro": "6+6",
  "apple-m3": "4+4",
  "apple-m2-ultra": "16+8",
  "apple-m2-max": "8+4",
  "apple-m2-pro": "8+4",
  "apple-m2": "4+4",
  "apple-m1-ultra": "16+4",
  "apple-m1-max": "8+2",
  "apple-m1-pro": "8+2",
  "apple-m1": "4+4",
};

export async function AppleTopicPage({ topic }: { topic: AppleTopic }) {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogGpus();
  const items =
    result.status === "ok" ? filterGpusByAppleTopic(result.data, topic) : [];

  const isMSeries = topic === "m-series";
  const maxBandwidth = items.reduce(
    (max, item) => Math.max(max, item.specs.bandwidthGBps ?? 0),
    0,
  );
  const maxMemoryBytes = items.reduce(
    (max, item) => Math.max(max, item.specs.memoryBytes),
    0,
  );
  const latestArch = isMSeries ? "2nm N2" : "3nm N3P";

  const kpis = [
    { label: t("appleStats.totalChips"), value: String(items.length) },
    { label: t("appleStats.latestProcess"), value: latestArch },
    {
      label: t("appleStats.peakBandwidth"),
      value: maxBandwidth > 0 ? `${maxBandwidth} GB/s` : "—",
    },
    {
      label: t("appleStats.peakMemory"),
      value: maxMemoryBytes > 0 ? formatMemoryBytes(maxMemoryBytes) : "—",
    },
  ];

  return (
    <div className="apple-theme min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-[#F5F5F7]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-44 -z-10 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(29,29,31,0.06)_0%,rgba(134,134,139,0.04)_45%,transparent_70%)] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-24 -z-10 h-[26rem] w-[26rem] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.95)_0%,rgba(210,210,215,0.22)_55%,transparent_75%)] blur-3xl"
        />

        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link
              href="/hardware/apple"
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className:
                  "-ml-2.5 rounded-full text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F]",
              })}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              {t("backToAppleTopics")}
            </Link>

            {/* Quick Series Switcher */}
            <nav
              aria-label="Apple Silicon Series"
              className="inline-flex items-center rounded-full border border-black/[0.08] bg-white/80 p-1 shadow-[0_1px_4px_rgba(0,0,0,0.04)] backdrop-blur-md"
            >
              {APPLE_TOPICS.map((series) => {
                const active = series === topic;
                return (
                  <Link
                    key={series}
                    href={`/hardware/apple/${series}`}
                    className={cn(
                      "rounded-full px-3.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "bg-[#1D1D1F] text-white shadow-xs"
                        : "text-[#6E6E73] hover:text-[#1D1D1F]",
                    )}
                  >
                    {t(`appleTopic.${series}.name`)}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Hero Banner */}
          <header className="mt-8 rounded-3xl border border-black/[0.07] bg-white/85 p-7 shadow-[0_8px_30px_-16px_rgba(0,0,0,0.08)] backdrop-blur-md sm:p-9">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3 py-1">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#1D1D1F]"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-semibold tracking-[0.14em] text-[#1D1D1F] uppercase">
                    Apple Silicon ·{" "}
                    {isMSeries ? "Mac · iPad Pro" : "iPhone · iPad"}
                  </span>
                </div>
                <h1 className="mt-4 bg-gradient-to-b from-[#1D1D1F] to-[#424245] bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-5xl">
                  {t(`appleTopic.${topic}.name`)}
                </h1>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#6E6E73] sm:text-base">
                  {t(`appleTopic.${topic}.description`)}
                </p>
              </div>

              {/* Stylized Die Badge */}
              <div
                className={cn(
                  "flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-3xl border shadow-inner",
                  isMSeries
                    ? "border-white/15 bg-gradient-to-br from-[#2C2C2E] via-[#1C1C1E] to-[#0A0A0C] text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,0.5)]"
                    : "border-black/[0.08] bg-gradient-to-br from-[#FBFBFD] to-[#E8E8ED] text-[#1D1D1F]",
                )}
              >
                <span className="text-[10px] font-semibold tracking-[0.18em] opacity-60">
                  APPLE
                </span>
                <span className="mt-0.5 text-lg font-bold tracking-tight">
                  {isMSeries ? "M6" : "A19 Pro"}
                </span>
                <span className="mt-0.5 text-[10px] opacity-60">
                  {latestArch}
                </span>
              </div>
            </div>

            {items.length > 0 && (
              <dl className="mt-7 grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-6 sm:grid-cols-4">
                {kpis.map((kpi) => (
                  <div key={kpi.label}>
                    <dt className="text-xs font-medium text-[#6E6E73]">
                      {kpi.label}
                    </dt>
                    <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-[#1D1D1F]">
                      {kpi.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </header>

          {result.status === "unavailable" ? (
            <Card className="mt-8 rounded-3xl border-black/[0.08] bg-white p-8 text-[#1D1D1F] shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
              <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
              <p className="mt-2 text-sm text-[#6E6E73]">
                {t("unavailableBody")}
              </p>
            </Card>
          ) : result.status !== "ok" ? null : items.length === 0 ? (
            <Card className="mt-8 rounded-3xl border-black/[0.08] bg-white p-8 text-[#1D1D1F] shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
              <h2 className="text-lg font-semibold">{t("topicEmptyTitle")}</h2>
              <p className="mt-2 text-sm text-[#6E6E73]">
                {t("appleTopicEmptyBody", {
                  topic: t(`appleTopic.${topic}.name`),
                })}
              </p>
            </Card>
          ) : (
            <Suspense
              fallback={
                <Card className="mt-8 space-y-3 rounded-3xl border-black/[0.08] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-48 w-full" />
                </Card>
              }
            >
              <HardwareCatalog
                items={items}
                showSearch={false}
                showManufacturerFilter={false}
                showManufacturerColumn={false}
                showArchitectureColumn
                showBandwidthColumn
                showCpuCoresColumn
                cpuCoresLabel="CPU"
                cpuCoresDisplayMap={APPLE_CPU_CORE_BREAKDOWN}
                shaderCoresLabel="GPU"
                showAiTopsColumn={false}
                showRayTracingColumn={false}
                showLaunchPriceColumn={false}
                showReleasedOnColumn
                stripNamePrefix="Apple"
                useSortOrder
              />
            </Suspense>
          )}
        </div>
      </main>
    </div>
  );
}
