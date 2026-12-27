import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AsusMotherboardsCatalog } from "../../../components/asus-motherboards-catalog";
import { HardwareTopicLogo } from "../../../components/hardware-topic-logo";
import { fetchCatalogMotherboards } from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function HardwareAsusPage() {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogMotherboards();
  const items =
    result.status === "ok"
      ? result.data.filter(
          (item) =>
            item.manufacturer.slug === "asus" &&
            item.hardware.productFamily === "motherboard",
        )
      : [];

  return (
    <div className="asus-theme min-h-screen bg-black text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-black"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(#006CE1_1px,transparent_1px),linear-gradient(90deg,#006CE1_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#006CE1]/20 blur-[120px]"
        />

        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href="/hardware"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#3b9aff]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToTopics")}
          </Link>

          <section className="mt-10 border-b border-white/10 pb-10">
            <div className="flex items-center gap-3">
              <span className="h-1 w-12 bg-[#006CE1]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.26em] text-[#3b9aff]">
                ASUS
              </span>
            </div>
            <h1 className="mt-3">
              <span className="sr-only">{t("topic.asus.name")}</span>
              <HardwareTopicLogo
                topic="asus"
                className="h-24 w-24 sm:h-32 sm:w-32"
              />
            </h1>
            <p className="mt-2 max-w-2xl text-base leading-relaxed text-neutral-300 sm:text-lg">
              {t("asusMotherboardsDescription")}
            </p>
          </section>

          {result.status === "unavailable" ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#2C2C2E] p-8 text-white">
              <h2 className="text-lg font-bold">{t("unavailableTitle")}</h2>
              <p className="mt-2 text-sm text-neutral-400">
                {t("unavailableBody")}
              </p>
            </Card>
          ) : result.status !== "ok" ? null : items.length === 0 ? (
            <Card className="mt-8 rounded-sm border-white/10 bg-[#2C2C2E] p-8 text-white">
              <h2 className="text-lg font-bold">{t("topicEmptyTitle")}</h2>
              <p className="mt-2 text-sm text-neutral-400">
                {t("topicEmptyBody", { topic: t("topic.asus.name") })}
              </p>
            </Card>
          ) : (
            <AsusMotherboardsCatalog items={items} />
          )}
        </div>
      </main>
    </div>
  );
}
