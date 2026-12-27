import { z } from "zod";
import { canonicalJsonDumps } from "./canonical";
import { type ManifestIssue, ManifestValidationError } from "./errors";
import { deterministicUuid, SLUG_PATTERN } from "./normalize";

const nonEmpty = z.string().trim().min(1).max(2000);
const slug = z
  .string()
  .trim()
  .max(200)
  .refine((value) => SLUG_PATTERN.test(value), {
    message: "Invalid slug format",
  });
const httpUrl = z
  .string()
  .trim()
  .max(2048)
  .pipe(z.url({ protocol: /^https?$/ }));
const instant = z.string().trim().pipe(z.iso.datetime());
const isoDate = z.string().trim().pipe(z.iso.date());
const uuid = z.uuid();
const optionalId = uuid.optional();

const rawClaim = z.strictObject({
  rawValue: nonEmpty,
  rawUnit: nonEmpty.optional(),
});

const normalizedClaim = z.strictObject({
  rawValue: nonEmpty,
  normalizedValue: nonEmpty.optional(),
  rawUnit: nonEmpty.optional(),
});

const memoryClaim = z.strictObject({
  rawValue: nonEmpty,
  rawUnit: nonEmpty,
  normalizedUnit: nonEmpty.optional(),
});

const precisionClaim = z.strictObject({
  value: nonEmpty,
  rawValue: nonEmpty.optional(),
});

export const ManifestSourceSchema = z.strictObject({
  id: optionalId,
  kind: z.enum(["official", "independent", "aggregator", "community"]),
  publisher: nonEmpty,
  url: httpUrl,
  retrievedAt: instant,
  locator: nonEmpty,
});

export const GpuSpecsManifestSchema = z.strictObject({
  memory: memoryClaim,
  memoryType: nonEmpty,
  busWidthBits: rawClaim.optional(),
  bandwidthGBps: rawClaim.optional(),
  baseClockMHz: rawClaim.optional(),
  boostClockMHz: rawClaim.optional(),
  boardPowerW: rawClaim.optional(),
  shaderCores: rawClaim.optional(),
  aiTops: rawClaim.optional(),
  rayTracingCores: rawClaim.optional(),
  cpuCores: rawClaim.optional(),
  fp4DensePflops: rawClaim.optional(),
});

export const GpuManifestSchema = z.strictObject({
  source: ManifestSourceSchema,
  manufacturer: z.strictObject({
    id: optionalId,
    name: nonEmpty,
    slug,
  }),
  architecture: z.strictObject({
    id: optionalId,
    name: nonEmpty,
    slug,
  }),
  hardware: z.strictObject({
    id: optionalId,
    name: nonEmpty,
    slug,
    releasedOn: isoDate.optional(),
  }),
  gpuSpecs: GpuSpecsManifestSchema,
});

export const ModelVariantManifestSchema = z.strictObject({
  id: optionalId,
  name: nonEmpty,
  slug,
  parameters: normalizedClaim.optional(),
  precision: precisionClaim.optional(),
  contextTokens: normalizedClaim.optional(),
});

export const AiModelManifestSchema = z
  .strictObject({
    source: ManifestSourceSchema,
    aiModel: z.strictObject({
      id: optionalId,
      name: nonEmpty,
      slug,
      developer: nonEmpty,
    }),
    variants: z.array(ModelVariantManifestSchema),
  })
  .superRefine((manifest, ctx) => {
    const seenSlugs = new Set<string>();
    const seenIds = new Set<string>();
    manifest.variants.forEach((variant, index) => {
      if (seenSlugs.has(variant.slug)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, "slug"],
          message: `Duplicate model variant slug: ${variant.slug}`,
        });
      }
      seenSlugs.add(variant.slug);
      const resolvedId =
        variant.id ?? deterministicUuid("modelVariant", variant.slug);
      if (seenIds.has(resolvedId)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, variant.id ? "id" : "slug"],
          message: `Duplicate model variant identity: ${resolvedId}`,
        });
      }
      seenIds.add(resolvedId);
    });
  });

export const BenchmarkEnvironmentSchema = z.strictObject({
  os: nonEmpty,
  driver: nonEmpty,
  runtime: nonEmpty,
  configuration: nonEmpty,
});

export const BenchmarkResultManifestSchema = z
  .strictObject({
    id: optionalId,
    hardwareSlug: slug.optional(),
    hardwareId: uuid.optional(),
    variantSlug: slug.optional(),
    variantId: uuid.optional(),
    value: z.strictObject({
      rawValue: nonEmpty,
      rawUnit: nonEmpty.optional(),
    }),
    scope: nonEmpty,
    observedAt: instant,
    environment: BenchmarkEnvironmentSchema,
  })
  .superRefine((value, ctx) => {
    const hasHardwareSlug = value.hardwareSlug !== undefined;
    const hasHardwareId = value.hardwareId !== undefined;
    if (!hasHardwareSlug && !hasHardwareId) {
      ctx.addIssue({
        code: "custom",
        path: ["hardwareSlug"],
        message: "hardwareSlug or hardwareId is required",
      });
    } else if (hasHardwareSlug && hasHardwareId) {
      ctx.addIssue({
        code: "custom",
        path: ["hardwareId"],
        message: "Provide either hardwareSlug or hardwareId, not both",
      });
    }
    if (value.variantSlug !== undefined && value.variantId !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["variantId"],
        message: "Provide either variantSlug or variantId, not both",
      });
    }
  });

