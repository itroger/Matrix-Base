import type { CreateRevisionRequest } from "@matrix-base/schemas";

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

export interface ManufacturerBundleIds {
  manufacturerId: string;
  sourceId: string;
}
export interface ArchitectureBundleIds {
  architectureId: string;
  manufacturerId: string;
  sourceId: string;
}
export interface CpuBundleIds {
  manufacturerId: string;
  architectureId: string;
  hardwareId: string;
  sourceId: string;
}
export interface HardwarePartnerVariantBundleIds {
  variantId: string;
  hardwareId: string;
  sourceId: string;
}
export interface TechnologyBundleIds {
  technologyId: string;
  sourceId: string;
}
export interface MarketObservationBundleIds {
  observationId: string;
  sourceId: string;
}
export interface MotherboardBundleIds {
  manufacturerId: string;
  hardwareId: string;
  sourceId: string;
}
export interface HardwareDeviceBundleIds {
  hardwareId: string;
  deviceIds: string[];
  sourceId: string;
}

export type GpuManifestBundle = IngestionBundle<"gpu", GpuBundleIds>;
export type CpuManifestBundle = IngestionBundle<"cpu", CpuBundleIds>;
export type ModelManifestBundle = IngestionBundle<"model", ModelBundleIds>;
export type BenchmarkManifestBundle = IngestionBundle<
  "benchmark",
  BenchmarkBundleIds
>;
export type ManufacturerManifestBundle = IngestionBundle<
  "manufacturer",
  ManufacturerBundleIds
>;
export type ArchitectureManifestBundle = IngestionBundle<
  "architecture",
  ArchitectureBundleIds
>;
export type HardwarePartnerVariantManifestBundle = IngestionBundle<
  "hardwarePartnerVariant",
  HardwarePartnerVariantBundleIds
>;
export type TechnologyManifestBundle = IngestionBundle<
  "technology",
  TechnologyBundleIds
>;
export type MarketObservationManifestBundle = IngestionBundle<
  "marketObservation",
  MarketObservationBundleIds
>;
export type MotherboardManifestBundle = IngestionBundle<
  "motherboard",
  MotherboardBundleIds
>;
export type HardwareDeviceManifestBundle = IngestionBundle<
  "hardwareDevice",
  HardwareDeviceBundleIds
>;
export type ManifestBundle =
  | GpuManifestBundle
  | CpuManifestBundle
  | ModelManifestBundle
  | BenchmarkManifestBundle
  | ManufacturerManifestBundle
  | ArchitectureManifestBundle
  | HardwarePartnerVariantManifestBundle
  | TechnologyManifestBundle
  | MarketObservationManifestBundle
  | MotherboardManifestBundle
  | HardwareDeviceManifestBundle;

export type ManifestBundleKind = ManifestBundle["kind"];
