import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { IntelCpuCatalog } from "../../../components/intel-cpu-catalog";
import { fetchCatalogCpus } from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function HardwareIntelPage() {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogCpus();
  const intelCpus =
    result.status === "ok"
      ? result.data.filter(
          (item) => item.manufacturer.slug.toLowerCase() === "intel",
        )
      : [];
  const leadCpu = intelCpus[0];

  const platformHighlights = leadCpu
    ? [
        {
          label: t("intelPlatform.architecture"),
          value: leadCpu.architecture.name,
        },
        { label: t("intelPlatform.socket"), value: leadCpu.specs.socket },
        { label: t("intelPlatform.process"), value: leadCpu.specs.processNode },
        {
          label: t("intelPlatform.memory"),
          value: leadCpu.specs.memorySupport,
        },
        {
          label: t("intelPlatform.npu"),
          value: `${leadCpu.specs.npuTops} TOPS`,
        },
      ]
    : [];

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

          <section aria-label={t("intel15thGenTitle")} className="mt-10">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <span className="h-1 w-8 bg-[#0071C5]" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#00C7FD]">
                  {t("intel15thGenEyebrow")}
                </span>
              </div>
              <h2 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">
                {t("intel15thGenTitle")}
              </h2>
              <p className="max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
                {t("intel15thGenDescription")}
              </p>
            </div>

            {platformHighlights.length > 0 ? (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {platformHighlights.map((item) => (
                  <Card
                    key={item.label}
                    className="rounded-sm border-[#1D3557] bg-[#0A192F]/85 p-4"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {item.label}
                    </div>
                    <div className="mt-1.5 text-base font-bold tracking-tight text-[#00C7FD]">
                      {item.value}
                    </div>
                  </Card>
                ))}
              </div>
            ) : null}

            {result.status === "unavailable" ? (
              <Card className="mt-8 rounded-sm border-[#1D3557] bg-[#0A192F]/90 p-8 text-white">
                <h3 className="text-lg font-bold">{t("unavailableTitle")}</h3>
                <p className="mt-2 text-sm text-slate-400">
                  {t("unavailableBody")}
                </p>
              </Card>
            ) : (
              <IntelCpuCatalog cpus={intelCpus} />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
