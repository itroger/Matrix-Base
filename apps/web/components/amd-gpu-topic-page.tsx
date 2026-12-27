import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { Skeleton } from "@matrix-base/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogGpus } from "../lib/api";
import { type AmdGpuTopic, filterGpusByAmdTopic } from "../lib/hardware-topics";
import { HardwareCatalog } from "./hardware-catalog";

export async function AmdGpuTopicPage({ topic }: { topic: AmdGpuTopic }) {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogGpus();
  const items =
    result.status === "ok" ? filterGpusByAmdTopic(result.data, topic) : [];

  return (
    <div className="amd-theme min-h-screen bg-black text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-black"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06] [background-image:linear-gradient(#ED1C24_1px,transparent_1px),linear-gradient(90deg,#ED1C24_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"
        />
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware/amd"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#ED1C24]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToAmdTopics")}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex items-center gap-3">
              <span className="h-1 w-10 bg-[#ED1C24]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#ED1C24]">
                AMD
              </span>
            </div>
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
              {t(`amdTopic.${topic}.name`)}
            </h1>
            <p className="mt-3 max-w-2xl text-neutral-300">
              {t(`amdTopic.${topic}.description`)}
            </p>
          </header>

          {result.status === "unavailable" ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#161616] p-8 text-white">
              <h2 className="text-lg font-bold">{t("unavailableTitle")}</h2>
              <p className="mt-2 text-sm text-neutral-400">
                {t("unavailableBody")}
              </p>
            </Card>
          ) : result.status !== "ok" ? null : items.length === 0 ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#161616] p-8 text-white">
              <h2 className="text-lg font-bold">{t("topicEmptyTitle")}</h2>
              <p className="mt-2 text-sm text-neutral-400">
                {t("amdTopicEmptyBody", {
                  topic: t(`amdTopic.${topic}.name`),
                })}
              </p>
            </Card>
          ) : (
            <Suspense
              fallback={
                <Card className="mt-8 space-y-3 rounded-sm border-white/10 bg-[#161616] p-6">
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
                stripNamePrefix="AMD"
                useSortOrder
              />
            </Suspense>
          )}
        </div>
      </main>
    </div>
  );
}
