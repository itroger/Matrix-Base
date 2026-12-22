import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AmdCpuCatalog } from "../../../components/amd-cpu-catalog";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { fetchCatalogCpus } from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function HardwareAmdPage() {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogCpus();
  const amdCpus =
    result.status === "ok"
      ? result.data.filter(
          (item) => item.manufacturer.slug.toLowerCase() === "amd",
        )
      : [];
  const leadCpu = amdCpus[0];

  const platformHighlights = leadCpu
    ? [
        {
          label: t("amdPlatform.architecture"),
          value: leadCpu.architecture.name,
        },
        { label: t("amdPlatform.socket"), value: leadCpu.specs.socket },
        { label: t("amdPlatform.process"), value: leadCpu.specs.processNode },
        {
          label: t("amdPlatform.memory"),
          value: leadCpu.specs.memorySupport,
        },
        {
          label: t("amdPlatform.pcie"),
          value: "PCIe 5.0",
        },
      ]
    : [];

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
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#ED1C24]/20 blur-[130px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-48 -z-10 h-[20rem] w-[20rem] rounded-full bg-[#ED1C24]/10 blur-[120px]"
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

          <section aria-label={t("amdRyzen9000Title")} className="mt-10">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <span className="h-1 w-8 bg-[#ED1C24]" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#ED1C24]">
                  {t("amdRyzen9000Eyebrow")}
                </span>
              </div>
              <h2 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">
                {t("amdRyzen9000Title")}
              </h2>
              <p className="max-w-3xl text-sm leading-relaxed text-neutral-300 sm:text-base">
                {t("amdRyzen9000Description")}
              </p>
            </div>

            {platformHighlights.length > 0 ? (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {platformHighlights.map((item) => (
                  <Card
                    key={item.label}
                    className="rounded-sm border-white/10 bg-[#161616] p-4"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      {item.label}
                    </div>
                    <div className="mt-1.5 text-base font-bold tracking-tight text-[#ff5a60]">
                      {item.value}
                    </div>
                  </Card>
                ))}
              </div>
            ) : null}

            {result.status === "unavailable" ? (
              <Card className="mt-8 rounded-sm border-white/10 bg-[#161616] p-8 text-white">
                <h3 className="text-lg font-bold">{t("unavailableTitle")}</h3>
                <p className="mt-2 text-sm text-neutral-400">
                  {t("unavailableBody")}
                </p>
              </Card>
            ) : (
              <AmdCpuCatalog cpus={amdCpus} />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
