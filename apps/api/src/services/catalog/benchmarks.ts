import type { Database } from "@matrix-base/database";
import {
  aiModels,
  and,
  benchmarkResults,
  benchmarks,
  dataRevisions,
  desc,
  eq,
  hardware,
  inArray,
  manufacturers,
  modelVariants,
} from "@matrix-base/database";
import type { CatalogBenchmarkResultEntry } from "@matrix-base/schemas";
import { ServiceError } from "../../errors";
import { project, type RevisionRow, resolveVerifiedHeads } from "./shared";

function benchmarkEntry(row: {
  result: typeof benchmarkResults.$inferSelect;
  hardware: typeof hardware.$inferSelect;
  manufacturer: typeof manufacturers.$inferSelect;
  model: typeof aiModels.$inferSelect | null;
  variant: typeof modelVariants.$inferSelect | null;
}): CatalogBenchmarkResultEntry {
  return {
    result: project("benchmarkResult", {
      ...row.result,
      observedAt: row.result.observedAt.toISOString(),
    }),
    hardware: project("hardware", row.hardware),
    manufacturer: project("manufacturer", row.manufacturer),
    ...(row.variant ? { variant: project("modelVariant", row.variant) } : {}),
    ...(row.model ? { model: project("aiModel", row.model) } : {}),
  };
}
export function createBenchmarkCatalog(db: Database) {
  return {
    async listCatalogBenchmarks() {
      const benchmarkRows = await db
        .select()
        .from(benchmarks)
        .orderBy(benchmarks.name, benchmarks.version, benchmarks.slug);

      if (benchmarkRows.length === 0) {
        return [];
      }

      const resultRows = await db
        .select({
          result: benchmarkResults,
          hardware,
          manufacturer: manufacturers,
          variant: modelVariants,
          model: aiModels,
        })
        .from(benchmarkResults)
        .innerJoin(hardware, eq(benchmarkResults.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .leftJoin(
          modelVariants,
          eq(benchmarkResults.variantId, modelVariants.id),
        )
        .leftJoin(aiModels, eq(modelVariants.modelId, aiModels.id))
        .orderBy(desc(benchmarkResults.observedAt), benchmarkResults.id);

      const resultsByBenchmark = new Map<
        string,
        CatalogBenchmarkResultEntry[]
      >();
      for (const row of resultRows) {
        const list = resultsByBenchmark.get(row.result.benchmarkId) ?? [];
        list.push({
          ...benchmarkEntry(row),
        });
        resultsByBenchmark.set(row.result.benchmarkId, list);
      }

      return benchmarkRows.map((benchmark) => ({
        benchmark: project("benchmark", benchmark),
        results: resultsByBenchmark.get(benchmark.id) ?? [],
      }));
    },

    async getCatalogBenchmarkBySlug(slug: string) {
      const [benchmark] = await db
        .select()
        .from(benchmarks)
        .where(eq(benchmarks.slug, slug));

      if (!benchmark) {
        throw new ServiceError(
          404,
          "BENCHMARK_NOT_FOUND",
          "Benchmark record not found",
        );
      }

      const resultRows = await db
        .select({
          result: benchmarkResults,
          hardware,
          manufacturer: manufacturers,
          variant: modelVariants,
          model: aiModels,
        })
        .from(benchmarkResults)
        .innerJoin(hardware, eq(benchmarkResults.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .leftJoin(
          modelVariants,
          eq(benchmarkResults.variantId, modelVariants.id),
        )
        .leftJoin(aiModels, eq(modelVariants.modelId, aiModels.id))
        .where(eq(benchmarkResults.benchmarkId, benchmark.id))
        .orderBy(desc(benchmarkResults.observedAt), benchmarkResults.id);

      const verifiedBenchmarkRevisions = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "benchmark"),
            eq(dataRevisions.recordId, benchmark.id),
            eq(dataRevisions.status, "verified"),
          ),
        );

      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(
        verifiedBenchmarkRevisions,
      )) {
        provenance[field] = rev.id;
      }

      const resultIds = resultRows.map((r) => r.result.id);
      const resultProvenanceMap = new Map<string, Record<string, string>>();
      if (resultIds.length > 0) {
        const verifiedResultRevisions = await db
          .select()
          .from(dataRevisions)
          .where(
            and(
              eq(dataRevisions.entity, "benchmarkResult"),
              inArray(dataRevisions.recordId, resultIds),
              eq(dataRevisions.status, "verified"),
            ),
          );

        const byRecord = new Map<string, RevisionRow[]>();
        for (const rev of verifiedResultRevisions) {
          const group = byRecord.get(rev.recordId) ?? [];
          group.push(rev);
          byRecord.set(rev.recordId, group);
        }
        for (const [recId, revs] of byRecord) {
          const map: Record<string, string> = {};
          for (const [field, rev] of resolveVerifiedHeads(revs)) {
            map[field] = rev.id;
          }
          resultProvenanceMap.set(recId, map);
        }
      }

      return {
        benchmark: project("benchmark", benchmark),
        results: resultRows.map((row) => ({
          ...benchmarkEntry(row),
          provenance: resultProvenanceMap.get(row.result.id) ?? {},
        })),
        provenance,
      };
    },
  };
}

export type BenchmarkCatalogOperations = ReturnType<
  typeof createBenchmarkCatalog
>;
