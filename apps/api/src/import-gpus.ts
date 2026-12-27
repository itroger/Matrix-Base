import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createDatabase } from "@matrixbase/database";
import {
  CatalogGpuItem,
  CatalogGpuListResponse,
  DataRevision,
  RevisionListResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createCatalogService } from "./services/catalog-service";

interface IngestionBundleResult {
  ids: {
    manufacturerId: string;
    architectureId: string;
    hardwareId: string;
    sourceId: string;
  };
  submittedCount: number;
  revisionIds: string[];
}

const repoRoot = resolve(import.meta.dir, "../../..");
const manifestsDir = resolve(repoRoot, "services/ingestion/manifests/gpus");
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
  // 1. Run the Python ingestion CLI with submitter-only credentials
  const proc = Bun.spawn(
    [
      "python3",
      "-m",
      "matrixbase_ingestion",
      "submit",
      ...manifestPaths,
      "--api-url",
      apiUrl,
    ],
    {
      cwd: repoRoot,
      env: {
        ...Bun.env,
        PYTHONPATH: resolve(repoRoot, "services/ingestion/src"),
        INGESTION_TOKEN: submitterToken,
        NO_PROXY: "127.0.0.1,localhost",
        no_proxy: "127.0.0.1,localhost",
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  );

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  assert.equal(
    exitCode,
    0,
    `Python ingestion failed (exit ${exitCode}): ${stderr}`,
  );

  const parsedOutput = JSON.parse(stdout) as
    | IngestionBundleResult
    | IngestionBundleResult[];
  const bundles = Array.isArray(parsedOutput) ? parsedOutput : [parsedOutput];
  assert.equal(bundles.length, manifestPaths.length);

  // 2. Authorized reviewer verifies pending revisions and publishes in FK order
  for (const bundle of bundles) {
    for (const revisionId of bundle.revisionIds) {
      const revRes = await fetch(`${apiUrl}/api/v1/revisions/${revisionId}`);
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
