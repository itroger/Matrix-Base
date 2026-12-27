import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { CreateRevisionRequest, DataRevision } from "@matrix-base/schemas";
import type { FetchLike } from "./client";
import {
  ConfigurationError,
  ManifestReadError,
  ManifestValidationError,
} from "./errors";
import { runIngestion } from "./runner";
import {
  benchmarkManifestFixture,
  gpuManifestFixture,
  modelManifestFixture,
} from "./test-fixtures";

const repoRoot = resolve(import.meta.dir, "../../..");

function pendingRevision(payload: CreateRevisionRequest): DataRevision {
  return {
    id: payload.id ?? crypto.randomUUID(),
    entity: payload.entity,
    recordId: payload.recordId,
    field: payload.field,
    value: payload.value,
    source: payload.source,
    rawValue: payload.rawValue,
    ...(payload.rawUnit ? { rawUnit: payload.rawUnit } : {}),
    review: { status: "pending" },
  };
}

test("dry run validates every manifest without network access or credentials", async () => {
  const manifestPath = resolve(
    repoRoot,
    "data/manifests/gpus/nvidia-b200-sxm.json",
  );
  const fetchImpl: FetchLike = async () => {
    throw new Error("Dry run must not call the API");
  };
  const outcome = await runIngestion({
    manifestPaths: [manifestPath],
    dryRun: true,
    fetchImpl,
  });
  expect(outcome.dryRun).toBe(true);
  if (!outcome.dryRun) throw new Error("Expected dry-run result");
  expect(outcome.bundles).toHaveLength(1);
  expect(outcome.bundles[0]?.kind).toBe("gpu");
  expect(outcome.bundles[0]?.revisions.length).toBeGreaterThanOrEqual(12);
});

test("batch imports GPU, AI model, and benchmark manifests as pending revisions", async () => {
  const directory = await mkdtemp(join(tmpdir(), "matrix-base-ingestion-"));
  try {
    const gpuPath = join(directory, "gpu.json");
    const modelPath = join(directory, "model.json");
    const benchmarkPath = join(directory, "benchmark.json");
    await writeFile(gpuPath, JSON.stringify(gpuManifestFixture));
    await writeFile(modelPath, JSON.stringify(modelManifestFixture));
    await writeFile(benchmarkPath, JSON.stringify(benchmarkManifestFixture));

    const posted: Array<{ url: string; body: CreateRevisionRequest }> = [];
    const fetchImpl: FetchLike = async (url, init) => {
      if (url.includes("/review") || url.includes("/publish")) {
        throw new Error("Ingestion must never review or publish");
      }
      const body = JSON.parse(String(init?.body)) as CreateRevisionRequest;
      posted.push({ url, body });
      return new Response(JSON.stringify(pendingRevision(body)), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    };

    const outcome = await runIngestion({
      manifestPaths: [gpuPath, modelPath, benchmarkPath],
      apiUrl: "http://127.0.0.1:3080",
      token: "batch-submitter-token-1234",
      fetchImpl,
    });
    expect(outcome.dryRun).toBe(false);
    if (outcome.dryRun) throw new Error("Expected live results");
    expect(outcome.results.map((result) => result.kind)).toEqual([
      "gpu",
      "model",
      "benchmark",
    ]);
    const totalSubmitted = outcome.results.reduce(
      (sum, result) => sum + result.submittedCount,
      0,
    );
    expect(posted).toHaveLength(totalSubmitted);
    expect(
      posted.every(
        (entry) =>
          entry.url === "http://127.0.0.1:3080/api/v1/revisions" &&
          !("status" in entry.body) &&
          !("review" in entry.body),
      ),
    ).toBe(true);
    expect(
      outcome.results.every(
        (result) => result.revisionIds.length === result.submittedCount,
      ),
    ).toBe(true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("runIngestion reports unified configuration and manifest errors", async () => {
  const manifestPath = resolve(
    repoRoot,
    "data/manifests/models/meta-llama-3-1-8b-instruct.json",
  );
  await expect(
    runIngestion({ manifestPaths: [], dryRun: true }),
  ).rejects.toBeInstanceOf(ConfigurationError);
  await expect(
    runIngestion({ manifestPaths: [manifestPath] }),
  ).rejects.toBeInstanceOf(ConfigurationError);
  await expect(
    runIngestion({
      manifestPaths: [manifestPath],
      apiUrl: "http://127.0.0.1:3080",
      token: "   ",
    }),
  ).rejects.toBeInstanceOf(ConfigurationError);
  await expect(
    runIngestion({
      manifestPaths: [resolve(repoRoot, "data/manifests/missing.json")],
      dryRun: true,
    }),
  ).rejects.toBeInstanceOf(ManifestReadError);

  const directory = await mkdtemp(join(tmpdir(), "matrix-base-ingestion-bad-"));
  try {
    const badPath = join(directory, "invalid.json");
    await writeFile(badPath, "{ invalid json");
    await expect(
      runIngestion({ manifestPaths: [badPath], dryRun: true }),
    ).rejects.toBeInstanceOf(ManifestValidationError);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
