import type { CatalogModelItem } from "@matrixbase/schemas";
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

const VARIANT_RELEASE_DATES = new Map<string, string>();
const VARIANT_OPEN_SOURCE = new Map<string, boolean>();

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
        VARIANT_RELEASE_DATES.set(variant.slug, variant.releasedAt);
        VARIANT_OPEN_SOURCE.set(
          variant.slug,
          variant.openSource ?? seed.openSource ?? false,
        );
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
          openSource: false,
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
      name: "Kimi K2.5 / K2.6 / K2.7",
      developer: "Moonshot AI",
      openSource: true,
      variants: [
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
          name: "Qwen4-35B-A3B",
          parameters: 35_000_000_000,
          precision: "BF16 / FP8",
          contextTokens: 256_000,
          releasedAt: "2026-12-10",
          openSource: true,
        },
        {
          slug: "qwen4-max",
          name: "Qwen4-Max",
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
          slug: "qwen3-8-max",
          name: "Qwen3.8-Max",
          contextTokens: 1_000_000,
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
      ],
    },
    {
      slug: "qwen3",
      name: "Qwen3",
      developer: "Alibaba",
      openSource: true,
      variants: [
        {
          slug: "qwen3-max",
          name: "Qwen3-Max",
          contextTokens: 256_000,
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
      slug: "qwq",
      name: "QwQ",
      developer: "Alibaba",
      openSource: true,
      variants: [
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
};

export function getModelVariantReleaseDate(
  variantSlug: string,
): string | undefined {
  return VARIANT_RELEASE_DATES.get(variantSlug);
}

export function isModelVariantOpenSource(variantSlug: string): boolean {
  return VARIANT_OPEN_SOURCE.get(variantSlug) ?? false;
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
