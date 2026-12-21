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
  fetchMarketObservationBySlug,
  fetchVerifiedRevisions,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function MarketObservationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("MarketObservations");
  const tCommon = await getTranslations("Common");
  const result = await fetchMarketObservationBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-10">
        <Link
          href="/market-observations"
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

  const { observation, provenance } = result.data;
  const revisions = await fetchVerifiedRevisions(
    "marketObservation",
    observation.id,
  );
  const revisionById = new Map<string, DataRevision>(
    revisions.map((rev) => [rev.id, rev]),
  );

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-6 py-10">
      <Link
        href="/market-observations"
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
