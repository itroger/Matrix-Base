import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { type FetchLike, runIngestion } from "@matrix-base/ingestion";
import {
  type CreateRevisionRequest,
  type DataRevision,
  type DomainEntityName,
  domainEntities,
  type PublishRecordResponse,
  type ReviewDecisionRequest,
  type RevisionQuery,
} from "@matrix-base/schemas";
import { createApp } from "./app";
import { type AuthenticatedActor, createBearerActorResolver } from "./auth";
import { ServiceError } from "./errors";
import type { CatalogService } from "./services/catalog-service";

const submitterToken = "flow-submitter-token-123456";
const reviewerToken = "flow-reviewer-token-1234567";
const submitterId = "00000000-0000-4000-8000-000000000801";
const reviewerId = "00000000-0000-4000-8000-000000000802";
const manifestPath = resolve(
  import.meta.dir,
  "../../../data/manifests/models/meta-llama-3-1-8b-instruct.json",
);

function createInMemoryCatalog() {
  const sources = new Map<string, CreateRevisionRequest["source"]>();
  const revisions = new Map<string, DataRevision>();
  const published = new Map<
    string,
    { record: Record<string, unknown>; provenance: Record<string, string> }
  >();

  const catalog = {
    async submitRevision(input: CreateRevisionRequest): Promise<DataRevision> {
      const existingSource = sources.get(input.source.id);
      if (existingSource) {
        const sameSnapshot =
          existingSource.kind === input.source.kind &&
          existingSource.publisher === input.source.publisher &&
          existingSource.url === input.source.url &&
          existingSource.locator === input.source.locator &&
          Date.parse(existingSource.retrievedAt) ===
            Date.parse(input.source.retrievedAt);
        if (!sameSnapshot) {
          throw new ServiceError(
            409,
            "SOURCE_CONFLICT",
            "Source snapshot is immutable",
          );
        }
      } else {
        sources.set(input.source.id, input.source);
      }
      const id = input.id ?? crypto.randomUUID();
      if (revisions.has(id)) {
        throw new ServiceError(
          409,
          "CONFLICT",
          "A record with conflicting unique identity already exists",
        );
      }
      const revision: DataRevision = {
        id,
        entity: input.entity,
        recordId: input.recordId,
        field: input.field,
        value: input.value,
        source: input.source,
        rawValue: input.rawValue,
        ...(input.rawUnit ? { rawUnit: input.rawUnit } : {}),
        review: { status: "pending" },
        ...(input.supersedesId ? { supersedesId: input.supersedesId } : {}),
      };
      revisions.set(id, revision);
      return revision;
    },
    async getRevision(id: string): Promise<DataRevision> {
      const revision = revisions.get(id);
      if (!revision) {
        throw new ServiceError(404, "REVISION_NOT_FOUND", "Revision not found");
      }
      return revision;
    },
    async listRevisions(query: RevisionQuery): Promise<DataRevision[]> {
      return [...revisions.values()].filter(
        (revision) =>
          (!query.entity || revision.entity === query.entity) &&
          (!query.recordId || revision.recordId === query.recordId) &&
          (!query.field || revision.field === query.field) &&
          (!query.status || revision.review.status === query.status),
      );
    },
    async reviewRevision(
      revisionId: string,
      decision: ReviewDecisionRequest,
      reviewer: AuthenticatedActor,
    ): Promise<DataRevision> {
      const revision = revisions.get(revisionId);
      if (!revision) {
        throw new ServiceError(404, "REVISION_NOT_FOUND", "Revision not found");
      }
      if (revision.review.status !== "pending") {
        throw new ServiceError(
          409,
          "TERMINAL_STATUS",
          "Revision decision is terminal",
        );
      }
      const updated: DataRevision =
        decision.decision === "verify"
          ? {
              ...revision,
              review: {
                status: "verified",
                reviewerId: reviewer.actorId,
                verifiedAt: new Date().toISOString(),
              },
            }
          : {
              ...revision,
              review: {
                status: "rejected",
                reviewerId: reviewer.actorId,
                rejectedAt: new Date().toISOString(),
                reason: decision.reason,
              },
            };
      revisions.set(revisionId, updated);
      return updated;
    },
    async publishRecord(
      entity: DomainEntityName,
      recordId: string,
    ): Promise<PublishRecordResponse> {
      const verified = [...revisions.values()].filter(
        (revision) =>
          revision.entity === entity &&
          revision.recordId === recordId &&
          revision.review.status === "verified",
      );
      const candidate: Record<string, unknown> =
        entity === "gpuSpecs" ? { hardwareId: recordId } : { id: recordId };
      const provenance: Record<string, string> = {};
      for (const revision of verified) {
        candidate[revision.field] = revision.value;
        provenance[revision.field] = revision.id;
      }
      const parsed = domainEntities[entity].safeParse(candidate);
      if (!parsed.success) {
        throw new ServiceError(
          422,
          "INCOMPLETE_EVIDENCE",
          "Verified field evidence is incomplete or invalid for publication",
        );
      }
      const record = parsed.data as Record<string, unknown>;
      published.set(`${entity}:${recordId}`, { record, provenance });
      return { entity, recordId, record, provenance };
    },
  };

  return {
    catalog: catalog as unknown as CatalogService,
    revisions,
    published,
  };
}

