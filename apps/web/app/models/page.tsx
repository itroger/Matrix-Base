import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ModelsCatalog } from "../../components/models-catalog";
import { fetchCatalogModels } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function ModelsPage() {
  const t = await getTranslations("Models");
  const tCommon = await getTranslations("Common");
  const result = await fetchCatalogModels();

  const totalVariants =
    result.status === "ok"
      ? result.data.reduce((sum, item) => sum + item.variants.length, 0)
      : 0;

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        {tCommon("backToMatrixBase")}
      </Link>
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-3 text-muted-foreground">{t("description")}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          {result.status === "ok" && result.data.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {t("count", {
                models: result.data.length,
                variants: totalVariants,
              })}
            </p>
          )}
          <Link
            href="/compare"
            className="text-sm font-medium text-primary hover:underline"
          >
            {t("compareLink")}
          </Link>
        </div>
      </div>

      {result.status === "unavailable" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      ) : result.status === "ok" && result.data.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("emptyBody")}</p>
        </Card>
      ) : result.status === "ok" ? (
        <Suspense
          fallback={
            <Card className="mt-8 p-8 text-sm text-muted-foreground">
              {t("loading")}
            </Card>
          }
        >
          <ModelsCatalog items={result.data} />
        </Suspense>
      ) : null}
    </main>
  );
}
