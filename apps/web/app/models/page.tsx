import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { Suspense } from "react";
import { ModelsCatalog } from "../../components/models-catalog";
import { fetchCatalogModels } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function ModelsPage() {
  const result = await fetchCatalogModels();

  const totalVariants =
    result.status === "ok"
      ? result.data.reduce((sum, item) => sum + item.variants.length, 0)
      : 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        ← MatrixBase
      </Link>
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">AI Models</h1>
          <p className="mt-3 text-muted-foreground">
            Verified AI model families, parameter counts, precision, and context
            windows with field-level source provenance.
          </p>
        </div>
        {result.status === "ok" && result.data.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {result.data.length} {result.data.length === 1 ? "model" : "models"}{" "}
            · {totalVariants} {totalVariants === 1 ? "variant" : "variants"}
          </p>
        )}
      </div>

      {result.status === "unavailable" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">
            Catalog service is currently unavailable
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Could not reach the MatrixBase API. Start the API and PostgreSQL
            services to browse published AI models.
          </p>
        </Card>
      ) : result.status === "ok" && result.data.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">No published models yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Verified AI model and variant records will appear here once source
            revisions are reviewed and published.
          </p>
        </Card>
      ) : result.status === "ok" ? (
        <Suspense
          fallback={
            <Card className="mt-8 p-8 text-sm text-muted-foreground">
              Loading models table…
            </Card>
          }
        >
          <ModelsCatalog items={result.data} />
        </Suspense>
      ) : null}
    </main>
  );
}
