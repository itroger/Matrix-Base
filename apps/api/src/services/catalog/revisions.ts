import type { Database } from "@matrix-base/database";
import {
  and,
  dataRevisions,
  dataSources,
  desc,
  eq,
  revisionEvidence,
  sql,
} from "@matrix-base/database";
import type {
  CreateRevisionRequest,
  ReviewDecisionRequest,
  RevisionQuery,
} from "@matrix-base/schemas";
import type { AuthenticatedActor } from "../../auth";
import { ServiceError } from "../../errors";
import { revisionsEquivalent } from "../../import-support";
import {
  jsonbParam,
  resolveVerifiedHeads,
  type SourceRow,
  type TxRunner,
  toDomainRevision,
} from "./shared";

export function createRevisionOperations(
  db: Pick<Database, "select">,
  runTx: TxRunner,
) {
  return {
    async submitRevision(input: CreateRevisionRequest) {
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

        if (input.id) {
          const [linked] = await tx
            .select({
              revision: dataRevisions,
              sourceId: revisionEvidence.sourceId,
            })
            .from(revisionEvidence)
            .innerJoin(
              dataRevisions,
              eq(dataRevisions.id, revisionEvidence.revisionId),
            )
            .where(eq(revisionEvidence.claimId, input.id));
          if (linked) {
            const r = linked.revision;
            if (
              !input.supersedesId &&
              linked.sourceId === input.source.id &&
              r.entity === input.entity &&
              r.recordId === input.recordId &&
              r.field === input.field &&
              revisionsEquivalent(input, toDomainRevision(r, sourceRow))
            ) {
              throw new ServiceError(
                409,
                "EVIDENCE_EXISTS",
                "Source already linked to a verified revision",
                { claimId: input.id },
              );
            }
            throw new ServiceError(
              409,
              "CONFLICT",
              "Claim ID already used for different evidence",
            );
          }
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

    async reviewRevision(
      revisionId: string,
      decision: ReviewDecisionRequest,
      reviewer: AuthenticatedActor,
    ) {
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

    async listRevisions(query: RevisionQuery) {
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
        .orderBy(desc(dataRevisions.createdAt))
        .limit(query.limit)
        .offset(query.offset);

      return rows.map((row) => toDomainRevision(row.revision, row.source));
    },

    async getRevision(revisionId: string) {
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
  };
}

export type RevisionOperations = ReturnType<typeof createRevisionOperations>;
