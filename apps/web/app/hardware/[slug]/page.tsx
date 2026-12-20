import type { DataRevision } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  fetchCatalogGpuBySlug,
  fetchVerifiedRevisions,
  formatMemoryBytes,
  formatOptional,
} from "../../../lib/api";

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

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
        <Link href="/hardware" className="text-sm font-medium text-primary">
          {t("backToHardware")}
        </Link>
        <Card className="mt-8 p-8">
          <h1 className="text-xl font-semibold">
            {t("detailUnavailableTitle")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("detailUnavailableBody")}
          </p>
        </Card>
      </main>
    );
  }

  const { hardware, manufacturer, architecture, specs, provenance } =
    result.data;
  const revisions = await fetchVerifiedRevisions("gpuSpecs", hardware.id);
  const revisionById = new Map<string, DataRevision>(
    revisions.map((rev) => [rev.id, rev]),
  );
  const notPublished = tCommon("notPublished");

  const specRows: { key: string; label: string; display: string }[] = [
    {
      key: "memoryBytes",
      label: t("specLabels.memoryCapacity"),
      display: t("memoryDisplay", {
        memory: formatMemoryBytes(specs.memoryBytes),
        bytes: specs.memoryBytes.toLocaleString("en-US"),
      }),
    },
    {
      key: "memoryType",
      label: t("specLabels.memoryType"),
      display: specs.memoryType,
    },
    {
      key: "busWidthBits",
      label: t("specLabels.busWidth"),
      display: formatOptional(specs.busWidthBits, "bit", notPublished),
    },
    {
      key: "bandwidthGBps",
      label: t("specLabels.memoryBandwidth"),
      display: formatOptional(specs.bandwidthGBps, "GB/s", notPublished),
    },
    {
      key: "baseClockMHz",
      label: t("specLabels.baseClock"),
      display: formatOptional(specs.baseClockMHz, "MHz", notPublished),
    },
    {
      key: "boostClockMHz",
      label: t("specLabels.boostClock"),
      display: formatOptional(specs.boostClockMHz, "MHz", notPublished),
    },
    {
      key: "boardPowerW",
      label: t("specLabels.boardPower"),
      display: formatOptional(specs.boardPowerW, "W", notPublished),
    },
    {
      key: "shaderCores",
      label: t("specLabels.shaderCores"),
      display:
        specs.shaderCores !== undefined
          ? specs.shaderCores.toLocaleString("en-US")
          : notPublished,
    },
  ];

  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
      <Link href="/hardware" className="text-sm font-medium text-primary">
        {t("backToHardware")}
      </Link>

      <header className="mt-8">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {manufacturer.name} · {architecture.name} ·{" "}
          {hardware.kind.toUpperCase()}
        </p>
        <h1 className="mt-1 text-4xl font-bold tracking-tight">
          {hardware.name}
        </h1>
        {hardware.releasedOn && (
          <p className="mt-2 text-sm text-muted-foreground">
            {t("released", { date: hardware.releasedOn })}
          </p>
        )}
      </header>

      <Card className="mt-8 overflow-hidden">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold">{t("verifiedSpecs")}</h2>
        </div>
        <dl className="divide-y divide-border">
          {specRows.map(({ key, label, display }) => {
            const activeRevisionId = provenance?.[key];
            const rev = activeRevisionId
              ? revisionById.get(activeRevisionId)
              : undefined;

            return (
              <div
                key={key}
                className="grid gap-2 px-6 py-4 sm:grid-cols-3 sm:items-start"
              >
                <dt className="text-sm font-medium text-muted-foreground">
                  {label}
                </dt>
                <dd className="sm:col-span-2">
                  <div className="text-sm font-semibold">{display}</div>
                  {rev && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      <span>
                        {tCommon("sourceProvenance", {
                          kind: rev.source.kind,
                          publisher: rev.source.publisher,
                          locator: rev.source.locator,
                        })}
                      </span>
                      {" · "}
                      <span>
                        {tCommon("raw", {
                          value: `${rev.rawValue}${rev.rawUnit ? ` ${rev.rawUnit}` : ""}`,
                        })}
                      </span>
                      {" · "}
                      <a
                        href={rev.source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {tCommon("reference")}
                      </a>
                    </div>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </Card>
    </main>
  );
}
