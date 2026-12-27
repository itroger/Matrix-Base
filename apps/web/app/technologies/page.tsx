import { Badge } from "@matrix-base/ui/components/badge";
import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { ArrowLeft, ArrowUpRight, Network } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { fetchCatalogTechnologies } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function TechnologiesPage() {
  const t = await getTranslations("Technologies");
  const result = await fetchCatalogTechnologies();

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
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t("title")}
          </h1>
          <p className="mt-2.5 max-w-2xl text-muted-foreground">
            {t("description")}
          </p>
        </div>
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
          {result.data.map((technology) => (
            <Link
              key={technology.id}
              href={`/technologies/${technology.slug}`}
              className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full p-6 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/60 group-hover:shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-secondary p-2.5 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <Network size={20} aria-hidden="true" />
                    </div>
                    <div>
                      <Badge variant="outline" className="mb-1 text-[11px]">
                        {technology.category}
                      </Badge>
                      <h2 className="text-lg font-semibold tracking-tight">
                        {technology.name}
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
                  {technology.summary}
                </p>
              </Card>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
