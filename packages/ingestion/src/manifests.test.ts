import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CreateRevisionRequest } from "@matrix-base/schemas";
import { ManifestReadError, ManifestValidationError } from "./errors";
import { parseManifest, parseManifestJson } from "./manifests";
import {
  buildBenchmarkRevisions,
  buildGpuRevisions,
  buildManifestRevisions,
  buildModelRevisions,
} from "./revisions";
import {
  benchmarkManifestFixture,
  fixtureManifestSource,
  gpuManifestFixture,
  modelManifestFixture,
} from "./test-fixtures";

const repoRoot = resolve(import.meta.dir, "../../..");

test("manifest parsing validates GPU, AI model, and benchmark documents", () => {
  const gpu = parseManifest(structuredClone(gpuManifestFixture));
  expect("gpuSpecs" in gpu).toBe(true);
  const model = parseManifest(structuredClone(modelManifestFixture));
  expect("aiModel" in model).toBe(true);
  const benchmark = parseManifest(structuredClone(benchmarkManifestFixture));
  expect("benchmark" in benchmark).toBe(true);

  expect(() => parseManifestJson("{not json")).toThrow(ManifestValidationError);
  expect(() => parseManifest({})).toThrow(ManifestValidationError);
  expect(() =>
    parseManifest({
      ...structuredClone(gpuManifestFixture),
      aiModel: structuredClone(modelManifestFixture).aiModel,
    }),
  ).toThrow(ManifestValidationError);
  expect(() =>
    parseManifest({
      ...structuredClone(gpuManifestFixture),
      extraField: true,
    }),
  ).toThrow(ManifestValidationError);
});

test("schema validation rejects missing fields, invalid formats, and incomplete benchmark environments", () => {
  const missingMemoryType = structuredClone(gpuManifestFixture) as Record<
    string,
    unknown
  >;
  delete (missingMemoryType.gpuSpecs as Record<string, unknown>).memoryType;
  expect(() => parseManifest(missingMemoryType)).toThrow(
    ManifestValidationError,
  );

  const wrongType = structuredClone(gpuManifestFixture) as unknown as {
    gpuSpecs: { memory: { rawValue: number } };
  };
  wrongType.gpuSpecs.memory.rawValue = 24;
  expect(() => parseManifest(wrongType)).toThrow(ManifestValidationError);

  const invalidSlug = structuredClone(gpuManifestFixture);
  invalidSlug.hardware.slug = "Bad_Slug";
  expect(() => parseManifest(invalidSlug)).toThrow(ManifestValidationError);

  const invalidUrl = structuredClone(gpuManifestFixture);
  invalidUrl.source.url = "ftp://example.org/specs";
  expect(() => parseManifest(invalidUrl)).toThrow(ManifestValidationError);

  const malformedUrl = structuredClone(gpuManifestFixture);
  malformedUrl.source.url = "https://?";
  expect(() => parseManifest(malformedUrl)).toThrow(ManifestValidationError);

  const blankEnvironment = structuredClone(benchmarkManifestFixture);
  const blankResult = blankEnvironment.results[0];
  if (!blankResult) throw new Error("Expected fixture result");
  blankResult.environment.driver = "   ";
  expect(() => parseManifest(blankEnvironment)).toThrow(
    ManifestValidationError,
  );

  const missingEnvironment = structuredClone(
    benchmarkManifestFixture,
  ) as unknown as {
    results: Array<{ environment: Record<string, string> }>;
  };
  delete missingEnvironment.results[0]?.environment.configuration;
  expect(() => parseManifest(missingEnvironment)).toThrow(
    ManifestValidationError,
  );

  const missingHardware = structuredClone(
    benchmarkManifestFixture,
  ) as unknown as {
    results: Array<Record<string, unknown>>;
  };
  delete missingHardware.results[0]?.hardwareSlug;
  expect(() => parseManifest(missingHardware)).toThrow(ManifestValidationError);

  const ambiguousHardware = structuredClone(
    benchmarkManifestFixture,
  ) as unknown as {
    results: Array<Record<string, unknown>>;
  };
  ambiguousHardware.results[0] = {
    ...ambiguousHardware.results[0],
    hardwareId: "00000000-0000-4000-8000-000000000999",
  };
  expect(() => parseManifest(ambiguousHardware)).toThrow(
    ManifestValidationError,
  );

  const ambiguousVariant = structuredClone(
    benchmarkManifestFixture,
  ) as unknown as {
    results: Array<Record<string, unknown>>;
  };
  ambiguousVariant.results[0] = {
    ...ambiguousVariant.results[0],
    variantId: "00000000-0000-4000-8000-000000000998",
  };
  expect(() => parseManifest(ambiguousVariant)).toThrow(
    ManifestValidationError,
  );
});

