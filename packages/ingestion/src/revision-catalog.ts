import type { CreateRevisionRequest } from "@matrix-base/schemas";
import { canonicalFloatJson } from "./canonical";
import { RevisionValidationError } from "./errors";
import {
  type ArchitectureManifest,
  type CpuManifest,
  type HardwareDeviceManifest,
  type HardwarePartnerVariantManifest,
  type ManufacturerManifest,
  type MarketObservationManifest,
  type MotherboardManifest,
  parseArchitectureManifest,
  parseCpuManifest,
  parseHardwareDeviceManifest,
  parseHardwarePartnerVariantManifest,
  parseManufacturerManifest,
  parseMarketObservationManifest,
  parseMotherboardManifest,
  parseTechnologyManifest,
  type TechnologyManifest,
} from "./manifests";
import {
  deterministicUuid,
  parseNonNegativeFloat,
  parseNonNegativeInt,
  parsePositiveFloat,
  parsePositiveInt,
  validateSlug,
} from "./normalize";
import {
  buildDirectRevisions,
  buildRevision,
  buildSource,
  hardwareFields,
  resolveClaimUnit,
} from "./revision-helpers";
import type {
  ArchitectureManifestBundle,
  CpuManifestBundle,
  HardwareDeviceManifestBundle,
  HardwarePartnerVariantManifestBundle,
  ManufacturerManifestBundle,
  MarketObservationManifestBundle,
  MotherboardManifestBundle,
  TechnologyManifestBundle,
} from "./revision-types";

function requireSingleReference(
  label: string,
  slugRef: string | undefined,
  idRef: string | undefined,
): string {
  if (slugRef !== undefined && idRef !== undefined) {
    throw new RevisionValidationError(
      `Provide either ${label}Slug or ${label}Id, not both`,
    );
  }
  if (slugRef !== undefined) {
    return deterministicUuid(
      label === "hardware" ? "hardware" : label,
      validateSlug(slugRef),
    );
  }
  if (idRef !== undefined) return idRef;
  throw new RevisionValidationError(`${label}Slug or ${label}Id is required`);
}

export function buildManufacturerBundle(
  manifest: ManufacturerManifest,
): ManufacturerManifestBundle {
  const source = buildSource(manifest.source);
  const manufacturerId =
    manifest.manufacturer.id ??
    deterministicUuid("manufacturer", manifest.manufacturer.slug);
  const revisions = buildDirectRevisions({
    entity: "manufacturer",
    recordId: manufacturerId,
    source,
    values: manifest.manufacturer,
  });
  return {
    kind: "manufacturer",
    ids: { manufacturerId, sourceId: source.id },
    revisions,
  };
}

export function buildArchitectureBundle(
  manifest: ArchitectureManifest,
): ArchitectureManifestBundle {
  const source = buildSource(manifest.source);
  const manufacturerId = requireSingleReference(
    "manufacturer",
    manifest.manufacturerSlug,
    manifest.manufacturerId,
  );
  const architectureId =
    manifest.architecture.id ??
    deterministicUuid("architecture", manifest.architecture.slug);
  return {
    kind: "architecture",
    ids: { architectureId, manufacturerId, sourceId: source.id },
    revisions: buildDirectRevisions({
      entity: "architecture",
      recordId: architectureId,
      source,
      values: { ...manifest.architecture, manufacturerId },
      rawValues: {
        manufacturerId: manifest.manufacturerSlug ?? manufacturerId,
      },
    }),
  };
}

