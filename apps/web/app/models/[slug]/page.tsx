import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  fetchCatalogModelBySlug,
  formatContextTokens,
  formatParameters,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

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

  const { model, variants } = result.data;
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
          variants.map(({ variant }) => {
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
                  {fields.map(({ key, label, display }) => (
                    <div
                      key={key}
                      className="grid gap-2 px-6 py-4 sm:grid-cols-3 sm:items-start"
                    >
                      <dt className="text-sm font-medium text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="sm:col-span-2">
                        <div className="text-sm font-semibold">{display}</div>
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>
            );
          })
        )}
      </section>
    </main>
  );
}
