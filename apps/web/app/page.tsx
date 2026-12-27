import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../components/hardware-topic-logo";
import { ModelTopicLogo } from "../components/model-topic-logo";
import type { HardwareTopic } from "../lib/hardware-topics";
import { MODEL_TOPICS } from "../lib/model-topics";

const BRAND_HUBS: ReadonlyArray<{
  topic: HardwareTopic;
  name: string;
  href: string;
}> = [
  { topic: "nvidia", name: "NVIDIA", href: "/hardware/nvidia" },
  { topic: "amd", name: "AMD", href: "/hardware/amd" },
  { topic: "intel", name: "Intel", href: "/hardware/intel" },
  { topic: "apple", name: "Apple", href: "/hardware/apple" },
  { topic: "asus", name: "ASUS", href: "/hardware/asus" },
];

function Crosshair({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute z-10 hidden h-3 w-3 select-none items-center justify-center text-[11px] leading-none text-muted-foreground/50 md:flex ${className}`}
    >
      +
    </span>
  );
}

export default async function Home() {
  const t = await getTranslations("Home");
  const tNav = await getTranslations("Nav");
  const tModels = await getTranslations("Models");

  return (
    <main
      id="main-content"
      className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24"
    >
      <div className="border-x border-border">
        {/* AI Model Hubs */}
        <section
          aria-label={t("modelsAria")}
          className="relative border-b border-border"
        >
          <Crosshair className="-bottom-1.5 -left-1.5" />
          <Crosshair className="-bottom-1.5 -right-1.5" />

          <div className="flex flex-wrap items-end justify-between gap-4 px-6 py-8 sm:px-8">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-foreground sm:text-2xl">
                {t("modelsHeading")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("modelsSubheading")}
              </p>
            </div>
            <Link
              href="/models"
              className="group inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>{tNav("models")}</span>
              <ArrowRight
                size={14}
                className="transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-3 lg:grid-cols-5">
            {MODEL_TOPICS.map((topic) => (
              <Link
                key={topic}
                href={`/models/${topic}`}
                className="group flex items-center justify-between gap-3 bg-background px-5 py-4 transition-colors duration-150 hover:bg-secondary"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border/80 bg-secondary/60 p-1.5 transition-colors group-hover:bg-background">
                    <ModelTopicLogo topic={topic} className="h-5 w-5" />
                  </div>
                  <span className="truncate text-sm font-medium tracking-tight text-foreground">
                    {tModels(`topic.${topic}.name`)}
                  </span>
                </div>
                <ArrowUpRight
                  size={14}
                  className="shrink-0 text-muted-foreground/60 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>

        {/* Compute / Hardware Brand Hubs */}
        <section
          aria-label={t("brandsAria")}
          className="relative border-b border-border"
        >
          <Crosshair className="-bottom-1.5 -left-1.5" />
          <Crosshair className="-bottom-1.5 -right-1.5" />

          <div className="flex flex-wrap items-end justify-between gap-4 px-6 py-8 sm:px-8">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-foreground sm:text-2xl">
                {t("brandsHeading")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("brandsSubheading")}
              </p>
            </div>
            <Link
              href="/hardware"
              className="group inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>{tNav("hardware")}</span>
              <ArrowRight
                size={14}
                className="transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-3 lg:grid-cols-5">
            {BRAND_HUBS.map((brand) => (
              <Link
                key={brand.topic}
                href={brand.href}
                className="group flex items-center justify-between gap-3 bg-background px-5 py-4 transition-colors duration-150 hover:bg-secondary"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border/80 bg-secondary/60 p-1.5 transition-colors group-hover:bg-background">
                    <HardwareTopicLogo
                      topic={brand.topic}
                      className="h-5 w-5"
                    />
                  </div>
                  <span className="truncate text-sm font-medium tracking-tight text-foreground">
                    {brand.name}
                  </span>
                </div>
                <ArrowUpRight
                  size={14}
                  className="shrink-0 text-muted-foreground/60 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
