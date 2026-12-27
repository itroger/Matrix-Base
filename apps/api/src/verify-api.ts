import assert from "node:assert/strict";
import {
  architectures,
  createDatabase,
  dataRevisions,
  dataSources,
  gpuSpecs,
  hardware,
  inArray,
  manufacturers,
} from "@matrix-base/database";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createCatalogService } from "./services/catalog-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
const database = createDatabase(connectionString);

const submitterToken = "verify-api-submitter-token-0001";
const reviewerToken = "verify-api-reviewer-token-0002";
const submitterId = crypto.randomUUID();
const reviewerId = crypto.randomUUID();

const app = createApp(database.ready, {
  catalog: createCatalogService(database.db),
  rateLimit: { enabled: false },
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerId, role: "reviewer" },
    }),
  ),
});

const manufacturerId = crypto.randomUUID();
const architectureId = crypto.randomUUID();
const gpuId = crypto.randomUUID();
const sourceId = crypto.randomUUID();
const suffix = manufacturerId.slice(0, 8);
const gpuSlug = `verify-gpu-${suffix}`;

const createdRevisionIds: string[] = [];

const source = {
  id: sourceId,
  kind: "official" as const,
  publisher: "Verification Fixture",
  url: "https://example.org/specs/fixture-gpu",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  locator: "Table 1",
};

async function submitField(
  entity: string,
  recordId: string,
  field: string,
  value: unknown,
  rawValue: string,
  options: { rawUnit?: string; supersedesId?: string } = {},
) {
  const res = await app.request("/api/v1/revisions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${submitterToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      entity,
      recordId,
      field,
      value,
      rawValue,
      ...(options.rawUnit ? { rawUnit: options.rawUnit } : {}),
      ...(options.supersedesId ? { supersedesId: options.supersedesId } : {}),
      source,
    }),
  });
  assert.equal(res.status, 201, `Expected 201 submitting ${entity}.${field}`);
  const body = (await res.json()) as { id: string; review: { status: string } };
  assert.equal(body.review.status, "pending");
  createdRevisionIds.push(body.id);
  return body.id;
}

async function review(
  revisionId: string,
  decision: { decision: "verify" } | { decision: "reject"; reason: string },
) {
  return app.request(`/api/v1/revisions/${revisionId}/review`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(decision),
  });
}

