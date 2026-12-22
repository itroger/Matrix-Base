import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { APPLE_TOPICS, type AppleTopic } from "../../../lib/hardware-topics";

export const dynamic = "force-dynamic";

const APPLE_TOPIC_STYLES: Record<AppleTopic, string> = {
  "a-series": "from-[#1D1D1F]/[0.08]",
  "m-series": "from-[#1D1D1F]/[0.12]",
};

export default async function HardwareApplePage() {
  const t = await getTranslations("Hardware");

  return (
    <div className="apple-theme min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-gradient-to-b from-[#EBEBF0] via-[#F5F5F7] to-[#F5F5F7]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.05] [background-image:linear-gradient(#1D1D1F_1px,transparent_1px),linear-gradient(90deg,#1D1D1F_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#1D1D1F]/[0.12] blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-48 -z-10 h-[20rem] w-[20rem] rounded-full bg-[#86868B]/[0.10] blur-[120px]"
        />

        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-[#6E6E73] hover:bg-black/5 hover:text-[#1D1D1F]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToTopics")}
          </Link>

          <section className="mt-10 border-b border-black/10 pb-12">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-1 w-12 bg-[#1D1D1F]" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-[0.28em] text-[#1D1D1F]">
                  Apple
                </span>
              </div>
              <h1 className="mt-4">
                <span className="sr-only">{t("topic.apple.name")}</span>
                <HardwareTopicLogo
                  topic="apple"
                  className="h-20 w-20 sm:h-24 sm:w-24"
                />
              </h1>
              <p className="mt-4 text-base leading-relaxed text-[#6E6E73] sm:text-lg">
                {t("appleTopicsDescription")}
              </p>
            </div>
          </section>

          <section
            aria-label={t("topic.apple.name")}
            className="mt-10 grid gap-4 sm:grid-cols-2"
          >
            {APPLE_TOPICS.map((topic) => (
              <Link
                key={topic}
                href={`/hardware/apple/${topic}`}
                className="group rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
              >
                <Card
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-sm border border-black/10 bg-gradient-to-br via-white to-white p-6 text-[#1D1D1F] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[#1D1D1F] group-hover:shadow-[0_16px_40px_-20px_rgba(29,29,31,0.22)]",
                    APPLE_TOPIC_STYLES[topic],
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="absolute right-0 top-0 h-24 w-24 bg-[#1D1D1F]/[0.05] blur-2xl transition-colors group-hover:bg-[#1D1D1F]/[0.12]"
                  />
                  <div className="relative flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-black tracking-tight text-[#1D1D1F]">
                        {t(`appleTopic.${topic}.name`)}
                      </h2>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#6E6E73]">
                        {t(`appleTopic.${topic}.description`)}
                      </p>
                    </div>
                    <ArrowUpRight
                      className="mt-1 shrink-0 text-[#86868B] transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#1D1D1F]"
                      size={20}
                      aria-hidden="true"
                    />
                  </div>
                </Card>
              </Link>
            ))}
          </section>
        </div>
      </main>
    </div>
  );
}
