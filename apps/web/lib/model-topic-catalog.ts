import type { CatalogModelItem } from "@matrix-base/schemas";
import type { ModelTopic } from "./model-topics";

interface SeedVariant {
  slug: string;
  name: string;
  parameters?: number;
  precision?: string;
  contextTokens?: number;
  releasedAt: string;
  openSource?: boolean;
}

interface SeedModel {
  slug: string;
  name: string;
  developer: string;
  openSource?: boolean;
  variants: readonly SeedVariant[];
}

export type ModelArchitecture = "MoE" | "Dense";
export type ModelModality = "text" | "image" | "audio" | "video" | "3d";

export interface ModelModalities {
  input: readonly ModelModality[];
  output: readonly ModelModality[];
}

const VARIANT_RELEASE_DATES = new Map<string, string>();
const VARIANT_OPEN_SOURCE = new Map<string, boolean>();
const VARIANT_ARCHITECTURE = new Map<string, ModelArchitecture>();
const VARIANT_MODALITIES = new Map<string, ModelModalities>();

function inferVariantModalities(slug: string): ModelModalities {
  const s = slug.toLowerCase();

  if (s.includes("3d")) {
    return { input: ["text", "image"], output: ["3d"] };
  }
  if (s.includes("world") || s.includes("cosmos-predict")) {
    return { input: ["text", "image", "video"], output: ["video", "3d"] };
  }
  if (s.includes("seedance") || s.includes("hunyuan-video")) {
    return { input: ["text", "image"], output: ["video"] };
  }
  if (s.includes("seedream") || s.includes("hunyuan-image")) {
    return { input: ["text", "image"], output: ["image"] };
  }
  if (s.includes("realtime") || s.includes("audio")) {
    return { input: ["text", "audio"], output: ["text", "audio"] };
  }
  if (
    s.startsWith("gemini-") ||
    s.startsWith("gemma-4-e") ||
    s.startsWith("gemma-3n") ||
    s.startsWith("gpt-6") ||
    s.startsWith("gpt-5") ||
    s.startsWith("gpt-4o") ||
    s.startsWith("kimi-k3") ||
    s.startsWith("minimax-m4") ||
    s.startsWith("minimax-m3") ||
    s === "muse-glimmer-1-5" ||
    s === "muse-spark" ||
    s === "muse-wonder" ||
    s === "qwen4-max" ||
    s.startsWith("seed-2-")
  ) {
    return { input: ["text", "image", "audio", "video"], output: ["text"] };
  }
  if (
    s.startsWith("claude-") ||
    s.startsWith("gpt-4-1") ||
    s.startsWith("gpt-4-5") ||
    s.startsWith("o3") ||
    s.startsWith("o4") ||
    s.startsWith("o1") ||
    (s.startsWith("gemma-3-") && !s.includes("1b")) ||
    s.startsWith("gemma-4-") ||
    s.includes("vl") ||
    s.includes("vision") ||
    s.startsWith("kimi-k1-5") ||
    s === "glm-4-5v" ||
    s.startsWith("glm-4-1v") ||
    s.startsWith("grok-4") ||
    s === "grok-3" ||
    s === "grok-2" ||
    s === "inkling-2-small" ||
    s.startsWith("pixtral") ||
    s === "mistral-large-4" ||
    s === "mistral-small-3-1" ||
    s === "mistral-small-3-2" ||
    s === "hy4" ||
    s.startsWith("ui-tars") ||
    s === "cosmos-reason1-7b"
  ) {
    return { input: ["text", "image"], output: ["text"] };
  }

  return { input: ["text"], output: ["text"] };
}

const MOE_SLUG_PATTERNS = [
  "gpt-oss",
  "moe",
  "muse-spark-open",
  "kimi-k3",
  "kimi-k2",
  "kimi-vl",
  "deepseek-v4",
  "deepseek-v3",
  "deepseek-r1-0528",
  "deepseek-r1-zero",
  "deepseek-prover-v2-671b",
  "deepseek-vl2",
  "deepseek-v2",
  "deepseek-coder-v2",
  "glm-5",
  "glm-4-7",
  "glm-4-6",
  "glm-4-5",
  "minimax-",
  "grok-",
  "a3b",
  "a22b",
  "a35b",
  "qwen3-8-flash-next",
  "inkling",
  "mistral-large-4",
  "mixtral",
  "nemotron-3",
  "hy4",
  "hunyuan-a13b",
  "hunyuan-large",
] as const;

function inferOpenSourceArchitecture(
  slug: string,
  name: string,
): ModelArchitecture {
  const lowerSlug = slug.toLowerCase();
  const lowerName = name.toLowerCase();
  if (
    lowerSlug === "deepseek-r1" ||
    lowerName.includes("active /") ||
    lowerName.includes("moe") ||
    MOE_SLUG_PATTERNS.some((pattern) => lowerSlug.includes(pattern))
  ) {
    return "MoE";
  }
  return "Dense";
}

function toCatalogItems(seeds: readonly SeedModel[]): CatalogModelItem[] {
  return seeds.map((seed) => {
    const modelId = `seed-model-${seed.slug}`;
    return {
      model: {
        id: modelId,
        slug: seed.slug,
        name: seed.name,
        developer: seed.developer,
      },
      variants: seed.variants.map((variant) => {
        const isOpen = variant.openSource ?? seed.openSource ?? false;
        VARIANT_RELEASE_DATES.set(variant.slug, variant.releasedAt);
        VARIANT_OPEN_SOURCE.set(variant.slug, isOpen);
        VARIANT_MODALITIES.set(
          variant.slug,
          inferVariantModalities(variant.slug),
        );
        if (isOpen) {
          VARIANT_ARCHITECTURE.set(
            variant.slug,
            inferOpenSourceArchitecture(variant.slug, variant.name),
          );
        }
        return {
          variant: {
            id: `seed-variant-${variant.slug}`,
            slug: variant.slug,
            name: variant.name,
            modelId,
            ...(variant.parameters !== undefined
              ? { parameters: variant.parameters }
              : {}),
            ...(variant.precision !== undefined
              ? { precision: variant.precision }
              : {}),
            ...(variant.contextTokens !== undefined
              ? { contextTokens: variant.contextTokens }
              : {}),
          },
        };
      }),
    };
  });
}

