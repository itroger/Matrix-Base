import {
  CreateRevisionRequest,
  DataSource,
  type DomainEntityName,
} from "@matrixbase/schemas";
import { RevisionValidationError } from "./errors";
import {
  type AiModelManifest,
  type BenchmarkManifest,
  type GpuManifest,
  type ManifestSource,
  parseAiModelManifest,
  parseBenchmarkManifest,
  parseGpuManifest,
  parseManifest,
} from "./manifests";
import {
  deterministicUuid,
  parseMemoryBytes,
  parsePositiveFloat,
  parsePositiveInt,
  validateSlug,
} from "./normalize";

type RevisionSource = CreateRevisionRequest["source"];

export interface GpuBundleIds {
  manufacturerId: string;
  architectureId: string;
  hardwareId: string;
  sourceId: string;
}

export interface ModelBundleIds {
  aiModelId: string;
  variantIds: string[];
  sourceId: string;
}

export interface BenchmarkBundleIds {
  benchmarkId: string;
  resultIds: string[];
  sourceId: string;
}

export interface IngestionBundle<K extends string, Ids> {
  kind: K;
  ids: Ids;
  revisions: CreateRevisionRequest[];
}

export type GpuManifestBundle = IngestionBundle<"gpu", GpuBundleIds>;
export type ModelManifestBundle = IngestionBundle<"model", ModelBundleIds>;
export type BenchmarkManifestBundle = IngestionBundle<
  "benchmark",
  BenchmarkBundleIds
>;
export type ManifestBundle =
  GpuManifestBundle | ModelManifestBundle | BenchmarkManifestBundle;

function escapeJsonString(value: string): string {
  return JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * Serialize JSON with sorted keys and canonical formatting so deterministic
 * revision identifiers remain stable across runtimes.
 */
function canonicalJsonDumps(
  value: unknown,
  options: { float?: boolean } = {},
): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new RevisionValidationError(
        `Cannot serialize non-finite revision value: ${String(value)}`,
      );
    }
    if (options.float && Number.isInteger(value)) {
      return `${String(value)}.0`;
    }
    return String(value);
  }
  if (typeof value === "string") return escapeJsonString(value);
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJsonDumps(entry)).join(", ")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(
      ([left], [right]) => (left < right ? -1 : left > right ? 1 : 0),
    );
    return `{${entries
      .map(
        ([key, entry]) =>
          `${escapeJsonString(key)}: ${canonicalJsonDumps(entry)}`,
      )
      .join(", ")}}`;
  }
  throw new RevisionValidationError(
    `Cannot serialize revision value of type ${typeof value}`,
  );
}

function floatJson(value: number): string {
  return canonicalJsonDumps(value, { float: true });
}

function buildSource(rawSource: ManifestSource): RevisionSource {
  const id =
    rawSource.id ??
    deterministicUuid(
      "source",
      `${rawSource.url}|${rawSource.retrievedAt}|${rawSource.locator}`,
    );
  return DataSource.parse({
    id,
    kind: rawSource.kind,
    publisher: rawSource.publisher,
    url: rawSource.url,
    retrievedAt: rawSource.retrievedAt,
    locator: rawSource.locator,
  });
}

function buildRevision(options: {
  entity: DomainEntityName;
  recordId: string;
  field: string;
  value: unknown;
  rawValue: string;
  rawUnit?: string;
  source: RevisionSource;
  canonicalValue?: string;
}): CreateRevisionRequest {
  const {
    entity,
    recordId,
    field,
    value,
    rawValue,
    rawUnit,
    source,
    canonicalValue,
  } = options;
  const revisionId = deterministicUuid(
    "revision",
    `${source.id}|${entity}|${recordId}|${field}|${canonicalValue ?? canonicalJsonDumps(value)}|${rawValue}|${rawUnit ?? ""}`,
  );
  const payload: Record<string, unknown> = {
    id: revisionId,
    entity,
    recordId,
    field,
    value,
    rawValue,
    source,
  };
  if (rawUnit !== undefined) {
    payload.rawUnit = rawUnit;
  }
  const parsed = CreateRevisionRequest.safeParse(payload);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new RevisionValidationError(
      `Generated revision ${entity}.${field} failed schema validation`,
      issues,
    );
  }
  return parsed.data;
}