test("full ingestion review publication workflow enforces permissions, idempotency, and pending state", async () => {
  const { catalog, revisions, published } = createInMemoryCatalog();
  const app = createApp(async () => true, {
    catalog,
    rateLimit: { enabled: false },
    resolveActor: createBearerActorResolver(
      JSON.stringify({
        [submitterToken]: { actorId: submitterId, role: "submitter" },
        [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
      }),
    ),
  });
  const fetchImpl: FetchLike = async (input, init) => {
    const url = new URL(input);
    return app.request(`${url.pathname}${url.search}`, init);
  };

  // 1. Submitter imports pending revisions through @matrix-base/ingestion.
  const submitted = await runIngestion({
    manifestPaths: [manifestPath],
    apiUrl: "http://127.0.0.1:3080",
    token: submitterToken,
    fetchImpl,
  });
  expect(submitted.dryRun).toBe(false);
  if (submitted.dryRun) throw new Error("Expected live ingestion results");
  const [result] = submitted.results;
  expect(result?.kind).toBe("model");
  if (result?.kind !== "model") {
    throw new Error("Expected model ingestion result");
  }
  expect(result.submittedCount).toBe(result.revisionIds.length);
  expect(result.submittedCount).toBeGreaterThanOrEqual(9);
  expect(result.ids.variantIds).toHaveLength(1);
  expect(published.size).toBe(0);
  for (const revision of revisions.values()) {
    expect(revision.review.status).toBe("pending");
  }

  // 2. Unauthorized writes fail closed and submitters cannot review or publish.
  await expect(
    runIngestion({
      manifestPaths: [manifestPath],
      apiUrl: "http://127.0.0.1:3080",
      token: "unauthorized-token-1234",
      fetchImpl,
    }),
  ).rejects.toMatchObject({ status: 401 });

  const firstRevisionId = result.revisionIds[0];
  if (!firstRevisionId) throw new Error("Expected a revision id");
  const submitterReview = await app.request(
    `/api/v1/revisions/${firstRevisionId}/review`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${submitterToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "verify" }),
    },
  );
  expect(submitterReview.status).toBe(403);

  const submitterPublish = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity: "aiModel", recordId: result.ids.aiModelId }),
  });
  expect(submitterPublish.status).toBe(403);

  // 3. Reviewer verifies pending revisions; publication fails until complete.
  const verifyRevision = async (revisionId: string) => {
    const response = await app.request(
      `/api/v1/revisions/${revisionId}/review`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ decision: "verify" }),
      },
    );
    expect(response.status).toBe(200);
    const revision = (await response.json()) as DataRevision;
    expect(revision.review.status).toBe("verified");
  };
  await verifyRevision(firstRevisionId);

  const incompletePublish = await app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity: "aiModel", recordId: result.ids.aiModelId }),
  });
  expect(incompletePublish.status).toBe(422);

  for (const revisionId of result.revisionIds.slice(1)) {
    await verifyRevision(revisionId);
  }

  const publish = async (entity: string, recordId: string) => {
    const response = await app.request("/api/v1/publish", {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ entity, recordId }),
    });
    expect(response.status).toBe(200);
    return (await response.json()) as PublishRecordResponse;
  };
  const modelPublished = await publish("aiModel", result.ids.aiModelId);
  const variantId = result.ids.variantIds[0];
  if (!variantId) throw new Error("Expected a model variant id");
  const variantPublished = await publish("modelVariant", variantId);

  expect(modelPublished.record).toMatchObject({
    id: result.ids.aiModelId,
    slug: "meta-llama-3-1",
    developer: "Meta",
  });
  expect(variantPublished.record).toMatchObject({
    id: variantId,
    slug: "llama-3-1-8b-instruct",
    parameters: 8030261248,
    precision: "BF16",
    contextTokens: 131072,
  });
  expect(
    Object.keys(variantPublished.provenance).length,
  ).toBeGreaterThanOrEqual(6);
  expect(published.size).toBe(2);

  // 4. Re-importing the same manifest is idempotent and adds no pending rows.
  const revisionCount = revisions.size;
  const reimported = await runIngestion({
    manifestPaths: [manifestPath],
    apiUrl: "http://127.0.0.1:3080",
    token: submitterToken,
    fetchImpl,
  });
  expect(reimported.dryRun).toBe(false);
  if (reimported.dryRun) throw new Error("Expected live ingestion results");
  expect(reimported.results[0]?.submittedCount).toBe(result.submittedCount);
  expect(revisions.size).toBe(revisionCount);
});
