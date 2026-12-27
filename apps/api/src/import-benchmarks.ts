import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createDatabase } from "@matrixbase/database";
import {
  CatalogBenchmarkItem,
  CatalogBenchmarkListResponse,
  DataRevision,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createCatalogService } from "./services/catalog-service";

interface BenchmarkIngestionBundleResult {
  ids: {
    benchmarkId: string;
    resultIds: string[];
    sourceId: string;
  };
  submittedCount: number;
  revisionIds: string[];
}

const repoRoot = resolve(import.meta.dir, "../../..");
const manifestsDir = resolve(
  repoRoot,
  "services/ingestion/manifests/benchmarks",
);
const manifestNames = (await readdir(manifestsDir))
  .filter((name) => name.endsWith(".json"))
  .sort();
assert.ok(
  manifestNames.length >= 1,
  "Expected at least one verified benchmark manifest",
);
const manifestPaths = manifestNames.map((name) => resolve(manifestsDir, name));

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required to import verified benchmarks");
}

const submitterToken = "benchmark-benchmark-submitter-token-0001";
const reviewerToken = "benchmark-benchmark-reviewer-token-0002";
const submitterActorId = "00000000-0000-4000-8000-000000001001";
const reviewerActorId = "00000000-0000-4000-8000-000000001002";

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
  // 1. Run Python ingestion CLI with submitter credentials.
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
    `Python ingestion failed (exit ${exitCode}): ${stderr || stdout}`,
  );
  const parsed = JSON.parse(stdout) as
    | BenchmarkIngestionBundleResult
    | BenchmarkIngestionBundleResult[];
  const bundles = Array.isArray(parsed) ? parsed : [parsed];
  assert.equal(bundles.length, manifestPaths.length);

  // 2. Verify pending revisions with reviewer credentials (idempotent).
  let verifiedNow = 0;
  let alreadyVerified = 0;
  for (const bundle of bundles) {
    for (const revisionId of bundle.revisionIds) {
      const revRes = await app.request(`/api/v1/revisions/${revisionId}`);
      assert.equal(revRes.status, 200);
      const revision = DataRevision.parse(await revRes.json());
      if (revision.review.status === "verified") {
        alreadyVerified += 1;
        continue;
      }
      assert.equal(
        revision.review.status,
        "pending",
        `Unexpected status ${revision.review.status} for revision ${revisionId}`,
      );
      const verifyRes = await app.request(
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
      assert.equal(
        verifyRes.status,
        200,
        `Failed verifying revision ${revisionId}`,
      );
      verifiedNow += 1;
    }
  }

  // 3. Publish benchmark definitions first, then result rows in FK order.
  for (const bundle of bundles) {
    const publishTargets: [string, string][] = [
      ["benchmark", bundle.ids.benchmarkId],
      ...bundle.ids.resultIds.map((id): [string, string] => [
        "benchmarkResult",
        id,
      ]),
    ];
    for (const [entity, recordId] of publishTargets) {
      const pubRes = await app.request("/api/v1/publish", {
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
        `Failed publishing ${entity} (${recordId}): ${await pubRes.text()}`,
      );
    }
  }

  // 4. Confirm published benchmark catalog and result provenance.
  const listRes = await app.request("/api/v1/catalog/benchmarks");
  assert.equal(listRes.status, 200);
  const list = CatalogBenchmarkListResponse.parse(await listRes.json());
  const published: {
    slug: string;
    name: string;
    version: string;
    resultCount: number;
    results: {
      hardware: string;
      value: number;
      unit: string;
      scope: string;
      runtime: string;
    }[];
  }[] = [];
  for (const item of list.items) {
    const detailRes = await app.request(
      `/api/v1/catalog/benchmarks/${item.benchmark.slug}`,
    );
    assert.equal(detailRes.status, 200);
    const detail = CatalogBenchmarkItem.parse(await detailRes.json());
    assert.ok(
      detail.provenance && Object.keys(detail.provenance).length >= 6,
      `Missing verified provenance for ${item.benchmark.slug}`,
    );
    published.push({
      slug: detail.benchmark.slug,
      name: detail.benchmark.name,
      version: detail.benchmark.version,
      resultCount: detail.results.length,
      results: detail.results.map((entry) => ({
        hardware: entry.hardware.name,
        value: entry.result.value,
        unit: detail.benchmark.unit,
        scope: entry.result.scope,
        runtime: entry.result.environment.runtime,
      })),
    });
  }
  const expected = bundles[0]?.ids.benchmarkId;
  assert.ok(
    list.items.some((item) => item.benchmark.id === expected),
    "Expected imported benchmark to be published",
  );

  console.log(
    JSON.stringify(
      {
        verifiedNow,
        alreadyVerified,
        publishedBenchmarkCount: list.items.length,
        benchmarks: published,
      },
      null,
      2,
    ),
  );
} finally {
  await server.stop(true);
  await database.close();
}
