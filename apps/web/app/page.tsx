import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../components/hardware-topic-logo";
import { ModelTopicLogo } from "../components/model-topic-logo";
import type { HardwareTopic } from "../lib/hardware-topics";
import { MODEL_TOPIC_META, MODEL_TOPICS } from "../lib/model-topics";

const BRAND_HUBS: ReadonlyArray<{
  topic: HardwareTopic;
  name: string;
  href: string;
  accentClass: string;
}> = [
  {
    topic: "nvidia",
    name: "NVIDIA",
    href: "/hardware/nvidia",
    accentClass: "hover:border-[#76b900]/60",
  },
  {
    topic: "amd",
    name: "AMD",
    href: "/hardware/amd",
    accentClass: "hover:border-[#ed1c24]/60",
  },
  {
    topic: "intel",
    name: "Intel",
    href: "/hardware/intel",
    accentClass: "hover:border-[#0071c5]/60",
  },
  {
    topic: "apple",
    name: "Apple",
    href: "/hardware/apple",
    accentClass: "hover:border-foreground/40",
  },
  {
    topic: "asus",
    name: "ASUS",
    href: "/hardware/asus",
    accentClass: "hover:border-[#006ce1]/60",
  },
];

export default async function Home() {
  const t = await getTranslations("Home");
  const tModels = await getTranslations("Models");

  return (
    <main
      id="main-content"
      className="mx-auto max-w-6xl space-y-12 px-6 py-12 sm:py-16"
    >
      <section aria-label={t("brandsAria")}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t("brandsHeading")}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {t("brandsSubheading")}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {BRAND_HUBS.map((brand) => (
            <Link
              key={brand.topic}
              href={brand.href}
              className={`group flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm ${brand.accentClass}`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary/70 p-1.5">
                  <HardwareTopicLogo topic={brand.topic} className="h-6 w-6" />
                </div>
                <span className="text-sm font-semibold tracking-tight">
                  {brand.name}
                </span>
              </div>
              <ArrowUpRight
                size={15}
                className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      <section aria-label={t("modelsAria")}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t("modelsHeading")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {t("modelsSubheading")}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {MODEL_TOPICS.map((topic) => {
            const meta = MODEL_TOPIC_META[topic];
            return (
              <Link
                key={topic}
                href={`/models/${topic}`}
                className={`group flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm ${meta.cardClass}`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary/70 p-1.5">
                    <ModelTopicLogo topic={topic} className="h-6 w-6" />
                  </div>
                  <span className="text-sm font-semibold tracking-tight">
                    {tModels(`topic.${topic}.name`)}
                  </span>
                </div>
                <ArrowUpRight
                  size={15}
                  className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
