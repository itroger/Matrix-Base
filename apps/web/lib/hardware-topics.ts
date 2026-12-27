import {
  type CatalogGpuItem,
  matchesFamily,
  type ProductFamily,
  productFamilies,
} from "@matrix-base/schemas";

export type HardwareTopic = keyof typeof productFamilies;
export const HARDWARE_TOPICS = [
  "nvidia",
  "intel",
  "amd",
  "apple",
  "asus",
] as const satisfies readonly HardwareTopic[];
export const {
  nvidia: NVIDIA_TOPICS,
  amd: AMD_TOPICS,
  intel: INTEL_TOPICS,
  apple: APPLE_TOPICS,
} = productFamilies;
export type NvidiaTopic = (typeof NVIDIA_TOPICS)[number];
export type AmdTopic = (typeof AMD_TOPICS)[number];
export type IntelTopic = (typeof INTEL_TOPICS)[number];
export type AppleTopic = (typeof APPLE_TOPICS)[number];
export type AmdGpuTopic = Exclude<AmdTopic, "ryzen-9000">;
export type IntelGpuTopic = Exclude<IntelTopic, "cpu">;

export function filterGpusByTopic(
  items: readonly CatalogGpuItem[],
  topic: ProductFamily,
) {
  return items.filter(
    ({ manufacturer, hardware }) =>
      hardware.productFamily === topic &&
      matchesFamily(manufacturer.slug, "gpu", topic),
  );
}

export function hardwareBackHref({ manufacturer, hardware }: CatalogGpuItem) {
  const brand = manufacturer.slug;
  if (!Object.hasOwn(productFamilies, brand)) return "/hardware";
  const family = hardware.productFamily;
  return family && matchesFamily(brand, "gpu", family)
    ? `/hardware/${brand}/${family}`
    : `/hardware/${brand}`;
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
