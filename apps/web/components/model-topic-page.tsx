import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { Skeleton } from "@matrix-base/ui/components/skeleton";
import { cn } from "@matrix-base/ui/lib/utils";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { fetchCatalogModels } from "../lib/api";
import {
  filterModelsByTopic,
  MODEL_TOPIC_META,
  type ModelTopic,
} from "../lib/model-topics";
import { ModelTopicLogo } from "./model-topic-logo";
import { ModelsCatalog } from "./models-catalog";

function KimiLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-5 w-5 shrink-0 text-foreground", className)}
      aria-hidden="true"
    >
      <path
        d="M21.846 0a1.923 1.923 0 110 3.846H20.15a.226.226 0 01-.227-.226V1.923C19.923.861 20.784 0 21.846 0z"
        className="fill-[#1783FF] dark:fill-[#3B9EFF]"
      />
      <path
        d="M11.065 11.199l7.257-7.2c.137-.136.06-.41-.116-.41H14.3a.164.164 0 00-.117.051l-7.82 7.756c-.122.12-.302.013-.302-.179V3.82c0-.127-.083-.23-.185-.23H3.186c-.103 0-.186.103-.186.23V19.77c0 .128.083.23.186.23h2.69c.103 0 .186-.102.186-.23v-3.25c0-.069.025-.135.069-.178l2.424-2.406a.158.158 0 01.205-.023l6.484 4.772a7.677 7.677 0 003.453 1.283c.108.012.2-.095.2-.23v-3.06c0-.117-.07-.212-.164-.227a5.028 5.028 0 01-2.027-.807l-5.613-4.064c-.117-.078-.132-.279-.028-.381z"
        fill="currentColor"
      />
    </svg>
  );
}

const TOPIC_MODEL_LOGOS: Partial<
  Record<
    ModelTopic,
    ReadonlyArray<{
      name: string;
      src?: string;
      inline?: "kimi";
      darkInvert?: boolean;
    }>
  >
> = {
  google: [
    { name: "Gemini", src: "/logos/gemini.svg" },
    { name: "Gemma", src: "/logos/gemma.svg" },
  ],
  anthropic: [{ name: "Claude", src: "/logos/claude.svg" }],
  meta: [{ name: "Muse", src: "/logos/muse.svg" }],
  moonshot: [{ name: "Kimi", inline: "kimi" }],
  xai: [{ name: "Grok", src: "/logos/grok.svg", darkInvert: true }],
  alibaba: [{ name: "Qwen", src: "/logos/qwen.svg" }],
  bytedance: [{ name: "Doubao", src: "/logos/doubao.svg" }],
  tencent: [{ name: "Hunyuan", src: "/logos/hunyuan.svg" }],
};

export async function ModelTopicPage({ topic }: { topic: ModelTopic }) {
  const t = await getTranslations("Models");
  const result = await fetchCatalogModels();
  const meta = MODEL_TOPIC_META[topic];
  const modelLogos = TOPIC_MODEL_LOGOS[topic] ?? [];

  const topicItems =
    result.status === "ok" ? filterModelsByTopic(result.data, topic) : [];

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
          <h1 className="text-3xl font-bold leading-none tracking-tight sm:text-4xl">
            {t(`topic.${topic}.name`)}
          </h1>
          <a
            href={meta.chatUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "h-7 self-end px-2.5 text-xs",
            })}
          >
            <span>{t("officialChat")}</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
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
                {item.inline === "kimi" ? (
                  <KimiLogo />
                ) : item.src ? (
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
                ) : null}
                <span>{item.name}</span>
              </div>
            ))}
          </div>
        )}
      </header>

      {result.status === "unavailable" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      ) : result.status !== "ok" || topicItems.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("topicEmptyTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("topicEmptyBody")}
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
          <ModelsCatalog items={topicItems} />
        </Suspense>
      )}
    </main>
  );
}
