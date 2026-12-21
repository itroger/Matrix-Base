import type { DataRevision } from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { MdxContent } from "../../../components/mdx-content";
import {
  fetchCatalogArticleBySlug,
  fetchVerifiedRevisions,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("Articles");
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogArticleBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-10">
        <Link
          href="/articles"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2.5 text-muted-foreground",
          })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {t("backToArticles")}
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

  const { article, technology, provenance } = result.data;
  const revisions = await fetchVerifiedRevisions("article", article.id);
  const revisionById = new Map<string, DataRevision>(
    revisions.map((rev) => [rev.id, rev]),
  );

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-6 py-10">
      <Link
        href="/articles"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToArticles")}
      </Link>

      <header className="mt-6">
        <Badge variant="outline">
          {t("byAuthor", { author: article.author })} ·{" "}
          {t("publishedOn", { date: article.publishedOn })}
        </Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {article.title}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          {article.summary}
        </p>
        {technology && (
          <p className="mt-4 text-sm">
            <span className="text-muted-foreground">
              {t("linkedTechnology")}:
            </span>{" "}
            <Link
              href={`/technologies/${technology.slug}`}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {technology.name}
            </Link>
          </p>
        )}
      </header>

      <article className="mt-8 border-t border-border pt-2">
        <MdxContent
          source={article.body}
          fallbackTitle={t("renderFallbackTitle")}
        />
      </article>

      {Object.keys(provenance ?? {}).length > 0 && (
        <Card className="mt-12 overflow-hidden">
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
                    {tCommon("sourceProvenance", {
                      kind: rev.source.kind,
                      publisher: rev.source.publisher,
                      locator: rev.source.locator,
                    })}{" "}
                    ·{" "}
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
    </main>
  );
}