export const MODEL_TOPIC_CATALOG: Record<ModelTopic, CatalogModelItem[]> = {
  openai: toCatalogItems([
    {
      slug: "gpt-6",
      name: "GPT-6",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-6-3-astra",
          name: "GPT-6.3 Astra",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-11",
        },
        {
          slug: "gpt-6-2",
          name: "GPT-6.2",
          contextTokens: 1_000_000,
          releasedAt: "2026-11-12",
        },
        {
          slug: "gpt-6-sol",
          name: "GPT-6 Sol",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-22",
        },
        {
          slug: "gpt-6-luna",
          name: "GPT-6 Luna",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-22",
        },
        {
          slug: "gpt-6-astra",
          name: "GPT-6 Astra",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-04",
        },
      ],
    },
    {
      slug: "gpt-5-6",
      name: "GPT-5.6",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-5-6-sol",
          name: "GPT-5.6 Sol",
          contextTokens: 400_000,
          releasedAt: "2026-07-09",
        },
        {
          slug: "gpt-5-6-terra",
          name: "GPT-5.6 Terra",
          contextTokens: 400_000,
          releasedAt: "2026-07-09",
        },
        {
          slug: "gpt-5-6-luna",
          name: "GPT-5.6 Luna",
          contextTokens: 400_000,
          releasedAt: "2026-07-09",
        },
      ],
    },
    {
      slug: "gpt-5-4",
      name: "GPT-5.4",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-5-4",
          name: "GPT-5.4 Thinking",
          contextTokens: 400_000,
          releasedAt: "2026-03-05",
        },
        {
          slug: "gpt-5-3-codex",
          name: "GPT-5.3-Codex",
          contextTokens: 400_000,
          releasedAt: "2026-02-05",
        },
      ],
    },
    {
      slug: "gpt-5-2",
      name: "GPT-5.2",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-5-2",
          name: "GPT-5.2",
          contextTokens: 400_000,
          releasedAt: "2025-12-11",
        },
        {
          slug: "gpt-5-2-pro",
          name: "GPT-5.2 Pro",
          contextTokens: 400_000,
          releasedAt: "2025-12-11",
        },
      ],
    },
    {
      slug: "gpt-5",
      name: "GPT-5",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-5-1",
          name: "GPT-5.1",
          contextTokens: 400_000,
          releasedAt: "2025-11-12",
        },
        {
          slug: "gpt-5",
          name: "GPT-5",
          contextTokens: 400_000,
          releasedAt: "2025-08-07",
        },
        {
          slug: "gpt-5-mini",
          name: "GPT-5 mini",
          contextTokens: 400_000,
          releasedAt: "2025-08-07",
        },
        {
          slug: "gpt-5-nano",
          name: "GPT-5 nano",
          contextTokens: 400_000,
          releasedAt: "2025-08-07",
        },
      ],
    },
    {
      slug: "gpt-oss",
      name: "gpt-oss",
      developer: "OpenAI",
      openSource: true,
      variants: [
        {
          slug: "gpt-oss-120b",
          name: "gpt-oss-120b (5.1B Active / 117B Total)",
          parameters: 117_000_000_000,
          precision: "MXFP4",
          contextTokens: 128_000,
          releasedAt: "2025-08-05",
        },
        {
          slug: "gpt-oss-20b",
          name: "gpt-oss-20b (3.6B Active / 21B Total)",
          parameters: 21_000_000_000,
          precision: "MXFP4",
          contextTokens: 128_000,
          releasedAt: "2025-08-05",
        },
      ],
    },
    {
      slug: "openai-o3",
      name: "o3",
      developer: "OpenAI",
      variants: [
        {
          slug: "o3-pro",
          name: "o3-pro",
          contextTokens: 200_000,
          releasedAt: "2025-06-10",
        },
        {
          slug: "o3",
          name: "o3",
          contextTokens: 200_000,
          releasedAt: "2025-04-16",
        },
        {
          slug: "o3-mini",
          name: "o3-mini",
          contextTokens: 200_000,
          releasedAt: "2025-01-31",
        },
      ],
    },
    {
      slug: "openai-o4",
      name: "o4",
      developer: "OpenAI",
      variants: [
        {
          slug: "o4-mini",
          name: "o4-mini",
          contextTokens: 200_000,
          releasedAt: "2025-04-16",
        },
        {
          slug: "o4-mini-high",
          name: "o4-mini-high",
          contextTokens: 200_000,
          releasedAt: "2025-04-16",
        },
      ],
    },
    {
      slug: "gpt-4-1",
      name: "GPT-4.1",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-4-1",
          name: "GPT-4.1",
          contextTokens: 1_047_576,
          releasedAt: "2025-04-14",
        },
        {
          slug: "gpt-4-1-mini",
          name: "GPT-4.1 mini",
          contextTokens: 1_047_576,
          releasedAt: "2025-04-14",
        },
        {
          slug: "gpt-4-1-nano",
          name: "GPT-4.1 nano",
          contextTokens: 1_047_576,
          releasedAt: "2025-04-14",
        },
      ],
    },
    {
      slug: "gpt-4-5",
      name: "GPT-4.5",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-4-5-preview",
          name: "GPT-4.5 Preview",
          contextTokens: 128_000,
          releasedAt: "2025-02-27",
        },
      ],
    },
    {
      slug: "openai-o1",
      name: "o1",
      developer: "OpenAI",
      variants: [
        {
          slug: "o1-pro",
          name: "o1-pro",
          contextTokens: 200_000,
          releasedAt: "2025-03-19",
        },
        {
          slug: "o1",
          name: "o1",
          contextTokens: 200_000,
          releasedAt: "2024-12-05",
        },
        {
          slug: "o1-mini",
          name: "o1-mini",
          contextTokens: 128_000,
          releasedAt: "2024-09-12",
        },
      ],
    },
    {
      slug: "gpt-4o",
      name: "GPT-4o",
      developer: "OpenAI",
      variants: [
        {
          slug: "gpt-4o-realtime",
          name: "GPT-4o Realtime",
          contextTokens: 128_000,
          releasedAt: "2024-10-01",
        },
        {
          slug: "gpt-4o-mini",
          name: "GPT-4o mini",
          contextTokens: 128_000,
          releasedAt: "2024-07-18",
        },
        {
          slug: "gpt-4o",
          name: "GPT-4o",
          contextTokens: 128_000,
          releasedAt: "2024-05-13",
        },
      ],
    },
  ]),

  google: toCatalogItems([
    {
      slug: "gemini-4",
      name: "Gemini 4",
      developer: "Google",
      variants: [
        {
          slug: "gemini-4-helium",
          name: "Gemini 4 Helium",
          contextTokens: 2_097_152,
          releasedAt: "2026-12-10",
        },
        {
          slug: "gemini-4-carbon",
          name: "Gemini 4 Carbon",
          contextTokens: 2_097_152,
          releasedAt: "2026-11-18",
        },
        {
          slug: "gemini-4-neon",
          name: "Gemini 4 Neon",
          contextTokens: 1_048_576,
          releasedAt: "2026-11-18",
        },
        {
          slug: "gemini-4-hydrogen",
          name: "Gemini 4 Hydrogen",
          contextTokens: 1_048_576,
          releasedAt: "2026-11-18",
        },
        {
          slug: "gemini-4-argon",
          name: "Gemini 4 Argon",
          contextTokens: 1_048_576,
          releasedAt: "2026-10-15",
        },
      ],
    },
    {
      slug: "gemini-3-5",
      name: "Gemini 3.5",
      developer: "Google",
      variants: [
        {
          slug: "gemini-3-5-flash-lite",
          name: "Gemini 3.5 Flash-Lite",
          contextTokens: 1_048_576,
          releasedAt: "2026-07-22",
        },
        {
          slug: "gemini-3-5-flash",
          name: "Gemini 3.5 Flash",
          contextTokens: 1_048_576,
          releasedAt: "2026-05-19",
        },
      ],
    },
    {
      slug: "gemini-3-1",
      name: "Gemini 3.1",
      developer: "Google",
      variants: [
        {
          slug: "gemini-3-1-flash",
          name: "Gemini 3.1 Flash",
          contextTokens: 1_048_576,
          releasedAt: "2026-03-19",
        },
        {
          slug: "gemini-3-1-flash-lite",
          name: "Gemini 3.1 Flash-Lite",
          contextTokens: 1_048_576,
          releasedAt: "2026-03-19",
        },
        {
          slug: "gemini-3-1-pro",
          name: "Gemini 3.1 Pro",
          contextTokens: 1_048_576,
          releasedAt: "2026-02-19",
        },
      ],
    },
    {
      slug: "gemma-4",
      name: "Gemma 4",
      developer: "Google",
      openSource: true,
      variants: [
        {
          slug: "gemma-4-31b",
          name: "Gemma 4 31B Dense",
          parameters: 31_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-04-02",
        },
        {
          slug: "gemma-4-26b-moe",
          name: "Gemma 4 26B MoE",
          parameters: 26_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-04-02",
        },
        {
          slug: "gemma-4-12b",
          name: "Gemma 4 12B",
          parameters: 12_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2026-04-02",
        },
        {
          slug: "gemma-4-e4b",
          name: "Gemma 4 E4B",
          parameters: 4_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2026-04-02",
        },
        {
          slug: "gemma-4-e2b",
          name: "Gemma 4 E2B",
          parameters: 2_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2026-04-02",
        },
      ],
    },
    {
      slug: "gemini-3",
      name: "Gemini 3",
      developer: "Google",
      variants: [
        {
          slug: "gemini-3-flash",
          name: "Gemini 3 Flash",
          contextTokens: 1_048_576,
          releasedAt: "2025-12-17",
        },
        {
          slug: "gemini-3-pro",
          name: "Gemini 3 Pro",
          contextTokens: 1_048_576,
          releasedAt: "2025-11-18",
        },
      ],
    },
    {
      slug: "gemma-3n",
      name: "Gemma 3n",
      developer: "Google",
      openSource: true,
      variants: [
        {
          slug: "gemma-3n-e4b-it",
          name: "Gemma 3n E4B IT",
          parameters: 8_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-06-26",
        },
        {
          slug: "gemma-3n-e2b-it",
          name: "Gemma 3n E2B IT",
          parameters: 5_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-06-26",
        },
      ],
    },
    {
      slug: "gemini-2-5-flash",
      name: "Gemini 2.5 Flash",
      developer: "Google",
      variants: [
        {
          slug: "gemini-2-5-flash-lite",
          name: "Gemini 2.5 Flash-Lite",
          contextTokens: 1_048_576,
          releasedAt: "2025-06-17",
        },
        {
          slug: "gemini-2-5-flash",
          name: "Gemini 2.5 Flash",
          contextTokens: 1_048_576,
          releasedAt: "2025-04-17",
        },
      ],
    },
    {
      slug: "gemini-2-5-pro",
      name: "Gemini 2.5 Pro",
      developer: "Google",
      variants: [
        {
          slug: "gemini-2-5-pro",
          name: "Gemini 2.5 Pro",
          contextTokens: 1_048_576,
          releasedAt: "2025-03-25",
        },
      ],
    },
    {
      slug: "gemma-3",
      name: "Gemma 3",
      developer: "Google",
      openSource: true,
      variants: [
        {
          slug: "gemma-3-27b-it",
          name: "Gemma 3 27B IT",
          parameters: 27_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-12",
        },
        {
          slug: "gemma-3-12b-it",
          name: "Gemma 3 12B IT",
          parameters: 12_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-12",
        },
        {
          slug: "gemma-3-4b-it",
          name: "Gemma 3 4B IT",
          parameters: 4_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-12",
        },
        {
          slug: "gemma-3-1b-it",
          name: "Gemma 3 1B IT",
          parameters: 1_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-03-12",
        },
      ],
    },
    {
      slug: "gemini-2-0",
      name: "Gemini 2.0",
      developer: "Google",
      variants: [
        {
          slug: "gemini-2-0-pro",
          name: "Gemini 2.0 Pro",
          contextTokens: 2_097_152,
          releasedAt: "2025-02-05",
        },
        {
          slug: "gemini-2-0-flash-lite",
          name: "Gemini 2.0 Flash-Lite",
          contextTokens: 1_048_576,
          releasedAt: "2025-02-05",
        },
        {
          slug: "gemini-2-0-flash",
          name: "Gemini 2.0 Flash",
          contextTokens: 1_048_576,
          releasedAt: "2024-12-11",
        },
      ],
    },
    {
      slug: "gemini-1-5",
      name: "Gemini 1.5",
      developer: "Google",
      variants: [
        {
          slug: "gemini-1-5-flash-8b",
          name: "Gemini 1.5 Flash-8B",
          parameters: 8_000_000_000,
          contextTokens: 1_048_576,
          releasedAt: "2024-10-03",
        },
        {
          slug: "gemini-1-5-flash",
          name: "Gemini 1.5 Flash",
          contextTokens: 1_048_576,
          releasedAt: "2024-05-14",
        },
        {
          slug: "gemini-1-5-pro",
          name: "Gemini 1.5 Pro",
          contextTokens: 2_097_152,
          releasedAt: "2024-02-15",
        },
      ],
    },
    {
      slug: "gemma-2",
      name: "Gemma 2",
      developer: "Google",
      openSource: true,
      variants: [
        {
          slug: "gemma-2-2b-it",
          name: "Gemma 2 2B IT",
          parameters: 2_000_000_000,
          precision: "BF16",
          contextTokens: 8_192,
          releasedAt: "2024-07-31",
        },
        {
          slug: "gemma-2-27b-it",
          name: "Gemma 2 27B IT",
          parameters: 27_000_000_000,
          precision: "BF16",
          contextTokens: 8_192,
          releasedAt: "2024-06-27",
        },
        {
          slug: "gemma-2-9b-it",
          name: "Gemma 2 9B IT",
          parameters: 9_000_000_000,
          precision: "BF16",
          contextTokens: 8_192,
          releasedAt: "2024-06-27",
        },
      ],
    },
  ]),

  anthropic: toCatalogItems([
    {
      slug: "claude-5-6",
      name: "Claude 5.6",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-opus-5-6",
          name: "Claude Opus 5.6",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-10",
        },
        {
          slug: "claude-sonnet-5-6",
          name: "Claude Sonnet 5.6",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-10",
        },
      ],
    },
    {
      slug: "claude-5-2",
      name: "Claude 5.2",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-fable-5-2",
          name: "Claude Fable 5.2",
          contextTokens: 1_000_000,
          releasedAt: "2026-11-12",
        },
        {
          slug: "claude-mythos-5-2",
          name: "Claude Mythos 5.2",
          contextTokens: 1_000_000,
          releasedAt: "2026-11-12",
        },
      ],
    },
    {
      slug: "claude-5-5",
      name: "Claude 5.5",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-haiku-5-5",
          name: "Claude Haiku 5.5",
          contextTokens: 1_000_000,
          releasedAt: "2026-10-15",
        },
        {
          slug: "claude-opus-5-5",
          name: "Claude Opus 5.5",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-24",
        },
        {
          slug: "claude-sonnet-5-5",
          name: "Claude Sonnet 5.5",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-24",
        },
      ],
    },
    {
      slug: "claude-opus-4",
      name: "Claude Opus 4",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-opus-4-5",
          name: "Claude Opus 4.5",
          contextTokens: 200_000,
          releasedAt: "2025-11-24",
        },
        {
          slug: "claude-opus-4-1",
          name: "Claude Opus 4.1",
          contextTokens: 200_000,
          releasedAt: "2025-08-05",
        },
        {
          slug: "claude-opus-4",
          name: "Claude Opus 4",
          contextTokens: 200_000,
          releasedAt: "2025-05-22",
        },
      ],
    },
    {
      slug: "claude-haiku-4",
      name: "Claude Haiku 4",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-haiku-4-5",
          name: "Claude Haiku 4.5",
          contextTokens: 200_000,
          releasedAt: "2025-10-15",
        },
      ],
    },
    {
      slug: "claude-sonnet-4",
      name: "Claude Sonnet 4",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-sonnet-4-5",
          name: "Claude Sonnet 4.5",
          contextTokens: 1_000_000,
          releasedAt: "2025-09-29",
        },
        {
          slug: "claude-sonnet-4",
          name: "Claude Sonnet 4",
          contextTokens: 1_000_000,
          releasedAt: "2025-05-22",
        },
      ],
    },
    {
      slug: "claude-3-7-sonnet",
      name: "Claude 3.7 Sonnet",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-3-7-sonnet",
          name: "Claude 3.7 Sonnet",
          contextTokens: 200_000,
          releasedAt: "2025-02-24",
        },
      ],
    },
    {
      slug: "claude-3-5",
      name: "Claude 3.5",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-3-5-haiku",
          name: "Claude 3.5 Haiku",
          contextTokens: 200_000,
          releasedAt: "2024-10-22",
        },
        {
          slug: "claude-3-5-sonnet",
          name: "Claude 3.5 Sonnet",
          contextTokens: 200_000,
          releasedAt: "2024-06-20",
        },
      ],
    },
    {
      slug: "claude-3",
      name: "Claude 3",
      developer: "Anthropic",
      variants: [
        {
          slug: "claude-3-opus",
          name: "Claude 3 Opus",
          contextTokens: 200_000,
          releasedAt: "2024-03-04",
        },
        {
          slug: "claude-3-sonnet",
          name: "Claude 3 Sonnet",
          contextTokens: 200_000,
          releasedAt: "2024-03-04",
        },
        {
          slug: "claude-3-haiku",
          name: "Claude 3 Haiku",
          contextTokens: 200_000,
          releasedAt: "2024-03-04",
        },
      ],
    },
  ]),

  meta: toCatalogItems([
    {
      slug: "meta-muse",
      name: "Muse",
      developer: "Meta",
      variants: [
        {
          slug: "muse-spark",
          name: "Muse Spark",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-17",
        },
        {
          slug: "muse-wonder",
          name: "Muse Wonder",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-17",
        },
        {
          slug: "muse-ember",
          name: "Muse Ember",
          contextTokens: 256_000,
          releasedAt: "2026-09-17",
        },
        {
          slug: "muse-glimmer-1-5",
          name: "Muse Glimmer 1.5 (30B Dense)",
          parameters: 30_000_000_000,
          precision: "BF16 / INT4 / NVFP4",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-18",
          openSource: true,
        },
        {
          slug: "muse-glimmer-30b",
          name: "Muse Glimmer 30B",
          parameters: 30_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-10-14",
          openSource: true,
        },
        {
          slug: "muse-spark-open",
          name: "Muse Spark Open",
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2026-10-14",
          openSource: true,
        },
      ],
    },
  ]),

  moonshot: toCatalogItems([
    {
      slug: "kimi-k3",
      name: "Kimi K3",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
        {
          slug: "kimi-k3-2-flash",
          name: "Kimi K3.2 Flash",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-22",
          openSource: false,
        },
        {
          slug: "kimi-k3-1-pro",
          name: "Kimi K3.1 Pro (3T Class)",
          parameters: 3_000_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-10-23",
        },
        {
          slug: "kimi-k3-1-pro-highspeed",
          name: "Kimi K3.1 Pro High-Speed",
          contextTokens: 1_000_000,
          releasedAt: "2026-10-23",
          openSource: false,
        },
        {
          slug: "kimi-k3-base",
          name: "Kimi K3 (2.8T Open-Weights)",
          parameters: 2_800_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-07-15",
        },
      ],
    },
    {
      slug: "kimi-k2-5",
      name: "Kimi K2.5 / K2.6 / K2.7 / K2.8",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
        {
          slug: "kimi-k2-8-preview",
          name: "Kimi K2.8 Preview",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-11",
          openSource: false,
        },
        {
          slug: "kimi-k2-7-code-highspeed",
          name: "Kimi K2.7 Code High-Speed",
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2026-07-01",
          openSource: false,
        },
        {
          slug: "kimi-k2-7-code",
          name: "Kimi K2.7 Code",
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2026-06-18",
        },
        {
          slug: "kimi-k2-6",
          name: "Kimi K2.6",
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2026-04-16",
        },
        {
          slug: "kimi-k2-5",
          name: "Kimi K2.5",
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2026-01-27",
        },
      ],
    },
    {
      slug: "kimi-linear",
      name: "Kimi-Linear",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
        {
          slug: "kimi-linear-48b-a3b-instruct",
          name: "Kimi-Linear-48B-A3B-Instruct (3B Active / 48B Total)",
          parameters: 48_000_000_000,
          precision: "BF16",
          contextTokens: 1_000_000,
          releasedAt: "2025-10-30",
        },
      ],
    },
    {
      slug: "kimi-k2",
      name: "Kimi K2",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
        {
          slug: "kimi-k2-thinking",
          name: "Kimi K2 Thinking (32B Active / 1T Total)",
          parameters: 1_000_000_000_000,
          precision: "INT4 / FP8",
          contextTokens: 256_000,
          releasedAt: "2025-11-06",
        },
        {
          slug: "kimi-k2-0905",
          name: "Kimi K2 Instruct 0905 (32B Active / 1T Total)",
          parameters: 1_000_000_000_000,
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2025-09-05",
        },
        {
          slug: "kimi-k2-instruct",
          name: "Kimi K2 Instruct (32B Active / 1T Total)",
          parameters: 1_000_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-07-11",
        },
      ],
    },
    {
      slug: "kimi-dev",
      name: "Kimi-Dev",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
        {
          slug: "kimi-dev-72b",
          name: "Kimi-Dev-72B",
          parameters: 72_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-06-17",
        },
      ],
    },
    {
      slug: "kimi-audio",
      name: "Kimi-Audio",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
        {
          slug: "kimi-audio-7b-instruct",
          name: "Kimi-Audio-7B-Instruct",
          parameters: 7_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-04-25",
        },
      ],
    },
    {
      slug: "kimi-vl",
      name: "Kimi-VL",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
        {
          slug: "kimi-vl-a3b-instruct",
          name: "Kimi-VL-A3B-Instruct (2.8B Active / 16B Total)",
          parameters: 16_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-09",
        },
        {
          slug: "kimi-vl-a3b-thinking",
          name: "Kimi-VL-A3B-Thinking (2.8B Active / 16B Total)",
          parameters: 16_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-09",
        },
      ],
    },
    {
      slug: "kimi-k1-5",
      name: "Kimi k1.5",
      developer: "Moonshot AI",
      variants: [
        {
          slug: "kimi-k1-5-long-cot",
          name: "Kimi k1.5 Long-CoT",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
        {
          slug: "kimi-k1-5-short-cot",
          name: "Kimi k1.5 Short-CoT",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
      ],
    },
    {
      slug: "moonshot-v1",
      name: "Moonshot v1",
      developer: "Moonshot AI",
      variants: [
        {
          slug: "moonshot-v1-128k",
          name: "moonshot-v1-128k",
          contextTokens: 128_000,
          releasedAt: "2024-03-18",
        },
        {
          slug: "moonshot-v1-32k",
          name: "moonshot-v1-32k",
          contextTokens: 32_000,
          releasedAt: "2024-03-18",
        },
        {
          slug: "moonshot-v1-8k",
          name: "moonshot-v1-8k",
          contextTokens: 8_192,
          releasedAt: "2024-03-18",
        },
      ],
    },
  ]),

  deepseek: toCatalogItems([
    {
      slug: "deepseek-v4",
      name: "DeepSeek-V4",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-v4-1-flash-1214",
          name: "DeepSeek-V4.1-Flash-1214 (13B Active / 284B Total)",
          parameters: 284_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-14",
        },
        {
          slug: "deepseek-v4-1-flash-1017",
          name: "DeepSeek-V4.1-Flash-1017 (13B Active / 284B Total)",
          parameters: 284_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-10-17",
        },
        {
          slug: "deepseek-v4-1-flash",
          name: "DeepSeek-V4.1-Flash (13B Active / 284B Total)",
          parameters: 284_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-09-15",
        },
        {
          slug: "deepseek-v4-pro",
          name: "DeepSeek-V4-Pro (49B Active / 1.6T Total)",
          parameters: 1_600_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-04-24",
        },
        {
          slug: "deepseek-v4-flash",
          name: "DeepSeek-V4-Flash (13B Active / 284B Total)",
          parameters: 284_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-04-24",
        },
      ],
    },
    {
      slug: "deepseek-v3",
      name: "DeepSeek-V3",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-v3-2",
          name: "DeepSeek-V3.2 (37B Active / 685B Total)",
          parameters: 685_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-12-01",
        },
        {
          slug: "deepseek-v3-2-exp",
          name: "DeepSeek-V3.2-Exp (37B Active / 685B Total)",
          parameters: 685_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-09-29",
        },
        {
          slug: "deepseek-v3-1-terminus",
          name: "DeepSeek-V3.1-Terminus (37B Active / 685B Total)",
          parameters: 685_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-09-22",
        },
        {
          slug: "deepseek-v3-1",
          name: "DeepSeek-V3.1 (37B Active / 685B Total)",
          parameters: 685_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-08-21",
        },
        {
          slug: "deepseek-v3-0324",
          name: "DeepSeek-V3-0324 (37B Active / 685B Total)",
          parameters: 685_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-03-24",
        },
        {
          slug: "deepseek-v3-base",
          name: "DeepSeek-V3 (37B Active / 671B Total)",
          parameters: 671_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2024-12-26",
        },
      ],
    },
    {
      slug: "deepseek-r1",
      name: "DeepSeek-R1",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-r1-0528",
          name: "DeepSeek-R1-0528 (37B Active / 685B Total)",
          parameters: 685_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-05-28",
        },
        {
          slug: "deepseek-r1",
          name: "DeepSeek-R1 (37B Active / 671B Total)",
          parameters: 671_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
        {
          slug: "deepseek-r1-zero",
          name: "DeepSeek-R1-Zero (37B Active / 671B Total)",
          parameters: 671_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
      ],
    },
    {
      slug: "deepseek-prover-v2",
      name: "DeepSeek-Prover-V2",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-prover-v2-671b",
          name: "DeepSeek-Prover-V2-671B",
          parameters: 671_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2025-04-30",
        },
        {
          slug: "deepseek-prover-v2-7b",
          name: "DeepSeek-Prover-V2-7B",
          parameters: 7_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-30",
        },
      ],
    },
    {
      slug: "deepseek-r1-distill",
      name: "DeepSeek-R1-Distill",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-r1-distill-llama-70b",
          name: "DeepSeek-R1-Distill-Llama-70B",
          parameters: 70_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
        {
          slug: "deepseek-r1-distill-qwen-32b",
          name: "DeepSeek-R1-Distill-Qwen-32B",
          parameters: 32_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
        {
          slug: "deepseek-r1-distill-qwen-14b",
          name: "DeepSeek-R1-Distill-Qwen-14B",
          parameters: 14_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
        {
          slug: "deepseek-r1-distill-llama-8b",
          name: "DeepSeek-R1-Distill-Llama-8B",
          parameters: 8_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
        {
          slug: "deepseek-r1-distill-qwen-7b",
          name: "DeepSeek-R1-Distill-Qwen-7B",
          parameters: 7_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-01-20",
        },
      ],
    },
    {
      slug: "deepseek-vl2",
      name: "DeepSeek-VL2",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-vl2",
          name: "DeepSeek-VL2 (4.5B Active / 27.5B Total)",
          parameters: 27_500_000_000,
          precision: "BF16",
          contextTokens: 4_096,
          releasedAt: "2024-12-13",
        },
        {
          slug: "deepseek-vl2-small",
          name: "DeepSeek-VL2-Small (2.8B Active / 16B Total)",
          parameters: 16_000_000_000,
          precision: "BF16",
          contextTokens: 4_096,
          releasedAt: "2024-12-13",
        },
      ],
    },
    {
      slug: "deepseek-v2",
      name: "DeepSeek-V2",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-v2-5",
          name: "DeepSeek-V2.5 (21B Active / 236B Total)",
          parameters: 236_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-09-05",
        },
        {
          slug: "deepseek-v2-lite",
          name: "DeepSeek-V2-Lite (2.4B Active / 16B Total)",
          parameters: 16_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2024-05-07",
        },
      ],
    },
    {
      slug: "deepseek-coder-v2",
      name: "DeepSeek-Coder-V2",
      developer: "DeepSeek",
      openSource: true,
      variants: [
        {
          slug: "deepseek-coder-v2-instruct",
          name: "DeepSeek-Coder-V2-Instruct (21B Active / 236B Total)",
          parameters: 236_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-06-17",
        },
        {
          slug: "deepseek-coder-v2-lite-instruct",
          name: "DeepSeek-Coder-V2-Lite-Instruct (2.4B Active / 16B Total)",
          parameters: 16_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-06-17",
        },
      ],
    },
  ]),

  "z-ai": toCatalogItems([
    {
      slug: "glm-5",
      name: "GLM-5",
      developer: "Z.AI",
      openSource: true,
      variants: [
        {
          slug: "glm-5-4",
          name: "GLM-5.4",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-11-25",
        },
        {
          slug: "glm-5-3",
          name: "GLM-5.3",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-08-18",
        },
        {
          slug: "glm-5-3-flash",
          name: "GLM-5.3-Flash",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-08-18",
        },
        {
          slug: "glm-5-2",
          name: "GLM-5.2",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-06-16",
        },
        {
          slug: "glm-5-1",
          name: "GLM-5.1",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-04-15",
        },
        {
          slug: "glm-5-base",
          name: "GLM-5 (40B Active / 744B Total)",
          parameters: 744_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-02-11",
        },
      ],
    },
    {
      slug: "glm-4-7",
      name: "GLM-4.7",
      developer: "Z.AI",
      openSource: true,
      variants: [
        {
          slug: "glm-4-7",
          name: "GLM-4.7",
          precision: "BF16 / FP8",
          contextTokens: 200_000,
          releasedAt: "2025-12-22",
        },
      ],
    },
    {
      slug: "glm-4-6",
      name: "GLM-4.6",
      developer: "Z.AI",
      openSource: true,
      variants: [
        {
          slug: "glm-4-6",
          name: "GLM-4.6 (32B Active / 355B Total)",
          parameters: 355_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 200_000,
          releasedAt: "2025-09-30",
        },
      ],
    },
    {
      slug: "glm-4-5v",
      name: "GLM-4.5V",
      developer: "Z.AI",
      openSource: true,
      variants: [
        {
          slug: "glm-4-5v",
          name: "GLM-4.5V (12B Active / 106B Total)",
          parameters: 106_000_000_000,
          precision: "BF16",
          contextTokens: 64_000,
          releasedAt: "2025-08-11",
        },
      ],
    },
    {
      slug: "glm-4-5",
      name: "GLM-4.5",
      developer: "Z.AI",
      openSource: true,
      variants: [
        {
          slug: "glm-4-5",
          name: "GLM-4.5 (32B Active / 355B Total)",
          parameters: 355_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 128_000,
          releasedAt: "2025-07-28",
        },
        {
          slug: "glm-4-5-air",
          name: "GLM-4.5-Air (12B Active / 106B Total)",
          parameters: 106_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 128_000,
          releasedAt: "2025-07-28",
        },
        {
          slug: "glm-4-5-flash",
          name: "GLM-4.5-Flash",
          contextTokens: 128_000,
          releasedAt: "2025-07-28",
          openSource: false,
        },
      ],
    },
    {
      slug: "glm-4-1v",
      name: "GLM-4.1V",
      developer: "Z.AI",
      openSource: true,
      variants: [
        {
          slug: "glm-4-1v-9b-thinking",
          name: "GLM-4.1V-9B-Thinking",
          parameters: 9_000_000_000,
          precision: "BF16",
          contextTokens: 64_000,
          releasedAt: "2025-07-02",
        },
      ],
    },
    {
      slug: "glm-z1",
      name: "GLM-Z1",
      developer: "Z.AI",
      variants: [
        {
          slug: "glm-z1-32b",
          name: "GLM-Z1-32B-0414",
          parameters: 32_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-04-14",
          openSource: true,
        },
        {
          slug: "glm-z1-9b",
          name: "GLM-Z1-9B-0414",
          parameters: 9_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-04-14",
          openSource: true,
        },
        {
          slug: "glm-z1-air",
          name: "GLM-Z1-Air",
          contextTokens: 32_000,
          releasedAt: "2025-04-14",
        },
        {
          slug: "glm-z1-flash",
          name: "GLM-Z1-Flash",
          contextTokens: 32_000,
          releasedAt: "2025-04-14",
        },
      ],
    },
    {
      slug: "glm-4",
      name: "GLM-4",
      developer: "Z.AI",
      variants: [
        {
          slug: "glm-4-32b",
          name: "GLM-4-32B-0414",
          parameters: 32_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-04-14",
          openSource: true,
        },
        {
          slug: "glm-4-plus",
          name: "GLM-4-Plus",
          contextTokens: 128_000,
          releasedAt: "2024-08-29",
        },
        {
          slug: "glm-4-long",
          name: "GLM-4-Long",
          contextTokens: 1_000_000,
          releasedAt: "2024-08-29",
        },
        {
          slug: "glm-4-flash",
          name: "GLM-4-Flash",
          contextTokens: 128_000,
          releasedAt: "2024-08-29",
        },
        {
          slug: "glm-4-9b-chat",
          name: "GLM-4-9B-Chat",
          parameters: 9_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-06-05",
          openSource: true,
        },
      ],
    },
    {
      slug: "codegeex4",
      name: "CodeGeeX4",
      developer: "Z.AI",
      openSource: true,
      variants: [
        {
          slug: "codegeex4-all-9b",
          name: "CodeGeeX4-ALL-9B",
          parameters: 9_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-07-09",
        },
      ],
    },
  ]),

  minimax: toCatalogItems([
    {
      slug: "minimax-m4",
      name: "MiniMax M4",
      developer: "MiniMax",
      openSource: true,
      variants: [
        {
          slug: "minimax-m4",
          name: "MiniMax M4",
          parameters: 2_740_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-03",
        },
      ],
    },
    {
      slug: "minimax-m3",
      name: "MiniMax M3",
      developer: "MiniMax",
      openSource: true,
      variants: [
        {
          slug: "minimax-m3-1-flash",
          name: "MiniMax-M3.1 Flash",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-10-19",
        },
        {
          slug: "minimax-m3",
          name: "MiniMax-M3",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-06-01",
        },
      ],
    },
    {
      slug: "minimax-m2",
      name: "MiniMax M2",
      developer: "MiniMax",
      openSource: true,
      variants: [
        {
          slug: "minimax-m2-7",
          name: "MiniMax-M2.7",
          precision: "FP8",
          contextTokens: 204_800,
          releasedAt: "2026-03-18",
        },
        {
          slug: "minimax-m2-7-highspeed",
          name: "MiniMax-M2.7-highspeed",
          contextTokens: 204_800,
          releasedAt: "2026-03-18",
          openSource: false,
        },
        {
          slug: "minimax-m2-5",
          name: "MiniMax-M2.5",
          precision: "FP8",
          contextTokens: 204_800,
          releasedAt: "2026-02-12",
        },
        {
          slug: "minimax-m2-5-lightning",
          name: "MiniMax-M2.5-Lightning",
          contextTokens: 204_800,
          releasedAt: "2026-02-12",
          openSource: false,
        },
        {
          slug: "minimax-m2-1",
          name: "MiniMax-M2.1",
          parameters: 230_000_000_000,
          precision: "FP8",
          contextTokens: 204_800,
          releasedAt: "2025-12-23",
        },
        {
          slug: "minimax-m2",
          name: "MiniMax-M2",
          parameters: 230_000_000_000,
          precision: "FP8",
          contextTokens: 204_800,
          releasedAt: "2025-10-27",
        },
      ],
    },
    {
      slug: "minimax-m1",
      name: "MiniMax M1",
      developer: "MiniMax",
      openSource: true,
      variants: [
        {
          slug: "minimax-m1-80k",
          name: "MiniMax-M1-80k",
          parameters: 456_000_000_000,
          precision: "BF16",
          contextTokens: 1_000_000,
          releasedAt: "2025-06-16",
        },
        {
          slug: "minimax-m1-40k",
          name: "MiniMax-M1-40k",
          parameters: 456_000_000_000,
          precision: "BF16",
          contextTokens: 1_000_000,
          releasedAt: "2025-06-16",
        },
      ],
    },
    {
      slug: "minimax-01",
      name: "MiniMax-01",
      developer: "MiniMax",
      openSource: true,
      variants: [
        {
          slug: "minimax-text-01",
          name: "MiniMax-Text-01",
          parameters: 456_000_000_000,
          precision: "BF16",
          contextTokens: 4_000_000,
          releasedAt: "2025-01-15",
        },
      ],
    },
  ]),

  xai: toCatalogItems([
    {
      slug: "grok-4",
      name: "Grok 4",
      developer: "xAI",
      variants: [
        {
          slug: "grok-4-7",
          name: "Grok 4.7",
          contextTokens: 500_000,
          releasedAt: "2026-09-21",
        },
        {
          slug: "grok-4-6",
          name: "Grok 4.6",
          contextTokens: 500_000,
          releasedAt: "2026-08-15",
        },
        {
          slug: "grok-4-5",
          name: "Grok 4.5",
          contextTokens: 256_000,
          releasedAt: "2026-06-18",
        },
        {
          slug: "grok-4-3",
          name: "Grok 4.3",
          contextTokens: 256_000,
          releasedAt: "2026-04-15",
        },
        {
          slug: "grok-4-20",
          name: "Grok 4.20",
          contextTokens: 256_000,
          releasedAt: "2026-03-10",
        },
        {
          slug: "grok-4-1",
          name: "Grok 4.1",
          contextTokens: 256_000,
          releasedAt: "2025-11-17",
        },
        {
          slug: "grok-4-fast",
          name: "Grok 4 Fast",
          contextTokens: 2_000_000,
          releasedAt: "2025-09-19",
        },
        {
          slug: "grok-4-heavy",
          name: "Grok 4 Heavy",
          contextTokens: 256_000,
          releasedAt: "2025-07-09",
        },
        {
          slug: "grok-4-base",
          name: "Grok 4",
          contextTokens: 256_000,
          releasedAt: "2025-07-09",
        },
      ],
    },
    {
      slug: "grok-3",
      name: "Grok 3",
      developer: "xAI",
      variants: [
        {
          slug: "grok-3",
          name: "Grok 3",
          contextTokens: 131_072,
          releasedAt: "2025-02-17",
        },
        {
          slug: "grok-3-mini",
          name: "Grok 3 Mini",
          contextTokens: 131_072,
          releasedAt: "2025-02-17",
        },
      ],
    },
    {
      slug: "grok-2",
      name: "Grok 2",
      developer: "xAI",
      variants: [
        {
          slug: "grok-2-5",
          name: "Grok 2.5",
          parameters: 270_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-08-23",
          openSource: true,
        },
        {
          slug: "grok-2",
          name: "Grok 2",
          contextTokens: 128_000,
          releasedAt: "2024-08-13",
        },
        {
          slug: "grok-2-mini",
          name: "Grok 2 mini",
          contextTokens: 128_000,
          releasedAt: "2024-08-13",
        },
      ],
    },
    {
      slug: "grok-1",
      name: "Grok-1",
      developer: "xAI",
      openSource: true,
      variants: [
        {
          slug: "grok-1",
          name: "Grok-1 (MoE)",
          parameters: 314_000_000_000,
          precision: "BF16",
          contextTokens: 8_192,
          releasedAt: "2024-03-17",
        },
      ],
    },
  ]),

  alibaba: toCatalogItems([
    {
      slug: "qwen4",
      name: "Qwen4",
      developer: "Alibaba",
      variants: [
        {
          slug: "qwen4-35b-a3b",
          name: "Qwen4-35B-A3B (3B Active / 35B Total)",
          parameters: 35_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-04",
          openSource: true,
        },
        {
          slug: "qwen4-max",
          name: "Qwen4-Max (71B Active / 2.4T Total)",
          parameters: 2_400_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-11-16",
        },
      ],
    },
    {
      slug: "qwen3-8",
      name: "Qwen3.8",
      developer: "Alibaba",
      variants: [
        {
          slug: "qwen3-8-omni-flash",
          name: "Qwen3.8-Omni-Flash",
          contextTokens: 256_000,
          releasedAt: "2026-08-26",
        },
        {
          slug: "qwen3-8-flash-next",
          name: "Qwen3.8-Flash-Next",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-08-26",
          openSource: true,
        },
        {
          slug: "qwen3-8-27b",
          name: "Qwen3.8-27B",
          parameters: 27_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-08-14",
          openSource: true,
        },
        {
          slug: "qwen3-8-max",
          name: "Qwen3.8-Max (95B Active / 2.4T Total)",
          parameters: 2_400_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-08-03",
          openSource: true,
        },
      ],
    },
    {
      slug: "qwen3-7",
      name: "Qwen3.7",
      developer: "Alibaba",
      variants: [
        {
          slug: "qwen3-7-plus",
          name: "Qwen3.7-Plus",
          contextTokens: 1_000_000,
          releasedAt: "2026-06-01",
        },
        {
          slug: "qwen3-7-max",
          name: "Qwen3.7-Max",
          contextTokens: 1_000_000,
          releasedAt: "2026-05-20",
        },
      ],
    },
    {
      slug: "qwen3-6",
      name: "Qwen3.6",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwen3-6-flash",
          name: "Qwen3.6-Flash",
          contextTokens: 1_000_000,
          releasedAt: "2026-04-22",
          openSource: false,
        },
        {
          slug: "qwen3-6-plus",
          name: "Qwen3.6-Plus",
          contextTokens: 256_000,
          releasedAt: "2026-04-22",
          openSource: false,
        },
        {
          slug: "qwen3-6-35b-a3b",
          name: "Qwen3.6-35B-A3B (3B Active / 35B Total)",
          parameters: 35_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-04-22",
        },
        {
          slug: "qwen3-6-27b",
          name: "Qwen3.6-27B",
          parameters: 27_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-04-16",
        },
      ],
    },
    {
      slug: "qwen3-5",
      name: "Qwen3.5",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwen3-5-plus",
          name: "Qwen3.5-Plus",
          contextTokens: 1_000_000,
          releasedAt: "2026-02-16",
          openSource: false,
        },
        {
          slug: "qwen3-5-397b-a17b",
          name: "Qwen3.5-397B-A17B (17B Active / 397B Total)",
          parameters: 397_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-02-16",
        },
        {
          slug: "qwen3-5-27b",
          name: "Qwen3.5-27B",
          parameters: 27_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-02-16",
        },
        {
          slug: "qwen3-5-9b",
          name: "Qwen3.5-9B",
          parameters: 9_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-03-02",
        },
        {
          slug: "qwen3-5-4b",
          name: "Qwen3.5-4B",
          parameters: 4_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-03-02",
        },
        {
          slug: "qwen3-5-2b",
          name: "Qwen3.5-2B",
          parameters: 2_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-03-02",
        },
        {
          slug: "qwen3-5-0-8b",
          name: "Qwen3.5-0.8B",
          parameters: 800_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2026-03-02",
        },
      ],
    },
    {
      slug: "qwen3",
      name: "Qwen3",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwen3-coder-next",
          name: "Qwen3-Coder-Next (3B Active / 80B Total)",
          parameters: 80_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-02-03",
        },
        {
          slug: "qwen3-next-80b-a3b",
          name: "Qwen3-Next-80B-A3B (3B Active / 80B Total)",
          parameters: 80_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2025-09-12",
        },
        {
          slug: "qwen3-max",
          name: "Qwen3-Max",
          contextTokens: 256_000,
          releasedAt: "2025-09-23",
          openSource: false,
        },
        {
          slug: "qwen3-plus",
          name: "Qwen3-Plus",
          contextTokens: 256_000,
          releasedAt: "2025-09-23",
          openSource: false,
        },
        {
          slug: "qwen3-flash",
          name: "Qwen3-Flash",
          contextTokens: 1_000_000,
          releasedAt: "2025-09-23",
          openSource: false,
        },
        {
          slug: "qwen3-coder-480b-a35b",
          name: "Qwen3-Coder-480B-A35B",
          parameters: 480_000_000_000,
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2025-07-23",
        },
        {
          slug: "qwen3-coder-30b-a3b",
          name: "Qwen3-Coder-30B-A3B (3B Active / 30B Total)",
          parameters: 30_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2025-07-31",
        },
        {
          slug: "qwen3-235b-a22b",
          name: "Qwen3-235B-A22B",
          parameters: 235_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 128_000,
          releasedAt: "2025-04-29",
        },
        {
          slug: "qwen3-32b",
          name: "Qwen3-32B",
          parameters: 32_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-29",
        },
        {
          slug: "qwen3-30b-a3b",
          name: "Qwen3-30B-A3B",
          parameters: 30_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-29",
        },
        {
          slug: "qwen3-14b",
          name: "Qwen3-14B",
          parameters: 14_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-29",
        },
        {
          slug: "qwen3-8b",
          name: "Qwen3-8B",
          parameters: 8_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-29",
        },
      ],
    },
    {
      slug: "qwen3-vl",
      name: "Qwen3-VL",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwen3-vl-235b-a22b",
          name: "Qwen3-VL-235B-A22B (22B Active / 235B Total)",
          parameters: 235_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2025-09-22",
        },
        {
          slug: "qwen3-vl-30b-a3b",
          name: "Qwen3-VL-30B-A3B (3B Active / 30B Total)",
          parameters: 30_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2025-10-03",
        },
        {
          slug: "qwen3-vl-32b",
          name: "Qwen3-VL-32B",
          parameters: 32_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2025-10-21",
        },
        {
          slug: "qwen3-vl-8b",
          name: "Qwen3-VL-8B",
          parameters: 8_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2025-10-14",
        },
      ],
    },
    {
      slug: "qwen3-omni",
      name: "Qwen3-Omni",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwen3-omni-flash",
          name: "Qwen3-Omni-Flash",
          contextTokens: 64_000,
          releasedAt: "2025-09-22",
          openSource: false,
        },
        {
          slug: "qwen3-omni-30b-a3b",
          name: "Qwen3-Omni-30B-A3B (3B Active / 30B Total)",
          parameters: 30_000_000_000,
          precision: "BF16",
          contextTokens: 64_000,
          releasedAt: "2025-09-22",
        },
      ],
    },
    {
      slug: "qwq",
      name: "QwQ",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwq-plus",
          name: "QwQ-Plus",
          contextTokens: 128_000,
          releasedAt: "2025-03-06",
          openSource: false,
        },
        {
          slug: "qwq-32b",
          name: "QwQ-32B",
          parameters: 32_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-06",
        },
      ],
    },
    {
      slug: "qwen2-5",
      name: "Qwen2.5",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwen2-5-max",
          name: "Qwen2.5-Max",
          contextTokens: 128_000,
          releasedAt: "2025-01-29",
          openSource: false,
        },
        {
          slug: "qwen2-5-vl-72b-instruct",
          name: "Qwen2.5-VL-72B-Instruct",
          parameters: 72_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-01-27",
        },
        {
          slug: "qwen2-5-coder-32b-instruct",
          name: "Qwen2.5-Coder-32B-Instruct",
          parameters: 32_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-11-12",
        },
        {
          slug: "qwen2-5-72b-instruct",
          name: "Qwen2.5-72B-Instruct",
          parameters: 72_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-09-19",
        },
      ],
    },
  ]),

  "thinking-machines": toCatalogItems([
    {
      slug: "inkling-2",
      name: "Inkling 2",
      developer: "Thinking Machines",
      openSource: true,
      variants: [
        {
          slug: "inkling-2-small",
          name: "Inkling 2 Small (17B Active / 594B Total)",
          parameters: 594_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-11-18",
        },
        {
          slug: "inkling-2-mini",
          name: "Inkling 2 Mini (Looped MoE)",
          parameters: 26_400_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2026-11-18",
        },
        {
          slug: "inkling-2-mini-base",
          name: "Inkling 2 Mini Base (Looped MoE)",
          parameters: 26_400_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2026-11-18",
        },
      ],
    },
    {
      slug: "inkling",
      name: "Inkling",
      developer: "Thinking Machines",
      openSource: true,
      variants: [
        {
          slug: "inkling-base",
          name: "Inkling",
          parameters: 975_000_000_000,
          precision: "FP8",
          contextTokens: 128_000,
          releasedAt: "2026-06-15",
        },
        {
          slug: "inkling-small",
          name: "Inkling Small",
          parameters: 276_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 128_000,
          releasedAt: "2026-06-15",
        },
      ],
    },
  ]),

  bytedance: toCatalogItems([
    {
      slug: "seed-multimodal",
      name: "Seed Multimodal",
      developer: "ByteDance",
      variants: [
        {
          slug: "seed-world",
          name: "Seed World",
          releasedAt: "2026-12-15",
        },
        {
          slug: "seed3d-3-0",
          name: "Seed3D 3.0",
          releasedAt: "2026-12-14",
        },
        {
          slug: "seed-audio-1-5",
          name: "Seed Audio 1.5",
          releasedAt: "2026-11-30",
        },
      ],
    },
    {
      slug: "seedance",
      name: "Seedance",
      developer: "ByteDance",
      variants: [
        {
          slug: "seedance-2-5",
          name: "Seedance 2.5",
          releasedAt: "2026-07-31",
        },
        {
          slug: "seedance-2-0",
          name: "Seedance 2.0",
          releasedAt: "2026-02-12",
        },
        {
          slug: "seedance-1-5-pro",
          name: "Seedance 1.5 Pro",
          releasedAt: "2025-12-16",
        },
        {
          slug: "seedance-1-0-pro",
          name: "Seedance 1.0 Pro",
          releasedAt: "2025-06-11",
        },
      ],
    },
    {
      slug: "seedream",
      name: "Seedream",
      developer: "ByteDance",
      variants: [
        {
          slug: "seedream-5-0-pro",
          name: "Seedream 5.0 Pro",
          releasedAt: "2026-07-08",
        },
        {
          slug: "seedream-5-0",
          name: "Seedream 5.0",
          releasedAt: "2026-02-13",
        },
        {
          slug: "seedream-4",
          name: "Seedream 4",
          releasedAt: "2025-09-09",
        },
      ],
    },
    {
      slug: "seed-2-1",
      name: "Seed 2.1",
      developer: "ByteDance",
      variants: [
        {
          slug: "seed-2-1-pro",
          name: "Seed 2.1 Pro",
          contextTokens: 256_000,
          releasedAt: "2026-06-23",
        },
        {
          slug: "seed-2-1-turbo",
          name: "Seed 2.1 Turbo",
          contextTokens: 256_000,
          releasedAt: "2026-06-23",
        },
      ],
    },
    {
      slug: "seed-2-0",
      name: "Seed 2.0",
      developer: "ByteDance",
      variants: [
        {
          slug: "seed-2-0-pro",
          name: "Seed 2.0 Pro",
          contextTokens: 256_000,
          releasedAt: "2026-02-14",
        },
        {
          slug: "seed-2-0-code",
          name: "Seed 2.0 Code",
          contextTokens: 256_000,
          releasedAt: "2026-02-14",
        },
        {
          slug: "seed-2-0-lite",
          name: "Seed 2.0 Lite",
          contextTokens: 256_000,
          releasedAt: "2026-02-14",
        },
        {
          slug: "seed-2-0-mini",
          name: "Seed 2.0 Mini",
          contextTokens: 256_000,
          releasedAt: "2026-02-14",
        },
      ],
    },
    {
      slug: "seed-1-8",
      name: "Seed 1.8",
      developer: "ByteDance",
      variants: [
        {
          slug: "seed-1-8",
          name: "Seed 1.8",
          contextTokens: 256_000,
          releasedAt: "2025-12-18",
        },
        {
          slug: "doubao-seed-code",
          name: "Doubao Seed Code",
          contextTokens: 256_000,
          releasedAt: "2025-11-11",
        },
      ],
    },
    {
      slug: "doubao-1-5",
      name: "Doubao 1.5",
      developer: "ByteDance",
      variants: [
        {
          slug: "doubao-1-5-thinking-pro",
          name: "Doubao-1.5-Thinking-Pro",
          contextTokens: 128_000,
          releasedAt: "2025-04-17",
        },
        {
          slug: "doubao-1-5-pro",
          name: "Doubao-1.5-Pro",
          contextTokens: 256_000,
          releasedAt: "2025-01-22",
        },
        {
          slug: "doubao-1-5-vision-pro",
          name: "Doubao-1.5-Vision-Pro",
          contextTokens: 128_000,
          releasedAt: "2025-01-22",
        },
        {
          slug: "doubao-1-5-lite",
          name: "Doubao-1.5-Lite",
          contextTokens: 32_000,
          releasedAt: "2025-01-22",
        },
      ],
    },
    {
      slug: "seed-oss",
      name: "Seed-OSS",
      developer: "ByteDance",
      openSource: true,
      variants: [
        {
          slug: "seed-oss-36b-instruct",
          name: "Seed-OSS-36B-Instruct",
          parameters: 36_000_000_000,
          precision: "BF16",
          contextTokens: 512_000,
          releasedAt: "2025-08-20",
        },
        {
          slug: "seed-coder-8b-instruct",
          name: "Seed-Coder-8B-Instruct",
          parameters: 8_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-05-12",
        },
      ],
    },
    {
      slug: "ui-tars",
      name: "UI-TARS",
      developer: "ByteDance",
      openSource: true,
      variants: [
        {
          slug: "ui-tars-1-5-7b",
          name: "UI-TARS-1.5-7B",
          parameters: 7_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-04-15",
        },
      ],
    },
  ]),

  mistral: toCatalogItems([
    {
      slug: "mistral-large",
      name: "Mistral Large",
      developer: "Mistral AI",
      variants: [
        {
          slug: "mistral-large-4",
          name: "Mistral Large 4 (52B Active / 1T Total)",
          parameters: 1_000_000_000_000,
          precision: "FP8",
          contextTokens: 256_000,
          releasedAt: "2026-10-29",
          openSource: true,
        },
        {
          slug: "mistral-large-3",
          name: "Mistral Large 3",
          contextTokens: 256_000,
          releasedAt: "2025-12-02",
        },
        {
          slug: "mistral-large-2",
          name: "Mistral Large 2",
          parameters: 123_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-07-24",
          openSource: true,
        },
      ],
    },
    {
      slug: "mistral-medium",
      name: "Mistral Medium",
      developer: "Mistral AI",
      variants: [
        {
          slug: "mistral-medium-3",
          name: "Mistral Medium 3",
          contextTokens: 128_000,
          releasedAt: "2025-05-07",
        },
      ],
    },
    {
      slug: "devstral",
      name: "Devstral",
      developer: "Mistral AI",
      openSource: true,
      variants: [
        {
          slug: "devstral-2",
          name: "Devstral 2",
          parameters: 123_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2025-12-09",
        },
        {
          slug: "devstral-small-2",
          name: "Devstral Small 2",
          parameters: 24_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2025-12-09",
        },
        {
          slug: "devstral-small",
          name: "Devstral Small",
          parameters: 24_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-05-21",
        },
      ],
    },
    {
      slug: "magistral",
      name: "Magistral",
      developer: "Mistral AI",
      variants: [
        {
          slug: "magistral-medium-1-2",
          name: "Magistral Medium 1.2",
          contextTokens: 128_000,
          releasedAt: "2025-09-18",
        },
        {
          slug: "magistral-small-1-2",
          name: "Magistral Small 1.2",
          parameters: 24_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-09-18",
          openSource: true,
        },
        {
          slug: "magistral-medium-1",
          name: "Magistral Medium 1",
          contextTokens: 128_000,
          releasedAt: "2025-06-10",
        },
        {
          slug: "magistral-small-1",
          name: "Magistral Small 1",
          parameters: 24_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-06-10",
          openSource: true,
        },
      ],
    },
    {
      slug: "mistral-small",
      name: "Mistral Small",
      developer: "Mistral AI",
      openSource: true,
      variants: [
        {
          slug: "mistral-small-3-2",
          name: "Mistral Small 3.2",
          parameters: 24_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-06-20",
        },
        {
          slug: "mistral-small-3-1",
          name: "Mistral Small 3.1",
          parameters: 24_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-17",
        },
        {
          slug: "mistral-small-3",
          name: "Mistral Small 3",
          parameters: 24_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2025-01-30",
        },
      ],
    },
    {
      slug: "codestral",
      name: "Codestral",
      developer: "Mistral AI",
      variants: [
        {
          slug: "codestral-25-01",
          name: "Codestral 25.01",
          contextTokens: 256_000,
          releasedAt: "2025-01-13",
        },
      ],
    },
    {
      slug: "pixtral",
      name: "Pixtral",
      developer: "Mistral AI",
      openSource: true,
      variants: [
        {
          slug: "pixtral-large",
          name: "Pixtral Large",
          parameters: 124_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-11-18",
        },
        {
          slug: "pixtral-12b",
          name: "Pixtral 12B",
          parameters: 12_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-09-11",
        },
      ],
    },
    {
      slug: "ministral",
      name: "Ministral",
      developer: "Mistral AI",
      openSource: true,
      variants: [
        {
          slug: "ministral-8b",
          name: "Ministral 8B",
          parameters: 8_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-10-16",
        },
        {
          slug: "ministral-3b",
          name: "Ministral 3B",
          parameters: 3_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-10-16",
        },
      ],
    },
    {
      slug: "mixtral",
      name: "Mixtral",
      developer: "Mistral AI",
      openSource: true,
      variants: [
        {
          slug: "mixtral-8x22b",
          name: "Mixtral 8x22B",
          parameters: 141_000_000_000,
          precision: "BF16",
          contextTokens: 64_000,
          releasedAt: "2024-04-17",
        },
        {
          slug: "mixtral-8x7b",
          name: "Mixtral 8x7B",
          parameters: 47_000_000_000,
          precision: "BF16",
          contextTokens: 32_000,
          releasedAt: "2023-12-11",
        },
      ],
    },
  ]),

  nvidia: toCatalogItems([
    {
      slug: "nemotron-3",
      name: "Nemotron 3",
      developer: "NVIDIA",
      openSource: true,
      variants: [
        {
          slug: "nemotron-3-ultra",
          name: "Nemotron 3 Ultra (55B Active / 550B Total)",
          parameters: 550_000_000_000,
          precision: "FP8 / NVFP4",
          contextTokens: 1_000_000,
          releasedAt: "2026-06-04",
        },
        {
          slug: "nemotron-3-super",
          name: "Nemotron 3 Super (12B Active / 120B Total)",
          parameters: 120_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-03-11",
        },
        {
          slug: "nemotron-3-nano",
          name: "Nemotron 3 Nano (3.2B Active / 3.6B Total)",
          parameters: 3_600_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-12-15",
        },
      ],
    },
    {
      slug: "llama-nemotron",
      name: "Llama-Nemotron",
      developer: "NVIDIA",
      openSource: true,
      variants: [
        {
          slug: "llama-3-1-nemotron-ultra-253b",
          name: "Llama-3.1-Nemotron-Ultra-253B",
          parameters: 253_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 128_000,
          releasedAt: "2025-04-07",
        },
        {
          slug: "llama-3-3-nemotron-super-49b",
          name: "Llama-3.3-Nemotron-Super-49B",
          parameters: 49_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-18",
        },
        {
          slug: "llama-3-1-nemotron-nano-8b",
          name: "Llama-3.1-Nemotron-Nano-8B",
          parameters: 8_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-18",
        },
        {
          slug: "llama-3-1-nemotron-70b-instruct",
          name: "Llama-3.1-Nemotron-70B-Instruct",
          parameters: 70_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2024-10-15",
        },
      ],
    },
    {
      slug: "cosmos",
      name: "Cosmos",
      developer: "NVIDIA",
      openSource: true,
      variants: [
        {
          slug: "cosmos-reason1-7b",
          name: "Cosmos-Reason1-7B",
          parameters: 7_000_000_000,
          precision: "BF16",
          contextTokens: 128_000,
          releasedAt: "2025-03-18",
        },
        {
          slug: "cosmos-predict1-14b",
          name: "Cosmos-Predict1-14B",
          parameters: 14_000_000_000,
          precision: "BF16",
          releasedAt: "2025-01-06",
        },
        {
          slug: "cosmos-predict1-7b",
          name: "Cosmos-Predict1-7B",
          parameters: 7_000_000_000,
          precision: "BF16",
          releasedAt: "2025-01-06",
        },
      ],
    },
    {
      slug: "nemotron-4",
      name: "Nemotron-4",
      developer: "NVIDIA",
      openSource: true,
      variants: [
        {
          slug: "nemotron-4-340b-instruct",
          name: "Nemotron-4-340B-Instruct",
          parameters: 340_000_000_000,
          precision: "BF16",
          contextTokens: 4_096,
          releasedAt: "2024-06-14",
        },
      ],
    },
  ]),

  tencent: toCatalogItems([
    {
      slug: "hunyuan-4",
      name: "Hunyuan 4",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hy4-1-flash",
          name: "Hy4.1 Flash",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-12-15",
        },
        {
          slug: "hy4",
          name: "Hunyuan 4 (49B Active / 770B Total)",
          parameters: 770_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-11-20",
        },
        {
          slug: "hy4-flash",
          name: "Hy4 Flash",
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-11-20",
        },
        {
          slug: "hy4-preview",
          name: "Hy4 Preview (49B Active / 770B Total)",
          parameters: 770_000_000_000,
          precision: "FP8",
          contextTokens: 1_000_000,
          releasedAt: "2026-08-28",
        },
      ],
    },
    {
      slug: "hunyuan-3-0",
      name: "Hunyuan 3.0",
      developer: "Tencent",
      variants: [
        {
          slug: "hunyuan-3-0",
          name: "Hunyuan 3.0 (Hy3)",
          contextTokens: 256_000,
          releasedAt: "2026-07-06",
        },
      ],
    },
    {
      slug: "hunyuan-2-0",
      name: "Hunyuan 2.0",
      developer: "Tencent",
      variants: [
        {
          slug: "hunyuan-2-0-instruct",
          name: "Hunyuan 2.0 Instruct",
          contextTokens: 256_000,
          releasedAt: "2025-12-05",
        },
      ],
    },
    {
      slug: "hy-world",
      name: "HY-World",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hy-world-2-0",
          name: "HY-World 2.0 (WorldMirror 2.0)",
          precision: "BF16",
          releasedAt: "2026-04-16",
        },
      ],
    },
    {
      slug: "hunyuan-image",
      name: "HunyuanImage",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hunyuan-image-3-0-instruct",
          name: "HunyuanImage 3.0 Instruct",
          precision: "BF16",
          releasedAt: "2026-01-20",
        },
        {
          slug: "hunyuan-image-3-0",
          name: "HunyuanImage 3.0",
          precision: "BF16",
          releasedAt: "2025-09-28",
        },
      ],
    },
    {
      slug: "hunyuan-dense",
      name: "Hunyuan",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hunyuan-7b-instruct",
          name: "Hunyuan-7B-Instruct",
          parameters: 7_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2025-07-30",
        },
        {
          slug: "hunyuan-4b-instruct",
          name: "Hunyuan-4B-Instruct",
          parameters: 4_000_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2025-07-30",
        },
        {
          slug: "hunyuan-1-8b-instruct",
          name: "Hunyuan-1.8B-Instruct",
          parameters: 1_800_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2025-07-30",
        },
        {
          slug: "hunyuan-0-5b-instruct",
          name: "Hunyuan-0.5B-Instruct",
          parameters: 500_000_000,
          precision: "BF16",
          contextTokens: 256_000,
          releasedAt: "2025-07-30",
        },
      ],
    },
    {
      slug: "hunyuan-a13b",
      name: "Hunyuan-A13B",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hunyuan-a13b-instruct",
          name: "Hunyuan-A13B (13B Active / 80B Total)",
          parameters: 80_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2025-06-25",
        },
      ],
    },
    {
      slug: "hunyuan-3d",
      name: "Hunyuan3D",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hunyuan3d-3-6",
          name: "Hunyuan3D 3.6 (HY3D 3.6)",
          precision: "BF16",
          releasedAt: "2026-11-27",
          openSource: false,
        },
        {
          slug: "hunyuan3d-2-5",
          name: "Hunyuan3D 2.5",
          parameters: 10_000_000_000,
          precision: "BF16",
          releasedAt: "2025-04-28",
        },
        {
          slug: "hunyuan3d-2-0",
          name: "Hunyuan3D 2.0",
          parameters: 2_600_000_000,
          precision: "BF16",
          releasedAt: "2025-01-21",
        },
      ],
    },
    {
      slug: "hunyuan-t1",
      name: "Hunyuan-T1",
      developer: "Tencent",
      variants: [
        {
          slug: "hunyuan-t1",
          name: "Hunyuan-T1",
          contextTokens: 128_000,
          releasedAt: "2025-03-21",
        },
      ],
    },
    {
      slug: "hunyuan-turbos",
      name: "Hunyuan-TurboS",
      developer: "Tencent",
      variants: [
        {
          slug: "hunyuan-turbos",
          name: "Hunyuan-TurboS",
          contextTokens: 128_000,
          releasedAt: "2025-02-26",
        },
        {
          slug: "hunyuan-turbo",
          name: "Hunyuan-Turbo",
          contextTokens: 32_000,
          releasedAt: "2024-11-05",
        },
        {
          slug: "hunyuan-vision",
          name: "Hunyuan-Vision",
          contextTokens: 32_000,
          releasedAt: "2024-11-05",
        },
      ],
    },
    {
      slug: "hunyuan-video",
      name: "HunyuanVideo",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hunyuan-video-13b",
          name: "HunyuanVideo",
          parameters: 13_000_000_000,
          precision: "BF16",
          releasedAt: "2024-12-03",
        },
      ],
    },
    {
      slug: "hunyuan-large",
      name: "Hunyuan-Large",
      developer: "Tencent",
      openSource: true,
      variants: [
        {
          slug: "hunyuan-large-389b",
          name: "Hunyuan-Large (52B Active / 389B Total)",
          parameters: 389_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2024-11-05",
        },
      ],
    },
  ]),
};