function resolveClaimUnit(
  rawUnit: string | undefined,
  defaultUnit: string | undefined,
): string | undefined {
  const unit = rawUnit ?? defaultUnit;
  if (unit === undefined) return undefined;
  const trimmed = unit.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function buildGpuBundle(manifest: GpuManifest): GpuManifestBundle {
  const source = buildSource(manifest.source);
  const manufacturerSlug = manifest.manufacturer.slug;
  const manufacturerName = manifest.manufacturer.name;
  const manufacturerId =
    manifest.manufacturer.id ??
    deterministicUuid("manufacturer", manufacturerSlug);

  const architectureSlug = manifest.architecture.slug;
  const architectureName = manifest.architecture.name;
  const architectureId =
    manifest.architecture.id ??
    deterministicUuid("architecture", architectureSlug);

  const hardwareSlug = manifest.hardware.slug;
  const hardwareName = manifest.hardware.name;
  const hardwareId =
    manifest.hardware.id ?? deterministicUuid("hardware", hardwareSlug);

  const revisions: CreateRevisionRequest[] = [
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "name",
      value: manufacturerName,
      rawValue: manufacturerName,
      source,
    }),
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "slug",
      value: manufacturerSlug,
      rawValue: manufacturerSlug,
      source,
    }),
    buildRevision({
      entity: "architecture",
      recordId: architectureId,
      field: "name",
      value: architectureName,
      rawValue: architectureName,
      source,
    }),
    buildRevision({
      entity: "architecture",
      recordId: architectureId,
      field: "slug",
      value: architectureSlug,
      rawValue: architectureSlug,
      source,
    }),
    buildRevision({
      entity: "architecture",
      recordId: architectureId,
      field: "manufacturerId",
      value: manufacturerId,
      rawValue: manufacturerSlug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "name",
      value: hardwareName,
      rawValue: hardwareName,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "slug",
      value: hardwareSlug,
      rawValue: hardwareSlug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "manufacturerId",
      value: manufacturerId,
      rawValue: manufacturerSlug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "kind",
      value: "gpu",
      rawValue: "gpu",
      source,
    }),
  ];

  if (manifest.hardware.releasedOn) {
    revisions.push(
      buildRevision({
        entity: "hardware",
        recordId: hardwareId,
        field: "releasedOn",
        value: manifest.hardware.releasedOn,
        rawValue: manifest.hardware.releasedOn,
        source,
      }),
    );
  }

  const specs = manifest.gpuSpecs;
  const normalizedUnit = specs.memory.normalizedUnit ?? specs.memory.rawUnit;
  const memoryBytes = parseMemoryBytes(specs.memory.rawValue, normalizedUnit);

  revisions.push(
    buildRevision({
      entity: "gpuSpecs",
      recordId: hardwareId,
      field: "architectureId",
      value: architectureId,
      rawValue: architectureSlug,
      source,
    }),
    buildRevision({
      entity: "gpuSpecs",
      recordId: hardwareId,
      field: "memoryBytes",
      value: memoryBytes,
      rawValue: specs.memory.rawValue,
      rawUnit: specs.memory.rawUnit,
      source,
    }),
    buildRevision({
      entity: "gpuSpecs",
      recordId: hardwareId,
      field: "memoryType",
      value: specs.memoryType,
      rawValue: specs.memoryType,
      source,
    }),
  );

  const optionalIntFields = [
    ["busWidthBits", "bits"],
    ["shaderCores", undefined],
    ["rayTracingCores", "TFLOPS"],
  ] as const;
  for (const [field, defaultUnit] of optionalIntFields) {
    const claim = specs[field];
    if (claim === undefined) continue;
    const rawUnit = resolveClaimUnit(claim.rawUnit, defaultUnit);
    revisions.push(
      buildRevision({
        entity: "gpuSpecs",
        recordId: hardwareId,
        field,
        value: parsePositiveInt(claim.rawValue),
        rawValue: claim.rawValue,
        ...(rawUnit === undefined ? {} : { rawUnit }),
        source,
      }),
    );
  }

  const optionalFloatFields = [
    ["bandwidthGBps", "GB/s"],
    ["baseClockMHz", "MHz"],
    ["boostClockMHz", "MHz"],
    ["boardPowerW", "W"],
    ["aiTops", "AI TOPS"],
  ] as const;
  for (const [field, defaultUnit] of optionalFloatFields) {
    const claim = specs[field];
    if (claim === undefined) continue;
    const value = parsePositiveFloat(claim.rawValue);
    const rawUnit = resolveClaimUnit(claim.rawUnit, defaultUnit);
    revisions.push(
      buildRevision({
        entity: "gpuSpecs",
        recordId: hardwareId,
        field,
        value,
        rawValue: claim.rawValue,
        ...(rawUnit === undefined ? {} : { rawUnit }),
        source,
        canonicalValue: floatJson(value),
      }),
    );
  }

  return {
    kind: "gpu",
    ids: {
      manufacturerId,
      architectureId,
      hardwareId,
      sourceId: source.id,
    },
    revisions,
  };
}