test("duplicate model variants and benchmark result identities are rejected", () => {
  const duplicateVariants = structuredClone(
    modelManifestFixture,
  ) as unknown as { variants: Array<Record<string, unknown>> };
  const firstVariant = duplicateVariants.variants[0];
  if (!firstVariant) throw new Error("Expected fixture variant");
  duplicateVariants.variants.push({ ...firstVariant });
  expect(() => parseManifest(duplicateVariants)).toThrow(
    ManifestValidationError,
  );

  const duplicateResults = structuredClone(
    benchmarkManifestFixture,
  ) as unknown as { results: Array<Record<string, unknown>> };
  const firstResult = duplicateResults.results[0];
  if (!firstResult) throw new Error("Expected fixture result");
  duplicateResults.results.push({ ...firstResult });
  expect(() => parseManifest(duplicateResults)).toThrow(
    ManifestValidationError,
  );
});

test("GPU revisions preserve provenance, exact units, and never invent optional specs", () => {
  const bundle = buildGpuRevisions(structuredClone(gpuManifestFixture));
  const fields = new Map(
    bundle.revisions.map((revision) => [
      `${revision.entity}.${revision.field}`,
      revision,
    ]),
  );

  for (const revision of bundle.revisions) {
    expect(CreateRevisionRequest.safeParse(revision).success).toBe(true);
    expect("status" in revision).toBe(false);
    expect("review" in revision).toBe(false);
  }

  const memory = fields.get("gpuSpecs.memoryBytes");
  expect(memory?.value).toBe(24 * 1024 ** 3);
  expect(memory?.rawValue).toBe("24");
  expect(memory?.rawUnit).toBe("GiB");
  expect(memory?.source).toEqual({
    id: bundle.ids.sourceId,
    kind: "official",
    publisher: fixtureManifestSource.publisher,
    url: fixtureManifestSource.url,
    retrievedAt: fixtureManifestSource.retrievedAt,
    locator: fixtureManifestSource.locator,
  });

  const aiTops = fields.get("gpuSpecs.aiTops");
  expect(aiTops?.value).toBe(3352);
  expect(aiTops?.rawValue).toBe("3352");
  expect(aiTops?.rawUnit).toBe("AI TOPS");

  expect(fields.has("gpuSpecs.baseClockMHz")).toBe(false);
  expect(fields.has("gpuSpecs.boostClockMHz")).toBe(false);
  expect(fields.has("gpuSpecs.shaderCores")).toBe(false);
  expect(fields.get("hardware.releasedOn")?.value).toBe("2026-01-10");
});

test("GPU revisions support CPU core and FP4 precision claims without inventing units", () => {
  const manifest = structuredClone(gpuManifestFixture) as unknown as {
    gpuSpecs: Record<string, unknown>;
  };
  manifest.gpuSpecs.cpuCores = { rawValue: "20", rawUnit: "cores" };
  manifest.gpuSpecs.fp4DensePflops = { rawValue: "1.25", rawUnit: "PFLOPS" };
  manifest.gpuSpecs.rayTracingCores = { rawValue: "380" };
  const bundle = buildGpuRevisions(manifest);
  const fields = new Map(
    bundle.revisions.map((revision) => [
      `${revision.entity}.${revision.field}`,
      revision,
    ]),
  );
  expect(fields.get("gpuSpecs.cpuCores")?.value).toBe(20);
  expect(fields.get("gpuSpecs.cpuCores")?.rawUnit).toBe("cores");
  expect(fields.get("gpuSpecs.fp4DensePflops")?.value).toBe(1.25);
  expect(fields.get("gpuSpecs.fp4DensePflops")?.rawUnit).toBe("PFLOPS");
  expect(fields.get("gpuSpecs.rayTracingCores")?.value).toBe(380);
  expect(fields.get("gpuSpecs.rayTracingCores")?.rawUnit).toBeUndefined();
});