async function publish(entity: string, recordId: string) {
  return app.request("/api/v1/publish", {
    method: "POST",
    headers: {
      authorization: `Bearer ${reviewerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ entity, recordId }),
  });
}

try {
  // 1. Submit manufacturer fields; publishing before verification fails (422)
  const mNameRev = await submitField(
    "manufacturer",
    manufacturerId,
    "name",
    "Verify Corp",
    "Verify Corp",
  );
  const mSlugRev = await submitField(
    "manufacturer",
    manufacturerId,
    "slug",
    `verify-corp-${suffix}`,
    `verify-corp-${suffix}`,
  );

  const unverifiedPublish = await publish("manufacturer", manufacturerId);
  assert.equal(unverifiedPublish.status, 422);

  // Verify only one field -> still incomplete (422)
  assert.equal((await review(mNameRev, { decision: "verify" })).status, 200);
  assert.equal((await publish("manufacturer", manufacturerId)).status, 422);

  // Verify second field -> atomic publish succeeds (200)
  assert.equal((await review(mSlugRev, { decision: "verify" })).status, 200);
  assert.equal((await publish("manufacturer", manufacturerId)).status, 200);

  // Terminal decision check: re-reviewing verified revision fails (409)
  const reReview = await review(mNameRev, {
    decision: "reject",
    reason: "too late",
  });
  assert.equal(reReview.status, 409);

  // 2. Architecture
  for (const [field, value, raw] of [
    ["name", "Verify Arch", "Verify Arch"],
    ["slug", `verify-arch-${suffix}`, `verify-arch-${suffix}`],
    ["manufacturerId", manufacturerId, manufacturerId],
  ] as const) {
    const revId = await submitField(
      "architecture",
      architectureId,
      field,
      value,
      raw,
    );
    assert.equal((await review(revId, { decision: "verify" })).status, 200);
  }
  assert.equal((await publish("architecture", architectureId)).status, 200);

  // 3. Hardware (GPU)
  for (const [field, value, raw] of [
    ["name", "Verify GPU 24G", "Verify GPU 24G"],
    ["slug", gpuSlug, gpuSlug],
    ["manufacturerId", manufacturerId, manufacturerId],
    ["kind", "gpu", "gpu"],
  ] as const) {
    const revId = await submitField("hardware", gpuId, field, value, raw);
    assert.equal((await review(revId, { decision: "verify" })).status, 200);
  }
  assert.equal((await publish("hardware", gpuId)).status, 200);

  // 4. GPU specs with conflicting pending revisions on boardPowerW
  const twentyFourGiB = 24 * 1024 * 1024 * 1024;
  for (const [field, value, raw, unit] of [
    ["architectureId", architectureId, architectureId, undefined],
    ["memoryBytes", twentyFourGiB, "24", "GiB"],
    ["memoryType", "GDDR7", "GDDR7", undefined],
    ["cpuCoreBreakdown", "2+4", "2+4", undefined],
  ] as const) {
    const revId = await submitField("gpuSpecs", gpuId, field, value, raw, {
      rawUnit: unit,
    });
    assert.equal((await review(revId, { decision: "verify" })).status, 200);
  }

  const powerRev1 = await submitField(
    "gpuSpecs",
    gpuId,
    "boardPowerW",
    450,
    "450",
    { rawUnit: "W" },
  );
  const conflictingPending = await submitField(
    "gpuSpecs",
    gpuId,
    "boardPowerW",
    460,
    "460",
    { rawUnit: "W" },
  );
  assert.equal((await review(powerRev1, { decision: "verify" })).status, 200);
  assert.equal(
    (
      await review(conflictingPending, {
        decision: "reject",
        reason: "Unverified leak",
      })
    ).status,
    200,
  );

  // Publish GPU specs
  const gpuPub = await publish("gpuSpecs", gpuId);
  assert.equal(gpuPub.status, 200);

  // Verify public catalog endpoint returns the published GPU with provenance
  const gpuDetailRes = await app.request(`/api/v1/catalog/gpus/${gpuSlug}`);
  assert.equal(gpuDetailRes.status, 200);
  const gpuDetail = (await gpuDetailRes.json()) as {
    specs: {
      memoryBytes: number;
      boardPowerW: number;
      cpuCoreBreakdown?: string;
    };
    provenance: Record<string, string>;
  };
  assert.equal(gpuDetail.specs.memoryBytes, twentyFourGiB);
  assert.equal(gpuDetail.specs.boardPowerW, 450);
  assert.equal(gpuDetail.specs.cpuCoreBreakdown, "2+4");
  assert.equal(gpuDetail.provenance.boardPowerW, powerRev1);

  // 5. Stale predecessor rejection + valid superseding correction
  const powerRev2 = await submitField(
    "gpuSpecs",
    gpuId,
    "boardPowerW",
    455,
    "455",
    { rawUnit: "W", supersedesId: powerRev1 },
  );
  const staleCompetitor = await submitField(
    "gpuSpecs",
    gpuId,
    "boardPowerW",
    470,
    "470",
    { rawUnit: "W", supersedesId: powerRev1 },
  );

  assert.equal((await review(powerRev2, { decision: "verify" })).status, 200);
  const staleResult = await review(staleCompetitor, { decision: "verify" });
  assert.equal(staleResult.status, 409);
  assert.deepEqual(
    ((await staleResult.json()) as { error: { code: string } }).error.code,
    "STALE_PREDECESSOR",
  );

  // Re-publish picks up powerRev2 atomically
  assert.equal((await publish("gpuSpecs", gpuId)).status, 200);
  const updatedDetail = (await (
    await app.request(`/api/v1/catalog/gpus/${gpuSlug}`)
  ).json()) as {
    specs: { boardPowerW: number };
    provenance: Record<string, string>;
  };
  assert.equal(updatedDetail.specs.boardPowerW, 455);
  assert.equal(updatedDetail.provenance.boardPowerW, powerRev2);

  console.log("API review workflow and atomic publication OK");
} finally {
  // Clean up synthetic test records in reverse dependency order
  await database.db
    .delete(gpuSpecs)
    .where(inArray(gpuSpecs.hardwareId, [gpuId]));
  await database.db.delete(hardware).where(inArray(hardware.id, [gpuId]));
  await database.db
    .delete(architectures)
    .where(inArray(architectures.id, [architectureId]));
  await database.db
    .delete(manufacturers)
    .where(inArray(manufacturers.id, [manufacturerId]));
  if (createdRevisionIds.length > 0) {
    // Delete newest revisions first to satisfy self-referencing supersedes FK
    for (const revId of [...createdRevisionIds].reverse()) {
      await database.db
        .delete(dataRevisions)
        .where(inArray(dataRevisions.id, [revId]));
    }
  }
  await database.db
    .delete(dataSources)
    .where(inArray(dataSources.id, [sourceId]));
  await database.close();
}
