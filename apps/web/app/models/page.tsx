import { Badge } from "@matrixbase/ui/components/badge";
import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { Skeleton } from "@matrixbase/ui/components/skeleton";
import { ArrowLeft, GitCompareArrows } from "lucide-react";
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
        {tCommon("backToMatrixBase")}
      </Link>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {t("title")}
            </h1>
            {result.status === "ok" && result.data.length > 0 && (
              <Badge variant="secondary" className="tabular-nums">
                {t("count", {
                  models: result.data.length,
                  variants: totalVariants,
                })}
              </Badge>
            )}
          </div>
          <p className="mt-2.5 max-w-2xl text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <Link
          href="/compare"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <GitCompareArrows size={14} aria-hidden="true" />
          {t("compareLink")}
        </Link>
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
            <Card className="mt-8 space-y-3 p-6">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-48 w-full" />
            </Card>
          }
        >
          <ModelsCatalog items={result.data} />
        </Suspense>
      ) : null}
    </main>
  );
}
