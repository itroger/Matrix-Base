import { Card } from "@matrixbase/ui/components/card";
import { ArrowUpRight, TrendingUp } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { fetchMarketObservations } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function MarketObservationsPage() {
  const t = await getTranslations("MarketObservations");
  const result = await fetchMarketObservations();

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        {t("back")}
      </Link>
      <div className="mt-10">
        <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {t("description")}
        </p>
      </div>

      {result.status !== "ok" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      ) : result.data.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("emptyBody")}</p>
        </Card>
      ) : (
        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          {result.data.map((observation) => (
            <Link
              key={observation.id}
              href={`/market-observations/${observation.slug}`}
              className="group rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Card className="h-full p-6 transition-colors group-hover:border-primary">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-muted p-2.5 text-primary">
                      <TrendingUp size={20} aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {observation.topic} ·{" "}
                        {t("byAnalyst", { analyst: observation.analyst })}
                      </p>
                      <h2 className="mt-0.5 text-lg font-semibold">
                        {observation.title}
                      </h2>
                    </div>
                  </div>
                  <ArrowUpRight
                    className="shrink-0 text-muted-foreground group-hover:text-primary"
                    size={18}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-4 border-t border-border pt-3 text-sm leading-relaxed text-muted-foreground">
                  {observation.summary}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  {t("observedOn", { date: observation.observedOn })}
                </p>
              </Card>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