export function buildGpuRevisions(input: unknown): GpuManifestBundle {
  return buildGpuBundle(parseGpuManifest(input));
}

function buildModelBundle(manifest: AiModelManifest): ModelManifestBundle {
  const source = buildSource(manifest.source);
  const modelSlug = manifest.aiModel.slug;
  const modelName = manifest.aiModel.name;
  const modelDeveloper = manifest.aiModel.developer;
  const modelId =
    manifest.aiModel.id ?? deterministicUuid("aiModel", modelSlug);

  const revisions: CreateRevisionRequest[] = [
    buildRevision({
      entity: "aiModel",
      recordId: modelId,
      field: "name",
      value: modelName,
      rawValue: modelName,
      source,
    }),
    buildRevision({
      entity: "aiModel",
      recordId: modelId,
      field: "slug",
      value: modelSlug,
      rawValue: modelSlug,
      source,
    }),
    buildRevision({
      entity: "aiModel",
      recordId: modelId,
      field: "developer",
      value: modelDeveloper,
      rawValue: modelDeveloper,
      source,
    }),
  ];

  const variantIds: string[] = [];
  for (const variant of manifest.variants) {
    const variantSlug = validateSlug(variant.slug);
    const variantId =
      variant.id ?? deterministicUuid("modelVariant", variantSlug);
    variantIds.push(variantId);

    revisions.push(
      buildRevision({
        entity: "modelVariant",
        recordId: variantId,
        field: "name",
        value: variant.name,
        rawValue: variant.name,
        source,
      }),
      buildRevision({
        entity: "modelVariant",
        recordId: variantId,
        field: "slug",
        value: variantSlug,
        rawValue: variantSlug,
        source,
      }),
      buildRevision({
        entity: "modelVariant",
        recordId: variantId,
        field: "modelId",
        value: modelId,
        rawValue: modelSlug,
        source,
      }),
    );

    if (variant.parameters !== undefined) {
      const parameters = parsePositiveInt(
        variant.parameters.normalizedValue ?? variant.parameters.rawValue,
      );
      const rawUnit = resolveClaimUnit(
        variant.parameters.rawUnit,
        "parameters",
      );
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "parameters",
          value: parameters,
          rawValue: variant.parameters.rawValue,
          ...(rawUnit === undefined ? {} : { rawUnit }),
          source,
        }),
      );
    }

    if (variant.precision !== undefined) {
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "precision",
          value: variant.precision.value,
          rawValue: variant.precision.rawValue ?? variant.precision.value,
          source,
        }),
      );
    }

    if (variant.contextTokens !== undefined) {
      const contextTokens = parsePositiveInt(
        variant.contextTokens.normalizedValue ?? variant.contextTokens.rawValue,
      );
      const rawUnit = resolveClaimUnit(variant.contextTokens.rawUnit, "tokens");
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "contextTokens",
          value: contextTokens,
          rawValue: variant.contextTokens.rawValue,
          ...(rawUnit === undefined ? {} : { rawUnit }),
          source,
        }),
      );
    }
  }

  return {
    kind: "model",
    ids: {
      aiModelId: modelId,
      variantIds,
      sourceId: source.id,
    },
    revisions,
  };
}

export function buildModelRevisions(input: unknown): ModelManifestBundle {
  return buildModelBundle(parseAiModelManifest(input));
}

