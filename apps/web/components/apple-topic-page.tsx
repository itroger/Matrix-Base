import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { Skeleton } from "@matrix-base/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogGpus } from "../lib/api";
import {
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

  return (
    <div className="apple-theme min-h-screen bg-[#1D1D1F] text-[#F5F5F7]">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-gradient-to-b from-[#2C2C2E] via-[#1D1D1F] to-[#1D1D1F]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06] [background-image:linear-gradient(#F5F5F7_1px,transparent_1px),linear-gradient(90deg,#F5F5F7_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-white/[0.08] blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-48 -z-10 h-[20rem] w-[20rem] rounded-full bg-[#86868B]/[0.12] blur-[120px]"
        />
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware/apple"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-[#A1A1A6] hover:bg-white/10 hover:text-[#F5F5F7]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToAppleTopics")}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex items-center gap-3">
              <span className="h-1 w-10 bg-[#F5F5F7]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#F5F5F7]">
                Apple
              </span>
            </div>
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
              {t(`appleTopic.${topic}.name`)}
            </h1>
            <p className="mt-3 text-[#A1A1A6]">
              {t(`appleTopic.${topic}.description`)}
            </p>
          </header>

          {result.status === "unavailable" ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#2C2C2E] p-8 text-[#F5F5F7]">
              <h2 className="text-lg font-bold">{t("unavailableTitle")}</h2>
              <p className="mt-2 text-sm text-[#A1A1A6]">
                {t("unavailableBody")}
              </p>
            </Card>
          ) : result.status !== "ok" ? null : items.length === 0 ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#2C2C2E] p-8 text-[#F5F5F7]">
              <h2 className="text-lg font-bold">{t("topicEmptyTitle")}</h2>
              <p className="mt-2 text-sm text-[#A1A1A6]">
                {t("appleTopicEmptyBody", {
                  topic: t(`appleTopic.${topic}.name`),
                })}
              </p>
            </Card>
          ) : (
            <Suspense
              fallback={
                <Card className="mt-8 space-y-3 rounded-sm border-white/10 bg-[#2C2C2E] p-6">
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
