import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { INTEL_TOPICS, type IntelTopic } from "../../../lib/hardware-topics";

export const dynamic = "force-dynamic";

const INTEL_TOPIC_STYLES: Record<IntelTopic, string> = {
  cpu: "from-[#0071C5]/25",
  "arc-b": "from-[#00C7FD]/20",
  "arc-b-pro": "from-sky-500/20",
};

export default async function HardwareIntelPage() {
  const t = await getTranslations("Hardware");

  return (
    <div className="intel-theme min-h-screen bg-[#040C18] text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-[#040C18]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.09] [background-image:linear-gradient(#0071C5_1px,transparent_1px),linear-gradient(90deg,#0071C5_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#0071C5]/25 blur-[130px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-48 -z-10 h-[20rem] w-[20rem] rounded-full bg-[#00C7FD]/10 blur-[120px]"
        />

        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-slate-400 hover:bg-white/5 hover:text-[#00C7FD]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToTopics")}
          </Link>

          <section className="mt-10 grid gap-8 border-b border-white/10 pb-12 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <div className="flex items-center gap-3">
                <span
                  className="h-1 w-12 bg-gradient-to-r from-[#0071C5] to-[#00C7FD]"
                  aria-hidden="true"
                />
                <span className="text-xs font-bold uppercase tracking-[0.28em] text-[#00C7FD]">
                  Hardware
                </span>
              </div>
              <h1 className="mt-5 text-5xl font-black tracking-tight sm:text-7xl">
                {t("topic.intel.name")}
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                {t("intelTopicsDescription")}
              </p>
            </div>
            <div className="flex h-24 w-40 items-center justify-center px-4">
              <HardwareTopicLogo topic="intel" />
            </div>
          </section>

          <section
            aria-label={t("topic.intel.name")}
            className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {INTEL_TOPICS.map((topic) => (
              <Link
                key={topic}
                href={`/hardware/intel/${topic}`}
                className="group rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#00C7FD]"
              >
                <Card
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-sm border border-[#1D3557] bg-gradient-to-br via-[#0A192F] to-[#0A192F] p-6 text-white transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[#00C7FD] group-hover:shadow-[0_16px_40px_-20px_rgba(0,199,253,0.45)]",
                    INTEL_TOPIC_STYLES[topic],
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="absolute right-0 top-0 h-24 w-24 bg-[#0071C5]/15 blur-2xl transition-colors group-hover:bg-[#00C7FD]/25"
                  />
                  <div className="relative flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-black tracking-tight text-white">
                        {t(`intelTopic.${topic}.name`)}
                      </h2>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                        {t(`intelTopic.${topic}.description`)}
                      </p>
                    </div>
                    <ArrowUpRight
                      className="mt-1 shrink-0 text-slate-500 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#00C7FD]"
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
