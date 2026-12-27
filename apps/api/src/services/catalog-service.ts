import {
  aiModels,
  and,
  architectures,
  articles,
  benchmarkResults,
  benchmarks,
  cpuSpecs,
  type Database,
  dataRevisions,
  dataSources,
  desc,
  eq,
  gpuSpecs,
  hardware,
  hardwarePartnerVariants,
  inArray,
  manufacturers,
  marketObservations,
  modelVariants,
  sql,
  technologies,
} from "@matrixbase/database";
import {
  type Article,
  type CatalogArticleItem,
  type CatalogBenchmarkItem,
  type CatalogBenchmarkResultEntry,
  type CatalogCpuItem,
  type CatalogGpuItem,
  type CatalogMarketObservationItem,
  type CatalogModelItem,
  type CatalogTechnologyItem,
  type CreateRevisionRequest,
  type DataRevision,
  type DomainEntityName,
  domainEntities,
  type MarketObservation,
  type PublishRecordResponse,
  type ReviewDecisionRequest,
  type RevisionQuery,
  type Technology,
} from "@matrixbase/schemas";
import type { AuthenticatedActor } from "../auth";
import { mapDatabaseError, ServiceError } from "../errors";

export interface CatalogService {
  submitRevision(input: CreateRevisionRequest): Promise<DataRevision>;
  reviewRevision(
    revisionId: string,
    decision: ReviewDecisionRequest,
    reviewer: AuthenticatedActor,
  ): Promise<DataRevision>;
  publishRecord(
    entity: DomainEntityName,
    recordId: string,
  ): Promise<PublishRecordResponse>;
  listRevisions(query: RevisionQuery): Promise<DataRevision[]>;
  getRevision(revisionId: string): Promise<DataRevision>;
  listCatalogGpus(): Promise<CatalogGpuItem[]>;
  getCatalogGpuBySlug(slug: string): Promise<CatalogGpuItem>;
  listCatalogCpus(): Promise<CatalogCpuItem[]>;
  listCatalogModels(): Promise<CatalogModelItem[]>;
  getCatalogModelBySlug(slug: string): Promise<CatalogModelItem>;
  listCatalogBenchmarks(): Promise<CatalogBenchmarkItem[]>;
  getCatalogBenchmarkBySlug(slug: string): Promise<CatalogBenchmarkItem>;
  listCatalogTechnologies(): Promise<Technology[]>;
  getCatalogTechnologyBySlug(slug: string): Promise<CatalogTechnologyItem>;
  listCatalogArticles(): Promise<Article[]>;
  getCatalogArticleBySlug(slug: string): Promise<CatalogArticleItem>;
  listCatalogMarketObservations(): Promise<MarketObservation[]>;
  getCatalogMarketObservationBySlug(
    slug: string,
  ): Promise<CatalogMarketObservationItem>;
}

type RevisionRow = typeof dataRevisions.$inferSelect;
type SourceRow = typeof dataSources.$inferSelect;
type TechnologyRow = typeof technologies.$inferSelect;
type ArticleRow = typeof articles.$inferSelect;
type MarketObservationRow = typeof marketObservations.$inferSelect;

function jsonbParam(value: unknown) {
  return sql`${JSON.stringify(value)}::text::jsonb`;
}

function toTechnology(row: TechnologyRow): Technology {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    summary: row.summary,
  };
}

function toArticle(row: ArticleRow): Article {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    body: row.body,
    author: row.author,
    publishedOn: row.publishedOn,
    ...(row.technologyId !== null ? { technologyId: row.technologyId } : {}),
  };
}

function toMarketObservation(row: MarketObservationRow): MarketObservation {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    topic: row.topic,
    summary: row.summary,
    body: row.body,
    analyst: row.analyst,
    observedOn: row.observedOn,
  };
}

export function toDomainRevision(
  row: RevisionRow,
  source: SourceRow,
): DataRevision {
  const review: DataRevision["review"] =
    row.status === "verified"
      ? {
          status: "verified",
          reviewerId: row.reviewerId as string,
          verifiedAt: (row.reviewedAt as Date).toISOString(),
        }
      : row.status === "rejected"
        ? {
            status: "rejected",
            reviewerId: row.reviewerId as string,
            rejectedAt: (row.reviewedAt as Date).toISOString(),
            reason: row.rejectionReason as string,
          }
        : { status: "pending" };

  return {
    id: row.id,
    entity: row.entity,
    recordId: row.recordId,
    field: row.field,
    value: row.value as DataRevision["value"],
    source: {
      id: source.id,
      kind: source.kind,
      publisher: source.publisher,
      url: source.url,
      retrievedAt: source.retrievedAt.toISOString(),
      locator: source.locator,
    },
    rawValue: row.rawValue,
    ...(row.rawUnit !== null ? { rawUnit: row.rawUnit } : {}),
    review,
    ...(row.supersedesId !== null ? { supersedesId: row.supersedesId } : {}),
  };
}

