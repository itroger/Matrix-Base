import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import {
  bunJsonb,
  dataSourceKindEnum,
  domainEntityEnum,
  httpUrlPattern,
  reviewStatusEnum,
  SEMANTIC_EMBEDDING_DIMENSIONS,
} from "./shared";

export const dataSources = pgTable(
  "data_sources",
  {
    id: uuid("id").primaryKey(),
    kind: dataSourceKindEnum("kind").notNull(),
    publisher: text("publisher").notNull(),
    url: text("url").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    locator: text("locator").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("data_sources_kind_idx").on(table.kind),
    index("data_sources_retrieved_at_idx").on(table.retrievedAt),
    check(
      "data_sources_publisher_non_empty",
      sql`length(btrim(${table.publisher})) > 0`,
    ),
    check(
      "data_sources_url_http",
      sql`${table.url} ~* ${sql.raw(`'${httpUrlPattern}'`)}`,
    ),
    check(
      "data_sources_locator_non_empty",
      sql`length(btrim(${table.locator})) > 0`,
    ),
  ],
);

export const dataRevisions = pgTable(
  "data_revisions",
  {
    id: uuid("id").primaryKey(),
    entity: domainEntityEnum("entity").notNull(),
    recordId: uuid("record_id").notNull(),
    field: text("field").notNull(),
    value: bunJsonb("value").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "restrict" }),
    rawValue: text("raw_value").notNull(),
    rawUnit: text("raw_unit"),
    status: reviewStatusEnum("status").notNull().default("pending"),
    reviewerId: uuid("reviewer_id"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    supersedesId: uuid("supersedes_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("data_revisions_id_target_unique").on(
      table.id,
      table.entity,
      table.recordId,
      table.field,
    ),
    foreignKey({
      name: "data_revisions_supersedes_same_field_fk",
      columns: [table.supersedesId, table.entity, table.recordId, table.field],
      foreignColumns: [table.id, table.entity, table.recordId, table.field],
    }).onDelete("restrict"),
    index("data_revisions_target_idx").on(
      table.entity,
      table.recordId,
      table.field,
    ),
    index("data_revisions_source_id_idx").on(table.sourceId),
    index("data_revisions_status_idx").on(table.status),
    uniqueIndex("data_revisions_verified_root_unique")
      .on(table.entity, table.recordId, table.field)
      .where(
        sql`${table.status} = 'verified' AND ${table.supersedesId} IS NULL`,
      ),
    uniqueIndex("data_revisions_verified_supersedes_unique")
      .on(table.supersedesId)
      .where(
        sql`${table.status} = 'verified' AND ${table.supersedesId} IS NOT NULL`,
      ),
    check(
      "data_revisions_field_mutable",
      sql`length(btrim(${table.field})) > 0
        AND ${table.field} <> 'id'
        AND NOT (
          ${table.entity} IN ('gpuSpecs', 'cpuSpecs', 'motherboardSpecs')
          AND ${table.field} = 'hardwareId'
        )`,
    ),
    check(
      "data_revisions_raw_value_non_empty",
      sql`length(btrim(${table.rawValue})) > 0`,
    ),
    check(
      "data_revisions_raw_unit_non_empty",
      sql`${table.rawUnit} IS NULL OR length(btrim(${table.rawUnit})) > 0`,
    ),
    check(
      "data_revisions_no_self_supersede",
      sql`${table.supersedesId} IS NULL OR ${table.supersedesId} <> ${table.id}`,
    ),
    check(
      "data_revisions_review_state_valid",
      sql`(
        ${table.status} = 'pending'
        AND ${table.reviewerId} IS NULL
        AND ${table.reviewedAt} IS NULL
        AND ${table.rejectionReason} IS NULL
      ) OR (
        ${table.status} = 'verified'
        AND ${table.reviewerId} IS NOT NULL
        AND ${table.reviewedAt} IS NOT NULL
        AND ${table.rejectionReason} IS NULL
      ) OR (
        ${table.status} = 'rejected'
        AND ${table.reviewerId} IS NOT NULL
        AND ${table.reviewedAt} IS NOT NULL
        AND ${table.rejectionReason} IS NOT NULL
        AND length(btrim(${table.rejectionReason})) > 0
      )`,
    ),
  ],
);

export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id").primaryKey(),
    queue: text("queue").notNull(),
    jobId: text("job_id").notNull(),
    status: text("status").notNull().default("running"),
    attempt: integer("attempt").notNull().default(1),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    result: bunJsonb("result"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("job_runs_queue_idx").on(table.queue),
    index("job_runs_status_idx").on(table.status),
    index("job_runs_started_at_idx").on(table.startedAt),
    check("job_runs_queue_non_empty", sql`length(btrim(${table.queue})) > 0`),
    check("job_runs_job_id_non_empty", sql`length(btrim(${table.jobId})) > 0`),
    check(
      "job_runs_status_valid",
      sql`${table.status} IN ('running', 'succeeded', 'failed')`,
    ),
    check("job_runs_attempt_positive", sql`${table.attempt} > 0`),
    check(
      "job_runs_failed_requires_error",
      sql`${table.status} <> 'failed' OR (${table.error} IS NOT NULL AND length(btrim(${table.error})) > 0)`,
    ),
    check(
      "job_runs_completed_requires_finished_at",
      sql`${table.status} = 'running' OR ${table.finishedAt} IS NOT NULL`,
    ),
  ],
);

export const semanticDocuments = pgTable(
  "semantic_documents",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    recordId: uuid("record_id").notNull(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull(),
    summary: text("summary").notNull(),
    href: text("href").notNull(),
    embedding: vector("embedding", {
      dimensions: SEMANTIC_EMBEDDING_DIMENSIONS,
    }).notNull(),
    contentHash: text("content_hash").notNull(),
    embeddingModel: text("embedding_model").notNull(),
    embeddedAt: timestamp("embedded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("semantic_documents_type_idx").on(table.type),
    index("semantic_documents_record_id_idx").on(table.recordId),
    check(
      "semantic_documents_type_valid",
      sql`${table.type} IN ('hardware', 'aiModel', 'benchmark', 'technology', 'marketObservation')`,
    ),
    check(
      "semantic_documents_title_non_empty",
      sql`length(btrim(${table.title})) > 0`,
    ),
    check(
      "semantic_documents_content_hash_format",
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "semantic_documents_embedding_model_non_empty",
      sql`length(btrim(${table.embeddingModel})) > 0`,
    ),
  ],
);

// Supplemental claims keep their deterministic submission IDs and original timestamps.
export const revisionEvidence = pgTable(
  "revision_evidence",
  {
    claimId: uuid("claim_id").primaryKey(),
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => dataRevisions.id, { onDelete: "restrict" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("revision_evidence_revision_idx").on(table.revisionId)],
);
