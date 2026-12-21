import type { DataRevision } from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  fetchCatalogModelBySlug,
  fetchVerifiedRevisions,
  formatContextTokens,
  formatParameters,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

async function RevisionMeta({ rev }: { rev: DataRevision | undefined }) {
  if (!rev) return null;
  const tCommon = await getTranslations("Common");
  return (
    <div className="mt-1 text-xs text-muted-foreground">
      <span>
        {tCommon("sourceProvenance", {
          kind: rev.source.kind,
          publisher: rev.source.publisher,
          locator: rev.source.locator,
        })}
      </span>
      {" · "}
      <span>
        {tCommon("raw", {
          value: `${rev.rawValue}${rev.rawUnit ? ` ${rev.rawUnit}` : ""}`,
        })}
      </span>
      {" · "}
      <a
        href={rev.source.url}
        target="_blank"
        rel="noreferrer"
        className="text-primary underline-offset-2 hover:underline"
      >
        {tCommon("reference")}
      </a>
    </div>
  );
}

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("Models");
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogModelBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
        <Link
          href="/models"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2.5 text-muted-foreground",
          })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {t("backToModels")}
        </Link>
        <Card className="mt-8 p-8">
          <h1 className="text-xl font-semibold">
            {t("detailUnavailableTitle")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("detailUnavailableBody")}
          </p>
        </Card>
      </main>
    );
  }

  const { model, variants, provenance } = result.data;

  const [modelRevisions, ...variantRevisionLists] = await Promise.all([
    fetchVerifiedRevisions("aiModel", model.id),
    ...variants.map(({ variant }) =>
      fetchVerifiedRevisions("modelVariant", variant.id),
    ),
  ]);

  const modelRevById = new Map<string, DataRevision>(
    modelRevisions.map((rev) => [rev.id, rev]),
  );

  const variantRevById = new Map<string, DataRevision>();
  for (const list of variantRevisionLists) {
    for (const rev of list) {
      variantRevById.set(rev.id, rev);
    }
  }

  const modelNameRev = provenance?.name
    ? modelRevById.get(provenance.name)
    : undefined;
  const developerRev = provenance?.developer
    ? modelRevById.get(provenance.developer)
    : undefined;
  const notPublished = tCommon("notPublished");

  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
      <Link
        href="/models"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToModels")}
      </Link>

      <header className="mt-6">
        <Badge variant="secondary">
          {t("metaLabel", { developer: model.developer })}
        </Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {model.name}
        </h1>
        <RevisionMeta rev={modelNameRev ?? developerRev} />
      </header>

      <section aria-label={t("variantsAria")} className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold">
          {t("publishedVariants", { count: variants.length })}
        </h2>

        {variants.length === 0 ? (
          <Card className="p-6 text-sm text-muted-foreground">
            {t("noVariants")}
          </Card>
        ) : (
          variants.map(({ variant, provenance: vProv }) => {
            const fields: { key: string; label: string; display: string }[] = [
              {
                key: "parameters",
                label: t("parameters"),
                display: formatParameters(variant.parameters, notPublished),
              },
              {
                key: "precision",
                label: t("weightPrecision"),
                display: variant.precision ?? notPublished,
              },
              {
                key: "contextTokens",
                label: t("contextWindow"),
                display: formatContextTokens(
                  variant.contextTokens,
                  notPublished,
                ),
              },
            ];

            return (
              <Card key={variant.id} className="overflow-hidden">
                <div className="border-b border-border px-6 py-4">
                  <h3 className="text-base font-semibold">{variant.name}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {tCommon("slugLabel", { slug: variant.slug })}
                  </p>
                </div>
                <dl className="divide-y divide-border">
                  {fields.map(({ key, label, display }) => {
                    const revId = vProv?.[key];
                    const rev = revId ? variantRevById.get(revId) : undefined;
                    return (
                      <div
                        key={key}
                        className="grid gap-2 px-6 py-4 sm:grid-cols-3 sm:items-start"
                      >
                        <dt className="text-sm font-medium text-muted-foreground">
                          {label}
                        </dt>
                        <dd className="sm:col-span-2">
                          <div className="text-sm font-semibold">{display}</div>
                          <RevisionMeta rev={rev} />
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </Card>
            );
          })
        )}
      </section>
    </main>
  );
}
