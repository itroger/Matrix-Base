import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SearchWorkbench } from "../../components/search-workbench";
import { fetchSearch, fetchSemanticSearch } from "../../lib/api";

export const dynamic = "force-dynamic";

type SearchPageParams = {
  q?: string | string[];
  type?: string | string[];
  mode?: string | string[];
};

const VALID_TYPES = [
  "hardware",
  "aiModel",
  "benchmark",
  "technology",
  "article",
  "marketObservation",
] as const;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchPageParams>;
}) {
  const t = await getTranslations("Search");
  const tCommon = await getTranslations("Common");
  const params = await searchParams;
  const initialQuery = firstParam(params.q).trim().slice(0, 200);
  const typeParam = firstParam(params.type);
  const initialType = (VALID_TYPES as readonly string[]).includes(typeParam)
    ? (typeParam as (typeof VALID_TYPES)[number])
    : "all";
  const initialMode =
    firstParam(params.mode) === "semantic"
      ? ("semantic" as const)
      : ("keyword" as const);
  const initialResult = initialQuery
    ? initialMode === "semantic"
      ? await fetchSemanticSearch({
          q: initialQuery,
          type: initialType,
          limit: 20,
          offset: 0,
        })
      : await fetchSearch({
          q: initialQuery,
          type: initialType,
          limit: 20,
          offset: 0,
        })
    : undefined;

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        {tCommon("backToMatrixBase")}
      </Link>
      <div className="mt-10">
        <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {t("description")}
        </p>
      </div>
      <Suspense
        fallback={
          <Card className="mt-8 p-8 text-sm text-muted-foreground">
            {t("loading")}
          </Card>
        }
      >
        <SearchWorkbench
          initialQuery={initialQuery}
          initialType={initialType}
          initialMode={initialMode}
          initialResult={initialResult}
        />
      </Suspense>
    </main>
  );
}
