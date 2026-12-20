import type { DataRevision } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  fetchCatalogGpuBySlug,
  fetchVerifiedRevisions,
  formatMemoryBytes,
  formatOptional,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

const SPEC_LABELS: Record<string, string> = {
  architectureId: "Architecture",
  memoryBytes: "Memory Capacity",
  memoryType: "Memory Type",
  busWidthBits: "Memory Bus Width",
  bandwidthGBps: "Memory Bandwidth",
  baseClockMHz: "Base Clock",
  boostClockMHz: "Boost Clock",
  boardPowerW: "Board Power",
  shaderCores: "Shader Cores",
};

export default async function HardwareDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await fetchCatalogGpuBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12">
        <Link href="/hardware" className="text-sm font-medium text-primary">
          ← Hardware
        </Link>
        <Card className="mt-8 p-8">
          <h1 className="text-xl font-semibold">
            Catalog service is currently unavailable
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Unable to load hardware specifications from the MatrixBase API.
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

  const specRows: { key: string; label: string; display: string }[] = [
    {
      key: "memoryBytes",
      label: "Memory Capacity",
      display: `${formatMemoryBytes(specs.memoryBytes)} (${specs.memoryBytes.toLocaleString("en-US")} bytes)`,
    },
    { key: "memoryType", label: "Memory Type", display: specs.memoryType },
    {
      key: "busWidthBits",
      label: "Memory Bus Width",
      display: formatOptional(specs.busWidthBits, "bit"),
    },
    {
      key: "bandwidthGBps",
      label: "Memory Bandwidth",
      display: formatOptional(specs.bandwidthGBps, "GB/s"),
    },
    {
      key: "baseClockMHz",
      label: "Base Clock",
      display: formatOptional(specs.baseClockMHz, "MHz"),
    },
    {
      key: "boostClockMHz",
      label: "Boost Clock",
      display: formatOptional(specs.boostClockMHz, "MHz"),
    },
    {
      key: "boardPowerW",
      label: "Board Power",
      display: formatOptional(specs.boardPowerW, "W"),
    },
    {
      key: "shaderCores",
      label: "Shader Cores",
      display:
        specs.shaderCores !== undefined
          ? specs.shaderCores.toLocaleString("en-US")
          : "Not published",
    },
  ];

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <Link href="/hardware" className="text-sm font-medium text-primary">
        ← Hardware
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
            Released {hardware.releasedOn}
          </p>
        )}
      </header>

      <Card className="mt-8 overflow-hidden">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold">Verified Specifications</h2>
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
                  {SPEC_LABELS[key] ?? label}
                </dt>
                <dd className="sm:col-span-2">
                  <div className="text-sm font-semibold">{display}</div>
                  {rev && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      <span>
                        Source ({rev.source.kind}): {rev.source.publisher} —{" "}
                        {rev.source.locator}
                      </span>
                      {" · "}
                      <span>
                        Raw: {rev.rawValue}
                        {rev.rawUnit ? ` ${rev.rawUnit}` : ""}
                      </span>
                      {" · "}
                      <a
                        href={rev.source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        Reference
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
