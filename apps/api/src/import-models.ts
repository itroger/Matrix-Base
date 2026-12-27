import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createDatabase } from "@matrixbase/database";
import {
  CatalogBenchmarkListResponse,
  CatalogModelItem,
  CatalogModelListResponse,
  DataRevision,
  RevisionListResponse,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createCatalogService } from "./services/catalog-service";

interface ModelIngestionBundleResult {
  ids: {
    aiModelId: string;
    variantIds: string[];
    sourceId: string;
  };
  submittedCount: number;
  revisionIds: string[];
}

const repoRoot = resolve(import.meta.dir, "../../..");
const manifestsDir = resolve(repoRoot, "services/ingestion/manifests/models");
const manifestNames = (await readdir(manifestsDir))
  .filter((name) => name.endsWith(".json"))
  .sort();
assert.ok(
  manifestNames.length >= 3,
  "Expected at least 3 verified AI model manifests",
);
const manifestPaths = manifestNames.map((name) => resolve(manifestsDir, name));

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required to import verified AI models");
}

const submitterToken = "model-model-ingestion-submitter-0001";
const reviewerToken = "model-model-primary-reviewer-0002";
const submitterActorId = "00000000-0000-4000-8000-000000000601";
const reviewerActorId = "00000000-0000-4000-8000-000000000602";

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
  // 1. Run Python ingestion CLI with submitter-only credentials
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
        ...process.env,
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

  if (exitCode !== 0) {
    throw new Error(
      `Python ingestion failed (exit ${exitCode}): ${stderr || stdout}`,
    );
  }

  const parsed = JSON.parse(stdout) as
    | ModelIngestionBundleResult
    | ModelIngestionBundleResult[];
  const bundles = Array.isArray(parsed) ? parsed : [parsed];
  assert.equal(bundles.length, manifestPaths.length);

  // 2. Verify pending revisions with reviewer credentials
  let verifiedNow = 0;
  let alreadyVerified = 0;
  const allRevisionIds = new Set<string>();
  for (const bundle of bundles) {
    for (const id of bundle.revisionIds) {
      allRevisionIds.add(id);
    }
  }

  for (const revId of allRevisionIds) {
    const getRes = await app.request(`/api/v1/revisions/${revId}`);
    assert.equal(getRes.status, 200);
    const rev = DataRevision.parse(await getRes.json());
    if (rev.review.status === "verified") {
      alreadyVerified += 1;
      continue;
    }
    assert.equal(
      rev.review.status,
      "pending",
      `Unexpected status ${rev.review.status} for revision ${revId}`,
    );
    const reviewRes = await app.request(`/api/v1/revisions/${revId}/review`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "verify" }),
    });
    assert.equal(
      reviewRes.status,
      200,
      `Failed to verify revision ${revId}: ${await reviewRes.text()}`,
    );
    verifiedNow += 1;
  }

  // 3. Publish records in dependency order: aiModel -> modelVariant
  const publish = async (
    entity: "aiModel" | "modelVariant",
    recordId: string,
  ) => {
    const res = await app.request("/api/v1/publish", {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ entity, recordId }),
    });
    assert.equal(
      res.status,
      200,
      `Publish failed for ${entity}/${recordId}: ${await res.text()}`,
    );
  };

  for (const bundle of bundles) {
    await publish("aiModel", bundle.ids.aiModelId);
    for (const variantId of bundle.ids.variantIds) {
      await publish("modelVariant", variantId);
    }
  }

  // 4. Validate catalog models, provenance, and benchmarks endpoint
  const modelsRes = await app.request("/api/v1/catalog/models");
  assert.equal(modelsRes.status, 200);
  const catalog = CatalogModelListResponse.parse(await modelsRes.json());
  assert.ok(catalog.items.length >= 3);

  for (const expectedSlug of ["meta-llama-3-1", "qwen-2-5", "gemma-2"]) {
    const detailRes = await app.request(
      `/api/v1/catalog/models/${expectedSlug}`,
    );
    assert.equal(detailRes.status, 200);
    const detail = CatalogModelItem.parse(await detailRes.json());
    assert.ok(
      detail.provenance?.name,
      `Missing provenance for ${expectedSlug}`,
    );
    assert.ok(detail.variants.length >= 1);

    const revRes = await app.request(
      `/api/v1/revisions?entity=modelVariant&recordId=${detail.variants[0]?.variant.id}&status=verified`,
    );
    assert.equal(revRes.status, 200);
    const revs = RevisionListResponse.parse(await revRes.json());
    assert.ok(revs.items.length >= 6);
  }

  const benchRes = await app.request("/api/v1/catalog/benchmarks");
  assert.equal(benchRes.status, 200);
  CatalogBenchmarkListResponse.parse(await benchRes.json());

  console.log(
    `AI model verified AI model import succeeded: ${bundles.length} manifests, ${verifiedNow} newly verified revisions, ${alreadyVerified} already verified, ${catalog.items.length} published AI models.`,
  );
} finally {
  server.stop(true);
  await database.close();
}