export function buildCpuBundle(manifest: CpuManifest): CpuManifestBundle {
  const source = buildSource(manifest.source);
  const manufacturerId =
    manifest.manufacturer.id ??
    deterministicUuid("manufacturer", manifest.manufacturer.slug);
  const architectureId =
    manifest.architecture.id ??
    deterministicUuid("architecture", manifest.architecture.slug);
  const hardwareId =
    manifest.hardware.id ??
    deterministicUuid("hardware", manifest.hardware.slug);
  const revisions: CreateRevisionRequest[] = [
    ...buildDirectRevisions({
      entity: "manufacturer",
      recordId: manufacturerId,
      source,
      values: manifest.manufacturer,
    }),
    ...buildDirectRevisions({
      entity: "architecture",
      recordId: architectureId,
      source,
      values: { ...manifest.architecture, manufacturerId },
      rawValues: { manufacturerId: manifest.manufacturer.slug },
    }),
    ...hardwareFields(
      manifest.hardware,
      hardwareId,
      manufacturerId,
      manifest.manufacturer.slug,
      "cpu",
      source,
    ),
    ...buildDirectRevisions({
      entity: "cpuSpecs",
      recordId: hardwareId,
      source,
      values: { ...manifest.cpuSpecs, architectureId },
      exclude: [
        "totalCores",
        "pCores",
        "eCores",
        "threads",
        "baseClockGhz",
        "maxTurboGhz",
        "l3CacheMb",
        "npuTops",
        "basePowerW",
        "maxTurboPowerW",
        "launchPriceUsd",
      ],
      rawValues: { architectureId: manifest.architecture.slug },
    }),
  ];
  const specs = manifest.cpuSpecs;
  const positiveIntFields = [
    ["totalCores", specs.totalCores, "cores"],
    ["threads", specs.threads, "threads"],
    ["l3CacheMb", specs.l3CacheMb, "MB"],
    ["basePowerW", specs.basePowerW, "W"],
    ["maxTurboPowerW", specs.maxTurboPowerW, "W"],
  ] as const;
  for (const [field, claim, defaultUnit] of positiveIntFields) {
    revisions.push(
      buildRevision({
        entity: "cpuSpecs",
        recordId: hardwareId,
        field,
        value: parsePositiveInt(claim.rawValue),
        rawValue: claim.rawValue,
        rawUnit: resolveClaimUnit(claim.rawUnit, defaultUnit) ?? defaultUnit,
        source,
      }),
    );
  }
  const nonNegativeIntFields = [
    ["pCores", specs.pCores],
    ["eCores", specs.eCores],
  ] as const;
  for (const [field, claim] of nonNegativeIntFields) {
    revisions.push(
      buildRevision({
        entity: "cpuSpecs",
        recordId: hardwareId,
        field,
        value: parseNonNegativeInt(claim.rawValue),
        rawValue: claim.rawValue,
        rawUnit: resolveClaimUnit(claim.rawUnit, "cores") ?? "cores",
        source,
      }),
    );
  }
  const positiveFloatFields = [
    ["baseClockGhz", specs.baseClockGhz, "GHz"],
    ["maxTurboGhz", specs.maxTurboGhz, "GHz"],
  ] as const;
  for (const [field, claim, defaultUnit] of positiveFloatFields) {
    const value = parsePositiveFloat(claim.rawValue);
    revisions.push(
      buildRevision({
        entity: "cpuSpecs",
        recordId: hardwareId,
        field,
        value,
        rawValue: claim.rawValue,
        rawUnit: resolveClaimUnit(claim.rawUnit, defaultUnit) ?? defaultUnit,
        source,
        canonicalValue: canonicalFloatJson(value),
      }),
    );
  }
  {
    const value = parseNonNegativeFloat(specs.npuTops.rawValue);
    revisions.push(
      buildRevision({
        entity: "cpuSpecs",
        recordId: hardwareId,
        field: "npuTops",
        value,
        rawValue: specs.npuTops.rawValue,
        rawUnit: resolveClaimUnit(specs.npuTops.rawUnit, "TOPS") ?? "TOPS",
        source,
        canonicalValue: canonicalFloatJson(value),
      }),
    );
  }
  if (specs.launchPriceUsd !== undefined) {
    const value = parsePositiveInt(specs.launchPriceUsd.rawValue);
    const rawUnit =
      resolveClaimUnit(specs.launchPriceUsd.rawUnit, "USD") ?? "USD";
    revisions.push(
      buildRevision({
        entity: "cpuSpecs",
        recordId: hardwareId,
        field: "launchPriceUsd",
        value,
        rawValue: specs.launchPriceUsd.rawValue,
        rawUnit,
        source,
        canonicalValue: canonicalFloatJson(value),
      }),
    );
  }

  return {
    kind: "cpu",
    ids: { manufacturerId, architectureId, hardwareId, sourceId: source.id },
    revisions,
  };
}

export function buildHardwarePartnerVariantBundle(
  manifest: HardwarePartnerVariantManifest,
): HardwarePartnerVariantManifestBundle {
  const source = buildSource(manifest.source);
  const hardwareId = requireSingleReference(
    "hardware",
    manifest.hardwareSlug,
    manifest.hardwareId,
  );
  const variant = manifest.hardwarePartnerVariant;
  const variantId =
    variant.id ?? deterministicUuid("hardwarePartnerVariant", variant.slug);
  const revisions = buildDirectRevisions({
    entity: "hardwarePartnerVariant",
    recordId: variantId,
    source,
    values: { ...variant, hardwareId },
    rawValues: { hardwareId: manifest.hardwareSlug ?? hardwareId },
  });
  return {
    kind: "hardwarePartnerVariant",
    ids: { variantId, hardwareId, sourceId: source.id },
    revisions,
  };
}

