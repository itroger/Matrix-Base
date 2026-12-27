import {
  type Database,
  dataRevisions,
  dataSources,
  eq,
  revisionEvidence,
  semanticDocuments,
  sql,
} from "@matrix-base/database";
import {
  type CatalogQualityCompleteness,
  CatalogQualityReport,
  type CatalogQualityReport as CatalogQualityReportType,
  type DomainEntityName,
  domainFields,
} from "@matrix-base/schemas";
import { type CatalogService, createCatalogService } from "./catalog-service";
import {
  buildSearchDocuments,
  type MeilisearchClient,
  type SearchDocument,
} from "./search-service";

export interface CatalogQualityService {
  getReport(): Promise<CatalogQualityReportType>;
}

export interface CatalogQualityServiceOptions {
  db: Database;
  catalog?: CatalogService;
  meili?: MeilisearchClient;
  embeddingProviderName?: string;
}

interface EntityAccumulator {
  entity: string;
  records: number;
  fields: {
    field: string;
    optional: boolean;
    present: number;
  }[];
}

interface ActiveHead {
  id: string;
  entity: string;
  recordId: string;
  field: string;
  sourceId: string;
  reviewedAt: Date | null;
}

function toIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function maxIso(values: (string | null)[]): string | null {
  let latest: string | null = null;
  for (const value of values) {
    if (!value) continue;
    if (latest === null || value > latest) latest = value;
  }
  return latest;
}

function ratio(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  return Number((numerator / denominator).toFixed(4));
}

function searchDocFingerprint(doc: {
  type?: unknown;
  recordId?: unknown;
  slug?: unknown;
  title?: unknown;
  subtitle?: unknown;
  summary?: unknown;
  href?: unknown;
  keywords?: unknown;
}): string {
  return JSON.stringify([
    doc.type ?? null,
    doc.recordId ?? null,
    doc.slug ?? null,
    doc.title ?? null,
    doc.subtitle ?? null,
    doc.summary ?? null,
    doc.href ?? null,
    Array.isArray(doc.keywords) ? doc.keywords : [],
  ]);
}

function expectedDocFingerprint(doc: SearchDocument): string {
  return searchDocFingerprint({
    type: doc.type,
    recordId: doc.recordId,
    slug: doc.slug,
    title: doc.title,
    subtitle: doc.subtitle,
    summary: doc.summary,
    href: doc.href,
    keywords: doc.keywords,
  });
}

function extractRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  if (
    typeof result === "object" &&
    result !== null &&
    "rows" in result &&
    Array.isArray((result as { rows?: unknown }).rows)
  ) {
    return (result as { rows: Record<string, unknown>[] }).rows;
  }
  return [];
}

