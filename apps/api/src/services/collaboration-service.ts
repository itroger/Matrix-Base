import {
  and,
  auditEvents,
  type Database,
  dataRevisions,
  desc,
  eq,
  revisionComments,
  sql,
} from "@matrixbase/database";
import type {
  AuditEvent,
  AuditQuery,
  RevisionComment,
} from "@matrixbase/schemas";
import type { AuthenticatedActor } from "../auth";
import { ServiceError } from "../errors";

export interface CommentService {
  listByRevision(revisionId: string): Promise<RevisionComment[]>;
  create(
    revisionId: string,
    body: string,
    author: Pick<AuthenticatedActor, "actorId" | "role">,
  ): Promise<RevisionComment>;
}

export interface AuditInput {
  actorId: string;
  actorRole: AuthenticatedActor["role"];
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  details?: AuditEvent["details"];
}

export interface AuditService {
  append(input: AuditInput): Promise<AuditEvent>;
  list(query: AuditQuery): Promise<AuditEvent[]>;
}

type CommentRow = typeof revisionComments.$inferSelect;
type AuditRow = typeof auditEvents.$inferSelect;

function toDomainComment(row: CommentRow): RevisionComment {
  return {
    id: row.id,
    revisionId: row.revisionId,
    authorId: row.authorId,
    authorRole: row.authorRole as AuthenticatedActor["role"],
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  };
}

function toDomainAudit(row: AuditRow): AuditEvent {
  const details: AuditEvent["details"] =
    typeof row.details === "object" &&
    row.details !== null &&
    !Array.isArray(row.details)
      ? (row.details as AuditEvent["details"])
      : undefined;
  return {
    id: row.id,
    actorId: row.actorId,
    actorRole: row.actorRole as AuthenticatedActor["role"],
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    summary: row.summary,
    ...(details !== undefined ? { details } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

export function createCommentService(db: Database): CommentService {
  return {
    async listByRevision(revisionId) {
      const rows = await db
        .select()
        .from(revisionComments)
        .where(eq(revisionComments.revisionId, revisionId))
        .orderBy(revisionComments.createdAt, revisionComments.id);
      return rows.map(toDomainComment);
    },

    async create(revisionId, body, author) {
      const trimmed = body.trim();
      if (!trimmed || trimmed.length > 4000) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Comment body must be 1-4000 characters",
        );
      }
      const [revision] = await db
        .select({ id: dataRevisions.id })
        .from(dataRevisions)
        .where(eq(dataRevisions.id, revisionId));
      if (!revision) {
        throw new ServiceError(404, "REVISION_NOT_FOUND", "Revision not found");
      }
      const [inserted] = await db
        .insert(revisionComments)
        .values({
          id: crypto.randomUUID(),
          revisionId,
          authorId: author.actorId,
          authorRole: author.role,
          body: trimmed,
        })
        .returning();
      if (!inserted) {
        throw new ServiceError(
          503,
          "WRITE_FAILED",
          "Failed to store revision comment",
        );
      }
      return toDomainComment(inserted);
    },
  };
}

export function createAuditService(db: Database): AuditService {
  return {
    async append(input) {
      const [inserted] = await db
        .insert(auditEvents)
        .values({
          id: crypto.randomUUID(),
          actorId: input.actorId,
          actorRole: input.actorRole,
          action: input.action,
          targetType: input.targetType,
          targetId: input.targetId,
          summary: input.summary,
          details:
            input.details === undefined
              ? null
              : sql`${JSON.stringify(input.details)}::text::jsonb`,
        })
        .returning();
      if (!inserted) {
        throw new ServiceError(
          503,
          "WRITE_FAILED",
          "Failed to store audit event",
        );
      }
      return toDomainAudit(inserted);
    },

    async list(query) {
      const conditions = [];
      if (query.action) conditions.push(eq(auditEvents.action, query.action));
      if (query.targetId) {
        conditions.push(eq(auditEvents.targetId, query.targetId));
      }
      const rows = await db
        .select()
        .from(auditEvents)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
        .limit(query.limit);
      return rows.map(toDomainAudit);
    },
  };
}
