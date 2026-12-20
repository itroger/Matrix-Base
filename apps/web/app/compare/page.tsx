import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CompareWorkbench } from "../../components/compare-workbench";
import { fetchCatalogGpus, fetchCatalogModels } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function ComparePage() {
  const t = await getTranslations("Compare");
  const [gpus, models] = await Promise.all([
    fetchCatalogGpus(),
    fetchCatalogModels(),
  ]);
  const gpusUnavailable = gpus.status === "unavailable";
  const modelsUnavailable = models.status === "unavailable";

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        {t("back")}
      </Link>
      <div className="mt-10">
        <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          {t("description")}
        </p>
      </div>

      {gpusUnavailable && modelsUnavailable ? (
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
          <CompareWorkbench
            gpus={gpus.status === "ok" ? gpus.data : []}
            models={models.status === "ok" ? models.data : []}
            gpusUnavailable={gpusUnavailable}
            modelsUnavailable={modelsUnavailable}
          />
        </Suspense>
      )}
    </main>
  );
}