export function createCatalogQualityService(
  options: CatalogQualityServiceOptions,
): CatalogQualityService {
  const { db, meili } = options;
  const catalog = options.catalog ?? createCatalogService(db);

  async function getReport(): Promise<CatalogQualityReportType> {
    const verifiedRows = await db
      .select({
        id: dataRevisions.id,
        entity: dataRevisions.entity,
        recordId: dataRevisions.recordId,
        field: dataRevisions.field,
        sourceId: dataRevisions.sourceId,
        supersedesId: dataRevisions.supersedesId,
        reviewedAt: dataRevisions.reviewedAt,
      })
      .from(dataRevisions)
      .where(eq(dataRevisions.status, "verified"));
    const superseded = new Set<string>();
    for (const row of verifiedRows) {
      if (row.supersedesId) superseded.add(row.supersedesId);
    }
    const activeHeads: ActiveHead[] = verifiedRows
      .filter((row) => !superseded.has(row.id))
      .map((row) => ({
        id: row.id,
        entity: row.entity,
        recordId: row.recordId,
        field: row.field,
        sourceId: row.sourceId,
        reviewedAt:
          row.reviewedAt instanceof Date
            ? row.reviewedAt
            : row.reviewedAt
              ? new Date(row.reviewedAt)
              : null,
      }));
    const headByTarget = new Map<string, ActiveHead>();
    for (const head of activeHeads) {
      headByTarget.set(`${head.entity}|${head.recordId}|${head.field}`, head);
    }

    const completenessByEntity = new Map<string, EntityAccumulator>();
    let publishedFields = 0;
    let fieldsWithVerifiedProvenance = 0;
    let recordsWithFullProvenance = 0;
    let recordsChecked = 0;

    function addRecord(
      entity: DomainEntityName,
      recordId: string,
      record: Record<string, unknown>,
    ) {
      const specs = domainFields(entity).map(([field, schema]) => ({
        field,
        optional: schema.isOptional(),
        present: record[field] !== undefined && record[field] !== null,
      }));
      let acc = completenessByEntity.get(entity);
      if (!acc) {
        acc = {
          entity,
          records: 0,
          fields: specs.map((spec) => ({
            field: spec.field,
            optional: spec.optional,
            present: 0,
          })),
        };
        completenessByEntity.set(entity, acc);
      }
      acc.records += 1;
      recordsChecked += 1;
      let allProvenance = true;
      specs.forEach((spec, index) => {
        if (!spec.present) return;
        const fieldAcc = acc.fields[index];
        if (fieldAcc) fieldAcc.present += 1;
        publishedFields += 1;
        const hasProvenance = headByTarget.has(
          `${entity}|${recordId}|${spec.field}`,
        );
        if (hasProvenance) {
          fieldsWithVerifiedProvenance += 1;
        } else {
          allProvenance = false;
        }
      });
      if (allProvenance) recordsWithFullProvenance += 1;
    }

    const [
      gpus,
      cpus,
      motherboards,
      models,
      benchmarks,
      technologies,
      observations,
    ] = await Promise.all([
      catalog.listCatalogGpus(),
      catalog.listCatalogCpus(),
      catalog.listCatalogMotherboards(),
      catalog.listCatalogModels(),
      catalog.listCatalogBenchmarks(),
      catalog.listCatalogTechnologies(),
      catalog.listCatalogMarketObservations(),
    ]);

    for (const { hardware, specs } of gpus) {
      addRecord("hardware", hardware.id, hardware);
      addRecord("gpuSpecs", hardware.id, specs);
    }
    for (const { hardware, specs } of cpus) {
      addRecord("hardware", hardware.id, hardware);
      addRecord("cpuSpecs", hardware.id, specs);
    }
    for (const { hardware, specs } of motherboards) {
      addRecord("hardware", hardware.id, hardware);
      addRecord("motherboardSpecs", hardware.id, specs);
    }
    for (const { model, variants } of models) {
      addRecord("aiModel", model.id, model);
      for (const { variant } of variants)
        addRecord("modelVariant", variant.id, variant);
    }
    for (const { benchmark, results } of benchmarks) {
      addRecord("benchmark", benchmark.id, benchmark);
      for (const { result } of results)
        addRecord("benchmarkResult", result.id, result);
    }
    for (const record of technologies)
      addRecord("technology", record.id, record);
    for (const record of observations)
      addRecord("marketObservation", record.id, record);

    const completeness: CatalogQualityCompleteness[] = [
      ...completenessByEntity.values(),
    ].map((acc) => {
      const optionalFieldSpecs = acc.fields.filter((field) => field.optional);
      const optionalFields = optionalFieldSpecs.length;
      const populatedOptionalFields = optionalFieldSpecs.reduce(
        (sum, field) => sum + field.present,
        0,
      );
      return {
        entity: acc.entity,
        records: acc.records,
        optionalFields,
        populatedOptionalFields,
        optionalCoverage:
          acc.records === 0
            ? 0
            : optionalFields === 0
              ? 1
              : ratio(populatedOptionalFields, acc.records * optionalFields),
        fields: acc.fields.map((field) => ({
          field: field.field,
          optional: field.optional,
          present: field.present,
          coverage: ratio(field.present, acc.records),
        })),
      };
    });

    // Sources and provenance metadata.
    const sourceRows = await db
      .select({
        id: dataSources.id,
        kind: dataSources.kind,
        retrievedAt: dataSources.retrievedAt,
      })
      .from(dataSources);
    const activeIds = new Set(activeHeads.map((head) => head.id));
    const activeSources = new Set(activeHeads.map((head) => head.sourceId));
    for (const link of await db
      .select({
        revisionId: revisionEvidence.revisionId,
        sourceId: revisionEvidence.sourceId,
      })
      .from(revisionEvidence)) {
      if (activeIds.has(link.revisionId)) activeSources.add(link.sourceId);
    }
    const sourceKindCounts = {
      official: 0,
      independent: 0,
      aggregator: 0,
      community: 0,
    };
    for (const source of sourceRows) {
      sourceKindCounts[source.kind] += 1;
    }
    const latestSourceRetrievedAt = maxIso(
      sourceRows.map((source) => toIso(source.retrievedAt)),
    );
    const latestVerifiedAt = maxIso(
      verifiedRows.map((row) => toIso(row.reviewedAt)),
    );

    // Published update timestamps per entity table.
    const freshnessResult = await db.execute(sql`
      SELECT 'hardware' AS entity, max(updated_at) AS latest FROM hardware
      UNION ALL SELECT 'gpuSpecs', max(updated_at) FROM gpu_specs
      UNION ALL SELECT 'motherboardSpecs', max(updated_at) FROM motherboard_specs
      UNION ALL SELECT 'aiModel', max(updated_at) FROM ai_models
      UNION ALL SELECT 'modelVariant', max(updated_at) FROM model_variants
      UNION ALL SELECT 'benchmark', max(updated_at) FROM benchmarks
      UNION ALL SELECT 'benchmarkResult', max(created_at) FROM benchmark_results
      UNION ALL SELECT 'technology', max(updated_at) FROM technologies
      UNION ALL SELECT 'marketObservation', max(updated_at) FROM market_observations
    `);
    const byEntity = extractRows(freshnessResult).map((row) => ({
      entity: String(row.entity ?? "unknown"),
      latestPublishedAt: toIso(row.latest),
    }));
    const latestPublishedAt = maxIso(
      byEntity.map((entry) => entry.latestPublishedAt),
    );

    const expectedDocuments = buildSearchDocuments({
      gpus,
      cpus,
      motherboards,
      models,
      technologies,
      marketObservations: observations,
    });

    let searchIndex:
      | {
          exists: boolean;
          inSync: boolean;
          expectedDocuments: number;
          indexedDocuments: number;
          missingCount: number;
          extraCount: number;
          contentMismatchCount: number;
          missingIds: string[];
          extraIds: string[];
          contentMismatchIds: string[];
        }
      | undefined;
    if (meili) {
      const snapshot = await meili.inspectIndex();
      const expectedById = new Map(
        expectedDocuments.map((doc) => [doc.id, expectedDocFingerprint(doc)]),
      );
      const actualById = new Map(
        snapshot.documents
          .filter((doc) => typeof doc.id === "string")
          .map((doc) => [String(doc.id), doc]),
      );
      const missingIds = [...expectedById.keys()]
        .filter((id) => !actualById.has(id))
        .sort();
      const extraIds = [...actualById.keys()]
        .filter((id) => !expectedById.has(id))
        .sort();
      const contentMismatchIds = [...expectedById.entries()]
        .filter(([id, fingerprint]) => {
          const actual = actualById.get(id);
          return (
            actual !== undefined && searchDocFingerprint(actual) !== fingerprint
          );
        })
        .map(([id]) => id)
        .sort();
      searchIndex = {
        exists: snapshot.exists,
        inSync:
          snapshot.exists &&
          missingIds.length === 0 &&
          extraIds.length === 0 &&
          contentMismatchIds.length === 0,
        expectedDocuments: expectedDocuments.length,
        indexedDocuments: snapshot.documents.length,
        missingCount: missingIds.length,
        extraCount: extraIds.length,
        contentMismatchCount: contentMismatchIds.length,
        missingIds: missingIds.slice(0, 20),
        extraIds: extraIds.slice(0, 20),
        contentMismatchIds: contentMismatchIds.slice(0, 20),
      };
    }

    const semanticRows = await db
      .select({
        id: semanticDocuments.id,
        model: semanticDocuments.embeddingModel,
      })
      .from(semanticDocuments);
    const expectedIds = new Set(expectedDocuments.map((doc) => doc.id));
    const indexedIds = new Set(semanticRows.map((row) => row.id));
    const semanticMissingIds = [...expectedIds]
      .filter((id) => !indexedIds.has(id))
      .sort();
    const semanticExtraIds = [...indexedIds]
      .filter((id) => !expectedIds.has(id))
      .sort();
    const indexedModels = [
      ...new Set(semanticRows.map((row) => row.model)),
    ].sort();
    const configuredModel = options.embeddingProviderName ?? null;
    const modelMatches =
      configuredModel !== null &&
      indexedModels.every((model) => model === configuredModel);
    const semanticIndex = {
      inSync:
        semanticMissingIds.length === 0 &&
        semanticExtraIds.length === 0 &&
        modelMatches,
      expectedDocuments: expectedDocuments.length,
      indexedDocuments: semanticRows.length,
      configuredModel,
      indexedModels,
      modelMatches,
      missingCount: semanticMissingIds.length,
      extraCount: semanticExtraIds.length,
      missingIds: semanticMissingIds.slice(0, 20),
      extraIds: semanticExtraIds.slice(0, 20),
    };

    return CatalogQualityReport.parse({
      generatedAt: new Date().toISOString(),
      published: {
        gpus: gpus.length,
        motherboards: motherboards.length,
        aiModels: models.length,
        modelVariants: models.reduce(
          (sum, item) => sum + item.variants.length,
          0,
        ),
        benchmarks: benchmarks.length,
        benchmarkResults: benchmarks.reduce(
          (sum, item) => sum + item.results.length,
          0,
        ),
        technologies: technologies.length,
        marketObservations: observations.length,
      },
      completeness,
      provenance: {
        publishedFields,
        fieldsWithVerifiedProvenance,
        coverage: ratio(fieldsWithVerifiedProvenance, publishedFields),
        recordsWithFullProvenance,
        recordsChecked,
        activeVerifiedRevisions: activeHeads.length,
        sources: {
          total: sourceRows.length,
          ...sourceKindCounts,
          referencedByActiveRevisions: activeSources.size,
        },
      },
      freshness: {
        latestPublishedAt,
        latestVerifiedAt,
        latestSourceRetrievedAt,
        byEntity,
      },
      ...(searchIndex ? { searchIndex } : {}),
      semanticIndex,
    });
  }

  return { getReport };
}
