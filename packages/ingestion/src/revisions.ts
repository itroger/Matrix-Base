import type { CreateRevisionRequest } from "@matrix-base/schemas";
import { canonicalFloatJson, canonicalJsonDumps } from "./canonical";
import { RevisionValidationError } from "./errors";
import {
  type AiModelManifest,
  type ArchitectureManifest,
  type BenchmarkManifest,
  type CpuManifest,
  type GpuManifest,
  type HardwareDeviceManifest,
  type HardwarePartnerVariantManifest,
  type ManufacturerManifest,
  type MarketObservationManifest,
  type MotherboardManifest,
  parseAiModelManifest,
  parseBenchmarkManifest,
  parseGpuManifest,
  parseManifest,
  type TechnologyManifest,
} from "./manifests";
import {
  deterministicUuid,
  parseMemoryBytes,
  parsePositiveFloat,
  parsePositiveInt,
  validateSlug,
} from "./normalize";
import {
  buildArchitectureBundle,
  buildCpuBundle,
  buildHardwareDeviceBundle,
  buildHardwarePartnerVariantBundle,
  buildManufacturerBundle,
  buildMarketObservationBundle,
  buildMotherboardBundle,
  buildTechnologyBundle,
} from "./revision-catalog";
import {
  buildRevision,
  buildSource,
  resolveClaimUnit,
} from "./revision-helpers";
import type {
  BenchmarkManifestBundle,
  GpuManifestBundle,
  ManifestBundle,
  ModelManifestBundle,
} from "./revision-types";

export {
  buildArchitectureRevisions,
  buildCpuRevisions,
  buildHardwareDeviceRevisions,
  buildHardwarePartnerVariantRevisions,
  buildManufacturerRevisions,
  buildMarketObservationRevisions,
  buildMotherboardRevisions,
  buildTechnologyRevisions,
} from "./revision-catalog";
export * from "./revision-types";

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
  if (manifest.hardware.displayName) {
    revisions.push(
      buildRevision({
        entity: "hardware",
        recordId: hardwareId,
        field: "displayName",
        value: manifest.hardware.displayName,
        rawValue: manifest.hardware.displayName,
        source,
      }),
    );
  }
  if (manifest.hardware.officialUrl) {
    revisions.push(
      buildRevision({
        entity: "hardware",
        recordId: hardwareId,
        field: "officialUrl",
        value: manifest.hardware.officialUrl,
        rawValue: manifest.hardware.officialUrl,
        source,
      }),
    );
  }
  if (manifest.hardware.launchPrice) {
    revisions.push(
      buildRevision({
        entity: "hardware",
        recordId: hardwareId,
        field: "launchPrice",
        value: manifest.hardware.launchPrice,
        rawValue: manifest.hardware.launchPrice,
        source,
      }),
    );
  }
  if (manifest.hardware.sortOrder !== undefined) {
    revisions.push(
      buildRevision({
        entity: "hardware",
        recordId: hardwareId,
        field: "sortOrder",
        value: manifest.hardware.sortOrder,
        rawValue: String(manifest.hardware.sortOrder),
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
    ["rayTracingCores", undefined],
    ["cpuCores", undefined],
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
    ["fp4DensePflops", "PFLOPS"],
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
        canonicalValue: canonicalFloatJson(value),
      }),
    );
  }

  if (specs.cpuCoreBreakdown !== undefined) {
    revisions.push(
      buildRevision({
        entity: "gpuSpecs",
        recordId: hardwareId,
        field: "cpuCoreBreakdown",
        value: specs.cpuCoreBreakdown,
        rawValue: specs.cpuCoreBreakdown,
        source,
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

    if (variant.releasedAt !== undefined) {
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "releasedAt",
          value: variant.releasedAt,
          rawValue: variant.releasedAt,
          source,
        }),
      );
    }
    if (variant.openSource !== undefined) {
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "openSource",
          value: variant.openSource,
          rawValue: variant.openSource ? "true" : "false",
          source,
        }),
      );
    }
    if (variant.architecture !== undefined) {
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "architecture",
          value: variant.architecture,
          rawValue: variant.architecture,
          source,
        }),
      );
    }
    if (variant.inputModalities !== undefined) {
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "inputModalities",
          value: variant.inputModalities,
          rawValue: variant.inputModalities.join(", "),
          source,
        }),
      );
    }
    if (variant.outputModalities !== undefined) {
      revisions.push(
        buildRevision({
          entity: "modelVariant",
          recordId: variantId,
          field: "outputModalities",
          value: variant.outputModalities,
          rawValue: variant.outputModalities.join(", "),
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
        canonicalValue: canonicalFloatJson(value),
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
  const manifest = parseManifest(input) as unknown as Record<string, unknown>;
  if ("gpuSpecs" in manifest)
    return buildGpuBundle(manifest as unknown as GpuManifest);
  if ("cpuSpecs" in manifest)
    return buildCpuBundle(manifest as unknown as CpuManifest);
  if ("aiModel" in manifest)
    return buildModelBundle(manifest as unknown as AiModelManifest);
  if ("benchmark" in manifest) {
    return buildBenchmarkBundle(manifest as unknown as BenchmarkManifest);
  }
  if ("hardwarePartnerVariant" in manifest) {
    return buildHardwarePartnerVariantBundle(
      manifest as unknown as HardwarePartnerVariantManifest,
    );
  }
  if ("technology" in manifest) {
    return buildTechnologyBundle(manifest as unknown as TechnologyManifest);
  }
  if ("marketObservation" in manifest) {
    return buildMarketObservationBundle(
      manifest as unknown as MarketObservationManifest,
    );
  }
  if ("motherboardSpecs" in manifest) {
    return buildMotherboardBundle(manifest as unknown as MotherboardManifest);
  }
  if ("hardwareDevices" in manifest) {
    return buildHardwareDeviceBundle(
      manifest as unknown as HardwareDeviceManifest,
    );
  }
  if ("manufacturer" in manifest) {
    return buildManufacturerBundle(manifest as unknown as ManufacturerManifest);
  }
  if ("architecture" in manifest) {
    return buildArchitectureBundle(manifest as unknown as ArchitectureManifest);
  }
  throw new RevisionValidationError("Unsupported manifest kind");
}
