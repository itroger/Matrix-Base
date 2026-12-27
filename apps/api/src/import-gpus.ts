import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createDatabase } from "@matrix-base/database";
import {
  type GpuIngestionResult,
  type IngestionResult,
  runIngestion,
} from "@matrix-base/ingestion";
import {
  CatalogGpuItem,
  CatalogGpuListResponse,
  DataRevision,
  RevisionListResponse,
} from "@matrix-base/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createCatalogService } from "./services/catalog-service";

function isGpuResult(result: IngestionResult): result is GpuIngestionResult {
  return result.kind === "gpu";
}

const repoRoot = resolve(import.meta.dir, "../../..");
const manifestsDir = resolve(repoRoot, "data/manifests/gpus");
const manifestNames = (await readdir(manifestsDir))
  .filter((name) => name.endsWith(".json"))
  .sort();
assert.ok(
  manifestNames.length >= 3,
  "Expected at least 3 verified GPU manifests",
);
const manifestPaths = manifestNames.map((name) => resolve(manifestsDir, name));

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required to import verified GPU records");
}

const submitterToken = "gpu-ingestion-submitter-token-0001";
const reviewerToken = "gpu-primary-source-reviewer-token-0002";
const submitterActorId = "00000000-0000-4000-8000-000000000501";
const reviewerActorId = "00000000-0000-4000-8000-000000000502";

const database = createDatabase(connectionString);
const app = createApp(database.ready, {
  catalog: createCatalogService(database.db),
  rateLimit: { enabled: false },
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterActorId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerActorId, role: "reviewer" },
    }),
  ),
});

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: app.fetch,
});

const apiUrl = server.url.origin;

try {
  // 1. Normalize manifests and submit pending revisions with submitter credentials
  const outcome = await runIngestion({
    manifestPaths,
    apiUrl,
    token: submitterToken,
  });
  assert.equal(outcome.dryRun, false);
  if (outcome.dryRun) throw new Error("Expected live ingestion results");
  const bundles = outcome.results;
  assert.equal(bundles.length, manifestPaths.length);
  for (const bundle of bundles) {
    assert.ok(isGpuResult(bundle), "Expected a GPU manifest bundle");
  }

  // 2. Authorized reviewer verifies pending revisions and publishes in FK order
  for (const bundle of bundles) {
    if (!isGpuResult(bundle)) {
      throw new Error("Expected a GPU manifest bundle");
    }
    for (const revisionId of bundle.revisionIds) {
      const revRes = await fetch(`${apiUrl}/api/v1/revisions/${revisionId}`, {
        headers: { authorization: `Bearer ${reviewerToken}` },
      });
      assert.equal(revRes.status, 200);
      const revision = DataRevision.parse(await revRes.json());

      if (revision.review.status === "verified") {
        continue;
      }
      assert.equal(revision.review.status, "pending");

      const existingVerifiedRes = await fetch(
        `${apiUrl}/api/v1/revisions?${new URLSearchParams({
          entity: revision.entity,
          recordId: revision.recordId,
          field: revision.field,
          status: "verified",
        }).toString()}`,
        { headers: { authorization: `Bearer ${reviewerToken}` } },
      );
      assert.equal(existingVerifiedRes.status, 200);
      const existingVerified = RevisionListResponse.parse(
        await existingVerifiedRes.json(),
      );
      if (existingVerified.items.length > 0) {
        continue;
      }

      const verifyRes = await fetch(
        `${apiUrl}/api/v1/revisions/${revisionId}/review`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${reviewerToken}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ decision: "verify" }),
        },
      );
      assert.equal(
        verifyRes.status,
        200,
        `Failed verifying revision ${revisionId}`,
      );
      const verified = DataRevision.parse(await verifyRes.json());
      assert.equal(verified.review.status, "verified");
    }

    const publishOrder = [
      ["manufacturer", bundle.ids.manufacturerId],
      ["architecture", bundle.ids.architectureId],
      ["hardware", bundle.ids.hardwareId],
      ["gpuSpecs", bundle.ids.hardwareId],
    ] as const;

    for (const [entity, recordId] of publishOrder) {
      const pubRes = await fetch(`${apiUrl}/api/v1/publish`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ entity, recordId }),
      });
      assert.equal(
        pubRes.status,
        200,
        `Failed publishing ${entity} (${recordId})`,
      );
    }
  }

  // 3. Verify Scalar API docs and published GPU catalog + provenance endpoints
  const docsRes = await fetch(`${apiUrl}/api/v1/docs`);
  assert.equal(docsRes.status, 200);
  assert.ok((await docsRes.text()).includes("/api/v1/openapi.json"));

  const listRes = await fetch(`${apiUrl}/api/v1/catalog/gpus`);
  assert.equal(listRes.status, 200);
  const catalogList = CatalogGpuListResponse.parse(await listRes.json());
  assert.ok(catalogList.items.length >= 3);

  for (const item of catalogList.items) {
    const detailRes = await fetch(
      `${apiUrl}/api/v1/catalog/gpus/${item.hardware.slug}`,
    );
    assert.equal(detailRes.status, 200);
    const detail = CatalogGpuItem.parse(await detailRes.json());
    assert.ok(
      detail.provenance && Object.keys(detail.provenance).length >= 3,
      `Missing verified provenance for ${item.hardware.slug}`,
    );
  }

  console.log(
    JSON.stringify(
      {
        publishedGpuCount: catalogList.items.length,
        gpus: catalogList.items.map((item) => ({
          slug: item.hardware.slug,
          name: item.hardware.name,
          manufacturer: item.manufacturer.name,
          architecture: item.architecture.name,
          memoryBytes: item.specs.memoryBytes,
          memoryType: item.specs.memoryType,
        })),
      },
      null,
      2,
    ),
  );
} finally {
  await server.stop(true);
  await database.close();
}
