import { z } from "zod";

const name = z.string().trim().min(1).max(2000);
const longText = z.string().trim().min(1).max(50_000);
const id = z.uuid();
const instant = z.iso.datetime();
const slug = z
  .string()
  .max(200)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const httpUrl = z.url({ protocol: /^https?$/ }).max(2048);
const named = { id, name, slug };
const count = z.int().positive();
const positive = z.number().positive();
export const Manufacturer = z.strictObject(named);
export const Architecture = z.strictObject({ ...named, manufacturerId: id });
export const ModelArchitecture = z.enum(["MoE", "Dense"]);
export const ModelModality = z.enum(["text", "image", "audio", "video", "3d"]);
export const Hardware = z.strictObject({
  ...named,
  manufacturerId: id,
  kind: z.enum(["gpu", "cpu", "npu", "motherboard"]),
  releasedOn: z.iso.date().optional(),
  displayName: name.optional(),
  officialUrl: httpUrl.optional(),
  launchPrice: name.optional(),
  sortOrder: z.int().optional(),
});
export const GpuSpecs = z.strictObject({
  hardwareId: id,
  architectureId: id,
  memoryBytes: count,
  memoryType: name,
  busWidthBits: count.optional(),
  bandwidthGBps: positive.optional(),
  baseClockMHz: positive.optional(),
  boostClockMHz: positive.optional(),
  boardPowerW: positive.optional(),
  shaderCores: count.optional(),
  aiTops: positive.optional(),
  rayTracingCores: count.optional(),
  cpuCores: count.optional(),
  cpuCoreBreakdown: name.optional(),
  fp4DensePflops: positive.optional(),
});
export const CpuSpecs = z.strictObject({
  hardwareId: id,
  architectureId: id,
  series: name,
  socket: name,
  processNode: name,
  memorySupport: name,
  totalCores: count,
  pCores: z.int().nonnegative(),
  eCores: z.int().nonnegative(),
  threads: count,
  baseClockGhz: positive,
  maxTurboGhz: positive,
  l3CacheMb: count,
  integratedGpu: name.nullable().optional(),
  npuTops: z.number().nonnegative(),
  basePowerW: count,
  maxTurboPowerW: count,
  launchPriceUsd: count.nullable().optional(),
});
export const HardwarePartnerVariant = z.strictObject({
  id,
  hardwareId: id,
  brand: name,
  slug,
  series: name,
  chineseName: name.nullable().optional(),
  productName: name,
  dimensions: name,
  slotWidth: positive,
  fanCount: z.int().nonnegative(),
  interfaces: name,
  url: httpUrl,
  sortOrder: z.int(),
});
export const MotherboardSpecs = z.strictObject({
  hardwareId: id,
  platform: z.enum(["Intel", "AMD"]),
  series: name,
  chipset: name,
  socket: name,
  formFactor: name,
  memory: name,
  m2Slots: count,
  networking: name,
});
export const HardwareDevice = z.strictObject({
  id,
  hardwareId: id,
  name: name,
  slug,
  category: name,
  sortOrder: z.int(),
});
export const AiModel = z.strictObject({ ...named, developer: name });
export const ModelVariant = z.strictObject({
  ...named,
  modelId: id,
  parameters: count.optional(),
  precision: name.optional(),
  contextTokens: count.optional(),
  releasedAt: z.iso.date().optional(),
  openSource: z.boolean().optional(),
  architecture: ModelArchitecture.optional(),
  inputModalities: z.array(ModelModality).min(1).optional(),
  outputModalities: z.array(ModelModality).min(1).optional(),
});
export const Benchmark = z.strictObject({
  ...named,
  version: name,
  metric: name,
  unit: name,
  higherIsBetter: z.boolean(),
});
export const BenchmarkResult = z.strictObject({
  id,
  benchmarkId: id,
  hardwareId: id,
  variantId: id.optional(),
  value: z.number(),
  scope: name,
  environment: z.strictObject({
    os: name,
    driver: name,
    runtime: name,
    configuration: name,
  }),
  observedAt: instant,
});

export const Technology = z.strictObject({
  ...named,
  category: name,
  summary: name,
});

export const MarketObservation = z.strictObject({
  id,
  title: name,
  slug,
  topic: name,
  summary: name,
  body: longText,
  analyst: name,
  observedOn: z.iso.date(),
});

export const DataSource = z.strictObject({
  id,
  kind: z.enum(["official", "independent", "aggregator", "community"]),
  publisher: name,
  url: httpUrl,
  retrievedAt: instant,
  locator: name,
});

const entities = {
  manufacturer: Manufacturer,
  architecture: Architecture,
  hardware: Hardware,
  gpuSpecs: GpuSpecs,
  cpuSpecs: CpuSpecs,
  hardwarePartnerVariant: HardwarePartnerVariant,
  motherboardSpecs: MotherboardSpecs,
  hardwareDevice: HardwareDevice,
  aiModel: AiModel,
  modelVariant: ModelVariant,
  benchmark: Benchmark,
  benchmarkResult: BenchmarkResult,
  technology: Technology,
  marketObservation: MarketObservation,
};
const review = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("pending") }),
  z.strictObject({
    status: z.literal("verified"),
    reviewerId: id,
    verifiedAt: instant,
  }),
  z.strictObject({
    status: z.literal("rejected"),
    reviewerId: id,
    rejectedAt: instant,
    reason: name,
  }),
]);
export const DataRevision = z
  .strictObject({
    id,
    entity: z.enum(Object.keys(entities) as (keyof typeof entities)[]),
    recordId: id,
    field: name,
    value: z.json(),
    source: DataSource,
    rawValue: name,
    rawUnit: name.optional(),
    review,
    supersedesId: id.optional(),
  })
  .superRefine((r, ctx) => {
    const fields: Record<string, z.ZodType> = entities[r.entity].shape;
    const invalid = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (
      !Object.hasOwn(fields, r.field) ||
      r.field === "id" ||
      (["gpuSpecs", "cpuSpecs", "motherboardSpecs"].includes(r.entity) &&
        r.field === "hardwareId")
    )
      invalid("field", "Expected a mutable domain field");
    else if (!fields[r.field]?.safeParse(r.value).success)
      invalid("value", "Value must match the domain field");
    if (r.supersedesId === r.id)
      invalid("supersedesId", "Cannot supersede itself");
    const at =
      r.review.status === "verified"
        ? r.review.verifiedAt
        : r.review.status === "rejected"
          ? r.review.rejectedAt
          : null;
    if (at && Date.parse(at) < Date.parse(r.source.retrievedAt))
      invalid("review", "Review precedes collection");
  });
export type DataRevision = z.infer<typeof DataRevision>;
export type GpuSpecs = z.infer<typeof GpuSpecs>;
export type CpuSpecs = z.infer<typeof CpuSpecs>;
export type MotherboardSpecs = z.infer<typeof MotherboardSpecs>;
export type HardwareDevice = z.infer<typeof HardwareDevice>;
export type HardwarePartnerVariant = z.infer<typeof HardwarePartnerVariant>;
export type ModelArchitecture = z.infer<typeof ModelArchitecture>;
export type ModelModality = z.infer<typeof ModelModality>;
export type ModelVariant = z.infer<typeof ModelVariant>;
export type Technology = z.infer<typeof Technology>;
export type MarketObservation = z.infer<typeof MarketObservation>;
