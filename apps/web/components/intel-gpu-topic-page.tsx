import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { Skeleton } from "@matrix-base/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogGpus } from "../lib/api";
import {
  filterGpusByIntelTopic,
  type IntelGpuTopic,
} from "../lib/hardware-topics";
import { HardwareCatalog } from "./hardware-catalog";

export async function IntelGpuTopicPage({ topic }: { topic: IntelGpuTopic }) {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogGpus();
  const items =
    result.status === "ok" ? filterGpusByIntelTopic(result.data, topic) : [];

  return (
    <div className="intel-theme min-h-screen bg-[#040C18] text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-[#040C18]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.09] [background-image:linear-gradient(#0071C5_1px,transparent_1px),linear-gradient(90deg,#0071C5_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#0071C5]/25 blur-[130px]"
        />
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware/intel"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-slate-400 hover:bg-white/5 hover:text-[#00C7FD]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToIntelTopics")}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex items-center gap-3">
              <span
                className="h-1 w-10 bg-gradient-to-r from-[#0071C5] to-[#00C7FD]"
                aria-hidden="true"
              />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#00C7FD]">
                Intel
              </span>
            </div>
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
              {t(`intelTopic.${topic}.name`)}
            </h1>
            <p className="mt-3 max-w-2xl text-slate-300">
              {t(`intelTopic.${topic}.description`)}
            </p>
          </header>

          {result.status === "unavailable" ? (
            <Card className="mt-8 rounded-sm border-[#1D3557] bg-[#0A192F]/90 p-8 text-white">
              <h2 className="text-lg font-bold">{t("unavailableTitle")}</h2>
              <p className="mt-2 text-sm text-slate-400">
                {t("unavailableBody")}
              </p>
            </Card>
          ) : result.status !== "ok" ? null : items.length === 0 ? (
            <Card className="mt-8 rounded-sm border-[#1D3557] bg-[#0A192F]/90 p-8 text-white">
              <h2 className="text-lg font-bold">{t("topicEmptyTitle")}</h2>
              <p className="mt-2 text-sm text-slate-400">
                {t("intelTopicEmptyBody", {
                  topic: t(`intelTopic.${topic}.name`),
                })}
              </p>
            </Card>
          ) : (
            <Suspense
              fallback={
                <Card className="mt-8 space-y-3 rounded-sm border-[#1D3557] bg-[#0A192F]/90 p-6">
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
                showBusWidthColumn
                showBandwidthColumn
                showShaderCoresColumn
                showRayTracingColumn
                showBoardPowerColumn
                showLaunchPriceColumn
                stripNamePrefix="Intel"
                useSortOrder
              />
            </Suspense>
          )}
        </div>
      </main>
    </div>
  );
}
