import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { Skeleton } from "@matrixbase/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogModels } from "../lib/api";
import { mergeTopicCatalogItems } from "../lib/model-topic-catalog";
import { filterModelsByTopic, type ModelTopic } from "../lib/model-topics";
import { ModelTopicLogo } from "./model-topic-logo";
import { ModelsCatalog } from "./models-catalog";

export async function ModelTopicPage({ topic }: { topic: ModelTopic }) {
  const t = await getTranslations("Models");
  const result = await fetchCatalogModels();

  const liveTopicItems =
    result.status === "ok" ? filterModelsByTopic(result.data, topic) : [];
  const topicItems = mergeTopicCatalogItems(topic, liveTopicItems);
  const totalVariants = topicItems.reduce(
    (sum, item) => sum + item.variants.length,
    0,
  );

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-10">
      <Link
        href="/models"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToModels")}
      </Link>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-4">
          <ModelTopicLogo topic={topic} className="h-12 w-12" />
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {t(`topic.${topic}.name`)}
            </h1>
            {topicItems.length > 0 && (
              <Badge variant="secondary" className="tabular-nums">
                {t("count", {
                  models: topicItems.length,
                  variants: totalVariants,
                })}
              </Badge>
            )}
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {t(`topic.${topic}.description`)}
        </p>
      </header>

      <Suspense
        fallback={
          <Card className="mt-8 space-y-3 p-6">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-48 w-full" />
          </Card>
        }
      >
        <ModelsCatalog items={topicItems} />
      </Suspense>
    </main>
  );
}
