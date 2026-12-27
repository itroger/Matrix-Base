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
import {
  ASUS_MOTHERBOARDS,
  getAsusMotherboardBySlug,
  getAsusMotherboardDetailSpecs,
} from "../../../../lib/asus-motherboards";

export function generateStaticParams() {
  return ASUS_MOTHERBOARDS.map((board) => ({ slug: board.slug }));
}

export default async function AsusMotherboardDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const board = getAsusMotherboardBySlug(slug);
  if (!board) {
    notFound();
  }

  const t = await getTranslations("Hardware");
  const detail = getAsusMotherboardDetailSpecs(board);

  const highlights = [
    { label: t("asusChipsetColumn"), value: board.chipset },
    { label: t("asusSocketColumn"), value: board.socket },
    { label: t("asusFormFactorColumn"), value: board.formFactor },
    { label: t("asusM2Column"), value: `${board.m2Slots}× M.2` },
  ];

  const specRows = [
    { label: t("asusSeriesColumn"), value: board.series },
    { label: t("asusDetail.cpuSupport"), value: detail.cpuSupport },
    { label: t("asusChipsetColumn"), value: board.chipset },
    { label: t("asusSocketColumn"), value: board.socket },
    { label: t("asusFormFactorColumn"), value: board.formFactor },
    { label: t("asusDetail.vrmDesign"), value: detail.vrmDesign },
    { label: t("asusMemoryColumn"), value: board.memory },
    { label: t("asusDetail.pcieExpansion"), value: detail.pcieExpansion },
    { label: t("asusDetail.storage"), value: detail.storageDetail },
    { label: t("asusNetworkingColumn"), value: board.networking },
    { label: t("asusDetail.rearUsb"), value: detail.rearUsb },
    { label: t("asusDetail.audio"), value: detail.audio },
    { label: t("asusDetail.specialFeatures"), value: detail.specialFeatures },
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
            href="/hardware/asus"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#3b9aff]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("asusDetail.backToAsus")}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="h-1 w-10 bg-[#006CE1]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#3b9aff]">
                ASUS
              </span>
              <span className="rounded bg-[#006CE1]/20 px-2 py-0.5 text-xs font-semibold text-[#60a5fa]">
                {board.series}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
                {board.model}
              </h1>
              <a
                href={board.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-sm border border-[#006CE1]/60 px-3 py-1.5 text-xs font-semibold text-[#3b9aff] transition-colors hover:bg-[#006CE1] hover:text-white"
              >
                {t("asusDetail.officialPage")}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
            <p className="mt-2.5 text-sm text-neutral-400 sm:text-base">
              {detail.cpuSupport}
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
