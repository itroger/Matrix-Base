import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { AMD_TOPICS, type AmdTopic } from "../../../lib/hardware-topics";

export const dynamic = "force-dynamic";

const AMD_TOPIC_STYLES: Record<AmdTopic, string> = {
  "ryzen-9000": "from-[#ED1C24]/25",
  "radeon-rx-9000": "from-[#ED1C24]/18",
  "radeon-ai-pro-r9000": "from-rose-600/20",
};

export default async function HardwareAmdPage() {
  const t = await getTranslations("Hardware");

  return (
    <div className="amd-theme min-h-screen bg-black text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-black"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(#ED1C24_1px,transparent_1px),linear-gradient(90deg,#ED1C24_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#ED1C24]/20 blur-[120px]"
        />

        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#ED1C24]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToTopics")}
          </Link>

          <section className="mt-10 grid gap-8 border-b border-white/10 pb-12 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-1 w-12 bg-[#ED1C24]" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-[0.28em] text-[#ED1C24]">
                  Hardware
                </span>
              </div>
              <h1 className="mt-5 text-5xl font-black tracking-tight sm:text-7xl">
                {t("topic.amd.name")}
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-300 sm:text-lg">
                {t("amdTopicsDescription")}
              </p>
            </div>
            <div className="flex h-24 w-40 items-center justify-center px-4">
              <HardwareTopicLogo topic="amd" />
            </div>
          </section>

          <section
            aria-label={t("topic.amd.name")}
            className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {AMD_TOPICS.map((topic) => (
              <Link
                key={topic}
                href={`/hardware/amd/${topic}`}
                className="group rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#ED1C24]"
              >
                <Card
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-sm border border-white/10 bg-gradient-to-br via-[#161616] to-[#161616] p-6 text-white transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[#ED1C24] group-hover:shadow-[0_16px_40px_-20px_rgba(237,28,36,0.55)]",
                    AMD_TOPIC_STYLES[topic],
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="absolute right-0 top-0 h-24 w-24 bg-[#ED1C24]/10 blur-2xl transition-colors group-hover:bg-[#ED1C24]/25"
                  />
                  <div className="relative flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-black tracking-tight text-white">
                        {t(`amdTopic.${topic}.name`)}
                      </h2>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-400">
                        {t(`amdTopic.${topic}.description`)}
                      </p>
                    </div>
                    <ArrowUpRight
                      className="mt-1 shrink-0 text-neutral-500 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#ED1C24]"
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
