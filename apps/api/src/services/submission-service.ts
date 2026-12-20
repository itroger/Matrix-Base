import {
  contentSubmissions,
  type Database,
  dataRevisions,
  dataSources,
  eq,
  inArray,
  sql,
} from "@matrixbase/database";
import {
  type CreateSubmissionRequest,
  type CreateSubmissionResponse,
  type DataRevision,
  SubmissionEntitySchema,
  type SubmissionField,
} from "@matrixbase/schemas";
import { mapDatabaseError, ServiceError } from "../errors";
import { toDomainRevision } from "./catalog-service";

export interface SubmissionService {
  submit(input: CreateSubmissionRequest): Promise<CreateSubmissionResponse>;
}

export interface SubmissionServiceOptions {
  idFactory?: (kind: "submission" | "record" | "revision") => string;
}

type RevisionRow = typeof dataRevisions.$inferSelect;
type SourceRow = typeof dataSources.$inferSelect;
type SubmissionRow = typeof contentSubmissions.$inferSelect;
type QueryExecutor = Pick<Database, "select">;

function jsonbParam(value: unknown) {
  return sql`${JSON.stringify(value)}::text::jsonb`;
}

function derivedRawValue(field: SubmissionField): string {
  if (field.rawValue !== undefined) return field.rawValue.trim();
  if (typeof field.value === "string") return field.value.trim();
  return (JSON.stringify(field.value) ?? "").trim();
}

function canonicalRequestHash(input: CreateSubmissionRequest): string {
  const normalized = {
    entity: input.entity,
    source: {
      id: input.source.id,
      kind: input.source.kind,
      publisher: input.source.publisher,
      url: input.source.url,
      locator: input.source.locator,
      retrievedAt: new Date(input.source.retrievedAt).toISOString(),
    },
    fields: input.fields
      .map((field) => ({
        field: field.field,
        value: field.value,
        rawValue: derivedRawValue(field),
        rawUnit: field.rawUnit ?? null,
      }))
      .sort((a, b) => a.field.localeCompare(b.field)),
  };
  return new Bun.CryptoHasher("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}

async function replaySubmission(
  executor: QueryExecutor,
  submission: SubmissionRow,
  requestHash: string,
): Promise<CreateSubmissionResponse> {
  if (submission.requestHash !== requestHash) {
    throw new ServiceError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "Idempotency key was already used with a different submission payload",
    );
  }
  const rows = await executor
    .select({ revision: dataRevisions, source: dataSources })
    .from(dataRevisions)
    .innerJoin(dataSources, eq(dataRevisions.sourceId, dataSources.id))
    .where(inArray(dataRevisions.id, submission.revisionIds));
  const byId = new Map<string, { revision: RevisionRow; source: SourceRow }>();
  for (const row of rows) {
    byId.set(row.revision.id, row);
  }
  const revisions: DataRevision[] = [];
  for (const revisionId of submission.revisionIds) {
    const row = byId.get(revisionId);
    if (!row) {
      throw new ServiceError(
        503,
        "SUBMISSION_STATE_INCONSISTENT",
        "Stored submission revisions are incomplete",
      );
    }
    revisions.push(toDomainRevision(row.revision, row.source));
  }
  return {
    submissionId: submission.id,
    idempotencyKey: submission.idempotencyKey,
    entity: SubmissionEntitySchema.parse(submission.entity),
    recordId: submission.recordId,
    sourceId: submission.sourceId,
    revisions,
    replayed: true,
  };
}

export function createSubmissionService(
  db: Database,
  options: SubmissionServiceOptions = {},
): SubmissionService {
  const idFactory =
    options.idFactory ??
    ((_kind: "submission" | "record" | "revision") => crypto.randomUUID());

  return {
    async submit(input) {
      const requestHash = canonicalRequestHash(input);
      try {
        return await db.transaction(async (tx) => {
          // Serialize concurrent retries for the same idempotency key so only
          // one transaction can create revisions and the others replay it.
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.idempotencyKey}, 0))`,
          );

          const [existingSubmission] = await tx
            .select()
            .from(contentSubmissions)
            .where(eq(contentSubmissions.idempotencyKey, input.idempotencyKey));
          if (existingSubmission) {
            return replaySubmission(tx, existingSubmission, requestHash);
          }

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
            const [insertedSource] = await tx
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
            if (!insertedSource) {
              throw new ServiceError(
                503,
                "WRITE_FAILED",
                "Failed to store source",
              );
            }
            sourceRow = insertedSource;
          }

          const submissionId = idFactory("submission");
          const recordId = idFactory("record");
          const revisionIds = input.fields.map(() => idFactory("revision"));
          const values = input.fields.map((entry, index) => ({
            id: revisionIds[index] as string,
            entity: input.entity,
            recordId,
            field: entry.field,
            value: jsonbParam(entry.value),
            sourceId: sourceRow.id,
            rawValue: derivedRawValue(entry),
            rawUnit: entry.rawUnit ?? null,
            status: "pending" as const,
            reviewerId: null,
            reviewedAt: null,
            rejectionReason: null,
            supersedesId: null,
          }));
          const insertedRevisions = await tx
            .insert(dataRevisions)
            .values(values)
            .returning();
          if (insertedRevisions.length !== revisionIds.length) {
            throw new ServiceError(
              503,
              "WRITE_FAILED",
              "Failed to store all submission revisions",
            );
          }
          const insertedById = new Map(
            insertedRevisions.map((row) => [row.id, row]),
          );
          const orderedRevisions = revisionIds.map((revisionId) => {
            const row = insertedById.get(revisionId);
            if (!row) {
              throw new ServiceError(
                503,
                "WRITE_FAILED",
                "Failed to store all submission revisions",
              );
            }
            return row;
          });

          await tx.execute(
            sql`INSERT INTO content_submissions (id, idempotency_key, entity, record_id, source_id, request_hash, revision_ids)
              VALUES (${submissionId}, ${input.idempotencyKey}, ${input.entity}, ${recordId}, ${sourceRow.id}, ${requestHash}, ${JSON.stringify(revisionIds)}::text::jsonb)`,
          );

          return {
            submissionId,
            idempotencyKey: input.idempotencyKey,
            entity: input.entity,
            recordId,
            sourceId: sourceRow.id,
            revisions: orderedRevisions.map((row) =>
              toDomainRevision(row, sourceRow),
            ),
            replayed: false,
          };
        });
      } catch (error) {
        if (error instanceof ServiceError) throw error;
        const mapped = mapDatabaseError(error);
        if (mapped) throw mapped;
        throw error;
      }
    },
  };
}