export function buildTechnologyBundle(
  manifest: TechnologyManifest,
): TechnologyManifestBundle {
  const source = buildSource(manifest.source);
  const technologyId =
    manifest.technology.id ??
    deterministicUuid("technology", manifest.technology.slug);
  const revisions = buildDirectRevisions({
    entity: "technology",
    recordId: technologyId,
    source,
    values: manifest.technology,
  });
  return {
    kind: "technology",
    ids: { technologyId, sourceId: source.id },
    revisions,
  };
}

export function buildMarketObservationBundle(
  manifest: MarketObservationManifest,
): MarketObservationManifestBundle {
  const source = buildSource(manifest.source);
  const observationId =
    manifest.marketObservation.id ??
    deterministicUuid("marketObservation", manifest.marketObservation.slug);
  const revisions = buildDirectRevisions({
    entity: "marketObservation",
    recordId: observationId,
    source,
    values: manifest.marketObservation,
  });
  return {
    kind: "marketObservation",
    ids: { observationId, sourceId: source.id },
    revisions,
  };
}

export function buildMotherboardBundle(
  manifest: MotherboardManifest,
): MotherboardManifestBundle {
  const source = buildSource(manifest.source);
  const manufacturerId =
    manifest.manufacturer.id ??
    deterministicUuid("manufacturer", manifest.manufacturer.slug);
  const hardwareId =
    manifest.hardware.id ??
    deterministicUuid("hardware", manifest.hardware.slug);
  const revisions: CreateRevisionRequest[] = [
    ...buildDirectRevisions({
      entity: "manufacturer",
      recordId: manufacturerId,
      source,
      values: manifest.manufacturer,
    }),
    ...hardwareFields(
      manifest.hardware,
      hardwareId,
      manufacturerId,
      manifest.manufacturer.slug,
      "motherboard",
      source,
    ),
    ...buildDirectRevisions({
      entity: "motherboardSpecs",
      recordId: hardwareId,
      source,
      values: manifest.motherboardSpecs,
      rawUnits: { m2Slots: "slots" },
    }),
  ];
  return {
    kind: "motherboard",
    ids: { manufacturerId, hardwareId, sourceId: source.id },
    revisions,
  };
}

export function buildHardwareDeviceBundle(
  manifest: HardwareDeviceManifest,
): HardwareDeviceManifestBundle {
  const source = buildSource(manifest.source);
  const hardwareId = requireSingleReference(
    "hardware",
    manifest.hardwareSlug,
    manifest.hardwareId,
  );
  const revisions: CreateRevisionRequest[] = [];
  const deviceIds: string[] = [];
  for (const device of manifest.hardwareDevices) {
    const deviceId =
      device.id ?? deterministicUuid("hardwareDevice", device.slug);
    deviceIds.push(deviceId);
    revisions.push(
      ...buildDirectRevisions({
        entity: "hardwareDevice",
        recordId: deviceId,
        source,
        values: {
          ...device,
          hardwareId,
          sortOrder: device.sortOrder ?? 0,
        },
        rawValues: { hardwareId: manifest.hardwareSlug ?? hardwareId },
      }),
    );
  }
  return {
    kind: "hardwareDevice",
    ids: { hardwareId, deviceIds, sourceId: source.id },
    revisions,
  };
}

export function buildManufacturerRevisions(
  input: unknown,
): ManufacturerManifestBundle {
  return buildManufacturerBundle(parseManufacturerManifest(input));
}

export function buildArchitectureRevisions(
  input: unknown,
): ArchitectureManifestBundle {
  return buildArchitectureBundle(parseArchitectureManifest(input));
}

export function buildCpuRevisions(input: unknown): CpuManifestBundle {
  return buildCpuBundle(parseCpuManifest(input));
}

export function buildHardwarePartnerVariantRevisions(
  input: unknown,
): HardwarePartnerVariantManifestBundle {
  return buildHardwarePartnerVariantBundle(
    parseHardwarePartnerVariantManifest(input),
  );
}

export function buildTechnologyRevisions(
  input: unknown,
): TechnologyManifestBundle {
  return buildTechnologyBundle(parseTechnologyManifest(input));
}

export function buildMarketObservationRevisions(
  input: unknown,
): MarketObservationManifestBundle {
  return buildMarketObservationBundle(parseMarketObservationManifest(input));
}

export function buildMotherboardRevisions(
  input: unknown,
): MotherboardManifestBundle {
  return buildMotherboardBundle(parseMotherboardManifest(input));
}

export function buildHardwareDeviceRevisions(
  input: unknown,
): HardwareDeviceManifestBundle {
  return buildHardwareDeviceBundle(parseHardwareDeviceManifest(input));
}
