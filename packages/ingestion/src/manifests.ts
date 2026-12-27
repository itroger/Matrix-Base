import {
  Hardware,
  ModelArchitecture,
  ModelModality,
  matchesFamily,
  primitives,
  requiresProductFamily,
} from "@matrix-base/schemas";
import { z } from "zod";
import { canonicalJsonDumps } from "./canonical";
import { type ManifestIssue, ManifestValidationError } from "./errors";
import { deterministicUuid } from "./normalize";

const { name: nonEmpty, longText } = primitives;
const slug = z.string().trim().pipe(primitives.slug);
const httpUrl = z.string().trim().pipe(primitives.httpUrl);
const instant = z.string().trim().pipe(primitives.instant);
const isoDate = z.string().trim().pipe(primitives.isoDate);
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
  cpuCoreBreakdown: nonEmpty.optional(),
  fp4DensePflops: rawClaim.optional(),
});

const hardwareReference = Hardware.omit({
  kind: true,
  manufacturerId: true,
}).extend({
  id: optionalId,
  slug,
  releasedOn: isoDate.optional(),
  officialUrl: httpUrl.optional(),
});
const manufacturerReference = z.strictObject({
  id: optionalId,
  name: nonEmpty,
  slug,
});
const architectureReference = manufacturerReference;
function familyCheck(kind: string) {
  return (manifest: {
    hardware: z.infer<typeof hardwareReference>;
    manufacturer: { slug: string };
  }) => {
    const family = manifest.hardware.productFamily;
    if (!family)
      return !requiresProductFamily(manifest.manufacturer.slug, kind);
    return matchesFamily(manifest.manufacturer.slug, kind, family);
  };
}
const familyError = {
  message: "Product family does not match manufacturer and kind",
  path: ["hardware", "productFamily"],
};
export const GpuManifestSchema = z
  .strictObject({
    source: ManifestSourceSchema,
    manufacturer: manufacturerReference,
    architecture: architectureReference,
    hardware: hardwareReference,
    gpuSpecs: GpuSpecsManifestSchema,
  })
  .refine(familyCheck("gpu"), familyError);
const modality = ModelModality;

