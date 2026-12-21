import type { CatalogGpuItem } from "@matrixbase/schemas";

export const HARDWARE_TOPICS = ["nvidia", "intel", "amd", "apple"] as const;

export type HardwareTopic = (typeof HARDWARE_TOPICS)[number];

const MANUFACTURER_ALIASES: Record<HardwareTopic, readonly string[]> = {
  nvidia: ["nvidia"],
  intel: ["intel"],
  amd: ["amd", "advanced micro devices"],
  apple: ["apple"],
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

export const DATA_CENTER_FP4_DENSE_PFLOPS: Record<string, number> = {
  "nvidia-b200-sxm": 9,
  "nvidia-b300-sxm": 13.5,
  "nvidia-gb200-grace-blackwell-superchip": 20,
  "nvidia-gb300-grace-blackwell-ultra-superchip": 30,
};

export function formatDataCenterFp4Tops(
  aiTops: number,
  hardwareSlug: string,
): string {
  const densePflops = DATA_CENTER_FP4_DENSE_PFLOPS[hardwareSlug];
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