function resolveVerifiedHeads(rows: RevisionRow[]): Map<string, RevisionRow> {
  const supersededIds = new Set<string>();
  for (const row of rows) {
    if (row.supersedesId) {
      supersededIds.add(row.supersedesId);
    }
  }

  const heads = new Map<string, RevisionRow>();
  for (const row of rows) {
    if (!supersededIds.has(row.id)) {
      heads.set(row.field, row);
    }
  }
  return heads;
}

export function createCatalogService(db: Database): CatalogService {
  async function runTx<T>(
    fn: (
      tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
    ) => Promise<T>,
  ): Promise<T> {
    try {
      return await db.transaction(fn);
    } catch (error) {
      if (error instanceof ServiceError) throw error;
      const mapped = mapDatabaseError(error);
      if (mapped) throw mapped;
      throw error;
    }
  }

  return {
    async submitRevision(input) {
      return runTx(async (tx) => {
        const revisionId = input.id ?? crypto.randomUUID();
        const retrievedAt = new Date(input.source.retrievedAt);

        const [existingSource] = await tx
          .select()
          .from(dataSources)
          .where(eq(dataSources.id, input.source.id));

        let sourceRow: SourceRow;
        if (existingSource) {
          const sameSnapshot =
            existingSource.kind === input.source.kind &&
            existingSource.publisher === input.source.publisher &&
            existingSource.url === input.source.url &&
            existingSource.locator === input.source.locator &&
            existingSource.retrievedAt.getTime() === retrievedAt.getTime();
          if (!sameSnapshot) {
            throw new ServiceError(
              409,
              "SOURCE_CONFLICT",
              "Source snapshot is immutable; assign a new source ID for a new retrieval",
            );
          }
          sourceRow = existingSource;
        } else {
          const [inserted] = await tx
            .insert(dataSources)
            .values({
              id: input.source.id,
              kind: input.source.kind,
              publisher: input.source.publisher,
              url: input.source.url,
              retrievedAt,
              locator: input.source.locator,
            })
            .returning();
          if (!inserted) {
            throw new ServiceError(
              503,
              "WRITE_FAILED",
              "Failed to store source",
            );
          }
          sourceRow = inserted;
        }

        if (input.supersedesId) {
          const [predecessor] = await tx
            .select()
            .from(dataRevisions)
            .where(eq(dataRevisions.id, input.supersedesId));
          if (!predecessor) {
            throw new ServiceError(
              404,
              "PREDECESSOR_NOT_FOUND",
              "Superseded revision does not exist",
            );
          }
          if (
            predecessor.entity !== input.entity ||
            predecessor.recordId !== input.recordId ||
            predecessor.field !== input.field
          ) {
            throw new ServiceError(
              409,
              "PREDECESSOR_MISMATCH",
              "Superseded revision must target the same entity, record and field",
            );
          }
        }

        const [insertedRevision] = await tx
          .insert(dataRevisions)
          .values({
            id: revisionId,
            entity: input.entity,
            recordId: input.recordId,
            field: input.field,
            value: jsonbParam(input.value),
            sourceId: sourceRow.id,
            rawValue: input.rawValue,
            rawUnit: input.rawUnit ?? null,
            status: "pending",
            reviewerId: null,
            reviewedAt: null,
            rejectionReason: null,
            supersedesId: input.supersedesId ?? null,
          })
          .returning();

        if (!insertedRevision) {
          throw new ServiceError(
            503,
            "WRITE_FAILED",
            "Failed to store revision",
          );
        }

        return toDomainRevision(insertedRevision, sourceRow);
      });
    },

    async reviewRevision(revisionId, decision, reviewer) {
      return runTx(async (tx) => {
        const [initial] = await tx
          .select()
          .from(dataRevisions)
          .where(eq(dataRevisions.id, revisionId));
        if (!initial) {
          throw new ServiceError(
            404,
            "REVISION_NOT_FOUND",
            "Revision not found",
          );
        }

        const lockKey = `review:${initial.entity}:${initial.recordId}:${initial.field}`;
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
        );

        const [current] = await tx
          .select()
          .from(dataRevisions)
          .where(eq(dataRevisions.id, revisionId));
        if (!current) {
          throw new ServiceError(
            404,
            "REVISION_NOT_FOUND",
            "Revision not found",
          );
        }

        if (current.status !== "pending") {
          throw new ServiceError(
            409,
            "TERMINAL_STATUS",
            "Revision decision is terminal; create a superseding revision for corrections",
          );
        }

        const [sourceRow] = await tx
          .select()
          .from(dataSources)
          .where(eq(dataSources.id, current.sourceId));
        if (!sourceRow) {
          throw new ServiceError(
            404,
            "SOURCE_NOT_FOUND",
            "Revision source missing",
          );
        }

        const now = new Date();
        if (now.getTime() < sourceRow.retrievedAt.getTime()) {
          throw new ServiceError(
            409,
            "CHRONOLOGY_ERROR",
            "Review timestamp cannot precede source retrieval time",
          );
        }

        if (decision.decision === "verify") {
          const verifiedForField = await tx
            .select()
            .from(dataRevisions)
            .where(
              and(
                eq(dataRevisions.entity, current.entity),
                eq(dataRevisions.recordId, current.recordId),
                eq(dataRevisions.field, current.field),
                eq(dataRevisions.status, "verified"),
              ),
            );

          const currentHead = resolveVerifiedHeads(verifiedForField).get(
            current.field,
          );

          if (!currentHead) {
            if (current.supersedesId !== null) {
              throw new ServiceError(
                409,
                "STALE_PREDECESSOR",
                "Initial verified revision for a field must not specify supersedesId",
              );
            }
          } else if (current.supersedesId !== currentHead.id) {
            throw new ServiceError(
              409,
              "STALE_PREDECESSOR",
              "Verified replacement must supersede the current verified head revision",
              { expectedSupersedesId: currentHead.id },
            );
          }

          const [updated] = await tx
            .update(dataRevisions)
            .set({
              status: "verified",
              reviewerId: reviewer.actorId,
              reviewedAt: now,
              rejectionReason: null,
            })
            .where(eq(dataRevisions.id, current.id))
            .returning();

          if (!updated) {
            throw new ServiceError(
              503,
              "WRITE_FAILED",
              "Failed to verify revision",
            );
          }
          return toDomainRevision(updated, sourceRow);
        }

        const [updated] = await tx
          .update(dataRevisions)
          .set({
            status: "rejected",
            reviewerId: reviewer.actorId,
            reviewedAt: now,
            rejectionReason: decision.reason,
          })
          .where(eq(dataRevisions.id, current.id))
          .returning();

        if (!updated) {
          throw new ServiceError(
            503,
            "WRITE_FAILED",
            "Failed to reject revision",
          );
        }
        return toDomainRevision(updated, sourceRow);
      });
    },

    async publishRecord(entity, recordId) {
      return runTx(async (tx) => {
        const lockKey = `publish:${entity}:${recordId}`;
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
        );

        const verifiedRows = await tx
          .select()
          .from(dataRevisions)
          .where(
            and(
              eq(dataRevisions.entity, entity),
              eq(dataRevisions.recordId, recordId),
              eq(dataRevisions.status, "verified"),
            ),
          );

        const heads = resolveVerifiedHeads(verifiedRows);
        const candidate: Record<string, unknown> =
          entity === "gpuSpecs" ? { hardwareId: recordId } : { id: recordId };
        const provenance: Record<string, string> = {};

        for (const [field, row] of heads) {
          candidate[field] = row.value;
          provenance[field] = row.id;
        }

        const parsed = domainEntities[entity].safeParse(candidate);
        if (!parsed.success) {
          throw new ServiceError(
            422,
            "INCOMPLETE_EVIDENCE",
            "Verified field evidence is incomplete or invalid for publication",
            parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          );
        }

        const now = new Date();
        switch (entity) {
          case "manufacturer": {
            const data = domainEntities.manufacturer.parse(parsed.data);
            await tx
              .insert(manufacturers)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: manufacturers.id,
                set: { name: data.name, slug: data.slug, updatedAt: now },
              });
            break;
          }
          case "architecture": {
            const data = domainEntities.architecture.parse(parsed.data);
            await tx
              .insert(architectures)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                manufacturerId: data.manufacturerId,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: architectures.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  manufacturerId: data.manufacturerId,
                  updatedAt: now,
                },
              });
            break;
          }
          case "hardware": {
            const data = domainEntities.hardware.parse(parsed.data);
            await tx
              .insert(hardware)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                manufacturerId: data.manufacturerId,
                kind: data.kind,
                releasedOn: data.releasedOn ?? null,
                displayName: data.displayName ?? null,
                officialUrl: data.officialUrl ?? null,
                launchPrice: data.launchPrice ?? null,
                sortOrder: data.sortOrder ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: hardware.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  manufacturerId: data.manufacturerId,
                  kind: data.kind,
                  releasedOn: data.releasedOn ?? null,
                  ...(data.displayName !== undefined
                    ? { displayName: data.displayName }
                    : {}),
                  ...(data.officialUrl !== undefined
                    ? { officialUrl: data.officialUrl }
                    : {}),
                  ...(data.launchPrice !== undefined
                    ? { launchPrice: data.launchPrice }
                    : {}),
                  ...(data.sortOrder !== undefined
                    ? { sortOrder: data.sortOrder }
                    : {}),
                  updatedAt: now,
                },
              });
            break;
          }
          case "gpuSpecs": {
            const data = domainEntities.gpuSpecs.parse(parsed.data);
            await tx
              .insert(gpuSpecs)
              .values({
                hardwareId: data.hardwareId,
                hardwareKind: "gpu",
                architectureId: data.architectureId,
                memoryBytes: data.memoryBytes,
                memoryType: data.memoryType,
                busWidthBits: data.busWidthBits ?? null,
                bandwidthGBps: data.bandwidthGBps ?? null,
                baseClockMHz: data.baseClockMHz ?? null,
                boostClockMHz: data.boostClockMHz ?? null,
                boardPowerW: data.boardPowerW ?? null,
                shaderCores: data.shaderCores ?? null,
                aiTops: data.aiTops ?? null,
                rayTracingCores: data.rayTracingCores ?? null,
                cpuCores: data.cpuCores ?? null,
                fp4DensePflops: data.fp4DensePflops ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: gpuSpecs.hardwareId,
                set: {
                  architectureId: data.architectureId,
                  memoryBytes: data.memoryBytes,
                  memoryType: data.memoryType,
                  busWidthBits: data.busWidthBits ?? null,
                  bandwidthGBps: data.bandwidthGBps ?? null,
                  baseClockMHz: data.baseClockMHz ?? null,
                  boostClockMHz: data.boostClockMHz ?? null,
                  boardPowerW: data.boardPowerW ?? null,
                  shaderCores: data.shaderCores ?? null,
                  aiTops: data.aiTops ?? null,
                  rayTracingCores: data.rayTracingCores ?? null,
                  ...(data.cpuCores !== undefined
                    ? { cpuCores: data.cpuCores }
                    : {}),
                  ...(data.fp4DensePflops !== undefined
                    ? { fp4DensePflops: data.fp4DensePflops }
                    : {}),
                  updatedAt: now,
                },
              });
            break;
          }
          case "aiModel": {
            const data = domainEntities.aiModel.parse(parsed.data);
            await tx
              .insert(aiModels)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                developer: data.developer,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: aiModels.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  developer: data.developer,
                  updatedAt: now,
                },
              });
            break;
          }
          case "modelVariant": {
            const data = domainEntities.modelVariant.parse(parsed.data);
            await tx
              .insert(modelVariants)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                modelId: data.modelId,
                parameters: data.parameters ?? null,
                precision: data.precision ?? null,
                contextTokens: data.contextTokens ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: modelVariants.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  modelId: data.modelId,
                  parameters: data.parameters ?? null,
                  precision: data.precision ?? null,
                  contextTokens: data.contextTokens ?? null,
                  updatedAt: now,
                },
              });
            break;
          }
          case "benchmark": {
            const data = domainEntities.benchmark.parse(parsed.data);
            await tx
              .insert(benchmarks)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                version: data.version,
                metric: data.metric,
                unit: data.unit,
                higherIsBetter: data.higherIsBetter,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: benchmarks.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  version: data.version,
                  metric: data.metric,
                  unit: data.unit,
                  higherIsBetter: data.higherIsBetter,
                  updatedAt: now,
                },
              });
            break;
          }
          case "benchmarkResult": {
            const data = domainEntities.benchmarkResult.parse(parsed.data);
            await tx
              .insert(benchmarkResults)
              .values({
                id: data.id,
                benchmarkId: data.benchmarkId,
                hardwareId: data.hardwareId,
                variantId: data.variantId ?? null,
                value: data.value,
                scope: data.scope,
                environment: jsonbParam(data.environment),
                observedAt: new Date(data.observedAt),
              })
              .onConflictDoUpdate({
                target: benchmarkResults.id,
                set: {
                  benchmarkId: data.benchmarkId,
                  hardwareId: data.hardwareId,
                  variantId: data.variantId ?? null,
                  value: data.value,
                  scope: data.scope,
                  environment: jsonbParam(data.environment),
                  observedAt: new Date(data.observedAt),
                },
              });
            break;
          }
          case "technology": {
            const data = domainEntities.technology.parse(parsed.data);
            await tx
              .insert(technologies)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                category: data.category,
                summary: data.summary,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: technologies.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  category: data.category,
                  summary: data.summary,
                  updatedAt: now,
                },
              });
            break;
          }
          case "article": {
            const data = domainEntities.article.parse(parsed.data);
            await tx
              .insert(articles)
              .values({
                id: data.id,
                title: data.title,
                slug: data.slug,
                summary: data.summary,
                body: data.body,
                author: data.author,
                publishedOn: data.publishedOn,
                technologyId: data.technologyId ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: articles.id,
                set: {
                  title: data.title,
                  slug: data.slug,
                  summary: data.summary,
                  body: data.body,
                  author: data.author,
                  publishedOn: data.publishedOn,
                  technologyId: data.technologyId ?? null,
                  updatedAt: now,
                },
              });
            break;
          }
          case "marketObservation": {
            const data = domainEntities.marketObservation.parse(parsed.data);
            await tx
              .insert(marketObservations)
              .values({
                id: data.id,
                title: data.title,
                slug: data.slug,
                topic: data.topic,
                summary: data.summary,
                body: data.body,
                analyst: data.analyst,
                observedOn: data.observedOn,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: marketObservations.id,
                set: {
                  title: data.title,
                  slug: data.slug,
                  topic: data.topic,
                  summary: data.summary,
                  body: data.body,
                  analyst: data.analyst,
                  observedOn: data.observedOn,
                  updatedAt: now,
                },
              });
            break;
          }
        }

        return {
          entity,
          recordId,
          record: parsed.data as Record<string, unknown>,
          provenance,
        };
      });
    },

    async listRevisions(query) {
      const conditions = [];
      if (query.entity) conditions.push(eq(dataRevisions.entity, query.entity));
      if (query.recordId)
        conditions.push(eq(dataRevisions.recordId, query.recordId));
      if (query.field) conditions.push(eq(dataRevisions.field, query.field));
      if (query.status) conditions.push(eq(dataRevisions.status, query.status));

      const rows = await db
        .select({
          revision: dataRevisions,
          source: dataSources,
        })
        .from(dataRevisions)
        .innerJoin(dataSources, eq(dataRevisions.sourceId, dataSources.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(dataRevisions.createdAt));

      return rows.map((row) => toDomainRevision(row.revision, row.source));
    },

    async getRevision(revisionId) {
      const [row] = await db
        .select({
          revision: dataRevisions,
          source: dataSources,
        })
        .from(dataRevisions)
        .innerJoin(dataSources, eq(dataRevisions.sourceId, dataSources.id))
        .where(eq(dataRevisions.id, revisionId));

      if (!row) {
        throw new ServiceError(404, "REVISION_NOT_FOUND", "Revision not found");
      }
      return toDomainRevision(row.revision, row.source);
    },

    async listCatalogGpus() {
      const rows = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          architecture: architectures,
          specs: gpuSpecs,
        })
        .from(gpuSpecs)
        .innerJoin(hardware, eq(gpuSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .innerJoin(architectures, eq(gpuSpecs.architectureId, architectures.id))
        .where(eq(hardware.kind, "gpu"))
        .orderBy(desc(hardware.releasedOn), hardware.slug);

      return rows.map((row) => ({
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        architecture: {
          id: row.architecture.id,
          name: row.architecture.name,
          slug: row.architecture.slug,
          manufacturerId: row.architecture.manufacturerId,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          architectureId: row.specs.architectureId,
          memoryBytes: row.specs.memoryBytes,
          memoryType: row.specs.memoryType,
          ...(row.specs.busWidthBits !== null
            ? { busWidthBits: row.specs.busWidthBits }
            : {}),
          ...(row.specs.bandwidthGBps !== null
            ? { bandwidthGBps: row.specs.bandwidthGBps }
            : {}),
          ...(row.specs.baseClockMHz !== null
            ? { baseClockMHz: row.specs.baseClockMHz }
            : {}),
          ...(row.specs.boostClockMHz !== null
            ? { boostClockMHz: row.specs.boostClockMHz }
            : {}),
          ...(row.specs.boardPowerW !== null
            ? { boardPowerW: row.specs.boardPowerW }
            : {}),
          ...(row.specs.shaderCores !== null
            ? { shaderCores: row.specs.shaderCores }
            : {}),
          ...(row.specs.aiTops !== null ? { aiTops: row.specs.aiTops } : {}),
          ...(row.specs.rayTracingCores !== null
            ? { rayTracingCores: row.specs.rayTracingCores }
            : {}),
          ...(row.specs.cpuCores !== null
            ? { cpuCores: row.specs.cpuCores }
            : {}),
          ...(row.specs.fp4DensePflops !== null
            ? { fp4DensePflops: row.specs.fp4DensePflops }
            : {}),
        },
      }));
    },

    async getCatalogGpuBySlug(slug) {
      const [row] = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          architecture: architectures,
          specs: gpuSpecs,
        })
        .from(gpuSpecs)
        .innerJoin(hardware, eq(gpuSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .innerJoin(architectures, eq(gpuSpecs.architectureId, architectures.id))
        .where(and(eq(hardware.kind, "gpu"), eq(hardware.slug, slug)));

      if (!row) {
        throw new ServiceError(404, "GPU_NOT_FOUND", "GPU record not found");
      }

      const verifiedSpecRevisions = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "gpuSpecs"),
            eq(dataRevisions.recordId, row.hardware.id),
            eq(dataRevisions.status, "verified"),
          ),
        );

      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verifiedSpecRevisions)) {
        provenance[field] = rev.id;
      }

      const partnerVariantRows = await db
        .select()
        .from(hardwarePartnerVariants)
        .where(eq(hardwarePartnerVariants.hardwareId, row.hardware.id))
        .orderBy(
          hardwarePartnerVariants.sortOrder,
          hardwarePartnerVariants.slug,
        );

      return {
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        architecture: {
          id: row.architecture.id,
          name: row.architecture.name,
          slug: row.architecture.slug,
          manufacturerId: row.architecture.manufacturerId,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          architectureId: row.specs.architectureId,
          memoryBytes: row.specs.memoryBytes,
          memoryType: row.specs.memoryType,
          ...(row.specs.busWidthBits !== null
            ? { busWidthBits: row.specs.busWidthBits }
            : {}),
          ...(row.specs.bandwidthGBps !== null
            ? { bandwidthGBps: row.specs.bandwidthGBps }
            : {}),
          ...(row.specs.baseClockMHz !== null
            ? { baseClockMHz: row.specs.baseClockMHz }
            : {}),
          ...(row.specs.boostClockMHz !== null
            ? { boostClockMHz: row.specs.boostClockMHz }
            : {}),
          ...(row.specs.boardPowerW !== null
            ? { boardPowerW: row.specs.boardPowerW }
            : {}),
          ...(row.specs.shaderCores !== null
            ? { shaderCores: row.specs.shaderCores }
            : {}),
          ...(row.specs.aiTops !== null ? { aiTops: row.specs.aiTops } : {}),
          ...(row.specs.rayTracingCores !== null
            ? { rayTracingCores: row.specs.rayTracingCores }
            : {}),
          ...(row.specs.cpuCores !== null
            ? { cpuCores: row.specs.cpuCores }
            : {}),
          ...(row.specs.fp4DensePflops !== null
            ? { fp4DensePflops: row.specs.fp4DensePflops }
            : {}),
        },
        partnerVariants: partnerVariantRows.map((variant) => ({
          id: variant.id,
          hardwareId: variant.hardwareId,
          brand: variant.brand,
          slug: variant.slug,
          series: variant.series,
          chineseName: variant.chineseName,
          productName: variant.productName,
          dimensions: variant.dimensions,
          slotWidth: variant.slotWidth,
          fanCount: variant.fanCount,
          interfaces: variant.interfaces,
          url: variant.url,
          sortOrder: variant.sortOrder,
        })),
        provenance,
      };
    },

    async listCatalogCpus() {
      const rows = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          architecture: architectures,
          specs: cpuSpecs,
        })
        .from(cpuSpecs)
        .innerJoin(hardware, eq(cpuSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .innerJoin(architectures, eq(cpuSpecs.architectureId, architectures.id))
        .where(eq(hardware.kind, "cpu"))
        .orderBy(hardware.sortOrder, hardware.slug);

      return rows.map((row) => ({
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        architecture: {
          id: row.architecture.id,
          name: row.architecture.name,
          slug: row.architecture.slug,
          manufacturerId: row.architecture.manufacturerId,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          architectureId: row.specs.architectureId,
          series: row.specs.series,
          socket: row.specs.socket,
          processNode: row.specs.processNode,
          memorySupport: row.specs.memorySupport,
          totalCores: row.specs.totalCores,
          pCores: row.specs.pCores,
          eCores: row.specs.eCores,
          threads: row.specs.threads,
          baseClockGhz: row.specs.baseClockGhz,
          maxTurboGhz: row.specs.maxTurboGhz,
          l3CacheMb: row.specs.l3CacheMb,
          integratedGpu: row.specs.integratedGpu,
          npuTops: row.specs.npuTops,
          basePowerW: row.specs.basePowerW,
          maxTurboPowerW: row.specs.maxTurboPowerW,
          launchPriceUsd: row.specs.launchPriceUsd,
        },
      }));
    },

    async listCatalogModels() {
      const modelRows = await db
        .select()
        .from(aiModels)
        .orderBy(aiModels.developer, aiModels.slug);

      if (modelRows.length === 0) {
        return [];
      }

      const variantRows = await db
        .select()
        .from(modelVariants)
        .orderBy(modelVariants.parameters, modelVariants.slug);

      const variantsByModel = new Map<string, CatalogModelItem["variants"]>();
      for (const variant of variantRows) {
        const list = variantsByModel.get(variant.modelId) ?? [];
        list.push({
          variant: {
            id: variant.id,
            name: variant.name,
            slug: variant.slug,
            modelId: variant.modelId,
            ...(variant.parameters !== null
              ? { parameters: variant.parameters }
              : {}),
            ...(variant.precision !== null
              ? { precision: variant.precision }
              : {}),
            ...(variant.contextTokens !== null
              ? { contextTokens: variant.contextTokens }
              : {}),
          },
        });
        variantsByModel.set(variant.modelId, list);
      }

      return modelRows.map((model) => ({
        model: {
          id: model.id,
          name: model.name,
          slug: model.slug,
          developer: model.developer,
        },
        variants: variantsByModel.get(model.id) ?? [],
      }));
    },

    async getCatalogModelBySlug(slug) {
      const [model] = await db
        .select()
        .from(aiModels)
        .where(eq(aiModels.slug, slug));

      if (!model) {
        throw new ServiceError(
          404,
          "MODEL_NOT_FOUND",
          "AI model record not found",
        );
      }

      const variantRows = await db
        .select()
        .from(modelVariants)
        .where(eq(modelVariants.modelId, model.id))
        .orderBy(modelVariants.parameters, modelVariants.slug);

      const verifiedModelRevisions = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "aiModel"),
            eq(dataRevisions.recordId, model.id),
            eq(dataRevisions.status, "verified"),
          ),
        );

      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verifiedModelRevisions)) {
        provenance[field] = rev.id;
      }

      const variantIds = variantRows.map((v) => v.id);
      const variantProvenanceMap = new Map<string, Record<string, string>>();
      if (variantIds.length > 0) {
        const verifiedVariantRevisions = await db
          .select()
          .from(dataRevisions)
          .where(
            and(
              eq(dataRevisions.entity, "modelVariant"),
              inArray(dataRevisions.recordId, variantIds),
              eq(dataRevisions.status, "verified"),
            ),
          );

        const byRecord = new Map<string, RevisionRow[]>();
        for (const rev of verifiedVariantRevisions) {
          const group = byRecord.get(rev.recordId) ?? [];
          group.push(rev);
          byRecord.set(rev.recordId, group);
        }
        for (const [recId, revs] of byRecord) {
          const map: Record<string, string> = {};
          for (const [field, rev] of resolveVerifiedHeads(revs)) {
            map[field] = rev.id;
          }
          variantProvenanceMap.set(recId, map);
        }
      }

      return {
        model: {
          id: model.id,
          name: model.name,
          slug: model.slug,
          developer: model.developer,
        },
        variants: variantRows.map((variant) => ({
          variant: {
            id: variant.id,
            name: variant.name,
            slug: variant.slug,
            modelId: variant.modelId,
            ...(variant.parameters !== null
              ? { parameters: variant.parameters }
              : {}),
            ...(variant.precision !== null
              ? { precision: variant.precision }
              : {}),
            ...(variant.contextTokens !== null
              ? { contextTokens: variant.contextTokens }
              : {}),
          },
          provenance: variantProvenanceMap.get(variant.id) ?? {},
        })),
        provenance,
      };
    },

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
          result: {
            id: row.result.id,
            benchmarkId: row.result.benchmarkId,
            hardwareId: row.result.hardwareId,
            ...(row.result.variantId !== null
              ? { variantId: row.result.variantId }
              : {}),
            value: row.result.value,
            scope: row.result.scope,
            environment: row.result.environment,
            observedAt: row.result.observedAt.toISOString(),
          },
          hardware: {
            id: row.hardware.id,
            name: row.hardware.name,
            slug: row.hardware.slug,
            manufacturerId: row.hardware.manufacturerId,
            kind: row.hardware.kind,
            ...(row.hardware.releasedOn !== null
              ? { releasedOn: row.hardware.releasedOn }
              : {}),
          },
          manufacturer: {
            id: row.manufacturer.id,
            name: row.manufacturer.name,
            slug: row.manufacturer.slug,
          },
          ...(row.variant
            ? {
                variant: {
                  id: row.variant.id,
                  name: row.variant.name,
                  slug: row.variant.slug,
                  modelId: row.variant.modelId,
                  ...(row.variant.parameters !== null
                    ? { parameters: row.variant.parameters }
                    : {}),
                  ...(row.variant.precision !== null
                    ? { precision: row.variant.precision }
                    : {}),
                  ...(row.variant.contextTokens !== null
                    ? { contextTokens: row.variant.contextTokens }
                    : {}),
                },
              }
            : {}),
          ...(row.model
            ? {
                model: {
                  id: row.model.id,
                  name: row.model.name,
                  slug: row.model.slug,
                  developer: row.model.developer,
                },
              }
            : {}),
        });
        resultsByBenchmark.set(row.result.benchmarkId, list);
      }

      return benchmarkRows.map((benchmark) => ({
        benchmark: {
          id: benchmark.id,
          name: benchmark.name,
          slug: benchmark.slug,
          version: benchmark.version,
          metric: benchmark.metric,
          unit: benchmark.unit,
          higherIsBetter: benchmark.higherIsBetter,
        },
        results: resultsByBenchmark.get(benchmark.id) ?? [],
      }));
    },

    async getCatalogBenchmarkBySlug(slug) {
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
        benchmark: {
          id: benchmark.id,
          name: benchmark.name,
          slug: benchmark.slug,
          version: benchmark.version,
          metric: benchmark.metric,
          unit: benchmark.unit,
          higherIsBetter: benchmark.higherIsBetter,
        },
        results: resultRows.map((row) => ({
          result: {
            id: row.result.id,
            benchmarkId: row.result.benchmarkId,
            hardwareId: row.result.hardwareId,
            ...(row.result.variantId !== null
              ? { variantId: row.result.variantId }
              : {}),
            value: row.result.value,
            scope: row.result.scope,
            environment: row.result.environment,
            observedAt: row.result.observedAt.toISOString(),
          },
          hardware: {
            id: row.hardware.id,
            name: row.hardware.name,
            slug: row.hardware.slug,
            manufacturerId: row.hardware.manufacturerId,
            kind: row.hardware.kind,
            ...(row.hardware.releasedOn !== null
              ? { releasedOn: row.hardware.releasedOn }
              : {}),
          },
          manufacturer: {
            id: row.manufacturer.id,
            name: row.manufacturer.name,
            slug: row.manufacturer.slug,
          },
          ...(row.variant
            ? {
                variant: {
                  id: row.variant.id,
                  name: row.variant.name,
                  slug: row.variant.slug,
                  modelId: row.variant.modelId,
                  ...(row.variant.parameters !== null
                    ? { parameters: row.variant.parameters }
                    : {}),
                  ...(row.variant.precision !== null
                    ? { precision: row.variant.precision }
                    : {}),
                  ...(row.variant.contextTokens !== null
                    ? { contextTokens: row.variant.contextTokens }
                    : {}),
                },
              }
            : {}),
          ...(row.model
            ? {
                model: {
                  id: row.model.id,
                  name: row.model.name,
                  slug: row.model.slug,
                  developer: row.model.developer,
                },
              }
            : {}),
          provenance: resultProvenanceMap.get(row.result.id) ?? {},
        })),
        provenance,
      };
    },

    async listCatalogTechnologies() {
      const rows = await db
        .select()
        .from(technologies)
        .orderBy(technologies.category, technologies.name);
      return rows.map(toTechnology);
    },

    async getCatalogTechnologyBySlug(slug) {
      const [row] = await db
        .select()
        .from(technologies)
        .where(eq(technologies.slug, slug));
      if (!row) {
        throw new ServiceError(
          404,
          "TECHNOLOGY_NOT_FOUND",
          "Technology record not found",
        );
      }
      const relatedArticles = await db
        .select()
        .from(articles)
        .where(eq(articles.technologyId, row.id))
        .orderBy(desc(articles.publishedOn), articles.slug);
      const verified = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "technology"),
            eq(dataRevisions.recordId, row.id),
            eq(dataRevisions.status, "verified"),
          ),
        );
      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verified)) {
        provenance[field] = rev.id;
      }
      return {
        technology: toTechnology(row),
        articles: relatedArticles.map(toArticle),
        provenance,
      };
    },

    async listCatalogArticles() {
      const rows = await db
        .select()
        .from(articles)
        .orderBy(desc(articles.publishedOn), articles.slug);
      return rows.map(toArticle);
    },

    async getCatalogArticleBySlug(slug) {
      const [row] = await db
        .select()
        .from(articles)
        .where(eq(articles.slug, slug));
      if (!row) {
        throw new ServiceError(
          404,
          "ARTICLE_NOT_FOUND",
          "Article record not found",
        );
      }
      let technology: Technology | undefined;
      if (row.technologyId !== null) {
        const [techRow] = await db
          .select()
          .from(technologies)
          .where(eq(technologies.id, row.technologyId));
        if (techRow) technology = toTechnology(techRow);
      }
      const verified = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "article"),
            eq(dataRevisions.recordId, row.id),
            eq(dataRevisions.status, "verified"),
          ),
        );
      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verified)) {
        provenance[field] = rev.id;
      }
      return {
        article: toArticle(row),
        ...(technology ? { technology } : {}),
        provenance,
      };
    },

    async listCatalogMarketObservations() {
      const rows = await db
        .select()
        .from(marketObservations)
        .orderBy(desc(marketObservations.observedOn), marketObservations.slug);
      return rows.map(toMarketObservation);
    },

    async getCatalogMarketObservationBySlug(slug) {
      const [row] = await db
        .select()
        .from(marketObservations)
        .where(eq(marketObservations.slug, slug));
      if (!row) {
        throw new ServiceError(
          404,
          "MARKET_OBSERVATION_NOT_FOUND",
          "Market observation record not found",
        );
      }
      const verified = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "marketObservation"),
            eq(dataRevisions.recordId, row.id),
            eq(dataRevisions.status, "verified"),
          ),
        );
      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verified)) {
        provenance[field] = rev.id;
      }
      return {
        observation: toMarketObservation(row),
        provenance,
      };
    },
  };
}
