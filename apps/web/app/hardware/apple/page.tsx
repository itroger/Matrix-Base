import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft, ArrowUpRight, Cpu, Layers, Zap } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { fetchCatalogGpus } from "../../../lib/api";
import {
  APPLE_TOPICS,
  type AppleTopic,
  filterGpusByAppleTopic,
} from "../../../lib/hardware-topics";

export const dynamic = "force-dynamic";

const APPLE_TOPIC_META: Record<
  AppleTopic,
  {
    badge: string;
    dieLabel: string;
    dieSub: string;
    chips: readonly string[];
    dark: boolean;
  }
> = {
  "a-series": {
    badge: "iPhone · iPad · Apple TV",
    dieLabel: "A19 Pro",
    dieSub: "A4 — A19 Pro",
    chips: ["A19 Pro", "A18 Pro", "A17 Pro", "A16 Bionic"],
    dark: false,
  },
  "m-series": {
    badge: "Mac · iPad Pro · Vision Pro",
    dieLabel: "M6",
    dieSub: "M1 — M6",
    chips: ["M6", "M5 Max", "M4 Max", "M3 Ultra"],
    dark: true,
  },
};

export default async function HardwareApplePage() {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogGpus();
  const counts: Record<AppleTopic, number> = {
    "a-series":
      result.status === "ok"
        ? filterGpusByAppleTopic(result.data, "a-series").length
        : 25,
    "m-series":
      result.status === "ok"
        ? filterGpusByAppleTopic(result.data, "m-series").length
        : 19,
  };
  const totalChips = counts["a-series"] + counts["m-series"];

  const stats = [
    { label: t("appleStats.totalChips"), value: String(totalChips) },
    { label: t("appleStats.latestProcess"), value: "2nm N2" },
    { label: t("appleStats.peakBandwidth"), value: "819 GB/s" },
    { label: t("appleStats.peakMemory"), value: "512 GB" },
  ];

  const pillars = [
    {
      icon: Layers,
      title: t("applePillars.unifiedMemoryTitle"),
      body: t("applePillars.unifiedMemoryBody"),
    },
    {
      icon: Zap,
      title: t("applePillars.efficiencyTitle"),
      body: t("applePillars.efficiencyBody"),
    },
    {
      icon: Cpu,
      title: t("applePillars.ecosystemTitle"),
      body: t("applePillars.ecosystemBody"),
    },
  ];

  return (
    <div className="apple-theme min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-[#F5F5F7]"
      >
        {/* Ambient Apple Silicon Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-44 -z-10 h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(circle,rgba(29,29,31,0.06)_0%,rgba(134,134,139,0.04)_45%,transparent_70%)] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-24 -z-10 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.95)_0%,rgba(210,210,215,0.25)_55%,transparent_75%)] blur-3xl"
        />

        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 rounded-full text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToTopics")}
          </Link>

          {/* Hero Section */}
          <section className="mt-10 pb-10">
            <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white/80 px-3.5 py-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur-md">
                  <span
                    className="h-2 w-2 rounded-full bg-[#1D1D1F]"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold tracking-[0.14em] text-[#1D1D1F] uppercase">
                    Apple Silicon
                  </span>
                </div>
                <h1 className="mt-5 bg-gradient-to-b from-[#1D1D1F] to-[#424245] bg-clip-text text-5xl font-semibold tracking-tight text-transparent sm:text-7xl">
                  {t("topic.apple.name")}
                </h1>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#6E6E73] sm:text-lg">
                  {t("appleTopicsDescription")}
                </p>
              </div>
              <div className="flex h-24 w-40 items-center justify-center px-4">
                <HardwareTopicLogo topic="apple" />
              </div>
            </div>

            {/* Key Stats Strip */}
            <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-black/[0.07] bg-white/85 px-5 py-4 shadow-[0_2px_12px_rgba(0,0,0,0.03)] backdrop-blur-md"
                >
                  <dt className="text-xs font-medium text-[#6E6E73]">
                    {stat.label}
                  </dt>
                  <dd className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#1D1D1F]">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Bento Series Showcase */}
          <section
            aria-label={t("topic.apple.name")}
            className="grid gap-6 md:grid-cols-2"
          >
            {APPLE_TOPICS.map((topic) => {
              const meta = APPLE_TOPIC_META[topic];
              const count = counts[topic];
              return (
                <Link
                  key={topic}
                  href={`/hardware/apple/${topic}`}
                  className="group rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
                >
                  <Card
                    className={cn(
                      "relative flex h-full flex-col justify-between overflow-hidden rounded-3xl p-8 transition-all duration-300 group-hover:-translate-y-1",
                      meta.dark
                        ? "border border-white/10 bg-gradient-to-br from-[#1D1D1F] via-[#151517] to-[#0A0A0C] text-white shadow-[0_20px_50px_-24px_rgba(0,0,0,0.65)] group-hover:border-white/30 group-hover:shadow-[0_28px_60px_-24px_rgba(0,0,0,0.75)]"
                        : "border border-black/[0.08] bg-gradient-to-br from-white via-white to-[#F2F2F7] text-[#1D1D1F] shadow-[0_12px_36px_-20px_rgba(0,0,0,0.12)] group-hover:border-black/25 group-hover:shadow-[0_24px_50px_-22px_rgba(0,0,0,0.2)]",
                    )}
                  >
                    {/* Subtle Corner Glow */}
                    <div
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full blur-3xl transition-opacity duration-300",
                        meta.dark
                          ? "bg-white/10 opacity-50 group-hover:opacity-90"
                          : "bg-black/[0.05] opacity-40 group-hover:opacity-80",
                      )}
                    />

                    <div className="relative">
                      <div className="flex items-start justify-between gap-4">
                        {/* Stylized Apple Silicon Die Badge */}
                        <div
                          className={cn(
                            "flex h-16 w-16 flex-col items-center justify-center rounded-2xl border shadow-inner",
                            meta.dark
                              ? "border-white/15 bg-gradient-to-br from-[#2C2C2E] to-[#111113] text-white"
                              : "border-black/[0.08] bg-gradient-to-br from-[#FBFBFD] to-[#E8E8ED] text-[#1D1D1F]",
                          )}
                        >
                          <span className="text-[10px] font-semibold tracking-wider opacity-60">
                            APPLE
                          </span>
                          <span className="text-sm font-bold tracking-tight">
                            {meta.dieLabel}
                          </span>
                        </div>

                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium",
                            meta.dark
                              ? "bg-white/10 text-white/80"
                              : "bg-black/[0.05] text-[#6E6E73]",
                          )}
                        >
                          {meta.badge}
                        </span>
                      </div>

                      <h2
                        className={cn(
                          "mt-6 text-3xl font-semibold tracking-tight",
                          meta.dark ? "text-white" : "text-[#1D1D1F]",
                        )}
                      >
                        {t(`appleTopic.${topic}.name`)}
                      </h2>
                      <p
                        className={cn(
                          "mt-2.5 text-sm leading-relaxed",
                          meta.dark ? "text-[#A1A1A6]" : "text-[#6E6E73]",
                        )}
                      >
                        {t(`appleTopic.${topic}.description`)}
                      </p>

                      {/* Flagship Chip Pills */}
                      <div className="mt-5 flex flex-wrap gap-2">
                        {meta.chips.map((chip) => (
                          <span
                            key={chip}
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums",
                              meta.dark
                                ? "border border-white/10 bg-white/[0.06] text-white/90"
                                : "border border-black/[0.07] bg-white text-[#1D1D1F]",
                            )}
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div
                      className={cn(
                        "relative mt-8 flex items-center justify-between border-t pt-5",
                        meta.dark ? "border-white/10" : "border-black/[0.07]",
                      )}
                    >
                      <span
                        className={cn(
                          "text-xs font-medium tabular-nums",
                          meta.dark ? "text-[#86868B]" : "text-[#6E6E73]",
                        )}
                      >
                        {meta.dieSub}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 text-sm font-medium transition-transform group-hover:translate-x-0.5",
                          meta.dark ? "text-white" : "text-[#1D1D1F]",
                        )}
                      >
                        {t("appleExploreSeries", { count })}
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </span>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </section>

          {/* Architecture Pillars */}
          <section className="mt-10 grid gap-4 md:grid-cols-3">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-black/[0.07] bg-white/85 p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] backdrop-blur-md"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/[0.05] text-[#1D1D1F]">
                    <Icon size={18} aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-[#1D1D1F]">
                    {pillar.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#6E6E73]">
                    {pillar.body}
                  </p>
                </div>
              );
            })}
          </section>
        </div>
      </main>
    </div>
  );
}