export const BenchmarkManifestSchema = z
  .strictObject({
    source: ManifestSourceSchema,
    benchmark: z.strictObject({
      id: optionalId,
      name: nonEmpty,
      slug,
      version: nonEmpty,
      metric: nonEmpty,
      unit: nonEmpty,
      higherIsBetter: z.boolean(),
    }),
    results: z.array(BenchmarkResultManifestSchema),
  })
  .superRefine((manifest, ctx) => {
    const benchmarkId =
      manifest.benchmark.id ??
      deterministicUuid("benchmark", manifest.benchmark.slug);
    const seenResultIds = new Set<string>();
    manifest.results.forEach((result, index) => {
      const hardwareId =
        result.hardwareId ??
        deterministicUuid("hardware", result.hardwareSlug ?? "");
      const variantId =
        result.variantId ??
        (result.variantSlug
          ? deterministicUuid("modelVariant", result.variantSlug)
          : undefined);
      const environment = {
        os: result.environment.os,
        driver: result.environment.driver,
        runtime: result.environment.runtime,
        configuration: result.environment.configuration,
      };
      const resultId =
        result.id ??
        deterministicUuid(
          "benchmarkResult",
          `${benchmarkId}|${hardwareId}|${variantId ?? ""}|${result.scope}|${result.observedAt}|${canonicalJsonDumps(environment)}`,
        );
      if (seenResultIds.has(resultId)) {
        ctx.addIssue({
          code: "custom",
          path: ["results", index, result.id ? "id" : "scope"],
          message: `Duplicate benchmark result identity: ${resultId}`,
        });
      }
      seenResultIds.add(resultId);
    });
  });

export type ManifestSource = z.infer<typeof ManifestSourceSchema>;
export type GpuSpecsManifest = z.infer<typeof GpuSpecsManifestSchema>;
export type GpuManifest = z.infer<typeof GpuManifestSchema>;
export type ModelVariantManifest = z.infer<typeof ModelVariantManifestSchema>;
export type AiModelManifest = z.infer<typeof AiModelManifestSchema>;
export type BenchmarkEnvironment = z.infer<typeof BenchmarkEnvironmentSchema>;
export type BenchmarkResultManifest = z.infer<
  typeof BenchmarkResultManifestSchema
>;
export type BenchmarkManifest = z.infer<typeof BenchmarkManifestSchema>;
export type Manifest = GpuManifest | AiModelManifest | BenchmarkManifest;

function toIssues(
  issues: readonly { path: PropertyKey[]; message: string }[],
): ManifestIssue[] {
  return issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
}

function parseWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown,
  label: string,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const issues = toIssues(parsed.error.issues);
    const summary = issues
      .map((issue) => `${issue.path || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new ManifestValidationError(
      `Invalid ${label} manifest${summary ? `: ${summary}` : ""}`,
      issues,
    );
  }
  return parsed.data;
}

export function parseGpuManifest(input: unknown): GpuManifest {
  return parseWithSchema(GpuManifestSchema, input, "GPU");
}

export function parseAiModelManifest(input: unknown): AiModelManifest {
  return parseWithSchema(AiModelManifestSchema, input, "AI model");
}

export function parseBenchmarkManifest(input: unknown): BenchmarkManifest {
  return parseWithSchema(BenchmarkManifestSchema, input, "benchmark");
}

export function parseManifest(input: unknown): Manifest {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ManifestValidationError(
      "Unsupported manifest format: expected a JSON object with one of 'gpuSpecs', 'aiModel', or 'benchmark'",
    );
  }
  const record = input as Record<string, unknown>;
  const matches = [
    Object.hasOwn(record, "gpuSpecs") ? "gpu" : null,
    Object.hasOwn(record, "aiModel") ? "model" : null,
    Object.hasOwn(record, "benchmark") ? "benchmark" : null,
  ].filter((value): value is "gpu" | "model" | "benchmark" => value !== null);
  if (matches.length !== 1) {
    throw new ManifestValidationError(
      "Unsupported manifest format: expected exactly one of 'gpuSpecs', 'aiModel', or 'benchmark'",
    );
  }
  const kind = matches[0];
  if (kind === "gpu") return parseGpuManifest(input);
  if (kind === "model") return parseAiModelManifest(input);
  if (kind === "benchmark") return parseBenchmarkManifest(input);
  throw new ManifestValidationError(
    "Unsupported manifest format: expected exactly one of 'gpuSpecs', 'aiModel', or 'benchmark'",
  );
}

export function parseManifestJson(text: string, label = "manifest"): Manifest {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new ManifestValidationError(
      `Invalid JSON in ${label}: ${error instanceof Error ? error.message : String(error)}`,
      [],
      { cause: error },
    );
  }
  return parseManifest(raw);
}
