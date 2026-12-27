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
const isoDate = z.iso.date();
const named = { id, name, slug };
const count = z.int().positive();
const positive = z.number().positive();
export const primitives = {
  id,
  name,
  longText,
  slug,
  instant,
  isoDate,
  httpUrl,
};
export const Manufacturer = z.strictObject(named);
export const Architecture = z.strictObject({ ...named, manufacturerId: id });
export const ModelArchitecture = z.enum(["MoE", "Dense"]);
export const ModelModality = z.enum(["text", "image", "audio", "video", "3d"]);
export const HardwareKind = z.enum(["gpu", "cpu", "npu", "motherboard"]);
export type HardwareKind = z.infer<typeof HardwareKind>;
export const productFamilies = {
  nvidia: ["geforce", "rtx-pro", "data-center-gpu", "platform"],
  amd: ["ryzen-9000", "radeon-rx-9000", "radeon-ai-pro-r9000"],
  intel: ["cpu", "arc-b", "arc-b-pro"],
  apple: ["a-series", "m-series"],
  asus: ["motherboard"],
} as const;
export const ProductFamily = z.enum(Object.values(productFamilies).flat());
export type ProductFamily = z.infer<typeof ProductFamily>;
export function productFamilyKind(family: ProductFamily): HardwareKind {
  if (family === "motherboard") return "motherboard";
  if (family === "cpu" || family === "ryzen-9000") return "cpu";
  return "gpu";
}
export function requiresProductFamily(
  manufacturer: string,
  kind: string,
): boolean {
  return Object.entries(productFamilies).some(
    ([brand, families]) =>
      brand === manufacturer &&
      families.some((family) => productFamilyKind(family) === kind),
  );
}
export function matchesFamily(
  manufacturer: string,
  kind: string,
  family: ProductFamily,
) {
  return (
    productFamilyKind(family) === kind &&
    Object.entries(productFamilies).some(
      ([brand, families]) =>
        brand === manufacturer && families.some((f) => f === family),
    )
  );
}
export const Hardware = z.strictObject({
  ...named,
  manufacturerId: id,
  kind: HardwareKind,
  releasedOn: z.iso.date().optional(),
  displayName: name.optional(),
  productFamily: ProductFamily.optional(),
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

export const domainEntities = {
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
export type DomainEntityName = keyof typeof domainEntities;

export const DomainEntityNameSchema = z.enum(
  Object.keys(domainEntities) as [DomainEntityName, ...DomainEntityName[]],
);

export function identityField(entity: DomainEntityName) {
  return "id" in domainEntities[entity].shape ? "id" : "hardwareId";
}

export function domainFields(entity: DomainEntityName) {
  return Object.entries(domainEntities[entity].shape).filter(
    ([field]) => field !== identityField(entity),
  );
}

export function isMutableDomainField(entity: DomainEntityName, field: string) {
  return (
    Object.hasOwn(domainEntities[entity].shape, field) &&
    field !== identityField(entity)
  );
}

export function validateRevision(
  r: {
    entity: DomainEntityName;
    field: string;
    value: unknown;
    id?: string | undefined;
    supersedesId?: string | undefined;
  },
  ctx: z.RefinementCtx,
) {
  const fields: Record<string, z.ZodType> = domainEntities[r.entity].shape;
  const invalid = (path: string, message: string) =>
    ctx.addIssue({ code: "custom", path: [path], message });
  if (!isMutableDomainField(r.entity, r.field))
    invalid("field", "Expected a mutable domain field");
  else if (!fields[r.field]?.safeParse(r.value).success)
    invalid("value", "Value must match the domain field");
  if (r.id && r.supersedesId === r.id)
    invalid("supersedesId", "Cannot supersede itself");
}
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
export const JsonValue = z.json();
export const DataRevision = z
  .strictObject({
    id,
    entity: DomainEntityNameSchema,
    recordId: id,
    field: name,
    value: JsonValue,
    source: DataSource,
    rawValue: name,
    rawUnit: name.optional(),
    review,
    supersedesId: id.optional(),
  })
  .superRefine((r, ctx) => {
    validateRevision(r, ctx);
    const at =
      r.review.status === "verified"
        ? r.review.verifiedAt
        : r.review.status === "rejected"
          ? r.review.rejectedAt
          : null;
    if (at && Date.parse(at) < Date.parse(r.source.retrievedAt))
      ctx.addIssue({
        code: "custom",
        path: ["review"],
        message: "Review precedes collection",
      });
  });
export type DataRevision = z.infer<typeof DataRevision>;
export type Manufacturer = z.infer<typeof Manufacturer>;
export type Architecture = z.infer<typeof Architecture>;
export type Hardware = z.infer<typeof Hardware>;
export type GpuSpecs = z.infer<typeof GpuSpecs>;
export type CpuSpecs = z.infer<typeof CpuSpecs>;
export type MotherboardSpecs = z.infer<typeof MotherboardSpecs>;
export type HardwareDevice = z.infer<typeof HardwareDevice>;
export type HardwarePartnerVariant = z.infer<typeof HardwarePartnerVariant>;
export type AiModel = z.infer<typeof AiModel>;
export type ModelArchitecture = z.infer<typeof ModelArchitecture>;
export type ModelModality = z.infer<typeof ModelModality>;
export type ModelVariant = z.infer<typeof ModelVariant>;
export type Benchmark = z.infer<typeof Benchmark>;
export type BenchmarkResult = z.infer<typeof BenchmarkResult>;
export type DataSource = z.infer<typeof DataSource>;
export type Technology = z.infer<typeof Technology>;
export type MarketObservation = z.infer<typeof MarketObservation>;
