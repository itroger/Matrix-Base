import { createDatabase } from "@matrix-base/database";
import { CatalogQualityReport } from "@matrix-base/schemas";
import { createCatalogQualityService } from "./services/catalog-quality-service";
import { createEmbeddingProviderFromEnv } from "./services/embedding-service";
import { createMeilisearchClient } from "./services/search-service";

const json = process.argv.includes("--json");
const strict = process.argv.includes("--strict");
const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for data:audit");
}

const database = createDatabase(connectionString);
function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

try {
  const provider = createEmbeddingProviderFromEnv();
  const meili = Bun.env.MEILI_URL
    ? createMeilisearchClient({
        baseUrl: Bun.env.MEILI_URL,
        ...(Bun.env.MEILI_MASTER_KEY
          ? { apiKey: Bun.env.MEILI_MASTER_KEY }
          : {}),
        ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
      })
    : undefined;
  const quality = createCatalogQualityService({
    db: database.db,
    ...(meili ? { meili } : {}),
    embeddingProviderName: provider.name,
  });
  const report = CatalogQualityReport.parse(await quality.getReport());

  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log("Matrix-Base catalog data quality report");
    console.log(`Generated: ${report.generatedAt}`);
    console.log(
      `Published: GPUs=${report.published.gpus}, motherboards=${report.published.motherboards}, AI models=${report.published.aiModels} (variants=${report.published.modelVariants}), benchmarks=${report.published.benchmarks} (results=${report.published.benchmarkResults}), technologies=${report.published.technologies}, market observations=${report.published.marketObservations}`,
    );
    console.log("\nCompleteness:");
    for (const entity of report.completeness) {
      const optionalDetail =
        entity.optionalFields === 0
          ? "no optional fields"
          : `${entity.populatedOptionalFields}/${entity.records * entity.optionalFields} optional values present (${percent(entity.optionalCoverage)})`;
      console.log(
        `- ${entity.entity}: records=${entity.records}; ${optionalDetail}`,
      );
      console.log(
        `  fields: ${entity.fields
          .map(
            (field) =>
              `${field.field}${field.optional ? "?" : ""} ${field.present}/${entity.records} (${percent(field.coverage)})`,
          )
          .join(", ")}`,
      );
    }
    console.log("\nProvenance & sources:");
    console.log(
      `- Published fields with verified provenance: ${report.provenance.fieldsWithVerifiedProvenance}/${report.provenance.publishedFields} (${percent(report.provenance.coverage)})`,
    );
    console.log(
      `- Records with full field provenance: ${report.provenance.recordsWithFullProvenance}/${report.provenance.recordsChecked}`,
    );
    console.log(
      `- Active verified revision heads: ${report.provenance.activeVerifiedRevisions}`,
    );
    console.log(
      `- Sources: total=${report.provenance.sources.total} (official=${report.provenance.sources.official}, independent=${report.provenance.sources.independent}, aggregator=${report.provenance.sources.aggregator}, community=${report.provenance.sources.community}); referenced by active revisions=${report.provenance.sources.referencedByActiveRevisions}`,
    );
    console.log("\nFreshness:");
    console.log(
      `- Latest published record update: ${report.freshness.latestPublishedAt ?? "none"}`,
    );
    console.log(
      `- Latest verified revision: ${report.freshness.latestVerifiedAt ?? "none"}`,
    );
    console.log(
      `- Latest source retrieval: ${report.freshness.latestSourceRetrievedAt ?? "none"}`,
    );
    console.log(
      `- Per entity: ${report.freshness.byEntity
        .map((entry) => `${entry.entity}=${entry.latestPublishedAt ?? "none"}`)
        .join(", ")}`,
    );
    console.log("\nDerived index consistency:");
    if (report.searchIndex) {
      console.log(
        `- Meilisearch: inSync=${report.searchIndex.inSync}, exists=${report.searchIndex.exists}, expected=${report.searchIndex.expectedDocuments}, indexed=${report.searchIndex.indexedDocuments}, missing=${report.searchIndex.missingCount}, extra=${report.searchIndex.extraCount}, contentMismatches=${report.searchIndex.contentMismatchCount}`,
      );
      if (report.searchIndex.missingIds.length > 0) {
        console.log(
          `  missing sample: ${report.searchIndex.missingIds.join(", ")}`,
        );
      }
      if (report.searchIndex.extraIds.length > 0) {
        console.log(
          `  extra sample: ${report.searchIndex.extraIds.join(", ")}`,
        );
      }
      if (report.searchIndex.contentMismatchIds.length > 0) {
        console.log(
          `  mismatch sample: ${report.searchIndex.contentMismatchIds.join(", ")}`,
        );
      }
    } else {
      console.log("- Meilisearch: not configured (MEILI_URL unset)");
    }
    if (report.semanticIndex) {
      const semantic = report.semanticIndex;
      console.log(
        `- Semantic pgvector: inSync=${semantic.inSync}, expected=${semantic.expectedDocuments}, indexed=${semantic.indexedDocuments}, configuredModel=${semantic.configuredModel ?? "none"}, indexedModels=${semantic.indexedModels.join(", ") || "none"}, modelMatches=${semantic.modelMatches}, missing=${semantic.missingCount}, extra=${semantic.extraCount}`,
      );
    } else {
      console.log("- Semantic pgvector: unavailable");
    }
  }

  if (strict) {
    const failures: string[] = [];
    if (report.searchIndex && !report.searchIndex.inSync) {
      failures.push("Meilisearch index is out of sync with published records");
    }
    if (!report.semanticIndex?.inSync) {
      failures.push(
        "Semantic pgvector index is out of sync with published records or configured embedding provider",
      );
    }
    if (
      report.published.gpus === 0 &&
      report.published.aiModels === 0 &&
      report.published.benchmarks === 0
    ) {
      failures.push("No published GPU, AI model or benchmark records");
    }
    if (failures.length > 0) {
      console.error("\nStrict data audit FAILED:");
      for (const failure of failures) console.error(`- ${failure}`);
      process.exitCode = 1;
    } else {
      console.log("\nStrict data audit PASSED");
    }
  }
} finally {
  await database.close();
}
