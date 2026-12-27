export const fixtureManifestSource = {
  kind: "official",
  publisher: "Fixture Vendor",
  url: "https://example.org/specs/fixture-gpu",
  retrievedAt: "2026-01-15T00:00:00Z",
  locator: "Specifications Table",
};

export const gpuManifestFixture = {
  source: fixtureManifestSource,
  manufacturer: {
    name: "Fixture Vendor",
    slug: "fixture-vendor",
  },
  architecture: {
    name: "Fixture Arch",
    slug: "fixture-arch",
  },
  hardware: {
    name: "Fixture GPU 24G",
    slug: "fixture-gpu-24g",
    releasedOn: "2026-01-10",
  },
  gpuSpecs: {
    memory: { rawValue: "24", rawUnit: "GiB" },
    memoryType: "GDDR7",
    busWidthBits: { rawValue: "384", rawUnit: "bits" },
    bandwidthGBps: { rawValue: "1792.0", rawUnit: "GB/s" },
    boardPowerW: { rawValue: "450", rawUnit: "W" },
    aiTops: { rawValue: "3352", rawUnit: "AI TOPS" },
  },
};

export const modelManifestFixture = {
  source: fixtureManifestSource,
  aiModel: {
    name: "Fixture Model",
    slug: "fixture-model",
    developer: "Fixture Vendor",
  },
  variants: [
    {
      name: "Fixture Model 8B Instruct",
      slug: "fixture-model-8b-instruct",
      parameters: {
        rawValue: "8,030,261,248",
        normalizedValue: "8030261248",
        rawUnit: "parameters",
      },
      precision: {
        value: "BF16",
        rawValue: "bfloat16",
      },
      contextTokens: {
        rawValue: "131,072",
        rawUnit: "tokens",
      },
    },
  ],
};

export const benchmarkManifestFixture = {
  source: {
    ...fixtureManifestSource,
    kind: "independent",
    publisher: "Fixture Benchmark Consortium",
    url: "https://example.org/benchmarks/fixture-suite",
    locator: "Published fixture result table",
  },
  benchmark: {
    name: "Fixture Throughput Suite",
    slug: "fixture-throughput-suite",
    version: "1.0",
    metric: "Throughput",
    unit: "tokens/s",
    higherIsBetter: true,
  },
  results: [
    {
      hardwareSlug: "fixture-gpu-24g",
      variantSlug: "fixture-model-8b-instruct",
      value: { rawValue: "124.5", rawUnit: "tokens/s" },
      scope: "tg128-q4-k-m",
      observedAt: "2026-01-14T12:00:00Z",
      environment: {
        os: "Ubuntu 24.04",
        driver: "565.57.01",
        runtime: "llama.cpp b4500 CUDA 12.6",
        configuration: "ctx=4096, ngl=99, fa=1",
      },
    },
  ],
};
