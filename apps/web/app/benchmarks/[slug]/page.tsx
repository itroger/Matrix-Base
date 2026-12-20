import type { DataRevision } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  const result = await fetchCatalogBenchmarkBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main className="mx-auto max-w-6xl px-6 py-12">
        <Link href="/benchmarks" className="text-sm font-medium text-primary">
          ← Benchmarks
        </Link>
        <Card className="mt-8 p-8">
          <h1 className="text-xl font-semibold">
            Catalog service is currently unavailable
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Unable to load benchmark results from the MatrixBase API.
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

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/benchmarks" className="text-sm font-medium text-primary">
        ← Benchmarks
      </Link>

      <header className="mt-8">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Version {benchmark.version} · {benchmark.metric} ({benchmark.unit}) ·{" "}
          {benchmark.higherIsBetter ? "Higher is better" : "Lower is better"}
        </p>
        <h1 className="mt-1 text-4xl font-bold tracking-tight">
          {benchmark.name}
        </h1>
        {benchmarkDefRev && (
          <p className="mt-2 text-xs text-muted-foreground">
            Definition source ({benchmarkDefRev.source.kind}):{" "}
            {benchmarkDefRev.source.publisher} —{" "}
            {benchmarkDefRev.source.locator} ·{" "}
            <a
              href={benchmarkDefRev.source.url}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline-offset-2 hover:underline"
            >
              Reference
            </a>
          </p>
        )}
      </header>

      {results.length === 0 ? (
        <Card className="mt-8 p-8 text-sm text-muted-foreground">
          No verified benchmark results have been published for this benchmark
          yet.
        </Card>
      ) : (
        <Suspense
          fallback={
            <Card className="mt-8 p-8 text-sm text-muted-foreground">
              Loading interactive chart and results table…
            </Card>
          }
        >
          <BenchmarkDetailCatalog item={result.data} />
        </Suspense>
      )}

      {results.length > 0 && (
        <Card className="mt-8 overflow-hidden">
          <div className="border-b border-border px-6 py-4">
            <h2 className="text-lg font-semibold">Result Source Provenance</h2>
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
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </main>
  );
}
