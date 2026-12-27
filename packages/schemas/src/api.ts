import { z } from "zod";
import {
  AiModel,
  Architecture,
  Article,
  Benchmark,
  BenchmarkResult,
  CpuSpecs,
  DataRevision,
  DataSource,
  GpuSpecs,
  Hardware,
  HardwarePartnerVariant,
  Manufacturer,
  MarketObservation,
  ModelVariant,
  Technology,
} from "./domain";

const id = z.uuid();
const name = z.string().trim().min(1);
const instant = z.iso.datetime();

export const UuidParam = id;
export const SlugParam = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const BearerTokenMap = z.record(
  z.string().min(16),
  z.strictObject({
    actorId: id,
    role: z.enum(["submitter", "reviewer", "admin"]),
  }),
);

export const ActorRoleSchema = z.enum(["submitter", "reviewer", "admin"]);
export type ActorRole = z.infer<typeof ActorRoleSchema>;

export const AuthActorResponse = z.discriminatedUnion("authenticated", [
  z.strictObject({
    authenticated: z.literal(false),
  }),
  z.strictObject({
    authenticated: z.literal(true),
    actor: z.strictObject({
      actorId: id,
      role: ActorRoleSchema,
      authMethod: z.enum(["session", "bearer"]),
      email: z.email().optional(),
      name: name.optional(),
    }),
  }),
]);
export type AuthActorResponse = z.infer<typeof AuthActorResponse>;

export const domainEntities = {
  manufacturer: Manufacturer,
  architecture: Architecture,
  hardware: Hardware,
  gpuSpecs: GpuSpecs,
  aiModel: AiModel,
  modelVariant: ModelVariant,
  benchmark: Benchmark,
  benchmarkResult: BenchmarkResult,
  technology: Technology,
  article: Article,
  marketObservation: MarketObservation,
} as const;

export type DomainEntityName = keyof typeof domainEntities;

export const DomainEntityNameSchema = z.enum(
  Object.keys(domainEntities) as [DomainEntityName, ...DomainEntityName[]],
);

export const ReviewStatusSchema = z.enum(["pending", "verified", "rejected"]);
export type ReviewStatus = z.infer<typeof ReviewStatusSchema>;

export const CreateRevisionRequest = z
  .strictObject({
    id: id.optional(),
    entity: DomainEntityNameSchema,
    recordId: id,
    field: name,
    value: z.json(),
    source: DataSource,
    rawValue: name,
    rawUnit: name.optional(),
    supersedesId: id.optional(),
  })
  .superRefine((r, ctx) => {
    const fields: Record<string, z.ZodType> = domainEntities[r.entity].shape;
    const invalid = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });

    if (
      !Object.hasOwn(fields, r.field) ||
      r.field === "id" ||
      (r.entity === "gpuSpecs" && r.field === "hardwareId")
    ) {
      invalid("field", "Expected a mutable domain field");
    } else if (!fields[r.field]?.safeParse(r.value).success) {
      invalid("value", "Value must match the domain field");
    }

    if (r.id && r.supersedesId === r.id) {
      invalid("supersedesId", "Cannot supersede itself");
    }
  });
export type CreateRevisionRequest = z.infer<typeof CreateRevisionRequest>;

export const SubmissionEntitySchema = z.enum([
  "article",
  "technology",
  "marketObservation",
]);
export type SubmissionEntity = z.infer<typeof SubmissionEntitySchema>;

export const SubmissionField = z.strictObject({
  field: name,
  value: z.json(),
  rawValue: name.optional(),
  rawUnit: name.optional(),
});
export type SubmissionField = z.infer<typeof SubmissionField>;

function derivedRawValue(field: SubmissionField): string {
  if (field.rawValue !== undefined) return field.rawValue.trim();
  if (typeof field.value === "string") return field.value.trim();
  return (JSON.stringify(field.value) ?? "").trim();
}

