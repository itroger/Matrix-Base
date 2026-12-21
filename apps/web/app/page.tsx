import { Badge } from "@matrixbase/ui/components/badge";
import { Button } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { Input } from "@matrixbase/ui/components/input";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Cpu,
  FileText,
  Layers3,
  Network,
  Search,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  fetchCatalogArticles,
  fetchCatalogBenchmarks,
  fetchCatalogGpus,
  fetchCatalogModels,
  fetchCatalogTechnologies,
  fetchMarketObservations,
} from "../lib/api";

export default async function Home() {
  const t = await getTranslations("Home");
  const [gpus, models, benchmarks, technologies, articles, observations] =
    await Promise.all([
      fetchCatalogGpus(),
      fetchCatalogModels(),
      fetchCatalogBenchmarks(),
      fetchCatalogTechnologies(),
      fetchCatalogArticles(),
      fetchMarketObservations(),
    ]);

  const stats = [
    {
      label: t("statHardware"),
      count: gpus.status === "ok" ? gpus.data.length : null,
      href: "/hardware",
    },
    {
      label: t("statModels"),
      count: models.status === "ok" ? models.data.length : null,
      href: "/models",
    },
    {
      label: t("statBenchmarks"),
      count: benchmarks.status === "ok" ? benchmarks.data.length : null,
      href: "/benchmarks",
    },
    {
      label: t("statTechnologies"),
      count: technologies.status === "ok" ? technologies.data.length : null,
      href: "/technologies",
    },
    {
      label: t("statArticles"),
      count: articles.status === "ok" ? articles.data.length : null,
      href: "/articles",
    },
    {
      label: t("statMarket"),
      count: observations.status === "ok" ? observations.data.length : null,
      href: "/market-observations",
    },
  ];
  const statsAvailable = stats.some((stat) => stat.count !== null);

  const sections = [
    {
      href: "/hardware",
      key: "hardware",
      title: t("sections.hardware.title"),
      detail: t("sections.hardware.detail"),
      count: gpus.status === "ok" ? gpus.data.length : null,
      icon: Cpu,
    },
    {
      href: "/models",
      key: "models",
      title: t("sections.models.title"),
      detail: t("sections.models.detail"),
      count: models.status === "ok" ? models.data.length : null,
      icon: Layers3,
    },
    {
      href: "/benchmarks",
      key: "benchmarks",
      title: t("sections.benchmarks.title"),
      detail: t("sections.benchmarks.detail"),
      count: benchmarks.status === "ok" ? benchmarks.data.length : null,
      icon: ChartNoAxesCombined,
    },
    {
      href: "/technologies",
      key: "technologies",
      title: t("sections.technologies.title"),
      detail: t("sections.technologies.detail"),
      count: technologies.status === "ok" ? technologies.data.length : null,
      icon: Network,
    },
    {
      href: "/articles",
      key: "articles",
      title: t("sections.articles.title"),
      detail: t("sections.articles.detail"),
      count: articles.status === "ok" ? articles.data.length : null,
      icon: FileText,
    },
    {
      href: "/market-observations",
      key: "market",
      title: t("sections.market.title"),
      detail: t("sections.market.detail"),
      count: observations.status === "ok" ? observations.data.length : null,
      icon: TrendingUp,
    },
  ] as const;

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
      <div className="max-w-3xl">
        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
          {t("titleLine1")}
          <br className="hidden sm:block" /> {t("titleLine2")}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          {t("description")}
        </p>
        <search className="mt-8 block max-w-xl">
          <form action="/search" className="flex flex-wrap gap-2">
            <label htmlFor="site-search" className="sr-only">
              {t("searchLabel")}
            </label>
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                size={16}
                aria-hidden="true"
              />
              <Input
                id="site-search"
                name="q"
                type="search"
                placeholder={t("searchPlaceholder")}
                className="h-10 bg-card pl-9"
              />
            </div>
            <Button type="submit" size="lg">
              {t("searchButton")}
            </Button>
          </form>
        </search>
      </div>

      <section
        aria-label={t("exploreLabel")}
        className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {sections.map(({ href, title, detail, count, icon: Icon }) => (
          <Link
            href={href}
            key={href}
            className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="h-full p-6 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/60 group-hover:shadow-sm">
              <div className="flex items-center justify-between">
                <div className="rounded-lg bg-secondary p-2.5 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon size={22} aria-hidden="true" />
                </div>
                <div className="flex items-center gap-2">
                  {count !== null && (
                    <Badge variant="secondary" className="tabular-nums">
                      {count}
                    </Badge>
                  )}
                  <ArrowUpRight
                    className="text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                    size={18}
                    aria-hidden="true"
                  />
                </div>
              </div>
              <h2 className="mt-5 text-lg font-semibold tracking-tight">
                {title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {detail}
              </p>
            </Card>
          </Link>
        ))}
      </section>

      <section aria-label={t("statsAria")} className="mt-12">
        <Card className="p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight">
              {t("statsTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">{t("statsNote")}</p>
          </div>
          {statsAvailable ? (
            <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {stats.map((stat) => (
                <Link
                  key={stat.label}
                  href={stat.href}
                  className="rounded-lg border border-border/60 bg-muted/40 p-3.5 transition-colors hover:border-primary/50 hover:bg-muted/70"
                >
                  <dt className="text-xs text-muted-foreground">
                    {stat.label}
                  </dt>
                  <dd className="mt-1.5 text-2xl font-bold tabular-nums tracking-tight">
                    {stat.count ?? "—"}
                  </dd>
                </Link>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {t("statsUnavailable")}
            </p>
          )}
        </Card>
      </section>
    </main>
  );
}
