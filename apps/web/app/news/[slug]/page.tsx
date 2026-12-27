import { Badge } from "@matrix-base/ui/components/badge";
import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { MdxContent } from "../../../components/mdx-content";
import { fetchNewsBySlug } from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("News");
  const result = await fetchNewsBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-10">
        <Link
          href="/news"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2.5 text-muted-foreground",
          })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {t("backToList")}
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

  const { observation } = result.data;

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-6 py-10">
      <Link
        href="/news"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToList")}
      </Link>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{observation.topic}</Badge>
          <Badge variant="outline">
            {t("byAnalyst", { analyst: observation.analyst })} ·{" "}
            {t("observedOn", { date: observation.observedOn })}
          </Badge>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {observation.title}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          {observation.summary}
        </p>
      </header>

      <article className="mt-8 border-t border-border pt-2">
        <MdxContent
          source={observation.body}
          fallbackTitle={t("renderFallbackTitle")}
        />
      </article>
    </main>
  );
}