export const CreateSubmissionRequest = z
  .strictObject({
    idempotencyKey: z
      .string()
      .trim()
      .min(8)
      .max(128)
      .regex(/^[a-zA-Z0-9._-]+$/),
    entity: SubmissionEntitySchema,
    fields: z.array(SubmissionField).min(1).max(50),
    source: DataSource,
  })
  .superRefine((request, ctx) => {
    const seen = new Set<string>();
    const entityFields: Record<string, z.ZodType> =
      domainEntities[request.entity].shape;
    request.fields.forEach((entry, index) => {
      if (seen.has(entry.field)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "field"],
          message: "Duplicate field in submission",
        });
      }
      seen.add(entry.field);
      if (!Object.hasOwn(entityFields, entry.field) || entry.field === "id") {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "field"],
          message: "Expected a mutable domain field",
        });
      } else if (!entityFields[entry.field]?.safeParse(entry.value).success) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "value"],
          message: "Value must match the domain field",
        });
      }
      if (!derivedRawValue(entry)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "rawValue"],
          message: "Raw value must not be empty",
        });
      }
    });
  });
export type CreateSubmissionRequest = z.infer<typeof CreateSubmissionRequest>;

export const CreateSubmissionResponse = z.strictObject({
  submissionId: id,
  idempotencyKey: name,
  entity: SubmissionEntitySchema,
  recordId: id,
  sourceId: id,
  revisions: z.array(DataRevision),
  replayed: z.boolean(),
});
export type CreateSubmissionResponse = z.infer<typeof CreateSubmissionResponse>;

export const ReviewDecisionRequest = z.discriminatedUnion("decision", [
  z.strictObject({
    decision: z.literal("verify"),
  }),
  z.strictObject({
    decision: z.literal("reject"),
    reason: name,
  }),
]);
export type ReviewDecisionRequest = z.infer<typeof ReviewDecisionRequest>;

export const PublishRecordRequest = z.strictObject({
  entity: DomainEntityNameSchema,
  recordId: id,
});
export type PublishRecordRequest = z.infer<typeof PublishRecordRequest>;

export const RevisionQuery = z.strictObject({
  entity: DomainEntityNameSchema.optional(),
  recordId: id.optional(),
  field: name.optional(),
  status: ReviewStatusSchema.optional(),
});
export type RevisionQuery = z.infer<typeof RevisionQuery>;

export const RevisionListResponse = z.strictObject({
  items: z.array(DataRevision),
});
export type RevisionListResponse = z.infer<typeof RevisionListResponse>;

export const PublishRecordResponse = z.strictObject({
  entity: DomainEntityNameSchema,
  recordId: id,
  record: z.record(z.string(), z.unknown()),
  provenance: z.record(z.string(), id),
});
export type PublishRecordResponse = z.infer<typeof PublishRecordResponse>;

