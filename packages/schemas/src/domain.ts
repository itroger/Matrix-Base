import { z } from "zod";

const name = z.string().trim().min(1);
const id = z.uuid();
const instant = z.iso.datetime();
const named = { id, name, slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/) };
const count = z.int().positive();
const positive = z.number().positive();
export const Manufacturer = z.strictObject(named);
export const Architecture = z.strictObject({ ...named, manufacturerId: id });
export const Hardware = z.strictObject({
  ...named,
  manufacturerId: id,
  kind: z.enum(["gpu", "cpu", "npu"]),
  releasedOn: z.iso.date().optional(),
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
});
export const AiModel = z.strictObject({ ...named, developer: name });
export const ModelVariant = z.strictObject({
  ...named,
  modelId: id,
  parameters: count.optional(),
  precision: name.optional(),
  contextTokens: count.optional(),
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

export const Article = z.strictObject({
  id,
  title: name,
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  summary: name,
  body: name,
  author: name,
  publishedOn: z.iso.date(),
  technologyId: id.optional(),
});

export const MarketObservation = z.strictObject({
  id,
  title: name,
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  topic: name,
  summary: name,
  body: name,
  analyst: name,
  observedOn: z.iso.date(),
});

export const DataSource = z.strictObject({
  id,
  kind: z.enum(["official", "independent", "aggregator", "community"]),
  publisher: name,
  url: z.url({ protocol: /^https?$/ }),
  retrievedAt: instant,
  locator: name,
});

const entities = {
  manufacturer: Manufacturer,
  architecture: Architecture,
  hardware: Hardware,
  gpuSpecs: GpuSpecs,
  aiModel: AiModel,
  modelVariant: ModelVariant,
  benchmark: Benchmark,
  benchmarkResult: BenchmarkResult,
  technology: Technology,
  article: Article,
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
      (r.entity === "gpuSpecs" && r.field === "hardwareId")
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
export type Technology = z.infer<typeof Technology>;
export type Article = z.infer<typeof Article>;
export type MarketObservation = z.infer<typeof MarketObservation>;
