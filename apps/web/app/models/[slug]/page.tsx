import type { DataRevision } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  fetchCatalogModelBySlug,
  fetchVerifiedRevisions,
  formatContextTokens,
  formatParameters,
} from "../../../lib/api";

export const dynamic = "force-dynamic";

function RevisionMeta({ rev }: { rev: DataRevision | undefined }) {
  if (!rev) return null;
  return (
    <div className="mt-1 text-xs text-muted-foreground">
      <span>
        Source ({rev.source.kind}): {rev.source.publisher} —{" "}
        {rev.source.locator}
      </span>
      {" · "}
      <span>
        Raw: {rev.rawValue}
        {rev.rawUnit ? ` ${rev.rawUnit}` : ""}
      </span>
      {" · "}
      <a
        href={rev.source.url}
        target="_blank"
        rel="noreferrer"
        className="text-primary underline-offset-2 hover:underline"
      >
        Reference
      </a>
    </div>
  );
}

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await fetchCatalogModelBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12">
        <Link href="/models" className="text-sm font-medium text-primary">
          ← AI Models
        </Link>
        <Card className="mt-8 p-8">
          <h1 className="text-xl font-semibold">
            Catalog service is currently unavailable
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Unable to load AI model records from the MatrixBase API.
          </p>
        </Card>
      </main>
    );
  }

  const { model, variants, provenance } = result.data;

  const [modelRevisions, ...variantRevisionLists] = await Promise.all([
    fetchVerifiedRevisions("aiModel", model.id),
    ...variants.map(({ variant }) =>
      fetchVerifiedRevisions("modelVariant", variant.id),
    ),
  ]);

  const modelRevById = new Map<string, DataRevision>(
    modelRevisions.map((rev) => [rev.id, rev]),
  );

  const variantRevById = new Map<string, DataRevision>();
  for (const list of variantRevisionLists) {
    for (const rev of list) {
      variantRevById.set(rev.id, rev);
    }
  }

  const modelNameRev = provenance?.name
    ? modelRevById.get(provenance.name)
    : undefined;
  const developerRev = provenance?.developer
    ? modelRevById.get(provenance.developer)
    : undefined;

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <Link href="/models" className="text-sm font-medium text-primary">
        ← AI Models
      </Link>

      <header className="mt-8">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {model.developer} · AI Model
        </p>
        <h1 className="mt-1 text-4xl font-bold tracking-tight">{model.name}</h1>
        <RevisionMeta rev={modelNameRev ?? developerRev} />
      </header>

      <section aria-label="Model Variants" className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold">
          Published Variants ({variants.length})
        </h2>

        {variants.length === 0 ? (
          <Card className="p-6 text-sm text-muted-foreground">
            No published variants for this model yet.
          </Card>
        ) : (
          variants.map(({ variant, provenance: vProv }) => {
            const fields: { key: string; label: string; display: string }[] = [
              {
                key: "parameters",
                label: "Parameters",
                display: formatParameters(variant.parameters),
              },
              {
                key: "precision",
                label: "Weight Precision",
                display: variant.precision ?? "Not published",
              },
              {
                key: "contextTokens",
                label: "Context Window",
                display: formatContextTokens(variant.contextTokens),
              },
            ];

            return (
              <Card key={variant.id} className="overflow-hidden">
                <div className="border-b border-border px-6 py-4">
                  <h3 className="text-base font-semibold">{variant.name}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    slug: {variant.slug}
                  </p>
                </div>
                <dl className="divide-y divide-border">
                  {fields.map(({ key, label, display }) => {
                    const revId = vProv?.[key];
                    const rev = revId ? variantRevById.get(revId) : undefined;
                    return (
                      <div
                        key={key}
                        className="grid gap-2 px-6 py-4 sm:grid-cols-3 sm:items-start"
                      >
                        <dt className="text-sm font-medium text-muted-foreground">
                          {label}
                        </dt>
                        <dd className="sm:col-span-2">
                          <div className="text-sm font-semibold">{display}</div>
                          <RevisionMeta rev={rev} />
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </Card>
            );
          })
        )}
      </section>
    </main>
  );
}
