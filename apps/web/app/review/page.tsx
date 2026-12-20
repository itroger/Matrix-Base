import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { Suspense } from "react";
import { ReviewWorkbench } from "../../components/review-workbench";
import { fetchAllRevisions } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const result = await fetchAllRevisions();

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        ← MatrixBase
      </Link>
      <div className="mt-10">
        <h1 className="text-4xl font-bold tracking-tight">Review Workbench</h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          Inspect field-level source claims, compare competing revisions against
          active verified heads, make terminal review decisions, and atomically
          publish catalog records.
        </p>
      </div>

      {result.status !== "ok" ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">
            Catalog service is currently unavailable
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Could not reach the MatrixBase API. Start the API and PostgreSQL
            services to open the review workbench.
          </p>
        </Card>
      ) : (
        <Suspense
          fallback={
            <Card className="mt-8 p-8 text-sm text-muted-foreground">
              Loading review workbench…
            </Card>
          }
        >
          <ReviewWorkbench initialRevisions={result.data} />
        </Suspense>
      )}
    </main>
  );
}