test("explicit normalized memory unit converts while preserving the raw unit", () => {
  const manifest = structuredClone(gpuManifestFixture) as unknown as {
    gpuSpecs: {
      memory: { rawValue: string; rawUnit: string; normalizedUnit?: string };
    };
  };
  manifest.gpuSpecs.memory = {
    rawValue: "24",
    rawUnit: "GB",
    normalizedUnit: "GiB",
  };
  const bundle = buildGpuRevisions(manifest);
  const memory = bundle.revisions.find(
    (revision) =>
      revision.entity === "gpuSpecs" && revision.field === "memoryBytes",
  );
  expect(memory?.value).toBe(24 * 1024 ** 3);
  expect(memory?.rawValue).toBe("24");
  expect(memory?.rawUnit).toBe("GB");
});

test("revision identifiers and payloads are deterministic and source snapshots drive identity", () => {
  const first = buildGpuRevisions(structuredClone(gpuManifestFixture));
  const second = buildGpuRevisions(structuredClone(gpuManifestFixture));
  expect(second).toEqual(first);

  const changedSource = structuredClone(gpuManifestFixture);
  changedSource.source.retrievedAt = "2026-02-01T00:00:00Z";
  const third = buildGpuRevisions(changedSource);
  expect(third.ids.sourceId).not.toBe(first.ids.sourceId);
  expect(third.revisions[0]?.id).not.toBe(first.revisions[0]?.id);
  expect(third.ids.hardwareId).toBe(first.ids.hardwareId);
});

test("AI model revisions parse large integers exactly and preserve precision claims", () => {
  const bundle = buildModelRevisions(structuredClone(modelManifestFixture));
  expect(bundle.ids.variantIds).toHaveLength(1);
  const fields = new Map(
    bundle.revisions.map((revision) => [
      `${revision.entity}.${revision.field}`,
      revision,
    ]),
  );
  expect(fields.get("aiModel.developer")?.value).toBe("Fixture Vendor");
  expect(fields.get("modelVariant.parameters")?.value).toBe(8030261248);
  expect(fields.get("modelVariant.parameters")?.rawValue).toBe("8,030,261,248");
  expect(fields.get("modelVariant.precision")?.value).toBe("BF16");
  expect(fields.get("modelVariant.precision")?.rawValue).toBe("bfloat16");
  expect(fields.get("modelVariant.contextTokens")?.value).toBe(131072);
  expect(fields.get("modelVariant.contextTokens")?.rawUnit).toBe("tokens");

  const minimal = structuredClone(modelManifestFixture) as unknown as {
    variants: Array<Record<string, unknown>>;
  };
  delete minimal.variants[0]?.parameters;
  delete minimal.variants[0]?.precision;
  delete minimal.variants[0]?.contextTokens;
  const minimalBundle = buildModelRevisions(minimal);
  const minimalFields = new Set(
    minimalBundle.revisions.map(
      (revision) => `${revision.entity}.${revision.field}`,
    ),
  );
  expect(minimalFields.has("modelVariant.parameters")).toBe(false);
  expect(minimalFields.has("modelVariant.precision")).toBe(false);
  expect(minimalFields.has("modelVariant.contextTokens")).toBe(false);
});

test("benchmark revisions preserve complete environments, scope, and variant links", () => {
  const bundle = buildBenchmarkRevisions(
    structuredClone(benchmarkManifestFixture),
  );
  expect(bundle.ids.resultIds).toHaveLength(1);
  const fields = new Map(
    bundle.revisions.map((revision) => [
      `${revision.entity}.${revision.field}`,
      revision,
    ]),
  );
  expect(fields.get("benchmark.higherIsBetter")?.value).toBe(true);
  expect(fields.get("benchmarkResult.value")?.value).toBe(124.5);
  expect(fields.get("benchmarkResult.value")?.rawUnit).toBe("tokens/s");
  expect(fields.get("benchmarkResult.environment")?.value).toEqual({
    os: "Ubuntu 24.04",
    driver: "565.57.01",
    runtime: "llama.cpp b4500 CUDA 12.6",
    configuration: "ctx=4096, ngl=99, fa=1",
  });
  expect(fields.get("benchmarkResult.scope")?.value).toBe("tg128-q4-k-m");
  expect(fields.get("benchmarkResult.observedAt")?.value).toBe(
    "2026-01-14T12:00:00Z",
  );
  expect(fields.get("benchmarkResult.variantId")?.rawValue).toBe(
    "fixture-model-8b-instruct",
  );

  const withoutRawUnit = structuredClone(
    benchmarkManifestFixture,
  ) as unknown as {
    results: Array<{ value: { rawValue: string; rawUnit?: string } }>;
  };
  delete withoutRawUnit.results[0]?.value.rawUnit;
  const unitBundle = buildBenchmarkRevisions(withoutRawUnit);
  expect(
    unitBundle.revisions.find(
      (revision) =>
        revision.entity === "benchmarkResult" && revision.field === "value",
    )?.rawUnit,
  ).toBe("tokens/s");
});

