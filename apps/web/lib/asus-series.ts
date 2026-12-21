export interface AsusGpuSeries {
  slug: string;
  series: string;
  chineseName: string;
  productName: string;
}

const SERIES_CHINESE_NAMES: Record<string, string> = {
  "ROG Astral": "夜神",
  "ROG Astral LC": "夜神 LC",
  "ROG Strix": "猛禽",
  "TUF Gaming": "电竞特工",
  PRIME: "大师",
  ProArt: "创艺国度",
  Dual: "雪豹",
  Expedition: "远征",
};

const ASUS_SERIES_BY_MODEL: Record<string, readonly string[]> = {
  "nvidia-geforce-rtx-5090": [
    "ROG Astral",
    "ROG Astral LC",
    "TUF Gaming",
    "PRIME",
    "ProArt",
  ],
  "nvidia-geforce-rtx-5090-d": [
    "ROG Astral",
    "ROG Astral LC",
    "TUF Gaming",
    "PRIME",
    "ProArt",
  ],
  "nvidia-geforce-rtx-5090-d-v2": [
    "ROG Astral",
    "ROG Astral LC",
    "TUF Gaming",
    "PRIME",
    "ProArt",
  ],
  "nvidia-geforce-rtx-5080": [
    "ROG Astral",
    "ROG Strix",
    "TUF Gaming",
    "PRIME",
    "ProArt",
  ],
  "nvidia-geforce-rtx-5070-ti": ["ROG Strix", "TUF Gaming", "PRIME", "ProArt"],
  "nvidia-geforce-rtx-5070": ["ROG Strix", "TUF Gaming", "PRIME", "Dual"],
  "nvidia-geforce-rtx-5060-ti-16gb": ["TUF Gaming", "PRIME", "Dual"],
  "nvidia-geforce-rtx-5060-ti-8gb": ["TUF Gaming", "PRIME", "Dual"],
  "nvidia-geforce-rtx-5060": ["TUF Gaming", "PRIME", "Dual"],
  "nvidia-geforce-rtx-5050": ["PRIME", "Dual", "Expedition"],
};

const ASUS_MODEL_LABELS: Record<string, string> = {
  "nvidia-geforce-rtx-5090": "GeForce RTX 5090",
  "nvidia-geforce-rtx-5090-d": "GeForce RTX 5090 D",
  "nvidia-geforce-rtx-5090-d-v2": "GeForce RTX 5090 D V2",
  "nvidia-geforce-rtx-5080": "GeForce RTX 5080",
  "nvidia-geforce-rtx-5070-ti": "GeForce RTX 5070 Ti",
  "nvidia-geforce-rtx-5070": "GeForce RTX 5070",
  "nvidia-geforce-rtx-5060-ti-16gb": "GeForce RTX 5060 Ti 16GB",
  "nvidia-geforce-rtx-5060-ti-8gb": "GeForce RTX 5060 Ti 8GB",
  "nvidia-geforce-rtx-5060": "GeForce RTX 5060",
  "nvidia-geforce-rtx-5050": "GeForce RTX 5050",
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getAsusSeriesForHardware(
  hardwareSlug: string,
): AsusGpuSeries[] {
  const series = ASUS_SERIES_BY_MODEL[hardwareSlug];
  const modelLabel = ASUS_MODEL_LABELS[hardwareSlug];
  if (!series || !modelLabel) return [];
  return series.map((name) => ({
    slug: `asus-${slugify(name)}-${hardwareSlug}`,
    series: name,
    chineseName: SERIES_CHINESE_NAMES[name] ?? "",
    productName: `${name} ${modelLabel}`,
  }));
}
