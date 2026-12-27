import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@matrix-base/ui/components/table";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { fetchCatalogMotherboardBySlug } from "../lib/api";

export async function MotherboardDetailPage({
  slug,
  backHref,
  backLabel,
}: {
  slug: string;
  backHref: string;
  backLabel: string;
}) {
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogMotherboardBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main
        id="main-content"
        className="mx-auto max-w-3xl bg-black px-6 py-10 text-white"
      >
        <Link
          href={backHref}
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className:
              "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#3b9aff]",
          })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {backLabel}
        </Link>
        <Card className="mt-8 rounded-sm border-white/10 bg-[#12161e] p-8 text-white">
          <h1 className="text-xl font-semibold">{t("unavailableTitle")}</h1>
          <p className="mt-2 text-sm text-neutral-400">
            {t("unavailableBody")}
          </p>
        </Card>
      </main>
    );
  }

  const { hardware, manufacturer, specs } = result.data;
  const officialUrl = hardware.officialUrl;
  const model = hardware.displayName ?? hardware.name;

  const highlights = [
    { label: t("asusChipsetColumn"), value: specs.chipset },
    { label: t("asusSocketColumn"), value: specs.socket },
    { label: t("asusFormFactorColumn"), value: specs.formFactor },
    { label: t("asusM2Column"), value: `${specs.m2Slots}× M.2` },
  ];

  const specRows = [
    { label: t("asusSeriesColumn"), value: specs.series },
    { label: t("asusPlatformColumn"), value: specs.platform },
    { label: t("asusChipsetColumn"), value: specs.chipset },
    { label: t("asusSocketColumn"), value: specs.socket },
    { label: t("asusFormFactorColumn"), value: specs.formFactor },
    { label: t("asusMemoryColumn"), value: specs.memory },
    { label: t("asusM2Column"), value: `${specs.m2Slots}× M.2` },
    { label: t("asusNetworkingColumn"), value: specs.networking },
  ];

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
            href={backHref}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#3b9aff]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {backLabel}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="h-1 w-10 bg-[#006CE1]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#3b9aff]">
                {manufacturer.name}
              </span>
              <span className="rounded bg-[#006CE1]/20 px-2 py-0.5 text-xs font-semibold text-[#60a5fa]">
                {specs.series}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
                {model}
              </h1>
              {officialUrl ? (
                <a
                  href={officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#006CE1]/60 px-3 py-1.5 text-xs font-semibold text-[#3b9aff] transition-colors hover:bg-[#006CE1] hover:text-white"
                >
                  {t("asusDetail.officialPage")}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              ) : null}
            </div>
            <p className="mt-2.5 text-sm text-neutral-400 sm:text-base">
              {specs.platform} · {specs.socket} · {specs.chipset}
            </p>
          </header>

          <section
            aria-label={t("asusDetail.highlightsTitle")}
            className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4"
          >
            {highlights.map((item) => (
              <Card
                key={item.label}
                className="rounded-sm border-white/10 bg-[#12161e] p-5 text-white"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  {item.label}
                </div>
                <div className="mt-2 font-mono text-xl font-bold text-white">
                  {item.value}
                </div>
              </Card>
            ))}
          </section>

          <section
            aria-label={t("asusDetail.specsTitle")}
            className="mt-10 space-y-4"
          >
            <h2 className="text-xl font-bold tracking-tight text-white">
              {t("asusDetail.specsTitle")}
            </h2>
            <Card className="overflow-hidden rounded-sm border-white/10 bg-[#12161e] text-white">
              <Table>
                <TableBody>
                  {specRows.map((row) => (
                    <TableRow
                      key={row.label}
                      className="border-white/10 hover:bg-[#006CE1]/10"
                    >
                      <TableCell className="w-44 whitespace-nowrap bg-[#0d1017]/60 text-xs font-semibold uppercase tracking-wider text-neutral-300 sm:w-56">
                        {row.label}
                      </TableCell>
                      <TableCell className="text-sm text-neutral-100">
                        {row.value}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </section>
        </div>
      </main>
    </div>
  );
}