test("invalid revisions fail unified validation", () => {
  const manifest = structuredClone(gpuManifestFixture) as unknown as {
    gpuSpecs: { memory: { normalizedUnit: string } };
  };
  manifest.gpuSpecs.memory.normalizedUnit = "G";
  expect(() => buildGpuRevisions(manifest)).toThrow();
  expect(() =>
    buildModelRevisions({
      ...structuredClone(modelManifestFixture),
      variants: "not-an-array",
    }),
  ).toThrow(ManifestValidationError);
  expect(() =>
    buildManifestRevisions({
      source: fixtureManifestSource,
      unexpected: true,
    }),
  ).toThrow(ManifestValidationError);
});

test("repository manifests in data/manifests validate and normalize cleanly", async () => {
  const groups = [
    { dir: "gpus", minimum: 3 },
    { dir: "models", minimum: 3 },
    { dir: "benchmarks", minimum: 1 },
  ] as const;
  for (const group of groups) {
    const manifestsDir = resolve(repoRoot, "data/manifests", group.dir);
    const names = (await readdir(manifestsDir))
      .filter((name) => name.endsWith(".json"))
      .sort();
    expect(names.length).toBeGreaterThanOrEqual(group.minimum);
    for (const name of names) {
      const text = await readFile(resolve(manifestsDir, name), "utf8");
      const bundle = buildManifestRevisions(parseManifestJson(text, name));
      expect(bundle.revisions.length).toBeGreaterThan(0);
      for (const revision of bundle.revisions) {
        expect(CreateRevisionRequest.safeParse(revision).success).toBe(true);
      }
      if (bundle.kind === "gpu") {
        expect(group.dir).toBe("gpus");
        expect(bundle.revisions.length).toBeGreaterThanOrEqual(12);
        const fields = new Set(
          bundle.revisions.map(
            (revision) => `${revision.entity}.${revision.field}`,
          ),
        );
        expect(fields.has("gpuSpecs.memoryBytes")).toBe(true);
        expect(fields.has("gpuSpecs.memoryType")).toBe(true);
        expect(bundle.revisions[0]?.source.kind).toBe("official");
      } else if (bundle.kind === "model") {
        expect(group.dir).toBe("models");
        expect(bundle.ids.variantIds.length).toBeGreaterThanOrEqual(1);
        const fields = new Set(
          bundle.revisions.map(
            (revision) => `${revision.entity}.${revision.field}`,
          ),
        );
        expect(fields.has("aiModel.name")).toBe(true);
        expect(fields.has("modelVariant.parameters")).toBe(true);
        expect(fields.has("modelVariant.precision")).toBe(true);
        expect(fields.has("modelVariant.contextTokens")).toBe(true);
      } else {
        expect(group.dir).toBe("benchmarks");
        expect(bundle.ids.resultIds.length).toBeGreaterThanOrEqual(1);
        const environmentRevisions = bundle.revisions.filter(
          (revision) =>
            revision.entity === "benchmarkResult" &&
            revision.field === "environment",
        );
        expect(environmentRevisions.length).toBeGreaterThanOrEqual(1);
        for (const revision of environmentRevisions) {
          expect(revision.value).toEqual({
            os: expect.any(String),
            driver: expect.any(String),
            runtime: expect.any(String),
            configuration: expect.any(String),
          });
        }
      }
    }
  }
});

test("manifest file helpers surface unified errors", async () => {
  const { readManifestFile } = await import("./runner");
  await expect(
    readManifestFile(resolve(repoRoot, "data/manifests/does-not-exist.json")),
  ).rejects.toBeInstanceOf(ManifestReadError);
});
