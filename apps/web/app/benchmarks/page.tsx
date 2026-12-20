import { Card } from "@matrixbase/ui/components/card";
import { ArrowUpRight, ChartNoAxesCombined } from "lucide-react";
import Link from "next/link";
import { fetchCatalogBenchmarks } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function BenchmarksPage() {
  const result = await fetchCatalogBenchmarks();

  const totalResults =
    result.status === "ok"
      ? result.data.reduce((sum, item) => sum + item.results.length, 0)
      : 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        ← MatrixBase
      </Link>
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Benchmarks</h1>
          <p className="mt-3 text-muted-foreground">
            Verified performance benchmarks with explicit scopes, software
            environments, and field-level source provenance.
          </p>
        </div>
        {result.status === "ok" && result.data.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {result.data.length}{" "}
            {result.data.length === 1 ? "benchmark" : "benchmarks"} ·{" "}
            {totalResults} verified {totalResults === 1 ? "result" : "results"}
          </p>
        )}
      </div>

      {result.status === "unavailable" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">
            Catalog service is currently unavailable
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Could not reach the MatrixBase API. Start the API and PostgreSQL
            services to browse published benchmarks.
          </p>
        </Card>
      ) : result.status === "ok" && result.data.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">No published benchmarks yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Verified benchmark definitions and comparable results will appear
            here once source revisions are reviewed and published.
          </p>
        </Card>
      ) : result.status === "ok" ? (
        <section
          aria-label="Published Benchmarks"
          className="mt-8 grid gap-4 sm:grid-cols-2"
        >
          {result.data.map(({ benchmark, results }) => {
            const scopes = Array.from(
              new Set(results.map((r) => r.result.scope)),
            );
            return (
              <Link
                key={benchmark.id}
                href={`/benchmarks/${benchmark.slug}`}
                className="group rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
              >
                <Card className="h-full p-6 transition-colors group-hover:border-primary">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-muted p-2.5 text-primary">
                        <ChartNoAxesCombined size={20} aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Version {benchmark.version} ·{" "}
                          {benchmark.higherIsBetter
                            ? "Higher is better"
                            : "Lower is better"}
                        </p>
                        <h2 className="mt-0.5 text-lg font-semibold">
                          {benchmark.name}
                        </h2>
                      </div>
                    </div>
                    <ArrowUpRight
                      className="shrink-0 text-muted-foreground group-hover:text-primary"
                      size={18}
                      aria-hidden="true"
                    />
                  </div>
                  <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Metric</dt>
                      <dd className="mt-0.5 font-medium">
                        {benchmark.metric} ({benchmark.unit})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Verified Results
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {results.length} {results.length === 1 ? "run" : "runs"}
                        {scopes.length > 0
                          ? ` across ${scopes.length} ${scopes.length === 1 ? "scope" : "scopes"}`
                          : ""}
                      </dd>
                    </div>
                  </dl>
                </Card>
              </Link>
            );
          })}
        </section>
      ) : null}
    </main>
  );
}
