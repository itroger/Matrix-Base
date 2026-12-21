export interface AsusGpuSeries {
  slug: string;
  series: string;
  chineseName: string;
  productName: string;
  dimensions: string;
  slotWidth: number;
  fanCount: number;
  interfaces: string;
  url: string;
}

interface AsusSeriesConfig {
  series: string;
  dimensions: string;
  slotWidth: number;
  fanCount?: number;
  interfaces?: string;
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

const STANDARD_INTERFACES = "3× DisplayPort 2.1b, 1× HDMI 2.1b";
const ASTRAL_INTERFACES = "3× DisplayPort 2.1b, 2× HDMI 2.1b";
const PRIME_INTERFACES = "3× DisplayPort 2.1b, 1× HDMI 2.1b";
const PROART_INTERFACES = "2× DisplayPort 2.1b, 1× HDMI 2.1b, 1× USB Type-C";

const SERIES_FAN_COUNTS: Record<string, number> = {
  "ROG Astral": 4,
  "ROG Astral LC": 3,
  "ROG Strix": 3,
  "TUF Gaming": 3,
  PRIME: 3,
  ProArt: 2,
  Dual: 2,
  Expedition: 2,
};

const ASUS_SERIES_BY_MODEL: Record<string, readonly AsusSeriesConfig[]> = {
  "nvidia-geforce-rtx-5090": [
    {
      series: "ROG Astral",
      dimensions: "357.6 × 149.3 × 76 mm",
      slotWidth: 3.8,
      fanCount: 4,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "ROG Astral LC",
      dimensions: "288.46 × 153.7 × 48 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "TUF Gaming",
      dimensions: "348 × 146 × 72 mm",
      slotWidth: 3.6,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "ProArt",
      dimensions: "304 × 140 × 50 mm",
      slotWidth: 2.5,
      fanCount: 2,
      interfaces: PROART_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5090-d": [
    {
      series: "ROG Astral",
      dimensions: "357.6 × 149.3 × 76 mm",
      slotWidth: 3.8,
      fanCount: 4,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "ROG Astral LC",
      dimensions: "288.46 × 153.7 × 48 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "TUF Gaming",
      dimensions: "348 × 146 × 72 mm",
      slotWidth: 3.6,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5090-d-v2": [
    {
      series: "ROG Astral",
      dimensions: "357.6 × 149.3 × 76 mm",
      slotWidth: 3.8,
      fanCount: 4,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "ROG Astral LC",
      dimensions: "288.46 × 153.7 × 48 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "TUF Gaming",
      dimensions: "348 × 146 × 72 mm",
      slotWidth: 3.6,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5080": [
    {
      series: "ROG Astral",
      dimensions: "357.6 × 149.3 × 76 mm",
      slotWidth: 3.8,
      fanCount: 4,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "ROG Strix",
      dimensions: "331.9 × 147.8 × 69.6 mm",
      slotWidth: 3.5,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "TUF Gaming",
      dimensions: "348 × 146 × 72 mm",
      slotWidth: 3.6,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PRIME_INTERFACES,
    },
    {
      series: "ProArt",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PROART_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5070-ti": [
    {
      series: "ROG Strix",
      dimensions: "332 × 147.3 × 64 mm",
      slotWidth: 3.2,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "TUF Gaming",
      dimensions: "329 × 140 × 62.5 mm",
      slotWidth: 3.125,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PRIME_INTERFACES,
    },
    {
      series: "ProArt",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PROART_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5070": [
    {
      series: "ROG Strix",
      dimensions: "332 × 147.3 × 64 mm",
      slotWidth: 3.2,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "TUF Gaming",
      dimensions: "329 × 140 × 62.5 mm",
      slotWidth: 3.125,
      fanCount: 3,
      interfaces: ASTRAL_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PRIME_INTERFACES,
    },
    {
      series: "Dual",
      dimensions: "227 × 123 × 49 mm",
      slotWidth: 2.5,
      fanCount: 2,
      interfaces: STANDARD_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5060-ti-16gb": [
    {
      series: "TUF Gaming",
      dimensions: "305 × 133 × 62 mm",
      slotWidth: 3.1,
      fanCount: 3,
      interfaces: STANDARD_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "249 × 120 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PRIME_INTERFACES,
    },
    {
      series: "Dual",
      dimensions: "227 × 123 × 42 mm",
      slotWidth: 2,
      fanCount: 2,
      interfaces: STANDARD_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5060-ti-8gb": [
    {
      series: "TUF Gaming",
      dimensions: "305 × 133 × 62 mm",
      slotWidth: 3.1,
      fanCount: 3,
      interfaces: STANDARD_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "249 × 120 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PRIME_INTERFACES,
    },
    {
      series: "Dual",
      dimensions: "227 × 123 × 42 mm",
      slotWidth: 2,
      fanCount: 2,
      interfaces: STANDARD_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5060": [
    {
      series: "TUF Gaming",
      dimensions: "305 × 133 × 62 mm",
      slotWidth: 3.1,
      fanCount: 3,
      interfaces: STANDARD_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "249 × 120 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: PRIME_INTERFACES,
    },
    {
      series: "Dual",
      dimensions: "227 × 123 × 42 mm",
      slotWidth: 2,
      fanCount: 2,
      interfaces: STANDARD_INTERFACES,
    },
  ],
  "nvidia-geforce-rtx-5050": [
    {
      series: "PRIME",
      dimensions: "227 × 123 × 42 mm",
      slotWidth: 2,
      fanCount: 3,
      interfaces: PRIME_INTERFACES,
    },
    {
      series: "Dual",
      dimensions: "227 × 123 × 42 mm",
      slotWidth: 2,
      fanCount: 2,
      interfaces: STANDARD_INTERFACES,
    },
    {
      series: "Expedition",
      dimensions: "227 × 123 × 42 mm",
      slotWidth: 2,
      fanCount: 2,
      interfaces: STANDARD_INTERFACES,
    },
  ],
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

const ASUS_PRODUCT_URLS: Record<string, Record<string, string>> = {
  "nvidia-geforce-rtx-5090": {
    "ROG Astral":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-rtx5090-o32g-gaming/",
    "ROG Astral LC":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-lc-rtx5090-o32g-gaming/",
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5090-o32g-gaming/",
    ProArt:
      "https://www.asus.com/us/motherboards-components/graphics-cards/proart/proart-rtx5090-o32g/",
  },
  "nvidia-geforce-rtx-5090-d": {
    "ROG Astral":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-rtx5090-o32g-gaming/",
    "ROG Astral LC":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-lc-rtx5090-o32g-gaming/",
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5090-o32g-gaming/",
  },
  "nvidia-geforce-rtx-5090-d-v2": {
    "ROG Astral":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-rtx5090-o32g-gaming/",
    "ROG Astral LC":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-lc-rtx5090-o32g-gaming/",
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5090-o32g-gaming/",
  },
  "nvidia-geforce-rtx-5080": {
    "ROG Astral":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-rtx5080-o16g-gaming/",
    "ROG Strix":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-strix/rog-strix-rtx5080-o16g-gaming/",
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5080-o16g-gaming/",
    PRIME:
      "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rtx5080-o16g/",
    ProArt:
      "https://www.asus.com/us/motherboards-components/graphics-cards/proart/proart-rtx5080-o16g/",
  },
  "nvidia-geforce-rtx-5070-ti": {
    "ROG Strix":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-strix/rog-strix-rtx5070ti-o16g-gaming/",
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5070ti-o16g-gaming/",
    PRIME:
      "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rtx5070ti-o16g/",
    ProArt:
      "https://www.asus.com/motherboards-components/graphics-cards/proart/proart-rtx5070ti-16g/",
  },
  "nvidia-geforce-rtx-5070": {
    "ROG Strix":
      "https://rog.asus.com/graphics-cards/graphics-cards/rog-strix/rog-strix-rtx5070-o12g-gaming/",
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5070-o12g-gaming/",
    PRIME:
      "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rtx5070-o12g/",
    Dual: "https://www.asus.com/motherboards-components/graphics-cards/dual/",
  },
  "nvidia-geforce-rtx-5060-ti-16gb": {
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5060ti-o16g-gaming/",
    PRIME: "https://www.asus.com/motherboards-components/graphics-cards/prime/",
    Dual: "https://www.asus.com/motherboards-components/graphics-cards/dual/",
  },
  "nvidia-geforce-rtx-5060-ti-8gb": {
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5060ti-o8g-gaming/",
    PRIME: "https://www.asus.com/motherboards-components/graphics-cards/prime/",
    Dual: "https://www.asus.com/motherboards-components/graphics-cards/dual/",
  },
  "nvidia-geforce-rtx-5060": {
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5060-o8g-gaming/",
    PRIME: "https://www.asus.com/motherboards-components/graphics-cards/prime/",
    Dual: "https://www.asus.com/motherboards-components/graphics-cards/dual/",
  },
  "nvidia-geforce-rtx-5050": {
    PRIME: "https://www.asus.com/motherboards-components/graphics-cards/prime/",
    Dual: "https://www.asus.com/motherboards-components/graphics-cards/dual/",
    Expedition:
      "https://www.asus.com/motherboards-components/graphics-cards/all-series/",
  },
};

function getAsusProductUrl(series: string, hardwareSlug: string): string {
  return (
    ASUS_PRODUCT_URLS[hardwareSlug]?.[series] ??
    "https://www.asus.com/motherboards-components/graphics-cards/all-series/"
  );
}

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
  return series.map((item) => ({
    slug: `asus-${slugify(item.series)}-${hardwareSlug}`,
    series: item.series,
    chineseName: SERIES_CHINESE_NAMES[item.series] ?? "",
    productName: `${item.series} ${modelLabel}`,
    dimensions: item.dimensions,
    slotWidth: item.slotWidth,
    fanCount: item.fanCount ?? SERIES_FAN_COUNTS[item.series] ?? 0,
    interfaces: item.interfaces ?? STANDARD_INTERFACES,
    url: getAsusProductUrl(item.series, hardwareSlug),
  }));
}
