import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft, ArrowUpRight, ChartNoAxesCombined } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { fetchCatalogBenchmarks } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function BenchmarksPage() {
  const t = await getTranslations("Benchmarks");
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogBenchmarks();

  const totalResults =
    result.status === "ok"
      ? result.data.reduce((sum, item) => sum + item.results.length, 0)
      : 0;

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-10">
      <Link
        href="/"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {tCommon("backToMatrixBase")}
      </Link>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {t("title")}
            </h1>
            {result.status === "ok" && result.data.length > 0 && (
              <Badge variant="secondary" className="tabular-nums">
                {t("count", {
                  benchmarks: result.data.length,
                  results: totalResults,
                })}
              </Badge>
            )}
          </div>
          <p className="mt-2.5 max-w-2xl text-muted-foreground">
            {t("description")}
          </p>
        </div>
      </div>

      {result.status === "unavailable" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      ) : result.status === "ok" && result.data.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("emptyBody")}</p>
        </Card>
      ) : result.status === "ok" ? (
        <section
          aria-label={t("publishedAria")}
          className="mt-8 grid gap-4 sm:grid-cols-2"
        >
          {result.data.map(({ benchmark, results }) => {
            const scopes = Array.from(
              new Set(results.map((r) => r.result.scope)),
            );
            const direction = benchmark.higherIsBetter
              ? tCommon("higherIsBetter")
              : tCommon("lowerIsBetter");
            return (
              <Link
                key={benchmark.id}
                href={`/benchmarks/${benchmark.slug}`}
                className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full p-6 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/60 group-hover:shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-secondary p-2.5 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        <ChartNoAxesCombined size={20} aria-hidden="true" />
                      </div>
                      <div>
                        <Badge variant="outline" className="mb-1 text-[11px]">
                          {tCommon("versionDirection", {
                            version: benchmark.version,
                            direction,
                          })}
                        </Badge>
                        <h2 className="text-lg font-semibold tracking-tight">
                          {benchmark.name}
                        </h2>
                      </div>
                    </div>
                    <ArrowUpRight
                      className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                      size={18}
                      aria-hidden="true"
                    />
                  </div>
                  <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t("metric")}
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {benchmark.metric} ({benchmark.unit})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t("verifiedResults")}
                      </dt>
                      <dd className="mt-0.5 font-medium tabular-nums">
                        {t("runs", { count: results.length })}
                        {scopes.length > 0
                          ? t("acrossScopes", { count: scopes.length })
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
