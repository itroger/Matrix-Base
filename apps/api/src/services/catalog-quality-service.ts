import {
  type Database,
  dataRevisions,
  dataSources,
  eq,
  semanticDocuments,
  sql,
} from "@matrix-base/database";
import {
  type CatalogQualityCompleteness,
  CatalogQualityReport,
  type CatalogQualityReport as CatalogQualityReportType,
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

interface FieldSpec {
  field: string;
  optional: boolean;
  present: boolean;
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

    function addRecord(entity: string, recordId: string, specs: FieldSpec[]) {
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

    const [gpus, motherboards, models, benchmarks, technologies, observations] =
      await Promise.all([
        catalog.listCatalogGpus(),
        catalog.listCatalogMotherboards(),
        catalog.listCatalogModels(),
        catalog.listCatalogBenchmarks(),
        catalog.listCatalogTechnologies(),
        catalog.listCatalogMarketObservations(),
      ]);

    for (const { hardware, specs } of gpus) {
      addRecord("hardware", hardware.id, [
        { field: "name", optional: false, present: Boolean(hardware.name) },
        { field: "slug", optional: false, present: Boolean(hardware.slug) },
        {
          field: "manufacturerId",
          optional: false,
          present: Boolean(hardware.manufacturerId),
        },
        { field: "kind", optional: false, present: Boolean(hardware.kind) },
        {
          field: "releasedOn",
          optional: true,
          present: hardware.releasedOn !== undefined,
        },
      ]);
      addRecord("gpuSpecs", hardware.id, [
        {
          field: "architectureId",
          optional: false,
          present: Boolean(specs.architectureId),
        },
        {
          field: "memoryBytes",
          optional: false,
          present: specs.memoryBytes !== undefined,
        },
        {
          field: "memoryType",
          optional: false,
          present: Boolean(specs.memoryType),
        },
        {
          field: "busWidthBits",
          optional: true,
          present: specs.busWidthBits !== undefined,
        },
        {
          field: "bandwidthGBps",
          optional: true,
          present: specs.bandwidthGBps !== undefined,
        },
        {
          field: "baseClockMHz",
          optional: true,
          present: specs.baseClockMHz !== undefined,
        },
        {
          field: "boostClockMHz",
          optional: true,
          present: specs.boostClockMHz !== undefined,
        },
        {
          field: "boardPowerW",
          optional: true,
          present: specs.boardPowerW !== undefined,
        },
        {
          field: "shaderCores",
          optional: true,
          present: specs.shaderCores !== undefined,
        },
        {
          field: "cpuCoreBreakdown",
          optional: true,
          present: specs.cpuCoreBreakdown !== undefined,
        },
      ]);
    }

    for (const { hardware, specs } of motherboards) {
      addRecord("hardware", hardware.id, [
        { field: "name", optional: false, present: Boolean(hardware.name) },
        { field: "slug", optional: false, present: Boolean(hardware.slug) },
        {
          field: "manufacturerId",
          optional: false,
          present: Boolean(hardware.manufacturerId),
        },
        { field: "kind", optional: false, present: Boolean(hardware.kind) },
        {
          field: "releasedOn",
          optional: true,
          present: hardware.releasedOn !== undefined,
        },
      ]);
      addRecord("motherboardSpecs", hardware.id, [
        {
          field: "platform",
          optional: false,
          present: Boolean(specs.platform),
        },
        { field: "series", optional: false, present: Boolean(specs.series) },
        { field: "chipset", optional: false, present: Boolean(specs.chipset) },
        { field: "socket", optional: false, present: Boolean(specs.socket) },
        {
          field: "formFactor",
          optional: false,
          present: Boolean(specs.formFactor),
        },
        { field: "memory", optional: false, present: Boolean(specs.memory) },
        {
          field: "m2Slots",
          optional: false,
          present: specs.m2Slots !== undefined,
        },
        {
          field: "networking",
          optional: false,
          present: Boolean(specs.networking),
        },
      ]);
    }

    for (const { model, variants } of models) {
      addRecord("aiModel", model.id, [
        { field: "name", optional: false, present: Boolean(model.name) },
        { field: "slug", optional: false, present: Boolean(model.slug) },
        {
          field: "developer",
          optional: false,
          present: Boolean(model.developer),
        },
      ]);
      for (const { variant } of variants) {
        addRecord("modelVariant", variant.id, [
          { field: "name", optional: false, present: Boolean(variant.name) },
          { field: "slug", optional: false, present: Boolean(variant.slug) },
          {
            field: "modelId",
            optional: false,
            present: Boolean(variant.modelId),
          },
          {
            field: "parameters",
            optional: true,
            present: variant.parameters !== undefined,
          },
          {
            field: "precision",
            optional: true,
            present: variant.precision !== undefined,
          },
          {
            field: "contextTokens",
            optional: true,
            present: variant.contextTokens !== undefined,
          },
          {
            field: "releasedAt",
            optional: true,
            present: variant.releasedAt !== undefined,
          },
          {
            field: "openSource",
            optional: true,
            present: variant.openSource !== undefined,
          },
          {
            field: "architecture",
            optional: true,
            present: variant.architecture !== undefined,
          },
          {
            field: "inputModalities",
            optional: true,
            present: variant.inputModalities !== undefined,
          },
          {
            field: "outputModalities",
            optional: true,
            present: variant.outputModalities !== undefined,
          },
        ]);
      }
    }

    for (const { benchmark, results } of benchmarks) {
      addRecord("benchmark", benchmark.id, [
        { field: "name", optional: false, present: Boolean(benchmark.name) },
        { field: "slug", optional: false, present: Boolean(benchmark.slug) },
        {
          field: "version",
          optional: false,
          present: Boolean(benchmark.version),
        },
        {
          field: "metric",
          optional: false,
          present: Boolean(benchmark.metric),
        },
        { field: "unit", optional: false, present: Boolean(benchmark.unit) },
        {
          field: "higherIsBetter",
          optional: false,
          present: typeof benchmark.higherIsBetter === "boolean",
        },
      ]);
      for (const entry of results) {
        const result = entry.result;
        addRecord("benchmarkResult", result.id, [
          {
            field: "benchmarkId",
            optional: false,
            present: Boolean(result.benchmarkId),
          },
          {
            field: "hardwareId",
            optional: false,
            present: Boolean(result.hardwareId),
          },
          {
            field: "variantId",
            optional: true,
            present: result.variantId !== undefined,
          },
          {
            field: "value",
            optional: false,
            present: Number.isFinite(result.value),
          },
          {
            field: "scope",
            optional: false,
            present: Boolean(result.scope),
          },
          {
            field: "environment",
            optional: false,
            present: Boolean(result.environment),
          },
          {
            field: "observedAt",
            optional: false,
            present: Boolean(result.observedAt),
          },
        ]);
      }
    }

    for (const technology of technologies) {
      addRecord("technology", technology.id, [
        { field: "name", optional: false, present: Boolean(technology.name) },
        { field: "slug", optional: false, present: Boolean(technology.slug) },
        {
          field: "category",
          optional: false,
          present: Boolean(technology.category),
        },
        {
          field: "summary",
          optional: false,
          present: Boolean(technology.summary),
        },
      ]);
    }
    for (const observation of observations) {
      addRecord("marketObservation", observation.id, [
        {
          field: "title",
          optional: false,
          present: Boolean(observation.title),
        },
        { field: "slug", optional: false, present: Boolean(observation.slug) },
        {
          field: "topic",
          optional: false,
          present: Boolean(observation.topic),
        },
        {
          field: "summary",
          optional: false,
          present: Boolean(observation.summary),
        },
        { field: "body", optional: false, present: Boolean(observation.body) },
        {
          field: "analyst",
          optional: false,
          present: Boolean(observation.analyst),
        },
        {
          field: "observedOn",
          optional: false,
          present: Boolean(observation.observedOn),
        },
      ]);
    }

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
          referencedByActiveRevisions: new Set(
            activeHeads.map((head) => head.sourceId),
          ).size,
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