export function getModelVariantReleaseDate(
  variantSlug: string,
): string | undefined {
  return VARIANT_RELEASE_DATES.get(variantSlug);
}

export function isModelVariantOpenSource(variantSlug: string): boolean {
  return VARIANT_OPEN_SOURCE.get(variantSlug) ?? false;
}

export function getModelVariantArchitecture(
  variantSlug: string,
): ModelArchitecture | undefined {
  return VARIANT_ARCHITECTURE.get(variantSlug);
}

export function getModelVariantModalities(
  variantSlug: string,
): ModelModalities {
  return (
    VARIANT_MODALITIES.get(variantSlug) ?? {
      input: ["text"],
      output: ["text"],
    }
  );
}

export function mergeTopicCatalogItems(
  topic: ModelTopic,
  liveItems: readonly CatalogModelItem[],
): CatalogModelItem[] {
  const filteredLive =
    topic === "meta"
      ? liveItems.filter(
          (item) =>
            item.model.slug.toLowerCase().includes("muse") ||
            item.model.name.toLowerCase().includes("muse"),
        )
      : liveItems;
  const seen = new Set(filteredLive.map((item) => item.model.slug));
  const fallback = MODEL_TOPIC_CATALOG[topic].filter(
    (item) => !seen.has(item.model.slug),
  );
  return [...filteredLive, ...fallback];
}

export function findCuratedModelBySlug(
  slug: string,
): CatalogModelItem | undefined {
  for (const items of Object.values(MODEL_TOPIC_CATALOG)) {
    const found = items.find((item) => item.model.slug === slug);
    if (found) return found;
  }
  return undefined;
}
