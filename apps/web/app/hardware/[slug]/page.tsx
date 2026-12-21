import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@matrixbase/ui/components/table";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { fetchCatalogGpuBySlug } from "../../../lib/api";
import { getAsusSeriesForHardware } from "../../../lib/asus-series";
import {
  classifyNvidiaGpu,
  classifyNvidiaName,
  isHardwareTopic,
  stripLeadingBrand,
} from "../../../lib/hardware-topics";

export const dynamic = "force-dynamic";

export default async function HardwareDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("Hardware");
  const result = await fetchCatalogGpuBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  const manufacturerSlug =
    result.status === "ok"
      ? result.data.manufacturer.slug.trim().toLowerCase()
      : slug.toLowerCase().startsWith("nvidia-")
        ? "nvidia"
        : "";
  const backHref =
    result.status === "ok" && manufacturerSlug === "nvidia"
      ? `/hardware/nvidia/${classifyNvidiaGpu(result.data)}`
      : isHardwareTopic(manufacturerSlug)
        ? `/hardware/${manufacturerSlug}`
        : slug.toLowerCase().startsWith("nvidia-")
          ? `/hardware/nvidia/${classifyNvidiaName(slug)}`
          : "/hardware";

  if (result.status === "unavailable") {
    return (
      <div className="nvidia-theme min-h-[calc(100vh-3.5rem)] bg-black text-white">
        <main
          id="main-content"
          className="relative isolate overflow-hidden bg-black"
        >
          <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
            <Link
              href={backHref}
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className:
                  "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#76B900]",
              })}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              {t("backToHardware")}
            </Link>
            <Card className="mt-8 rounded-sm border-white/10 bg-[#1a1a1a] p-8 text-white">
              <h1 className="text-xl font-bold">
                {t("detailUnavailableTitle")}
              </h1>
              <p className="mt-2 text-sm text-neutral-400">
                {t("detailUnavailableBody")}
              </p>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  const { hardware, manufacturer, architecture } = result.data;
  const isNvidia =
    manufacturer.slug.toLowerCase() === "nvidia" ||
    manufacturer.name.toLowerCase().includes("nvidia");
  const displayHardwareName = isNvidia
    ? stripLeadingBrand(hardware.name, "NVIDIA")
    : hardware.name;
  const displayArchitectureName = isNvidia
    ? stripLeadingBrand(architecture.name, "NVIDIA")
    : architecture.name;
  const asusSeries = getAsusSeriesForHardware(hardware.slug);

  return (
    <div className="nvidia-theme min-h-[calc(100vh-3.5rem)] bg-black text-white">
      <main
        id="main-content"
        className="relative isolate overflow-hidden bg-black"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06] [background-image:linear-gradient(#76B900_1px,transparent_1px),linear-gradient(90deg,#76B900_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"
        />
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href={backHref}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#76B900]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToHardware")}
          </Link>

          <header className="mt-8 border-b border-white/10 pb-8">
            <div className="flex items-center gap-3">
              <span className="h-1 w-10 bg-[#76B900]" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#76B900]">
                {manufacturer.name}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="rounded-sm bg-[#76B900] text-black hover:bg-[#76B900]"
              >
                {manufacturer.name}
              </Badge>
              <Badge
                variant="outline"
                className="rounded-sm border-white/20 text-white/80"
              >
                {displayArchitectureName}
              </Badge>
              <Badge
                variant="outline"
                className="rounded-sm border-white/20 text-white/80"
              >
                {hardware.kind.toUpperCase()}
              </Badge>
            </div>
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
              {displayHardwareName}
            </h1>
            {hardware.releasedOn && (
              <p className="mt-3 text-sm text-neutral-400">
                {t("released", { date: hardware.releasedOn })}
              </p>
            )}
          </header>

          {asusSeries.length > 0 && (
            <section className="mt-10" aria-label={t("asusSeriesTitle")}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">
                    {t("asusSeriesTitle")}
                  </h2>
                  <p className="mt-1.5 text-sm text-neutral-400">
                    {t("asusSeriesDescription")}
                  </p>
                </div>
                <div className="flex items-center gap-4 rounded-sm border border-white/10 bg-black px-4 py-3">
                  <Image
                    src="/logos/asus.svg"
                    alt="ASUS official logo"
                    width={96}
                    height={32}
                    unoptimized
                    className="h-6 w-auto object-contain"
                  />
                  <span className="h-6 w-px bg-white/15" aria-hidden="true" />
                  <Image
                    src="/logos/rog.svg"
                    alt="ROG official logo"
                    width={36}
                    height={36}
                    unoptimized
                    className="h-8 w-8 object-contain"
                  />
                </div>
              </div>
              <Card className="mt-4 overflow-hidden rounded-sm border-white/10 bg-[#1a1a1a]">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="sticky left-0 z-20 bg-muted shadow-[1px_0_0_var(--border)]">
                        {t("asusSeriesColumn")}
                      </TableHead>
                      <TableHead>{t("asusModelColumn")}</TableHead>
                      <TableHead>{t("asusDimensionsColumn")}</TableHead>
                      <TableHead>{t("asusSlotColumn")}</TableHead>
                      <TableHead>{t("asusFanColumn")}</TableHead>
                      <TableHead>{t("asusInterfacesColumn")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {asusSeries.map((item) => (
                      <TableRow key={item.slug} className="group">
                        <TableCell className="sticky left-0 z-10 whitespace-nowrap bg-card font-semibold shadow-[1px_0_0_var(--border)] transition-colors group-hover:bg-muted">
                          {item.series}
                          {item.chineseName ? (
                            <span className="ml-1.5 text-sm font-normal text-neutral-400">
                              {item.chineseName}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-neutral-300">
                          {item.productName}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums text-neutral-300">
                          {item.dimensions}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums text-neutral-300">
                          {t("asusSlotValue", { count: item.slotWidth })}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums text-neutral-300">
                          {t("asusFanValue", { count: item.fanCount })}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-neutral-300">
                          {item.interfaces}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
