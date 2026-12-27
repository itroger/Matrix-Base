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
  buildRevision,
  buildSource,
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
  const revisions = [
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "name",
      value: manifest.manufacturer.name,
      rawValue: manifest.manufacturer.name,
      source,
    }),
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "slug",
      value: manifest.manufacturer.slug,
      rawValue: manifest.manufacturer.slug,
      source,
    }),
  ];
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
    revisions: [
      buildRevision({
        entity: "architecture",
        recordId: architectureId,
        field: "name",
        value: manifest.architecture.name,
        rawValue: manifest.architecture.name,
        source,
      }),
      buildRevision({
        entity: "architecture",
        recordId: architectureId,
        field: "slug",
        value: manifest.architecture.slug,
        rawValue: manifest.architecture.slug,
        source,
      }),
      buildRevision({
        entity: "architecture",
        recordId: architectureId,
        field: "manufacturerId",
        value: manufacturerId,
        rawValue: manifest.manufacturerSlug ?? manufacturerId,
        source,
      }),
    ],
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
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "name",
      value: manifest.manufacturer.name,
      rawValue: manifest.manufacturer.name,
      source,
    }),
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "slug",
      value: manifest.manufacturer.slug,
      rawValue: manifest.manufacturer.slug,
      source,
    }),
    buildRevision({
      entity: "architecture",
      recordId: architectureId,
      field: "name",
      value: manifest.architecture.name,
      rawValue: manifest.architecture.name,
      source,
    }),
    buildRevision({
      entity: "architecture",
      recordId: architectureId,
      field: "slug",
      value: manifest.architecture.slug,
      rawValue: manifest.architecture.slug,
      source,
    }),
    buildRevision({
      entity: "architecture",
      recordId: architectureId,
      field: "manufacturerId",
      value: manufacturerId,
      rawValue: manifest.manufacturer.slug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "name",
      value: manifest.hardware.name,
      rawValue: manifest.hardware.name,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "slug",
      value: manifest.hardware.slug,
      rawValue: manifest.hardware.slug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "manufacturerId",
      value: manufacturerId,
      rawValue: manifest.manufacturer.slug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "kind",
      value: "cpu",
      rawValue: "cpu",
      source,
    }),
  ];

  const optionalHardwareFields: [string, string | number | undefined][] = [
    ["releasedOn", manifest.hardware.releasedOn],
    ["displayName", manifest.hardware.displayName],
    ["officialUrl", manifest.hardware.officialUrl],
    ["launchPrice", manifest.hardware.launchPrice],
    ["sortOrder", manifest.hardware.sortOrder],
  ];
  for (const [field, value] of optionalHardwareFields) {
    if (value === undefined) continue;
    revisions.push(
      buildRevision({
        entity: "hardware",
        recordId: hardwareId,
        field,
        value,
        rawValue: String(value),
        source,
      }),
    );
  }

  const specs = manifest.cpuSpecs;
  const stringFields = [
    "series",
    "socket",
    "processNode",
    "memorySupport",
  ] as const;
  for (const field of stringFields) {
    revisions.push(
      buildRevision({
        entity: "cpuSpecs",
        recordId: hardwareId,
        field,
        value: specs[field],
        rawValue: specs[field],
        source,
      }),
    );
  }
  revisions.push(
    buildRevision({
      entity: "cpuSpecs",
      recordId: hardwareId,
      field: "architectureId",
      value: architectureId,
      rawValue: manifest.architecture.slug,
      source,
    }),
  );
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
  if (specs.integratedGpu !== undefined) {
    revisions.push(
      buildRevision({
        entity: "cpuSpecs",
        recordId: hardwareId,
        field: "integratedGpu",
        value: specs.integratedGpu,
        rawValue: specs.integratedGpu,
        source,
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
  const revisions: CreateRevisionRequest[] = [
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "hardwareId",
      value: hardwareId,
      rawValue: manifest.hardwareSlug ?? hardwareId,
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "brand",
      value: variant.brand,
      rawValue: variant.brand,
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "slug",
      value: variant.slug,
      rawValue: variant.slug,
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "series",
      value: variant.series,
      rawValue: variant.series,
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "productName",
      value: variant.productName,
      rawValue: variant.productName,
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "dimensions",
      value: variant.dimensions,
      rawValue: variant.dimensions,
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "slotWidth",
      value: variant.slotWidth,
      rawValue: String(variant.slotWidth),
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "fanCount",
      value: variant.fanCount,
      rawValue: String(variant.fanCount),
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "interfaces",
      value: variant.interfaces,
      rawValue: variant.interfaces,
      source,
    }),
    buildRevision({
      entity: "hardwarePartnerVariant",
      recordId: variantId,
      field: "url",
      value: variant.url,
      rawValue: variant.url,
      source,
    }),
  ];
  if (variant.chineseName !== undefined) {
    revisions.push(
      buildRevision({
        entity: "hardwarePartnerVariant",
        recordId: variantId,
        field: "chineseName",
        value: variant.chineseName,
        rawValue: variant.chineseName,
        source,
      }),
    );
  }
  if (variant.sortOrder !== undefined) {
    revisions.push(
      buildRevision({
        entity: "hardwarePartnerVariant",
        recordId: variantId,
        field: "sortOrder",
        value: variant.sortOrder,
        rawValue: String(variant.sortOrder),
        source,
      }),
    );
  }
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
  const fields = ["name", "slug", "category", "summary"] as const;
  const revisions = fields.map((field) =>
    buildRevision({
      entity: "technology",
      recordId: technologyId,
      field,
      value: manifest.technology[field],
      rawValue: manifest.technology[field],
      source,
    }),
  );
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
  const fields = [
    "title",
    "slug",
    "topic",
    "summary",
    "body",
    "analyst",
    "observedOn",
  ] as const;
  const revisions = fields.map((field) =>
    buildRevision({
      entity: "marketObservation",
      recordId: observationId,
      field,
      value: manifest.marketObservation[field],
      rawValue: manifest.marketObservation[field],
      source,
    }),
  );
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
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "name",
      value: manifest.manufacturer.name,
      rawValue: manifest.manufacturer.name,
      source,
    }),
    buildRevision({
      entity: "manufacturer",
      recordId: manufacturerId,
      field: "slug",
      value: manifest.manufacturer.slug,
      rawValue: manifest.manufacturer.slug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "name",
      value: manifest.hardware.name,
      rawValue: manifest.hardware.name,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "slug",
      value: manifest.hardware.slug,
      rawValue: manifest.hardware.slug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "manufacturerId",
      value: manufacturerId,
      rawValue: manifest.manufacturer.slug,
      source,
    }),
    buildRevision({
      entity: "hardware",
      recordId: hardwareId,
      field: "kind",
      value: "motherboard",
      rawValue: "motherboard",
      source,
    }),
  ];
  const optionalHardwareFields: [string, string | number | undefined][] = [
    ["releasedOn", manifest.hardware.releasedOn],
    ["displayName", manifest.hardware.displayName],
    ["officialUrl", manifest.hardware.officialUrl],
    ["launchPrice", manifest.hardware.launchPrice],
    ["sortOrder", manifest.hardware.sortOrder],
  ];
  for (const [field, value] of optionalHardwareFields) {
    if (value === undefined) continue;
    revisions.push(
      buildRevision({
        entity: "hardware",
        recordId: hardwareId,
        field,
        value,
        rawValue: String(value),
        source,
      }),
    );
  }
  const specs = manifest.motherboardSpecs;
  const specFields = [
    "platform",
    "series",
    "chipset",
    "socket",
    "formFactor",
    "memory",
    "networking",
  ] as const;
  for (const field of specFields) {
    revisions.push(
      buildRevision({
        entity: "motherboardSpecs",
        recordId: hardwareId,
        field,
        value: specs[field],
        rawValue: specs[field],
        source,
      }),
    );
  }
  revisions.push(
    buildRevision({
      entity: "motherboardSpecs",
      recordId: hardwareId,
      field: "m2Slots",
      value: specs.m2Slots,
      rawValue: String(specs.m2Slots),
      rawUnit: "slots",
      source,
    }),
  );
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
      buildRevision({
        entity: "hardwareDevice",
        recordId: deviceId,
        field: "hardwareId",
        value: hardwareId,
        rawValue: manifest.hardwareSlug ?? hardwareId,
        source,
      }),
      buildRevision({
        entity: "hardwareDevice",
        recordId: deviceId,
        field: "name",
        value: device.name,
        rawValue: device.name,
        source,
      }),
      buildRevision({
        entity: "hardwareDevice",
        recordId: deviceId,
        field: "slug",
        value: device.slug,
        rawValue: device.slug,
        source,
      }),
      buildRevision({
        entity: "hardwareDevice",
        recordId: deviceId,
        field: "category",
        value: device.category,
        rawValue: device.category,
        source,
      }),
    );
    revisions.push(
      buildRevision({
        entity: "hardwareDevice",
        recordId: deviceId,
        field: "sortOrder",
        value: device.sortOrder ?? 0,
        rawValue: String(device.sortOrder ?? 0),
        source,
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
