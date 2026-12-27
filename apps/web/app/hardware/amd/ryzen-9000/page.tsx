import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AmdCpuCatalog } from "../../../../components/amd-cpu-catalog";
import { fetchCatalogCpus } from "../../../../lib/api";

export const dynamic = "force-dynamic";

export default async function HardwareAmdRyzen9000Page() {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogCpus();
  const amdCpus =
    result.status === "ok"
      ? result.data.filter(
          (item) =>
            item.manufacturer.slug === "amd" &&
            item.hardware.productFamily === "ryzen-9000",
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
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06] [background-image:linear-gradient(#ED1C24_1px,transparent_1px),linear-gradient(90deg,#ED1C24_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"
        />
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware/amd"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#ED1C24]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToAmdTopics")}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex items-center gap-3">
              <span className="h-1 w-10 bg-[#ED1C24]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#ED1C24]">
                {t("amdRyzen9000Eyebrow")}
              </span>
            </div>
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
              {t("amdRyzen9000Title")}
            </h1>
            <p className="mt-3 max-w-3xl text-neutral-300">
              {t("amdRyzen9000Description")}
            </p>
          </header>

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
              <h2 className="text-lg font-bold">{t("unavailableTitle")}</h2>
              <p className="mt-2 text-sm text-neutral-400">
                {t("unavailableBody")}
              </p>
            </Card>
          ) : (
            <AmdCpuCatalog cpus={amdCpus} />
          )}
        </div>
      </main>
    </div>
  );
}
