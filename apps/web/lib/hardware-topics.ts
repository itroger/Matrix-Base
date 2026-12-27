import type { CatalogGpuItem } from "@matrix-base/schemas";

export const HARDWARE_TOPICS = [
  "nvidia",
  "intel",
  "amd",
  "apple",
  "asus",
] as const;

export type HardwareTopic = (typeof HARDWARE_TOPICS)[number];

const MANUFACTURER_ALIASES: Record<HardwareTopic, readonly string[]> = {
  nvidia: ["nvidia"],
  intel: ["intel"],
  amd: ["amd", "advanced micro devices"],
  apple: ["apple"],
  asus: ["asus", "asustek"],
};

export function isHardwareTopic(value: string): value is HardwareTopic {
  return (HARDWARE_TOPICS as readonly string[]).includes(value);
}

export function filterGpusByTopic(
  items: readonly CatalogGpuItem[],
  topic: HardwareTopic,
): CatalogGpuItem[] {
  const aliases = MANUFACTURER_ALIASES[topic];
  return items.filter(({ manufacturer }) => {
    const slug = manufacturer.slug.trim().toLowerCase();
    const name = manufacturer.name.trim().toLowerCase();
    return aliases.some(
      (alias) =>
        slug === alias ||
        name === alias ||
        name.startsWith(`${alias} `) ||
        name.includes(alias),
    );
  });
}

export const NVIDIA_TOPICS = [
  "geforce",
  "rtx-pro",
  "data-center-gpu",
  "platform",
] as const;

export type NvidiaTopic = (typeof NVIDIA_TOPICS)[number];

export function isNvidiaTopic(value: string): value is NvidiaTopic {
  return (NVIDIA_TOPICS as readonly string[]).includes(value);
}

export function classifyNvidiaName(value: string): NvidiaTopic {
  const text = value.trim().toLowerCase();
  if (text.includes("geforce")) return "geforce";
  if (
    text.includes("rtx pro") ||
    text.includes("rtx-pro") ||
    text.includes("rtxpro")
  ) {
    return "rtx-pro";
  }
  if (
    text.includes("superchip") ||
    text.includes("gb200") ||
    text.includes("gb300") ||
    text.includes("dgx") ||
    text.includes("spark") ||
    text.includes("jetson") ||
    text.includes("thor")
  ) {
    return "platform";
  }
  return "data-center-gpu";
}

export function classifyNvidiaGpu(item: CatalogGpuItem): NvidiaTopic {
  return classifyNvidiaName(`${item.hardware.name} ${item.hardware.slug}`);
}

export function filterGpusByNvidiaTopic(
  items: readonly CatalogGpuItem[],
  topic: NvidiaTopic,
): CatalogGpuItem[] {
  return filterGpusByTopic(items, "nvidia").filter(
    (item) => classifyNvidiaGpu(item) === topic,
  );
}

export const AMD_TOPICS = [
  "ryzen-9000",
  "radeon-rx-9000",
  "radeon-ai-pro-r9000",
] as const;

export type AmdTopic = (typeof AMD_TOPICS)[number];
export type AmdGpuTopic = Exclude<AmdTopic, "ryzen-9000">;

export function isAmdTopic(value: string): value is AmdTopic {
  return (AMD_TOPICS as readonly string[]).includes(value);
}

export function classifyAmdName(value: string): AmdGpuTopic {
  const text = value.trim().toLowerCase();
  if (
    text.includes("ai pro") ||
    text.includes("ai-pro") ||
    text.includes("r9700") ||
    text.includes("r9000")
  ) {
    return "radeon-ai-pro-r9000";
  }
  return "radeon-rx-9000";
}

export function classifyAmdGpu(item: CatalogGpuItem): AmdGpuTopic {
  return classifyAmdName(`${item.hardware.name} ${item.hardware.slug}`);
}

export function filterGpusByAmdTopic(
  items: readonly CatalogGpuItem[],
  topic: AmdGpuTopic,
): CatalogGpuItem[] {
  return filterGpusByTopic(items, "amd").filter(
    (item) => classifyAmdGpu(item) === topic,
  );
}

export const INTEL_TOPICS = ["cpu", "arc-b", "arc-b-pro"] as const;

export type IntelTopic = (typeof INTEL_TOPICS)[number];
export type IntelGpuTopic = Exclude<IntelTopic, "cpu">;

export function isIntelTopic(value: string): value is IntelTopic {
  return (INTEL_TOPICS as readonly string[]).includes(value);
}

export function classifyIntelName(value: string): IntelGpuTopic {
  const text = value.trim().toLowerCase();
  if (
    text.includes("arc pro") ||
    text.includes("arc-pro") ||
    text.includes("arc b pro") ||
    text.includes("arc-b-pro") ||
    text.includes("pro b") ||
    text.includes("pro-b")
  ) {
    return "arc-b-pro";
  }
  return "arc-b";
}

export function classifyIntelGpu(item: CatalogGpuItem): IntelGpuTopic {
  return classifyIntelName(`${item.hardware.name} ${item.hardware.slug}`);
}

export function filterGpusByIntelTopic(
  items: readonly CatalogGpuItem[],
  topic: IntelGpuTopic,
): CatalogGpuItem[] {
  return filterGpusByTopic(items, "intel").filter(
    (item) => classifyIntelGpu(item) === topic,
  );
}

export const APPLE_TOPICS = ["a-series", "m-series"] as const;

export type AppleTopic = (typeof APPLE_TOPICS)[number];

export function isAppleTopic(value: string): value is AppleTopic {
  return (APPLE_TOPICS as readonly string[]).includes(value);
}

export function classifyAppleName(value: string): AppleTopic {
  const text = value.trim().toLowerCase();
  if (
    /\ba\d{1,2}\b/.test(text) ||
    text.includes("a-series") ||
    text.includes("apple-a") ||
    text.includes("apple a") ||
    text.includes("bionic")
  ) {
    return "a-series";
  }
  return "m-series";
}

export function classifyAppleGpu(item: CatalogGpuItem): AppleTopic {
  return classifyAppleName(`${item.hardware.name} ${item.hardware.slug}`);
}

export function filterGpusByAppleTopic(
  items: readonly CatalogGpuItem[],
  topic: AppleTopic,
): CatalogGpuItem[] {
  return filterGpusByTopic(items, "apple").filter(
    (item) => classifyAppleGpu(item) === topic,
  );
}

export function formatDataCenterFp4Tops(
  aiTops: number,
  densePflops?: number,
): string {
  if (densePflops === undefined) {
    return `${aiTops.toLocaleString("en-US")} AI TOPS`;
  }
  const sparsePflops = aiTops / 1000;
  return `${sparsePflops.toLocaleString("en-US")} PFLOPS | ${densePflops.toLocaleString("en-US")} PFLOPS`;
}

export function stripLeadingBrand(value: string, brand: string): string {
  const normalizedBrand = brand.trim().toLowerCase();
  if (!normalizedBrand) return value;
  if (value.trim().toLowerCase().startsWith(normalizedBrand)) {
    return value.trim().slice(brand.trim().length).trimStart();
  }
  return value;
}