export const CatalogGpuItem = z.strictObject({
  hardware: Hardware,
  manufacturer: Manufacturer,
  architecture: Architecture,
  specs: GpuSpecs,
  partnerVariants: z.array(HardwarePartnerVariant).optional(),
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogGpuItem = z.infer<typeof CatalogGpuItem>;

export const CatalogGpuListResponse = z.strictObject({
  items: z.array(CatalogGpuItem),
});
export type CatalogGpuListResponse = z.infer<typeof CatalogGpuListResponse>;

export const CatalogCpuItem = z.strictObject({
  hardware: Hardware,
  manufacturer: Manufacturer,
  architecture: Architecture,
  specs: CpuSpecs,
});
export type CatalogCpuItem = z.infer<typeof CatalogCpuItem>;

export const CatalogCpuListResponse = z.strictObject({
  items: z.array(CatalogCpuItem),
});
export type CatalogCpuListResponse = z.infer<typeof CatalogCpuListResponse>;

export const CatalogModelVariantEntry = z.strictObject({
  variant: ModelVariant,
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogModelVariantEntry = z.infer<typeof CatalogModelVariantEntry>;

export const CatalogModelItem = z.strictObject({
  model: AiModel,
  variants: z.array(CatalogModelVariantEntry),
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogModelItem = z.infer<typeof CatalogModelItem>;

export const CatalogModelListResponse = z.strictObject({
  items: z.array(CatalogModelItem),
});
export type CatalogModelListResponse = z.infer<typeof CatalogModelListResponse>;

export const CatalogBenchmarkResultEntry = z.strictObject({
  result: BenchmarkResult,
  hardware: Hardware,
  manufacturer: Manufacturer,
  variant: ModelVariant.optional(),
  model: AiModel.optional(),
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogBenchmarkResultEntry = z.infer<
  typeof CatalogBenchmarkResultEntry
>;

export const CatalogBenchmarkItem = z.strictObject({
  benchmark: Benchmark,
  results: z.array(CatalogBenchmarkResultEntry),
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogBenchmarkItem = z.infer<typeof CatalogBenchmarkItem>;

export const CatalogBenchmarkListResponse = z.strictObject({
  items: z.array(CatalogBenchmarkItem),
});
export type CatalogBenchmarkListResponse = z.infer<
  typeof CatalogBenchmarkListResponse
>;

export const CatalogTechnologyListResponse = z.strictObject({
  items: z.array(Technology),
});
export type CatalogTechnologyListResponse = z.infer<
  typeof CatalogTechnologyListResponse
>;

export const CatalogTechnologyItem = z.strictObject({
  technology: Technology,
  articles: z.array(Article),
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogTechnologyItem = z.infer<typeof CatalogTechnologyItem>;

export const CatalogArticleListResponse = z.strictObject({
  items: z.array(Article),
});
export type CatalogArticleListResponse = z.infer<
  typeof CatalogArticleListResponse
>;

export const CatalogArticleItem = z.strictObject({
  article: Article,
  technology: Technology.optional(),
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogArticleItem = z.infer<typeof CatalogArticleItem>;

export const CatalogMarketObservationListResponse = z.strictObject({
  items: z.array(MarketObservation),
});
export type CatalogMarketObservationListResponse = z.infer<
  typeof CatalogMarketObservationListResponse
>;

export const CatalogMarketObservationItem = z.strictObject({
  observation: MarketObservation,
  provenance: z.record(z.string(), id).optional(),
});
export type CatalogMarketObservationItem = z.infer<
  typeof CatalogMarketObservationItem
>;

export const SearchTypeSchema = z.enum([
  "hardware",
  "aiModel",
  "technology",
  "marketObservation",
]);
export type SearchType = z.infer<typeof SearchTypeSchema>;

export const SearchQuery = z.strictObject({
  q: z.string().trim().min(1).max(200),
  type: SearchTypeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(1000).default(0),
});
export type SearchQuery = z.infer<typeof SearchQuery>;

export const SearchHit = z.strictObject({
  type: SearchTypeSchema,
  recordId: id,
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: name,
  subtitle: name,
  summary: name,
  href: z.string().startsWith("/"),
});
export type SearchHit = z.infer<typeof SearchHit>;

export const SearchResponse = z.strictObject({
  query: z.string().trim().min(1).max(200),
  items: z.array(SearchHit),
  total: z.int().nonnegative(),
  limit: z.int().positive(),
  offset: z.int().nonnegative(),
  processingTimeMs: z.number().nonnegative().optional(),
});
export type SearchResponse = z.infer<typeof SearchResponse>;

export const SemanticSearchHit = SearchHit.extend({
  similarity: z.number().min(-1).max(1),
});
export type SemanticSearchHit = z.infer<typeof SemanticSearchHit>;

export const SemanticSearchResponse = z.strictObject({
  query: z.string().trim().min(1).max(200),
  items: z.array(SemanticSearchHit),
  total: z.int().nonnegative(),
  limit: z.int().positive(),
  offset: z.int().nonnegative(),
});
export type SemanticSearchResponse = z.infer<typeof SemanticSearchResponse>;

export const AssistantHistoryMessage = z.strictObject({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
});
export type AssistantHistoryMessage = z.infer<typeof AssistantHistoryMessage>;

export const AssistantQuestion = z.strictObject({
  question: z.string().trim().min(3).max(500),
  history: z.array(AssistantHistoryMessage).max(20).optional(),
});
export type AssistantQuestion = z.infer<typeof AssistantQuestion>;

export const AssistantAnswer = z.strictObject({
  answer: z.string().trim().min(1),
  citations: z.array(SearchHit),
  grounded: z.boolean(),
});
export type AssistantAnswer = z.infer<typeof AssistantAnswer>;

export const AssistantStreamMetrics = z.strictObject({
  retrievalMs: z.number().nonnegative(),
  modelFirstTokenMs: z.number().nonnegative().optional(),
  baseFirstDeltaForwardMs: z.number().nonnegative().optional(),
  totalDurationMs: z.number().nonnegative(),
});
export type AssistantStreamMetrics = z.infer<typeof AssistantStreamMetrics>;

export const AssistantCitationValidation = z.strictObject({
  valid: z.boolean(),
  referenced: z.array(z.int().positive()),
  invalid: z.array(z.int().nonnegative()),
});
export type AssistantCitationValidation = z.infer<
  typeof AssistantCitationValidation
>;

export const AssistantStreamUsage = z.strictObject({
  inputTokens: z.number().nonnegative().optional(),
  outputTokens: z.number().nonnegative().optional(),
  totalTokens: z.number().nonnegative().optional(),
});
export type AssistantStreamUsage = z.infer<typeof AssistantStreamUsage>;

export const AssistantStreamCreatedEvent = z.strictObject({
  id: name,
  requestId: name,
  model: name.optional(),
  createdAt: instant,
});
export type AssistantStreamCreatedEvent = z.infer<
  typeof AssistantStreamCreatedEvent
>;

export const AssistantStreamDeltaEvent = z.strictObject({
  id: name,
  requestId: name,
  delta: z.string(),
});
export type AssistantStreamDeltaEvent = z.infer<
  typeof AssistantStreamDeltaEvent
>;

export const AssistantStreamCitationsEvent = z.strictObject({
  requestId: name,
  citations: z.array(SearchHit),
  grounded: z.boolean(),
  validated: z.boolean(),
  referenced: z.array(z.int().positive()).optional(),
});
export type AssistantStreamCitationsEvent = z.infer<
  typeof AssistantStreamCitationsEvent
>;

export const AssistantStreamCompletedEvent = z.strictObject({
  id: name,
  requestId: name,
  answer: z.string().trim().min(1),
  citations: z.array(SearchHit),
  grounded: z.boolean(),
  citationValidation: AssistantCitationValidation.optional(),
  usage: AssistantStreamUsage.optional(),
  metrics: AssistantStreamMetrics,
});
export type AssistantStreamCompletedEvent = z.infer<
  typeof AssistantStreamCompletedEvent
>;

export const AssistantStreamFailedEvent = z.strictObject({
  id: name.optional(),
  requestId: name,
  code: name,
  message: name,
  retryable: z.boolean(),
});
export type AssistantStreamFailedEvent = z.infer<
  typeof AssistantStreamFailedEvent
>;

export const AssistantStreamCancelledEvent = z.strictObject({
  id: name.optional(),
  requestId: name,
  reason: name,
});
export type AssistantStreamCancelledEvent = z.infer<
  typeof AssistantStreamCancelledEvent
>;

export const EvidenceArtifact = z.strictObject({
  id,
  revisionId: id,
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  byteSize: z.int().positive(),
  mediaType: name,
  originalFilename: name.optional(),
  createdAt: instant,
});
export type EvidenceArtifact = z.infer<typeof EvidenceArtifact>;

export const EvidenceArtifactListResponse = z.strictObject({
  items: z.array(EvidenceArtifact),
});
export type EvidenceArtifactListResponse = z.infer<
  typeof EvidenceArtifactListResponse
>;

export const JobRunStatusSchema = z.enum(["running", "succeeded", "failed"]);
export type JobRunStatus = z.infer<typeof JobRunStatusSchema>;

export const JobRun = z.strictObject({
  id,
  queue: name,
  jobId: name,
  status: JobRunStatusSchema,
  attempt: z.int().positive(),
  payload: z.record(z.string(), z.json()),
  result: z.json().optional(),
  error: name.optional(),
  startedAt: instant,
  finishedAt: instant.optional(),
});
export type JobRun = z.infer<typeof JobRun>;

export const JobRunQuery = z.strictObject({
  queue: name.optional(),
  status: JobRunStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type JobRunQuery = z.infer<typeof JobRunQuery>;

export const JobRunListResponse = z.strictObject({
  items: z.array(JobRun),
});
export type JobRunListResponse = z.infer<typeof JobRunListResponse>;

export const RevisionComment = z.strictObject({
  id,
  revisionId: id,
  authorId: id,
  authorRole: ActorRoleSchema,
  body: z.string().trim().min(1).max(4000),
  createdAt: instant,
});
export type RevisionComment = z.infer<typeof RevisionComment>;

export const CreateRevisionCommentRequest = z.strictObject({
  body: z.string().trim().min(1).max(4000),
});
export type CreateRevisionCommentRequest = z.infer<
  typeof CreateRevisionCommentRequest
>;

export const RevisionCommentListResponse = z.strictObject({
  items: z.array(RevisionComment),
});
export type RevisionCommentListResponse = z.infer<
  typeof RevisionCommentListResponse
>;

export const AuditEvent = z.strictObject({
  id,
  actorId: id,
  actorRole: ActorRoleSchema,
  action: name,
  targetType: name,
  targetId: name,
  summary: name,
  details: z.record(z.string(), z.json()).optional(),
  createdAt: instant,
});
export type AuditEvent = z.infer<typeof AuditEvent>;

export const AuditQuery = z.strictObject({
  action: name.optional(),
  targetId: name.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type AuditQuery = z.infer<typeof AuditQuery>;

export const AuditEventListResponse = z.strictObject({
  items: z.array(AuditEvent),
});
export type AuditEventListResponse = z.infer<typeof AuditEventListResponse>;

export const ApiErrorResponse = z.strictObject({
  error: z.strictObject({
    code: name,
    message: name,
    details: z.unknown().optional(),
  }),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponse>;

export const ApiVersionResponse = z.strictObject({
  service: z.literal("MatrixBase"),
  version: z.literal("v1"),
  timestamp: instant.optional(),
});

export const DependencyNameSchema = z.enum([
  "postgresql",
  "meilisearch",
  "valkey",
  "matrix-agent",
]);
export type DependencyName = z.infer<typeof DependencyNameSchema>;

export const DependencyStatusSchema = z.enum(["ok", "unavailable"]);
export type DependencyStatus = z.infer<typeof DependencyStatusSchema>;

export const SystemDependencyStatus = z.strictObject({
  name: DependencyNameSchema,
  required: z.boolean(),
  status: DependencyStatusSchema,
  latencyMs: z.number().nonnegative().optional(),
});
export type SystemDependencyStatus = z.infer<typeof SystemDependencyStatus>;

export const SystemStatusSchema = z.enum(["ok", "degraded", "unavailable"]);
export type SystemStatus = z.infer<typeof SystemStatusSchema>;

export const SystemStatusResponse = z.strictObject({
  status: SystemStatusSchema,
  checkedAt: instant,
  dependencies: z.array(SystemDependencyStatus),
});
export type SystemStatusResponse = z.infer<typeof SystemStatusResponse>;

const qualityCoverage = z.number().min(0).max(1);

export const CatalogQualityFieldCoverage = z.strictObject({
  field: name,
  optional: z.boolean(),
  present: z.int().nonnegative(),
  coverage: qualityCoverage,
});
export type CatalogQualityFieldCoverage = z.infer<
  typeof CatalogQualityFieldCoverage
>;

export const CatalogQualityCompleteness = z.strictObject({
  entity: name,
  records: z.int().nonnegative(),
  optionalFields: z.int().nonnegative(),
  populatedOptionalFields: z.int().nonnegative(),
  optionalCoverage: qualityCoverage,
  fields: z.array(CatalogQualityFieldCoverage),
});
export type CatalogQualityCompleteness = z.infer<
  typeof CatalogQualityCompleteness
>;

export const CatalogQualitySearchIndex = z.strictObject({
  exists: z.boolean(),
  inSync: z.boolean(),
  expectedDocuments: z.int().nonnegative(),
  indexedDocuments: z.int().nonnegative(),
  missingCount: z.int().nonnegative(),
  extraCount: z.int().nonnegative(),
  contentMismatchCount: z.int().nonnegative(),
  missingIds: z.array(name),
  extraIds: z.array(name),
  contentMismatchIds: z.array(name),
});
export type CatalogQualitySearchIndex = z.infer<
  typeof CatalogQualitySearchIndex
>;

export const CatalogQualitySemanticIndex = z.strictObject({
  inSync: z.boolean(),
  expectedDocuments: z.int().nonnegative(),
  indexedDocuments: z.int().nonnegative(),
  configuredModel: name.nullable(),
  indexedModels: z.array(name),
  modelMatches: z.boolean(),
  missingCount: z.int().nonnegative(),
  extraCount: z.int().nonnegative(),
  missingIds: z.array(name),
  extraIds: z.array(name),
});
export type CatalogQualitySemanticIndex = z.infer<
  typeof CatalogQualitySemanticIndex
>;

export const CatalogQualityReport = z.strictObject({
  generatedAt: instant,
  published: z.strictObject({
    gpus: z.int().nonnegative(),
    aiModels: z.int().nonnegative(),
    modelVariants: z.int().nonnegative(),
    benchmarks: z.int().nonnegative(),
    benchmarkResults: z.int().nonnegative(),
    technologies: z.int().nonnegative(),
    articles: z.int().nonnegative(),
    marketObservations: z.int().nonnegative(),
  }),
  completeness: z.array(CatalogQualityCompleteness),
  provenance: z.strictObject({
    publishedFields: z.int().nonnegative(),
    fieldsWithVerifiedProvenance: z.int().nonnegative(),
    coverage: qualityCoverage,
    recordsWithFullProvenance: z.int().nonnegative(),
    recordsChecked: z.int().nonnegative(),
    activeVerifiedRevisions: z.int().nonnegative(),
    sources: z.strictObject({
      total: z.int().nonnegative(),
      official: z.int().nonnegative(),
      independent: z.int().nonnegative(),
      aggregator: z.int().nonnegative(),
      community: z.int().nonnegative(),
      referencedByActiveRevisions: z.int().nonnegative(),
    }),
  }),
  freshness: z.strictObject({
    latestPublishedAt: instant.nullable(),
    latestVerifiedAt: instant.nullable(),
    latestSourceRetrievedAt: instant.nullable(),
    byEntity: z.array(
      z.strictObject({
        entity: name,
        latestPublishedAt: instant.nullable(),
      }),
    ),
  }),
  searchIndex: CatalogQualitySearchIndex.optional(),
  semanticIndex: CatalogQualitySemanticIndex.optional(),
});
export type CatalogQualityReport = z.infer<typeof CatalogQualityReport>;
