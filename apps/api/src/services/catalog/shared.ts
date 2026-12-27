import {
  type Database,
  type dataRevisions,
  type dataSources,
  sql,
} from "@matrix-base/database";
import type { DataRevision } from "@matrix-base/schemas";
import { type DomainEntityName, domainEntities } from "@matrix-base/schemas";
import { mapDatabaseError, ServiceError } from "../../errors";

export type RevisionRow = typeof dataRevisions.$inferSelect;
export type SourceRow = typeof dataSources.$inferSelect;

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

// Keep nullable values but omit SQL NULL for absent optional fields.
export function project<E extends DomainEntityName>(
  entity: E,
  row: Record<string, unknown>,
) {
  const schema = domainEntities[entity];
  return schema.parse(
    Object.fromEntries(
      Object.entries(schema.shape)
        .filter(([field, type]) => row[field] !== null || type.isNullable())
        .map(([field]) => [field, row[field]]),
    ),
  ) as (typeof domainEntities)[E]["_output"];
}
