import { Card } from "@matrixbase/ui/components/card";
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
  const tNav = await getTranslations("Nav");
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
    },
    {
      label: t("statModels"),
      count: models.status === "ok" ? models.data.length : null,
    },
    {
      label: t("statBenchmarks"),
      count: benchmarks.status === "ok" ? benchmarks.data.length : null,
    },
    {
      label: t("statTechnologies"),
      count: technologies.status === "ok" ? technologies.data.length : null,
    },
    {
      label: t("statArticles"),
      count: articles.status === "ok" ? articles.data.length : null,
    },
    {
      label: t("statMarket"),
      count: observations.status === "ok" ? observations.data.length : null,
    },
  ];
  const statsAvailable = stats.some((stat) => stat.count !== null);
  const sections = [
    {
      href: "/hardware",
      key: "hardware",
      title: t("sections.hardware.title"),
      detail: t("sections.hardware.detail"),
      icon: Cpu,
    },
    {
      href: "/models",
      key: "models",
      title: t("sections.models.title"),
      detail: t("sections.models.detail"),
      icon: Layers3,
    },
    {
      href: "/benchmarks",
      key: "benchmarks",
      title: t("sections.benchmarks.title"),
      detail: t("sections.benchmarks.detail"),
      icon: ChartNoAxesCombined,
    },
    {
      href: "/technologies",
      key: "technologies",
      title: t("sections.technologies.title"),
      detail: t("sections.technologies.detail"),
      icon: Network,
    },
    {
      href: "/articles",
      key: "articles",
      title: t("sections.articles.title"),
      detail: t("sections.articles.detail"),
      icon: FileText,
    },
    {
      href: "/market-observations",
      key: "market",
      title: t("sections.market.title"),
      detail: t("sections.market.detail"),
      icon: TrendingUp,
    },
  ] as const;

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card">
        <nav
          className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-6 py-5"
          aria-label={tNav("ariaLabel")}
        >
          <Link href="/" className="text-xl font-bold tracking-tight">
            Matrix<span className="text-primary">Base</span>
          </Link>
          <div className="flex flex-wrap gap-5 text-sm font-medium text-muted-foreground">
            {sections.map(({ href, title }) => (
              <Link key={href} href={href} className="hover:text-primary">
                {title}
              </Link>
            ))}
            <Link href="/search" className="hover:text-primary">
              {tNav("search")}
            </Link>
            <Link href="/compare" className="hover:text-primary">
              {tNav("compare")}
            </Link>
            <Link href="/assistant" className="hover:text-primary">
              {tNav("assistant")}
            </Link>
            <Link href="/submit" className="hover:text-primary">
              {tNav("submit")}
            </Link>
            <Link href="/audit" className="hover:text-primary">
              {tNav("audit")}
            </Link>
            <Link href="/review" className="hover:text-primary">
              {tNav("review")}
            </Link>
          </div>
        </nav>
      </header>
      <main id="main-content" className="mx-auto max-w-6xl px-6 pt-20 pb-16">
        <div className="max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
            {t("titleLine1")}
            <br className="hidden sm:block" /> {t("titleLine2")}
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
          <search className="mt-7 block max-w-xl">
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
                <input
                  id="site-search"
                  name="q"
                  type="search"
                  placeholder={t("searchPlaceholder")}
                  className="w-full rounded-lg border border-border bg-card py-2.5 pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                {t("searchButton")}
              </button>
            </form>
          </search>
        </div>
        <section
          aria-label={t("exploreLabel")}
          className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {sections.map(({ href, title, detail, icon: Icon }) => (
            <Link
              href={href}
              key={href}
              className="group rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Card className="h-full p-6 transition-colors group-hover:border-primary">
                <div className="flex items-center justify-between">
                  <div className="rounded-lg bg-muted p-3 text-primary">
                    <Icon size={24} aria-hidden="true" />
                  </div>
                  <ArrowUpRight
                    className="text-muted-foreground group-hover:text-primary"
                    size={18}
                    aria-hidden="true"
                  />
                </div>
                <h2 className="mt-5 text-xl font-semibold">{title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {detail}
                </p>
              </Card>
            </Link>
          ))}
        </section>
        <section
          aria-label={t("statsAria")}
          className="mt-12 rounded-xl border border-border bg-card p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">{t("statsTitle")}</h2>
            <p className="text-xs text-muted-foreground">{t("statsNote")}</p>
          </div>
          {statsAvailable ? (
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {stats.map((stat) => (
                <div key={stat.label} className="rounded-lg bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">
                    {stat.label}
                  </dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums">
                    {stat.count ?? "—"}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {t("statsUnavailable")}
            </p>
          )}
        </section>
      </main>
      <footer className="mx-auto max-w-6xl border-t border-border px-6 py-5 text-sm text-muted-foreground">
        {t("footer")}
      </footer>
    </div>
  );
}
