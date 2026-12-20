import { Card } from "@matrixbase/ui/components/card";
import { ArrowUpRight, Cpu } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  fetchCatalogGpus,
  formatMemoryBytes,
  formatOptional,
} from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function HardwarePage() {
  const t = await getTranslations("Hardware");
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogGpus();
  const notPublished = tCommon("notPublished");

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        {tCommon("backToMatrixBase")}
      </Link>
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-3 text-muted-foreground">{t("description")}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          {result.status === "ok" && result.data.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {t("count", { count: result.data.length })}
            </p>
          )}
          <Link
            href="/compare"
            className="text-sm font-medium text-primary hover:underline"
          >
            {t("compareLink")}
          </Link>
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
          {result.data.map(
            ({ hardware, manufacturer, architecture, specs }) => (
              <Link
                key={hardware.id}
                href={`/hardware/${hardware.slug}`}
                className="group rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
              >
                <Card className="h-full p-6 transition-colors group-hover:border-primary">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-muted p-2.5 text-primary">
                        <Cpu size={20} aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {manufacturer.name} · {architecture.name}
                        </p>
                        <h2 className="mt-0.5 text-lg font-semibold">
                          {hardware.name}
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
                      <dt className="text-xs text-muted-foreground">
                        {t("memory")}
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatMemoryBytes(specs.memoryBytes)}{" "}
                        {specs.memoryType}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t("bandwidth")}
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatOptional(
                          specs.bandwidthGBps,
                          "GB/s",
                          notPublished,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t("boostClock")}
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatOptional(
                          specs.boostClockMHz,
                          "MHz",
                          notPublished,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t("boardPower")}
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatOptional(specs.boardPowerW, "W", notPublished)}
                      </dd>
                    </div>
                  </dl>
                </Card>
              </Link>
            ),
          )}
        </section>
      ) : null}
    </main>
  );
}
