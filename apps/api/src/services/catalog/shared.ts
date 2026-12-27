import {
  type Database,
  type dataRevisions,
  type dataSources,
  type marketObservations,
  type modelVariants,
  sql,
  type technologies,
} from "@matrix-base/database";
import type {
  DataRevision,
  MarketObservation,
  ModelVariant,
  Technology,
} from "@matrix-base/schemas";
import { mapDatabaseError, ServiceError } from "../../errors";

export type RevisionRow = typeof dataRevisions.$inferSelect;
export type SourceRow = typeof dataSources.$inferSelect;
type TechnologyRow = typeof technologies.$inferSelect;
type MarketObservationRow = typeof marketObservations.$inferSelect;
type ModelVariantRow = typeof modelVariants.$inferSelect;

export type TxRunner = <T>(
  fn: (tx: Parameters<Parameters<Database["transaction"]>[0]>[0]) => Promise<T>,
) => Promise<T>;

export function createTxRunner(db: Database): TxRunner {
  return async (fn) => {
    try {
      return await db.transaction(fn);
    } catch (error) {
      if (error instanceof ServiceError) throw error;
      const mapped = mapDatabaseError(error);
      if (mapped) throw mapped;
      throw error;
    }
  };
}

export function jsonbParam(value: unknown) {
  return sql`${JSON.stringify(value)}::text::jsonb`;
}

export function toTechnology(row: TechnologyRow): Technology {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    summary: row.summary,
  };
}

export function toMarketObservation(
  row: MarketObservationRow,
): MarketObservation {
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

export function toModelVariant(row: ModelVariantRow) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    modelId: row.modelId,
    ...(row.parameters !== null ? { parameters: row.parameters } : {}),
    ...(row.precision !== null ? { precision: row.precision } : {}),
    ...(row.contextTokens !== null ? { contextTokens: row.contextTokens } : {}),
    ...(row.releasedAt !== null ? { releasedAt: row.releasedAt } : {}),
    ...(row.openSource !== null ? { openSource: row.openSource } : {}),
    ...(row.architecture !== null
      ? { architecture: row.architecture as ModelVariant["architecture"] }
      : {}),
    ...(row.inputModalities !== null
      ? {
          inputModalities:
            row.inputModalities as ModelVariant["inputModalities"],
        }
      : {}),
    ...(row.outputModalities !== null
      ? {
          outputModalities:
            row.outputModalities as ModelVariant["outputModalities"],
        }
      : {}),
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

export function resolveVerifiedHeads(
  rows: RevisionRow[],
): Map<string, RevisionRow> {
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
