import type { DataRevision } from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BenchmarkDetailCatalog } from "../../../components/benchmark-detail-catalog";
import {
  fetchCatalogBenchmarkBySlug,
  fetchVerifiedRevisions,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function BenchmarkDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("Benchmarks");
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogBenchmarkBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-6xl px-6 py-10">
        <Link
          href="/benchmarks"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2.5 text-muted-foreground",
          })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {t("backToBenchmarks")}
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

  const { benchmark, results, provenance } = result.data;

  const [benchmarkRevisions, ...resultRevisionLists] = await Promise.all([
    fetchVerifiedRevisions("benchmark", benchmark.id),
    ...results.map((entry) =>
      fetchVerifiedRevisions("benchmarkResult", entry.result.id),
    ),
  ]);

  const benchmarkRevById = new Map<string, DataRevision>(
    benchmarkRevisions.map((rev) => [rev.id, rev]),
  );

  const resultRevById = new Map<string, DataRevision>();
  for (const list of resultRevisionLists) {
    for (const rev of list) {
      resultRevById.set(rev.id, rev);
    }
  }

  const benchmarkDefRev = provenance?.name
    ? benchmarkRevById.get(provenance.name)
    : benchmarkRevisions[0];
  const direction = benchmark.higherIsBetter
    ? tCommon("higherIsBetter")
    : tCommon("lowerIsBetter");

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-10">
      <Link
        href="/benchmarks"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToBenchmarks")}
      </Link>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            {tCommon("versionDirection", {
              version: benchmark.version,
              direction,
            })}
          </Badge>
          <Badge variant="outline">
            {benchmark.metric} ({benchmark.unit})
          </Badge>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {benchmark.name}
        </h1>
        {benchmarkDefRev && (
          <p className="mt-2 text-xs text-muted-foreground">
            {t("definitionSource", {
              kind: benchmarkDefRev.source.kind,
              publisher: benchmarkDefRev.source.publisher,
              locator: benchmarkDefRev.source.locator,
            })}{" "}
            ·{" "}
            <a
              href={benchmarkDefRev.source.url}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline-offset-2 hover:underline"
            >
              {tCommon("reference")}
            </a>
          </p>
        )}
      </header>

      {results.length === 0 ? (
        <Card className="mt-8 p-8 text-sm text-muted-foreground">
          {t("noResults")}
        </Card>
      ) : (
        <Suspense
          fallback={
            <Card className="mt-8 p-8 text-sm text-muted-foreground">
              {t("loadingDetail")}
            </Card>
          }
        >
          <BenchmarkDetailCatalog item={result.data} />
        </Suspense>
      )}

      {results.length > 0 && (
        <Card className="mt-8 overflow-hidden">
          <div className="border-b border-border px-6 py-4">
            <h2 className="text-lg font-semibold">{t("provenanceTitle")}</h2>
          </div>
          <ul className="divide-y divide-border text-sm">
            {results.map((entry) => {
              const valueRevId = entry.provenance?.value;
              const rev = valueRevId
                ? resultRevById.get(valueRevId)
                : undefined;
              return (
                <li key={entry.result.id} className="px-6 py-4">
                  <div className="font-semibold">
                    {entry.hardware.name}
                    {entry.variant ? ` · ${entry.variant.name}` : ""} —{" "}
                    {entry.result.value.toLocaleString("en-US")}{" "}
                    {benchmark.unit} ({entry.result.scope})
                  </div>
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
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </main>
  );
}