export const ModelVariantManifestSchema = z.strictObject({
  id: optionalId,
  name: nonEmpty,
  slug,
  parameters: normalizedClaim.optional(),
  precision: precisionClaim.optional(),
  contextTokens: normalizedClaim.optional(),
  releasedAt: isoDate.optional(),
  openSource: z.boolean().optional(),
  architecture: ModelArchitecture.optional(),
  inputModalities: z.array(modality).min(1).optional(),
  outputModalities: z.array(modality).min(1).optional(),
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

export const ManufacturerManifestSchema = z.strictObject({
  source: ManifestSourceSchema,
  manufacturer: manufacturerReference,
});

export const ArchitectureManifestSchema = z.strictObject({
  source: ManifestSourceSchema,
  manufacturerSlug: slug.optional(),
  manufacturerId: uuid.optional(),
  architecture: architectureReference,
});

export const CpuSpecsManifestSchema = z.strictObject({
  series: nonEmpty,
  socket: nonEmpty,
  processNode: nonEmpty,
  memorySupport: nonEmpty,
  totalCores: rawClaim,
  pCores: rawClaim,
  eCores: rawClaim,
  threads: rawClaim,
  baseClockGhz: rawClaim,
  maxTurboGhz: rawClaim,
  l3CacheMb: rawClaim,
  integratedGpu: nonEmpty.optional(),
  npuTops: rawClaim,
  basePowerW: rawClaim,
  maxTurboPowerW: rawClaim,
  launchPriceUsd: rawClaim.optional(),
});

export const CpuManifestSchema = z
  .strictObject({
    source: ManifestSourceSchema,
    manufacturer: manufacturerReference,
    architecture: architectureReference,
    hardware: hardwareReference,
    cpuSpecs: CpuSpecsManifestSchema,
  })
  .refine(familyCheck("cpu"), familyError);

export const HardwarePartnerVariantManifestSchema = z
  .strictObject({
    source: ManifestSourceSchema,
    hardwareSlug: slug.optional(),
    hardwareId: uuid.optional(),
    hardwarePartnerVariant: z.strictObject({
      id: optionalId,
      brand: nonEmpty,
      slug,
      series: nonEmpty,
      chineseName: nonEmpty.optional(),
      productName: nonEmpty,
      dimensions: nonEmpty,
      slotWidth: z.number().positive(),
      fanCount: z.int().nonnegative(),
      interfaces: nonEmpty,
      url: httpUrl,
      sortOrder: z.int().optional(),
    }),
  })
  .superRefine((manifest, ctx) => {
    const hasSlug = manifest.hardwareSlug !== undefined;
    const hasId = manifest.hardwareId !== undefined;
    if (!hasSlug && !hasId) {
      ctx.addIssue({
        code: "custom",
        path: ["hardwareSlug"],
        message: "hardwareSlug or hardwareId is required",
      });
    } else if (hasSlug && hasId) {
      ctx.addIssue({
        code: "custom",
        path: ["hardwareId"],
        message: "Provide either hardwareSlug or hardwareId, not both",
      });
    }
  });

export const TechnologyManifestSchema = z.strictObject({
  source: ManifestSourceSchema,
  technology: z.strictObject({
    id: optionalId,
    name: nonEmpty,
    slug,
    category: nonEmpty,
    summary: nonEmpty,
  }),
});

export const MarketObservationManifestSchema = z.strictObject({
  source: ManifestSourceSchema,
  marketObservation: z.strictObject({
    id: optionalId,
    title: nonEmpty,
    slug,
    topic: nonEmpty,
    summary: nonEmpty,
    body: longText,
    analyst: nonEmpty,
    observedOn: isoDate,
  }),
});

export const MotherboardManifestSchema = z
  .strictObject({
    source: ManifestSourceSchema,
    manufacturer: manufacturerReference,
    hardware: hardwareReference,
    motherboardSpecs: z.strictObject({
      platform: z.enum(["Intel", "AMD"]),
      series: nonEmpty,
      chipset: nonEmpty,
      socket: nonEmpty,
      formFactor: nonEmpty,
      memory: nonEmpty,
      m2Slots: z.int().positive(),
      networking: nonEmpty,
    }),
  })
  .refine(familyCheck("motherboard"), familyError);

export const HardwareDeviceManifestSchema = z
  .strictObject({
    source: ManifestSourceSchema,
    hardwareSlug: slug.optional(),
    hardwareId: uuid.optional(),
    hardwareDevices: z
      .array(
        z.strictObject({
          id: optionalId,
          name: nonEmpty,
          slug,
          category: nonEmpty,
          sortOrder: z.int().optional(),
        }),
      )
      .min(1),
  })
  .superRefine((manifest, ctx) => {
    const hasSlug = manifest.hardwareSlug !== undefined;
    const hasId = manifest.hardwareId !== undefined;
    if (!hasSlug && !hasId) {
      ctx.addIssue({
        code: "custom",
        path: ["hardwareSlug"],
        message: "hardwareSlug or hardwareId is required",
      });
    } else if (hasSlug && hasId) {
      ctx.addIssue({
        code: "custom",
        path: ["hardwareId"],
        message: "Provide either hardwareSlug or hardwareId, not both",
      });
    }
    const seen = new Set<string>();
    manifest.hardwareDevices.forEach((device, index) => {
      if (seen.has(device.slug)) {
        ctx.addIssue({
          code: "custom",
          path: ["hardwareDevices", index, "slug"],
          message: `Duplicate hardware device slug: ${device.slug}`,
        });
      }
      seen.add(device.slug);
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
export type ManufacturerManifest = z.infer<typeof ManufacturerManifestSchema>;
export type ArchitectureManifest = z.infer<typeof ArchitectureManifestSchema>;
export type CpuSpecsManifest = z.infer<typeof CpuSpecsManifestSchema>;
export type CpuManifest = z.infer<typeof CpuManifestSchema>;
export type HardwarePartnerVariantManifest = z.infer<
  typeof HardwarePartnerVariantManifestSchema
>;
export type TechnologyManifest = z.infer<typeof TechnologyManifestSchema>;
export type MarketObservationManifest = z.infer<
  typeof MarketObservationManifestSchema
>;
export type MotherboardManifest = z.infer<typeof MotherboardManifestSchema>;
export type HardwareDeviceManifest = z.infer<
  typeof HardwareDeviceManifestSchema
>;
export type Manifest =
  | GpuManifest
  | CpuManifest
  | AiModelManifest
  | BenchmarkManifest
  | ManufacturerManifest
  | ArchitectureManifest
  | HardwarePartnerVariantManifest
  | TechnologyManifest
  | MarketObservationManifest
  | MotherboardManifest
  | HardwareDeviceManifest;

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

export function parseManufacturerManifest(
  input: unknown,
): ManufacturerManifest {
  return parseWithSchema(ManufacturerManifestSchema, input, "manufacturer");
}

export function parseArchitectureManifest(
  input: unknown,
): ArchitectureManifest {
  return parseWithSchema(ArchitectureManifestSchema, input, "architecture");
}

export function parseCpuManifest(input: unknown): CpuManifest {
  return parseWithSchema(CpuManifestSchema, input, "CPU");
}

export function parseHardwarePartnerVariantManifest(
  input: unknown,
): HardwarePartnerVariantManifest {
  return parseWithSchema(
    HardwarePartnerVariantManifestSchema,
    input,
    "hardware partner variant",
  );
}

export function parseTechnologyManifest(input: unknown): TechnologyManifest {
  return parseWithSchema(TechnologyManifestSchema, input, "technology");
}

export function parseMarketObservationManifest(
  input: unknown,
): MarketObservationManifest {
  return parseWithSchema(
    MarketObservationManifestSchema,
    input,
    "market observation",
  );
}

export function parseMotherboardManifest(input: unknown): MotherboardManifest {
  return parseWithSchema(MotherboardManifestSchema, input, "motherboard");
}

export function parseHardwareDeviceManifest(
  input: unknown,
): HardwareDeviceManifest {
  return parseWithSchema(
    HardwareDeviceManifestSchema,
    input,
    "hardware device",
  );
}

const UNIQUE_MANIFEST_MARKERS: ReadonlyArray<
  [string, (input: unknown) => Manifest]
> = [
  ["gpuSpecs", parseGpuManifest],
  ["cpuSpecs", parseCpuManifest],
  ["aiModel", parseAiModelManifest],
  ["benchmark", parseBenchmarkManifest],
  ["hardwarePartnerVariant", parseHardwarePartnerVariantManifest],
  ["technology", parseTechnologyManifest],
  ["marketObservation", parseMarketObservationManifest],
  ["motherboardSpecs", parseMotherboardManifest],
  ["hardwareDevices", parseHardwareDeviceManifest],
];

const FALLBACK_MANIFEST_MARKERS: ReadonlyArray<
  [string, (input: unknown) => Manifest]
> = [
  ["manufacturer", parseManufacturerManifest],
  ["architecture", parseArchitectureManifest],
];

const ALL_MANIFEST_MARKER_KEYS = [
  ...UNIQUE_MANIFEST_MARKERS.map(([key]) => key),
  ...FALLBACK_MANIFEST_MARKERS.map(([key]) => key),
];

export function parseManifest(input: unknown): Manifest {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ManifestValidationError(
      `Unsupported manifest format: expected a JSON object with one of ${ALL_MANIFEST_MARKER_KEYS.map((key) => `'${key}'`).join(", ")}`,
    );
  }
  const record = input as Record<string, unknown>;
  const uniqueMatches = UNIQUE_MANIFEST_MARKERS.filter(([key]) =>
    Object.hasOwn(record, key),
  );
  if (uniqueMatches.length > 1) {
    throw new ManifestValidationError(
      "Unsupported manifest format: multiple manifest payloads found",
    );
  }
  const match =
    uniqueMatches[0] ??
    FALLBACK_MANIFEST_MARKERS.find(([key]) => Object.hasOwn(record, key));
  if (!match) {
    throw new ManifestValidationError(
      `Unsupported manifest format: expected exactly one of ${ALL_MANIFEST_MARKER_KEYS.map((key) => `'${key}'`).join(", ")}`,
    );
  }
  return match[1](input);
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
