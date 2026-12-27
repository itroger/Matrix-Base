import { Badge } from "@matrix-base/ui/components/badge";
import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { Skeleton } from "@matrix-base/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogGpus } from "../lib/api";
import { filterGpusByTopic, type HardwareTopic } from "../lib/hardware-topics";
import { HardwareCatalog } from "./hardware-catalog";

export async function HardwareTopicPage({ topic }: { topic: HardwareTopic }) {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogGpus();
  const items =
    result.status === "ok" ? filterGpusByTopic(result.data, topic) : [];

  return (
    <main
      id="main-content"
      className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10"
    >
      <Link
        href="/hardware"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToTopics")}
      </Link>

      <div className="mt-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t(`topic.${topic}.name`)}
          </h1>
          {result.status === "ok" && items.length > 0 && (
            <Badge variant="secondary" className="tabular-nums">
              {t("topicCount", { count: items.length })}
            </Badge>
          )}
        </div>
        <p className="mt-2.5 max-w-2xl text-muted-foreground">
          {t(`topic.${topic}.description`)}
        </p>
      </div>

      {result.status === "unavailable" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      ) : result.status !== "ok" ? null : items.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("topicEmptyTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("topicEmptyBody", {
              topic: t(`topic.${topic}.name`),
            })}
          </p>
        </Card>
      ) : (
        <Suspense
          fallback={
            <Card className="mt-8 space-y-3 p-6">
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
          />
        </Suspense>
      )}
    </main>
  );
}