function buildBenchmarkBundle(
  manifest: BenchmarkManifest,
): BenchmarkManifestBundle {
  const source = buildSource(manifest.source);
  const benchmarkSlug = manifest.benchmark.slug;
  const benchmarkName = manifest.benchmark.name;
  const benchmarkVersion = manifest.benchmark.version;
  const benchmarkMetric = manifest.benchmark.metric;
  const benchmarkUnit = manifest.benchmark.unit;
  const higherIsBetter = manifest.benchmark.higherIsBetter;
  const benchmarkId =
    manifest.benchmark.id ?? deterministicUuid("benchmark", benchmarkSlug);

  const revisions: CreateRevisionRequest[] = [
    buildRevision({
      entity: "benchmark",
      recordId: benchmarkId,
      field: "name",
      value: benchmarkName,
      rawValue: benchmarkName,
      source,
    }),
    buildRevision({
      entity: "benchmark",
      recordId: benchmarkId,
      field: "slug",
      value: benchmarkSlug,
      rawValue: benchmarkSlug,
      source,
    }),
    buildRevision({
      entity: "benchmark",
      recordId: benchmarkId,
      field: "version",
      value: benchmarkVersion,
      rawValue: benchmarkVersion,
      source,
    }),
    buildRevision({
      entity: "benchmark",
      recordId: benchmarkId,
      field: "metric",
      value: benchmarkMetric,
      rawValue: benchmarkMetric,
      source,
    }),
    buildRevision({
      entity: "benchmark",
      recordId: benchmarkId,
      field: "unit",
      value: benchmarkUnit,
      rawValue: benchmarkUnit,
      source,
    }),
    buildRevision({
      entity: "benchmark",
      recordId: benchmarkId,
      field: "higherIsBetter",
      value: higherIsBetter,
      rawValue: higherIsBetter ? "true" : "false",
      source,
    }),
  ];

  const resultIds: string[] = [];
  for (const result of manifest.results) {
    const hardwareId =
      result.hardwareId ??
      deterministicUuid("hardware", validateSlug(result.hardwareSlug ?? ""));
    const hardwareRaw = result.hardwareSlug ?? result.hardwareId ?? hardwareId;
    const variantId = result.variantId
      ? result.variantId
      : result.variantSlug
        ? deterministicUuid("modelVariant", validateSlug(result.variantSlug))
        : undefined;
    const variantRaw = result.variantSlug ?? result.variantId;

    const environment = {
      os: result.environment.os,
      driver: result.environment.driver,
      runtime: result.environment.runtime,
      configuration: result.environment.configuration,
    };
    const rawUnit = result.value.rawUnit ?? benchmarkUnit;
    const value = parsePositiveFloat(result.value.rawValue);
    const resultId =
      result.id ??
      deterministicUuid(
        "benchmarkResult",
        `${benchmarkId}|${hardwareId}|${variantId ?? ""}|${result.scope}|${result.observedAt}|${canonicalJsonDumps(environment)}`,
      );
    resultIds.push(resultId);

    revisions.push(
      buildRevision({
        entity: "benchmarkResult",
        recordId: resultId,
        field: "benchmarkId",
        value: benchmarkId,
        rawValue: benchmarkSlug,
        source,
      }),
      buildRevision({
        entity: "benchmarkResult",
        recordId: resultId,
        field: "hardwareId",
        value: hardwareId,
        rawValue: hardwareRaw,
        source,
      }),
      buildRevision({
        entity: "benchmarkResult",
        recordId: resultId,
        field: "value",
        value,
        rawValue: result.value.rawValue,
        rawUnit,
        source,
        canonicalValue: floatJson(value),
      }),
      buildRevision({
        entity: "benchmarkResult",
        recordId: resultId,
        field: "scope",
        value: result.scope,
        rawValue: result.scope,
        source,
      }),
      buildRevision({
        entity: "benchmarkResult",
        recordId: resultId,
        field: "environment",
        value: environment,
        rawValue: canonicalJsonDumps(environment),
        source,
      }),
      buildRevision({
        entity: "benchmarkResult",
        recordId: resultId,
        field: "observedAt",
        value: result.observedAt,
        rawValue: result.observedAt,
        source,
      }),
    );
    if (variantId !== undefined) {
      revisions.push(
        buildRevision({
          entity: "benchmarkResult",
          recordId: resultId,
          field: "variantId",
          value: variantId,
          rawValue: variantRaw ?? variantId,
          source,
        }),
      );
    }
  }

  return {
    kind: "benchmark",
    ids: {
      benchmarkId,
      resultIds,
      sourceId: source.id,
    },
    revisions,
  };
}

export function buildBenchmarkRevisions(
  input: unknown,
): BenchmarkManifestBundle {
  return buildBenchmarkBundle(parseBenchmarkManifest(input));
}

export function buildManifestRevisions(input: unknown): ManifestBundle {
  const manifest = parseManifest(input);
  if ("gpuSpecs" in manifest) {
    return buildGpuBundle(manifest);
  }
  if ("aiModel" in manifest) {
    return buildModelBundle(manifest);
  }
  return buildBenchmarkBundle(manifest);
}
