import type { DataRevision } from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  fetchCatalogTechnologyBySlug,
  fetchVerifiedRevisions,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function TechnologyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("Technologies");
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogTechnologyBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
        <Link
          href="/technologies"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2.5 text-muted-foreground",
          })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {t("backToTechnologies")}
        </Link>
        <Card className="mt-8 p-8">
          <h1 className="text-xl font-semibold">{t("unavailableTitle")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      </main>
    );
  }

  const { technology, articles, provenance } = result.data;
  const revisions = await fetchVerifiedRevisions("technology", technology.id);
  const revisionById = new Map<string, DataRevision>(
    revisions.map((rev) => [rev.id, rev]),
  );

  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
      <Link
        href="/technologies"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToTechnologies")}
      </Link>

      <header className="mt-6">
        <Badge variant="secondary">{technology.category}</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {technology.name}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          {technology.summary}
        </p>
      </header>

      {Object.keys(provenance ?? {}).length > 0 && (
        <Card className="mt-8 overflow-hidden">
          <div className="border-b border-border px-6 py-4">
            <h2 className="text-lg font-semibold">{t("provenanceTitle")}</h2>
          </div>
          <ul className="divide-y divide-border text-sm">
            {Object.entries(provenance ?? {}).map(([field, revisionId]) => {
              const rev = revisionById.get(revisionId);
              if (!rev) return null;
              return (
                <li key={field} className="px-6 py-4">
                  <div className="font-semibold">{field}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t("sourceLabel")} ({rev.source.kind}):{" "}
                    {rev.source.publisher} — {rev.source.locator} ·{" "}
                    <a
                      href={rev.source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {tCommon("reference")}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <section className="mt-10">
        <h2 className="text-2xl font-semibold tracking-tight">
          {t("relatedArticles")}
        </h2>
        {articles.length === 0 ? (
          <Card className="mt-4 p-6 text-sm text-muted-foreground">
            {t("noRelatedArticles")}
          </Card>
        ) : (
          <div className="mt-4 grid gap-4">
            {articles.map((article) => (
              <Link
                key={article.id}
                href={`/articles/${article.slug}`}
                className="group rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
              >
                <Card className="p-6 transition-colors group-hover:border-primary">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {article.author} · {article.publishedOn}
                      </p>
                      <h3 className="mt-1 text-lg font-semibold">
                        {article.title}
                      </h3>
                    </div>
                    <ArrowUpRight
                      className="shrink-0 text-muted-foreground group-hover:text-primary"
                      size={18}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {article.summary}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
