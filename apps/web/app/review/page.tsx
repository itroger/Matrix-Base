import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ReviewWorkbench } from "../../components/review-workbench";
import { fetchAllRevisions } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const t = await getTranslations("Review");
  const tCommon = await getTranslations("Common");
  const result = await fetchAllRevisions();

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        {tCommon("backToMatrixBase")}
      </Link>
      <div className="mt-10">
        <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">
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
      ) : (
        <Suspense
          fallback={
            <Card className="mt-8 p-8 text-sm text-muted-foreground">
              {t("loading")}
            </Card>
          }
        >
          <ReviewWorkbench initialRevisions={result.data} />
        </Suspense>
      )}
    </main>
  );
}
