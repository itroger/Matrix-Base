import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { NVIDIA_TOPICS, type NvidiaTopic } from "../../../lib/hardware-topics";

export const dynamic = "force-dynamic";

const NVIDIA_TOPIC_STYLES: Record<NvidiaTopic, string> = {
  geforce: "from-[#76B900]/25",
  "rtx-pro": "from-[#76B900]/18",
  "dgx-spark": "from-emerald-500/20",
  "data-center-gpu": "from-lime-500/20",
};

export default async function HardwareNvidiaPage() {
  const t = await getTranslations("Hardware");

  return (
    <div className="nvidia-theme min-h-[calc(100vh-3.5rem)] bg-black text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-black"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(#76B900_1px,transparent_1px),linear-gradient(90deg,#76B900_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#76B900]/15 blur-[120px]"
        />

        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#76B900]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToTopics")}
          </Link>

          <section className="mt-10 grid gap-8 border-b border-white/10 pb-12 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-1 w-12 bg-[#76B900]" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-[0.28em] text-[#76B900]">
                  Hardware
                </span>
              </div>
              <h1 className="mt-5 text-5xl font-black tracking-tight sm:text-7xl">
                {t("topic.nvidia.name")}
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-300 sm:text-lg">
                {t("nvidiaTopicsDescription")}
              </p>
            </div>
            <div className="flex h-24 w-40 items-center justify-center rounded-sm border border-white/10 bg-black px-4">
              <HardwareTopicLogo topic="nvidia" />
            </div>
          </section>

          <section
            aria-label={t("topic.nvidia.name")}
            className="mt-10 grid gap-4 sm:grid-cols-2"
          >
            {NVIDIA_TOPICS.map((topic) => (
              <Link
                key={topic}
                href={`/hardware/nvidia/${topic}`}
                className="group rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#76B900]"
              >
                <Card
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-sm border border-white/10 bg-gradient-to-br via-[#1a1a1a] to-[#1a1a1a] p-6 text-white transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[#76B900] group-hover:shadow-[0_16px_40px_-20px_rgba(118,185,0,0.55)]",
                    NVIDIA_TOPIC_STYLES[topic],
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="absolute right-0 top-0 h-24 w-24 bg-[#76B900]/10 blur-2xl transition-colors group-hover:bg-[#76B900]/25"
                  />
                  <div className="relative flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-black tracking-tight text-white">
                        {t(`nvidiaTopic.${topic}.name`)}
                      </h2>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-400">
                        {t(`nvidiaTopic.${topic}.description`)}
                      </p>
                    </div>
                    <ArrowUpRight
                      className="mt-1 shrink-0 text-neutral-500 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#76B900]"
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
