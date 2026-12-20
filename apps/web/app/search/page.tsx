import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { Suspense } from "react";
import { SearchWorkbench } from "../../components/search-workbench";
import { fetchSearch } from "../../lib/api";

export const dynamic = "force-dynamic";

type SearchPageParams = {
  q?: string | string[];
  type?: string | string[];
};

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchPageParams>;
}) {
  const params = await searchParams;
  const initialQuery = firstParam(params.q).trim().slice(0, 200);
  const typeParam = firstParam(params.type);
  const initialType =
    typeParam === "hardware" ||
    typeParam === "aiModel" ||
    typeParam === "benchmark"
      ? typeParam
      : "all";
  const initialResult = initialQuery
    ? await fetchSearch({
        q: initialQuery,
        type: initialType,
        limit: 20,
        offset: 0,
      })
    : undefined;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        ← MatrixBase
      </Link>
      <div className="mt-10">
        <h1 className="text-4xl font-bold tracking-tight">Search</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Full-text search across verified hardware, AI models, and benchmark
          records published in MatrixBase.
        </p>
      </div>
      <Suspense
        fallback={
          <Card className="mt-8 p-8 text-sm text-muted-foreground">
            Loading search…
          </Card>
        }
      >
        <SearchWorkbench
          initialQuery={initialQuery}
          initialType={initialType}
          initialResult={initialResult}
        />
      </Suspense>
    </main>
  );
}
