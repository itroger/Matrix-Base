import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { Skeleton } from "@matrix-base/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogGpus } from "../lib/api";
import {
  filterGpusByNvidiaTopic,
  type NvidiaTopic,
} from "../lib/hardware-topics";
import { HardwareCatalog } from "./hardware-catalog";

export async function NvidiaTopicPage({ topic }: { topic: NvidiaTopic }) {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogGpus();
  const isDataCenterGpu = topic === "data-center-gpu";
  const isPlatform = topic === "platform";
  const isSystemTopic = isDataCenterGpu || isPlatform;
  const items =
    result.status === "ok" ? filterGpusByNvidiaTopic(result.data, topic) : [];

  return (
    <div className="nvidia-theme min-h-screen bg-black text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-black"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06] [background-image:linear-gradient(#76B900_1px,transparent_1px),linear-gradient(90deg,#76B900_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"
        />
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware/nvidia"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#76B900]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToNvidiaTopics")}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex items-center gap-3">
              <span className="h-1 w-10 bg-[#76B900]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#76B900]">
                NVIDIA
              </span>
            </div>
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
              {t(`nvidiaTopic.${topic}.name`)}
            </h1>
            <p className="mt-3 max-w-2xl text-neutral-300">
              {t(`nvidiaTopic.${topic}.description`)}
            </p>
          </header>

          {result.status === "unavailable" ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#1a1a1a] p-8 text-white">
              <h2 className="text-lg font-bold">{t("unavailableTitle")}</h2>
              <p className="mt-2 text-sm text-neutral-400">
                {t("unavailableBody")}
              </p>
            </Card>
          ) : result.status !== "ok" ? null : items.length === 0 ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#1a1a1a] p-8 text-white">
              <h2 className="text-lg font-bold">{t("topicEmptyTitle")}</h2>
              <p className="mt-2 text-sm text-neutral-400">
                {t("nvidiaTopicEmptyBody", {
                  topic: t(`nvidiaTopic.${topic}.name`),
                })}
              </p>
            </Card>
          ) : (
            <Suspense
              fallback={
                <Card className="mt-8 space-y-3 rounded-sm border-white/10 bg-[#1a1a1a] p-6">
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
                showArchitectureColumn={isSystemTopic}
                showBusWidthColumn
                showBandwidthColumn
                showShaderCoresColumn={!isDataCenterGpu}
                showRayTracingColumn={!isSystemTopic}
                showBoardPowerColumn
                showLaunchPriceColumn={topic !== "rtx-pro" && !isSystemTopic}
                aiTopsLabel={isSystemTopic ? t("fp4TensorCores") : undefined}
                formatAiTopsAsFp4={isSystemTopic}
                showCpuCoresColumn={isPlatform}
                stripNamePrefix="NVIDIA"
                useSortOrder={isPlatform}
              />
            </Suspense>
          )}
        </div>
      </main>
    </div>
  );
}
