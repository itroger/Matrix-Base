import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { Skeleton } from "@matrixbase/ui/components/skeleton";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogModels } from "../lib/api";
import { mergeTopicCatalogItems } from "../lib/model-topic-catalog";
import { filterModelsByTopic, type ModelTopic } from "../lib/model-topics";
import { ModelTopicLogo } from "./model-topic-logo";
import { ModelsCatalog } from "./models-catalog";

const TOPIC_MODEL_LOGOS: Partial<
  Record<
    ModelTopic,
    ReadonlyArray<{ name: string; src: string; darkInvert?: boolean }>
  >
> = {
  google: [
    { name: "Gemini", src: "/logos/gemini.svg" },
    { name: "Gemma", src: "/logos/gemma.svg" },
  ],
  anthropic: [{ name: "Claude", src: "/logos/claude.svg" }],
  meta: [{ name: "Muse", src: "/logos/muse.svg" }],
  moonshot: [{ name: "Kimi", src: "/logos/kimi.svg" }],
  xai: [{ name: "Grok", src: "/logos/grok.svg", darkInvert: true }],
};

export async function ModelTopicPage({ topic }: { topic: ModelTopic }) {
  const t = await getTranslations("Models");
  const result = await fetchCatalogModels();
  const modelLogos = TOPIC_MODEL_LOGOS[topic] ?? [];

  const liveTopicItems =
    result.status === "ok" ? filterModelsByTopic(result.data, topic) : [];
  const topicItems = mergeTopicCatalogItems(topic, liveTopicItems);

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
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t(`topic.${topic}.name`)}
          </h1>
        </div>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {t(`topic.${topic}.description`)}
        </p>
        {modelLogos.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {modelLogos.map((item) => (
              <div
                key={item.name}
                className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-sm font-medium"
              >
                <Image
                  src={item.src}
                  alt={`${item.name} logo`}
                  width={20}
                  height={20}
                  unoptimized
                  className={cn(
                    "h-5 w-5 object-contain",
                    item.darkInvert && "dark:invert",
                  )}
                />
                <span>{item.name}</span>
              </div>
            ))}
          </div>
        )}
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
