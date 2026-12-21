import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft, ArrowUpRight, FileText } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { fetchCatalogArticles } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function ArticlesPage() {
  const t = await getTranslations("Articles");
  const result = await fetchCatalogArticles();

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
        {t("back")}
      </Link>
      <div className="mt-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-2.5 max-w-2xl text-muted-foreground">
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
          {result.data.map((article) => (
            <Link
              key={article.id}
              href={`/articles/${article.slug}`}
              className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full p-6 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/60 group-hover:shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-secondary p-2.5 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <FileText size={20} aria-hidden="true" />
                    </div>
                    <div>
                      <Badge variant="outline" className="mb-1 text-[11px]">
                        {t("byAuthor", { author: article.author })} ·{" "}
                        {t("publishedOn", { date: article.publishedOn })}
                      </Badge>
                      <h2 className="text-lg font-semibold tracking-tight">
                        {article.title}
                      </h2>
                    </div>
                  </div>
                  <ArrowUpRight
                    className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                    size={18}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-4 border-t border-border pt-3 text-sm leading-relaxed text-muted-foreground">
                  {article.summary}
                </p>
              </Card>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
