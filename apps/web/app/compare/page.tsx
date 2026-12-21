import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { Skeleton } from "@matrixbase/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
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
        <p className="mt-2.5 max-w-3xl text-muted-foreground">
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
            <Card className="mt-8 space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-48 w-full" />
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
