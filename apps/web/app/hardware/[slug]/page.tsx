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
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { APPLE_CPU_CORE_BREAKDOWN } from "../../../components/apple-topic-page";
import {
  fetchCatalogGpuBySlug,
  formatMemoryBytes,
  formatOptional,
} from "../../../lib/api";
import { APPLE_CHIP_DEVICES } from "../../../lib/apple-silicon-devices";
import {
  classifyAmdGpu,
  classifyAmdName,
  classifyAppleGpu,
  classifyAppleName,
  classifyIntelGpu,
  classifyIntelName,
  classifyNvidiaGpu,
  classifyNvidiaName,
  formatDataCenterFp4Tops,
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
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogGpuBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  const manufacturerSlug =
    result.status === "ok"
      ? result.data.manufacturer.slug.trim().toLowerCase()
      : slug.toLowerCase().startsWith("nvidia-")
        ? "nvidia"
        : slug.toLowerCase().startsWith("amd-")
          ? "amd"
          : slug.toLowerCase().startsWith("intel-")
            ? "intel"
            : slug.toLowerCase().startsWith("apple-")
              ? "apple"
              : "";
  const backHref =
    result.status === "ok" && manufacturerSlug === "nvidia"
      ? `/hardware/nvidia/${classifyNvidiaGpu(result.data)}`
      : result.status === "ok" && manufacturerSlug === "amd"
        ? `/hardware/amd/${classifyAmdGpu(result.data)}`
        : result.status === "ok" && manufacturerSlug === "intel"
          ? `/hardware/intel/${classifyIntelGpu(result.data)}`
          : result.status === "ok" && manufacturerSlug === "apple"
            ? `/hardware/apple/${classifyAppleGpu(result.data)}`
            : isHardwareTopic(manufacturerSlug)
              ? `/hardware/${manufacturerSlug}`
              : slug.toLowerCase().startsWith("nvidia-")
                ? `/hardware/nvidia/${classifyNvidiaName(slug)}`
                : slug.toLowerCase().startsWith("amd-")
                  ? `/hardware/amd/${classifyAmdName(slug)}`
                  : slug.toLowerCase().startsWith("intel-")
                    ? `/hardware/intel/${classifyIntelName(slug)}`
                    : slug.toLowerCase().startsWith("apple-")
                      ? `/hardware/apple/${classifyAppleName(slug)}`
                      : "/hardware";

  if (result.status === "unavailable") {
    const isUnavailableAmd = manufacturerSlug === "amd";
    const isUnavailableIntel = manufacturerSlug === "intel";
    const isUnavailableApple = manufacturerSlug === "apple";
    return (
      <div
        className={
          isUnavailableApple
            ? "apple-theme min-h-screen bg-[#F5F5F7] text-[#1D1D1F]"
            : isUnavailableIntel
              ? "intel-theme min-h-screen bg-[#040C18] text-white"
              : isUnavailableAmd
                ? "amd-theme min-h-screen bg-black text-white"
                : "nvidia-theme min-h-screen bg-black text-white"
        }
      >
        <main
          id="main-content"
          className={
            isUnavailableApple
              ? "relative isolate overflow-hidden bg-[#F5F5F7]"
              : isUnavailableIntel
                ? "relative isolate overflow-hidden bg-[#040C18]"
                : "relative isolate overflow-hidden bg-black"
          }
        >
          <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
            <Link
              href={backHref}
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: isUnavailableApple
                  ? "-ml-2.5 rounded-full text-[#6E6E73] hover:bg-black/[0.04] hover:text-[#1D1D1F]"
                  : isUnavailableIntel
                    ? "-ml-2.5 text-slate-400 hover:bg-white/5 hover:text-[#00C7FD]"
                    : isUnavailableAmd
                      ? "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#ED1C24]"
                      : "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#76B900]",
              })}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              {t("backToHardware")}
            </Link>
            <Card
              className={
                isUnavailableApple
                  ? "mt-8 rounded-2xl border-black/[0.08] bg-white p-8 text-[#1D1D1F] shadow-[0_2px_12px_rgba(0,0,0,0.04)]"
                  : isUnavailableIntel
                    ? "mt-8 rounded-sm border-[#1D3557] bg-[#0A192F]/90 p-8 text-white"
                    : "mt-8 rounded-sm border-white/10 bg-[#1a1a1a] p-8 text-white"
              }
            >
              <h1 className="text-xl font-bold">
                {t("detailUnavailableTitle")}
              </h1>
              <p
                className={
                  isUnavailableApple
                    ? "mt-2 text-sm text-[#6E6E73]"
                    : "mt-2 text-sm text-neutral-400"
                }
              >
                {t("detailUnavailableBody")}
              </p>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  const {
    hardware,
    manufacturer,
    architecture,
    specs,
    partnerVariants = [],
  } = result.data;
  const isNvidia =
    manufacturer.slug.toLowerCase() === "nvidia" ||
    manufacturer.name.toLowerCase().includes("nvidia");
  const isAmd =
    manufacturer.slug.toLowerCase() === "amd" ||
    manufacturer.name.toLowerCase().includes("amd");
  const isIntel =
    manufacturer.slug.toLowerCase() === "intel" ||
    manufacturer.name.toLowerCase().includes("intel");
  const isApple =
    manufacturer.slug.toLowerCase() === "apple" ||
    manufacturer.name.toLowerCase().includes("apple");
  const rawDisplayHardwareName = isNvidia
    ? stripLeadingBrand(hardware.displayName ?? hardware.name, "NVIDIA")
    : isAmd
      ? stripLeadingBrand(hardware.displayName ?? hardware.name, "AMD")
      : isIntel
        ? stripLeadingBrand(hardware.displayName ?? hardware.name, "Intel")
        : isApple
          ? stripLeadingBrand(hardware.displayName ?? hardware.name, "Apple")
          : (hardware.displayName ?? hardware.name);
  const displayHardwareName = rawDisplayHardwareName.replace(/\s+SXM$/i, "");
  const displayArchitectureName = isNvidia
    ? stripLeadingBrand(architecture.name, "NVIDIA")
    : architecture.name;
  const asusSeries = partnerVariants.filter(
    (item) => item.brand.toLowerCase() === "asus",
  );
  const appleDevices = isApple ? (APPLE_CHIP_DEVICES[hardware.slug] ?? []) : [];
  const launchPrice = hardware.launchPrice;
  const showLaunchPrice =
    !isApple &&
    classifyNvidiaName(`${hardware.name} ${hardware.slug}`) !== "rtx-pro";
  const officialUrl = hardware.officialUrl;
  const isDataCenterFp4 = specs.fp4DensePflops !== undefined;
  const aiTopsLabel = isDataCenterFp4 ? t("fp4TensorCores") : t("aiTops");
  const cpuCores = specs.cpuCores;
  const notPublished = tCommon("notPublished");
  const gpuStats: { label: string; value: string }[] = [
    {
      label: t("colArchitecture"),
      value: displayArchitectureName,
    },
    {
      label: t("memory"),
      value: `${formatMemoryBytes(specs.memoryBytes)} ${specs.memoryType}`,
    },
    {
      label: t("specLabels.busWidth"),
      value: formatOptional(specs.busWidthBits, "bit", notPublished),
    },
    {
      label: t("bandwidth"),
      value: formatOptional(specs.bandwidthGBps, "GB/s", notPublished),
    },
    ...(cpuCores !== undefined
      ? [
          {
            label: isApple ? "CPU" : t("cpuCores"),
            value:
              (isApple ? APPLE_CPU_CORE_BREAKDOWN[hardware.slug] : undefined) ??
              cpuCores.toLocaleString("en-US"),
          },
        ]
      : []),
    ...(specs.shaderCores !== undefined
      ? [
          {
            label: isApple ? "GPU" : t("cudaCores"),
            value: specs.shaderCores.toLocaleString("en-US"),
          },
        ]
      : []),
    ...(isApple
      ? []
      : [
          {
            label: aiTopsLabel,
            value:
              specs.aiTops !== undefined
                ? isDataCenterFp4
                  ? formatDataCenterFp4Tops(specs.aiTops, specs.fp4DensePflops)
                  : `${specs.aiTops.toLocaleString("en-US")} AI TOPS`
                : notPublished,
          },
        ]),
    ...(isDataCenterFp4 || isApple
      ? []
      : [
          {
            label: t("rayTracingCores"),
            value:
              specs.rayTracingCores !== undefined
                ? `${specs.rayTracingCores.toLocaleString("en-US")} TFLOPS`
                : notPublished,
          },
        ]),
    {
      label: t("boardPower"),
      value: formatOptional(specs.boardPowerW, "W", notPublished),
    },
  ];

  return (
    <div
      className={
        isApple
          ? "apple-theme min-h-screen bg-[#F5F5F7] text-[#1D1D1F]"
          : isIntel
            ? "intel-theme min-h-screen bg-[#040C18] text-white"
            : isAmd
              ? "amd-theme min-h-screen bg-black text-white"
              : "nvidia-theme min-h-screen bg-black text-white"
      }
    >
      <main
        id="main-content"
        className={
          isApple
            ? "relative isolate overflow-hidden bg-[#F5F5F7]"
            : isIntel
              ? "relative isolate overflow-hidden bg-[#040C18]"
              : "relative isolate overflow-hidden bg-black"
        }
      >
        {isApple ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-32 -top-32 -z-10 h-[28rem] w-[28rem] rounded-full bg-black/[0.04] blur-[120px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-32 top-24 -z-10 h-[22rem] w-[22rem] rounded-full bg-white/80 blur-[100px]"
            />
          </>
        ) : (
          <div
            aria-hidden="true"
            className={
              isIntel
                ? "pointer-events-none absolute inset-0 -z-10 opacity-[0.09] [background-image:linear-gradient(#0071C5_1px,transparent_1px),linear-gradient(90deg,#0071C5_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
                : isAmd
                  ? "pointer-events-none absolute inset-0 -z-10 opacity-[0.06] [background-image:linear-gradient(#ED1C24_1px,transparent_1px),linear-gradient(90deg,#ED1C24_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"
                  : "pointer-events-none absolute inset-0 -z-10 opacity-[0.06] [background-image:linear-gradient(#76B900_1px,transparent_1px),linear-gradient(90deg,#76B900_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]"
            }
          />
        )}
        {isIntel ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#0071C5]/25 blur-[130px]"
          />
        ) : null}
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <Link
            href={backHref}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: isApple
                ? "-ml-2.5 rounded-full text-[#6E6E73] hover:bg-black/[0.04] hover:text-[#1D1D1F]"
                : isIntel
                  ? "-ml-2.5 text-slate-400 hover:bg-white/5 hover:text-[#00C7FD]"
                  : isAmd
                    ? "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#ED1C24]"
                    : "-ml-2.5 text-neutral-400 hover:bg-white/5 hover:text-[#76B900]",
            })}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("backToHardware")}
          </Link>

          <header
            className={
              isApple
                ? "mt-8 rounded-3xl border border-black/[0.07] bg-white/85 p-7 shadow-[0_8px_30px_-16px_rgba(0,0,0,0.08)] backdrop-blur-md sm:p-9"
                : "mt-8 border-b border-white/10 pb-8"
            }
          >
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-3">
                  <span
                    className={
                      isApple
                        ? "h-1 w-10 rounded-full bg-[#1D1D1F]"
                        : isIntel
                          ? "h-1 w-10 bg-gradient-to-r from-[#0071C5] to-[#00C7FD]"
                          : isAmd
                            ? "h-1 w-10 bg-[#ED1C24]"
                            : "h-1 w-10 bg-[#76B900]"
                    }
                    aria-hidden="true"
                  />
                  <span
                    className={
                      isApple
                        ? "text-xs font-semibold uppercase tracking-[0.22em] text-[#6E6E73]"
                        : isIntel
                          ? "text-xs font-bold uppercase tracking-[0.24em] text-[#00C7FD]"
                          : isAmd
                            ? "text-xs font-bold uppercase tracking-[0.24em] text-[#ED1C24]"
                            : "text-xs font-bold uppercase tracking-[0.24em] text-[#76B900]"
                    }
                  >
                    {isApple ? "Apple Silicon" : manufacturer.name}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    className={
                      isApple
                        ? "rounded-full bg-[#1D1D1F] text-white hover:bg-[#1D1D1F]"
                        : isIntel
                          ? "rounded-sm bg-[#0071C5] text-white hover:bg-[#0071C5]"
                          : isAmd
                            ? "rounded-sm bg-[#ED1C24] text-white hover:bg-[#ED1C24]"
                            : "rounded-sm bg-[#76B900] text-black hover:bg-[#76B900]"
                    }
                  >
                    {manufacturer.name}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      isApple
                        ? "rounded-full border-black/15 text-[#6E6E73]"
                        : "rounded-sm border-white/20 text-white/80"
                    }
                  >
                    {displayArchitectureName}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      isApple
                        ? "rounded-full border-black/15 text-[#6E6E73]"
                        : "rounded-sm border-white/20 text-white/80"
                    }
                  >
                    {isApple ? "SoC" : hardware.kind.toUpperCase()}
                  </Badge>
                </div>
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <h1
                    className={
                      isApple
                        ? "bg-gradient-to-b from-[#1D1D1F] to-[#424245] bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-5xl"
                        : "text-4xl font-black tracking-tight sm:text-5xl"
                    }
                  >
                    {displayHardwareName}
                  </h1>
                  {officialUrl ? (
                    <a
                      href={officialUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={
                        isApple
                          ? "inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-black"
                          : isIntel
                            ? "inline-flex items-center gap-1.5 rounded-sm border border-[#00C7FD]/60 px-3 py-1.5 text-xs font-semibold text-[#00C7FD] transition-colors hover:bg-[#0071C5] hover:text-white"
                            : isAmd
                              ? "inline-flex items-center gap-1.5 rounded-sm border border-[#ED1C24]/60 px-3 py-1.5 text-xs font-semibold text-[#ED1C24] transition-colors hover:bg-[#ED1C24] hover:text-white"
                              : "inline-flex items-center gap-1.5 rounded-sm border border-[#76B900]/60 px-3 py-1.5 text-xs font-semibold text-[#76B900] transition-colors hover:bg-[#76B900] hover:text-black"
                      }
                    >
                      {isApple
                        ? t("appleOfficialLink")
                        : isIntel
                          ? t("intelOfficialLink")
                          : isAmd
                            ? t("amdOfficialLink")
                            : t("nvidiaOfficialLink")}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>

              {isApple ? (
                <div
                  className={
                    classifyAppleGpu(result.data) === "m-series"
                      ? "flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-3xl border border-white/15 bg-gradient-to-br from-[#2C2C2E] via-[#1C1C1E] to-[#0A0A0C] text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,0.5)]"
                      : "flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-3xl border border-black/[0.08] bg-gradient-to-br from-[#FBFBFD] to-[#E8E8ED] text-[#1D1D1F] shadow-inner"
                  }
                >
                  <span className="text-[10px] font-semibold tracking-[0.18em] opacity-60">
                    APPLE
                  </span>
                  <span className="mt-0.5 text-center text-sm font-bold leading-tight tracking-tight">
                    {displayHardwareName}
                  </span>
                  <span className="mt-0.5 text-[10px] opacity-60">
                    {displayArchitectureName}
                  </span>
                </div>
              ) : null}
            </div>
            <dl className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {gpuStats.map((stat) => (
                <div
                  key={stat.label}
                  className={
                    isApple
                      ? "rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/70 px-5 py-4 transition-colors hover:bg-[#F5F5F7]"
                      : isIntel
                        ? "rounded-sm border border-[#1D3557] bg-[#0A192F]/85 px-4 py-3"
                        : "rounded-sm border border-white/10 bg-[#1a1a1a] px-4 py-3"
                  }
                >
                  <dt
                    className={
                      isApple
                        ? "text-xs text-[#6E6E73]"
                        : isIntel
                          ? "text-xs text-slate-400"
                          : "text-xs text-neutral-400"
                    }
                  >
                    {stat.label}
                  </dt>
                  <dd
                    className={
                      isApple
                        ? "mt-1 text-base font-semibold tabular-nums text-[#1D1D1F]"
                        : "mt-1 text-base font-semibold tabular-nums text-white"
                    }
                  >
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
            <div
              className={
                isApple
                  ? "mt-4 flex flex-wrap items-center gap-4 text-sm text-[#6E6E73]"
                  : "mt-4 flex flex-wrap items-center gap-4 text-sm text-neutral-400"
              }
            >
              {hardware.releasedOn ? (
                <p>{t("released", { date: hardware.releasedOn })}</p>
              ) : null}
              {showLaunchPrice ? (
                <p>
                  {t("launchPrice", {
                    price: launchPrice ?? t("launchPriceUnavailable"),
                  })}
                </p>
              ) : null}
            </div>
          </header>

          {appleDevices.length > 0 && (
            <section className="mt-10" aria-label={t("appleDevicesTitle")}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-semibold tracking-tight text-[#1D1D1F]">
                  {t("appleDevicesTitle")}
                </h2>
                <Badge
                  variant="secondary"
                  className="rounded-full bg-black/[0.06] text-[#1D1D1F] tabular-nums hover:bg-black/[0.06]"
                >
                  {appleDevices.length}
                </Badge>
              </div>
              <Card className="mt-5 overflow-hidden rounded-2xl border-black/[0.08] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
                <Table>
                  <TableHeader>
                    <TableRow className="border-black/[0.08] bg-[#F5F5F7]/70 hover:bg-[#F5F5F7]/70">
                      <TableHead className="w-40 text-xs font-semibold text-[#6E6E73]">
                        {t("appleDeviceCategoryColumn")}
                      </TableHead>
                      <TableHead className="text-xs font-semibold text-[#6E6E73]">
                        {t("appleDeviceModelColumn")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {appleDevices.map((device) => {
                      const category = device.startsWith("iPhone")
                        ? "iPhone"
                        : device.startsWith("iPad")
                          ? "iPad"
                          : device.startsWith("Mac") ||
                              device.startsWith("iMac") ||
                              device.startsWith("Developer")
                            ? "Mac"
                            : device.startsWith("Apple TV")
                              ? "Apple TV"
                              : device.startsWith("Apple Vision")
                                ? "Apple Vision"
                                : device.startsWith("Studio Display")
                                  ? "Display"
                                  : device.startsWith("HomePod")
                                    ? "HomePod"
                                    : "iPod";
                      return (
                        <TableRow
                          key={device}
                          className="border-black/[0.06] hover:bg-[#F5F5F7]/50"
                        >
                          <TableCell className="text-sm font-medium text-[#6E6E73]">
                            <span className="inline-flex items-center rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-xs font-medium text-[#1D1D1F]">
                              {category}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm font-medium text-[#1D1D1F]">
                            {device}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
            </section>
          )}

          {asusSeries.length > 0 && (
            <section className="mt-10" aria-label={t("asusSeriesTitle")}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold tracking-tight">
                  {t("asusSeriesTitle")}
                </h2>
                <div className="flex items-center gap-3">
                  <Image
                    src="/logos/asus.svg"
                    alt="ASUS official logo"
                    width={96}
                    height={32}
                    unoptimized
                    className="h-5 w-auto object-contain"
                  />
                  <Image
                    src="/logos/rog.svg"
                    alt="ROG official logo"
                    width={36}
                    height={36}
                    unoptimized
                    className="h-6 w-6 object-contain"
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
                        <TableCell className="whitespace-nowrap">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className={
                              isIntel
                                ? "inline-flex items-center gap-1 text-[#00C7FD] underline-offset-2 hover:underline"
                                : isAmd
                                  ? "inline-flex items-center gap-1 text-[#ED1C24] underline-offset-2 hover:underline"
                                  : "inline-flex items-center gap-1 text-[#76B900] underline-offset-2 hover:underline"
                            }
                          >
                            {item.productName}
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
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
