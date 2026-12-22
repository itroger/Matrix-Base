import {
  architectures,
  cpuSpecs,
  createDatabase,
  eq,
  gpuSpecs,
  hardware,
  hardwarePartnerVariants,
  manufacturers,
} from "@matrixbase/database";
import { APPLE_SILICON_CHIPS } from "./apple-silicon-seed";

const NVIDIA_PRODUCT_URLS: Record<string, string> = {
  "nvidia-b200-sxm": "https://www.nvidia.com/en-us/data-center/dgx-b200/",
  "nvidia-b300-sxm": "https://www.nvidia.com/en-us/data-center/dgx-b300/",
  "nvidia-gb200-grace-blackwell-superchip":
    "https://www.nvidia.com/en-us/data-center/gb200-nvl72/",
  "nvidia-gb300-grace-blackwell-ultra-superchip":
    "https://www.nvidia.com/en-us/data-center/gb300-nvl72/",
  "nvidia-dgx-spark":
    "https://www.nvidia.com/en-us/products/workstations/dgx-spark/",
  "nvidia-rtx-spark-n1x-laptop":
    "https://www.nvidia.com/en-us/products/rtx-spark/specifications/",
  "nvidia-rtx-spark-n1x-laptop-5120-core":
    "https://www.nvidia.com/en-us/products/rtx-spark/specifications/",
  "nvidia-rtx-spark-n1x-desktop":
    "https://www.nvidia.com/en-us/products/rtx-spark/specifications/",
  "nvidia-jetson-agx-thor":
    "https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-thor/",
  "nvidia-jetson-t5000":
    "https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-thor/",
  "nvidia-jetson-t4000":
    "https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-thor/",
  "nvidia-geforce-rtx-5050":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5050/",
  "nvidia-geforce-rtx-5060":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5060/",
  "nvidia-geforce-rtx-5060-ti-8gb":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5060-ti/",
  "nvidia-geforce-rtx-5060-ti-16gb":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5060-ti/",
  "nvidia-geforce-rtx-5070":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070/",
  "nvidia-geforce-rtx-5070-ti":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-ti/",
  "nvidia-geforce-rtx-5080":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5080/",
  "nvidia-geforce-rtx-5090":
    "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/",
  "nvidia-geforce-rtx-5090-d":
    "https://www.nvidia.cn/geforce/graphics-cards/50-series/rtx-5090-d/",
  "nvidia-geforce-rtx-5090-d-v2":
    "https://www.nvidia.cn/geforce/graphics-cards/50-series/rtx-5090-d-v2/",
  "nvidia-rtx-pro-2000-blackwell":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-2000/",
  "nvidia-rtx-pro-4000-blackwell":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-4000/",
  "nvidia-rtx-pro-4000-blackwell-sff":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-4000/",
  "nvidia-rtx-pro-4500-blackwell":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-4500/",
  "nvidia-rtx-pro-5000-blackwell-48gb":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-5000/",
  "nvidia-rtx-pro-5000-blackwell-72gb":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-5000/",
  "nvidia-rtx-pro-5500-blackwell":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-5500/",
  "nvidia-rtx-pro-6000-blackwell-max-q":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000-max-q/",
  "nvidia-rtx-pro-6000-blackwell-server":
    "https://www.nvidia.com/en-us/data-center/rtx-pro-6000-blackwell-server-edition/",
  "nvidia-rtx-pro-6000-blackwell-workstation":
    "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000/",
};

const NVIDIA_LAUNCH_PRICES: Record<string, string> = {
  "nvidia-geforce-rtx-5050": "$249",
  "nvidia-geforce-rtx-5060": "$299",
  "nvidia-geforce-rtx-5060-ti-8gb": "$379",
  "nvidia-geforce-rtx-5060-ti-16gb": "$429",
  "nvidia-geforce-rtx-5070": "$549",
  "nvidia-geforce-rtx-5070-ti": "$749",
  "nvidia-geforce-rtx-5080": "$999",
  "nvidia-geforce-rtx-5090": "$1,999",
  "nvidia-geforce-rtx-5090-d": "¥16,499",
  "nvidia-geforce-rtx-5090-d-v2": "¥16,499",
};

const NVIDIA_DISPLAY_NAMES: Record<string, string> = {
  "nvidia-b200-sxm": "NVIDIA B200",
  "nvidia-b300-sxm": "NVIDIA B300",
  "nvidia-gb200-grace-blackwell-superchip": "NVIDIA GB200",
  "nvidia-gb300-grace-blackwell-ultra-superchip": "NVIDIA GB300",
  "nvidia-rtx-spark-n1x-laptop": "NVIDIA RTX Spark N1X Laptop 6144-core",
  "nvidia-rtx-spark-n1x-laptop-5120-core":
    "NVIDIA RTX Spark N1X Laptop 5120-core",
  "nvidia-jetson-agx-thor": "NVIDIA Jetson AGX Thor",
};

const NVIDIA_SORT_ORDER: Record<string, number> = {
  "nvidia-gb300-grace-blackwell-ultra-superchip": 1,
  "nvidia-gb200-grace-blackwell-superchip": 2,
  "nvidia-dgx-spark": 3,
  "nvidia-rtx-spark-n1x-desktop": 4,
  "nvidia-rtx-spark-n1x-laptop": 5,
  "nvidia-rtx-spark-n1x-laptop-5120-core": 6,
  "nvidia-jetson-agx-thor": 7,
  "nvidia-jetson-t5000": 8,
  "nvidia-jetson-t4000": 9,
};

const NVIDIA_CPU_CORES: Record<string, number> = {
  "nvidia-gb300-grace-blackwell-ultra-superchip": 72,
  "nvidia-gb200-grace-blackwell-superchip": 72,
  "nvidia-dgx-spark": 20,
  "nvidia-rtx-spark-n1x-desktop": 20,
  "nvidia-rtx-spark-n1x-laptop": 20,
  "nvidia-rtx-spark-n1x-laptop-5120-core": 18,
  "nvidia-jetson-agx-thor": 14,
  "nvidia-jetson-t5000": 14,
  "nvidia-jetson-t4000": 12,
};

const NVIDIA_FP4_DENSE_PFLOPS: Record<string, number> = {
  "nvidia-b200-sxm": 9,
  "nvidia-b300-sxm": 13.5,
  "nvidia-gb200-grace-blackwell-superchip": 20,
  "nvidia-gb300-grace-blackwell-ultra-superchip": 30,
  "nvidia-dgx-spark": 0.5,
  "nvidia-rtx-spark-n1x-laptop": 0.5,
  "nvidia-rtx-spark-n1x-laptop-5120-core": 0.4135,
  "nvidia-rtx-spark-n1x-desktop": 0.5,
  "nvidia-jetson-agx-thor": 1.035,
  "nvidia-jetson-t5000": 1.035,
  "nvidia-jetson-t4000": 0.6,
};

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

interface AsusSeriesSeed {
  series: string;
  dimensions: string;
  slotWidth: number;
  fanCount: number;
  interfaces: string;
}

const ASUS_SERIES_BY_MODEL: Record<string, readonly AsusSeriesSeed[]> = {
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

const AMD_STANDARD_INTERFACES = "3× DisplayPort 2.1a, 1× HDMI 2.1b";
const AMD_DUAL_INTERFACES = "2× DisplayPort 2.1a, 1× HDMI 2.1b";

const AMD_RDNA4_GPUS = [
  {
    slug: "amd-radeon-rx-9070-xt",
    name: "AMD Radeon RX 9070 XT",
    displayName: "AMD Radeon RX 9070 XT",
    officialUrl:
      "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070xt.html",
    launchPrice: "$599",
    sortOrder: 1,
    memoryBytes: 16 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 256,
    bandwidthGBps: 640,
    baseClockMHz: 2400,
    boostClockMHz: 2970,
    boardPowerW: 304,
    shaderCores: 4096,
    aiTops: 1557,
    rayTracingCores: 64,
  },
  {
    slug: "amd-radeon-rx-9070",
    name: "AMD Radeon RX 9070",
    displayName: "AMD Radeon RX 9070",
    officialUrl:
      "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070.html",
    launchPrice: "$549",
    sortOrder: 2,
    memoryBytes: 16 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 256,
    bandwidthGBps: 640,
    baseClockMHz: 2070,
    boostClockMHz: 2520,
    boardPowerW: 220,
    shaderCores: 3584,
    aiTops: 1165,
    rayTracingCores: 56,
  },
  {
    slug: "amd-radeon-rx-9070-gre",
    name: "AMD Radeon RX 9070 GRE",
    displayName: "AMD Radeon RX 9070 GRE",
    officialUrl:
      "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070-gre.html",
    launchPrice: "¥4,199",
    sortOrder: 3,
    memoryBytes: 12 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 192,
    bandwidthGBps: 432,
    baseClockMHz: 2220,
    boostClockMHz: 2790,
    boardPowerW: 220,
    shaderCores: 3072,
    aiTops: 1071,
    rayTracingCores: 48,
  },
  {
    slug: "amd-radeon-rx-9060-xt-16gb",
    name: "AMD Radeon RX 9060 XT 16GB",
    displayName: "AMD Radeon RX 9060 XT 16GB",
    officialUrl:
      "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9060xt.html",
    launchPrice: "$349",
    sortOrder: 4,
    memoryBytes: 16 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 128,
    bandwidthGBps: 320,
    baseClockMHz: 2530,
    boostClockMHz: 3130,
    boardPowerW: 160,
    shaderCores: 2048,
    aiTops: 821,
    rayTracingCores: 32,
  },
  {
    slug: "amd-radeon-rx-9060-xt-8gb",
    name: "AMD Radeon RX 9060 XT 8GB",
    displayName: "AMD Radeon RX 9060 XT 8GB",
    officialUrl:
      "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9060xt.html",
    launchPrice: "$299",
    sortOrder: 5,
    memoryBytes: 8 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 128,
    bandwidthGBps: 320,
    baseClockMHz: 2530,
    boostClockMHz: 3130,
    boardPowerW: 150,
    shaderCores: 2048,
    aiTops: 821,
    rayTracingCores: 32,
  },
  {
    slug: "amd-radeon-rx-9060",
    name: "AMD Radeon RX 9060",
    displayName: "AMD Radeon RX 9060",
    officialUrl:
      "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9060.html",
    launchPrice: null,
    sortOrder: 6,
    memoryBytes: 8 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 128,
    bandwidthGBps: 288,
    baseClockMHz: 2400,
    boostClockMHz: 2990,
    boardPowerW: 132,
    shaderCores: 1792,
    aiTops: 686,
    rayTracingCores: 28,
  },
  {
    slug: "amd-radeon-ai-pro-r9700",
    name: "AMD Radeon AI PRO R9700",
    displayName: "AMD Radeon AI PRO R9700",
    officialUrl:
      "https://www.amd.com/en/products/graphics/workstations/radeon-ai-pro/ai-9000-series/amd-radeon-ai-pro-r9700.html",
    launchPrice: "$1,299",
    sortOrder: 1,
    memoryBytes: 32 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 256,
    bandwidthGBps: 640,
    baseClockMHz: 2350,
    boostClockMHz: 2920,
    boardPowerW: 300,
    shaderCores: 4096,
    aiTops: 1531,
    rayTracingCores: 64,
  },
] as const;

const INTEL_XE2_GPUS = [
  {
    slug: "intel-arc-b580",
    name: "Intel Arc B580",
    displayName: "Intel Arc B580",
    officialUrl:
      "https://www.intel.com/content/www/us/en/products/sku/241598/intel-arc-b580-graphics/specifications.html",
    launchPrice: "$249",
    sortOrder: 1,
    memoryBytes: 12 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 192,
    bandwidthGBps: 456,
    baseClockMHz: 2670,
    boostClockMHz: 2850,
    boardPowerW: 190,
    shaderCores: 2560,
    aiTops: 233,
    rayTracingCores: 20,
  },
  {
    slug: "intel-arc-b570",
    name: "Intel Arc B570",
    displayName: "Intel Arc B570",
    officialUrl:
      "https://www.intel.com/content/www/us/en/products/sku/241599/intel-arc-b570-graphics/specifications.html",
    launchPrice: "$219",
    sortOrder: 2,
    memoryBytes: 10 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 160,
    bandwidthGBps: 380,
    baseClockMHz: 2500,
    boostClockMHz: 2750,
    boardPowerW: 150,
    shaderCores: 2304,
    aiTops: 203,
    rayTracingCores: 18,
  },
  {
    slug: "intel-arc-pro-b70",
    name: "Intel Arc Pro B70",
    displayName: "Intel Arc Pro B70",
    officialUrl:
      "https://www.intel.com/content/www/us/en/products/docs/discrete-gpus/arc/workstations/b-series/overview.html",
    launchPrice: null,
    sortOrder: 1,
    memoryBytes: 32 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 256,
    bandwidthGBps: 608,
    baseClockMHz: 2280,
    boostClockMHz: 2800,
    boardPowerW: 230,
    shaderCores: 4096,
    aiTops: 367,
    rayTracingCores: 32,
  },
  {
    slug: "intel-arc-pro-b65",
    name: "Intel Arc Pro B65",
    displayName: "Intel Arc Pro B65",
    officialUrl:
      "https://www.intel.com/content/www/us/en/products/docs/discrete-gpus/arc/workstations/b-series/overview.html",
    launchPrice: null,
    sortOrder: 2,
    memoryBytes: 32 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 256,
    bandwidthGBps: 608,
    baseClockMHz: 2000,
    boostClockMHz: 2400,
    boardPowerW: 200,
    shaderCores: 2560,
    aiTops: 197,
    rayTracingCores: 20,
  },
  {
    slug: "intel-arc-pro-b60",
    name: "Intel Arc Pro B60",
    displayName: "Intel Arc Pro B60",
    officialUrl:
      "https://www.intel.com/content/www/us/en/products/docs/discrete-gpus/arc/workstations/b-series/overview.html",
    launchPrice: "$500",
    sortOrder: 3,
    memoryBytes: 24 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 192,
    bandwidthGBps: 456,
    baseClockMHz: 2000,
    boostClockMHz: 2400,
    boardPowerW: 200,
    shaderCores: 2560,
    aiTops: 197,
    rayTracingCores: 20,
  },
  {
    slug: "intel-arc-pro-b50",
    name: "Intel Arc Pro B50",
    displayName: "Intel Arc Pro B50",
    officialUrl:
      "https://www.intel.com/content/www/us/en/products/docs/discrete-gpus/arc/workstations/b-series/overview.html",
    launchPrice: "$299",
    sortOrder: 4,
    memoryBytes: 16 * 1024 * 1024 * 1024,
    memoryType: "GDDR6",
    busWidthBits: 128,
    bandwidthGBps: 224,
    baseClockMHz: 1700,
    boostClockMHz: 2600,
    boardPowerW: 70,
    shaderCores: 2048,
    aiTops: 170,
    rayTracingCores: 16,
  },
] as const;

const AMD_ASUS_MODEL_LABELS: Record<string, string> = {
  "amd-radeon-rx-9070-xt": "Radeon RX 9070 XT",
  "amd-radeon-rx-9070": "Radeon RX 9070",
  "amd-radeon-rx-9070-gre": "Radeon RX 9070 GRE",
  "amd-radeon-rx-9060-xt-16gb": "Radeon RX 9060 XT 16GB",
  "amd-radeon-rx-9060-xt-8gb": "Radeon RX 9060 XT 8GB",
};

const AMD_ASUS_PRODUCT_URLS: Record<string, Record<string, string>> = {
  "amd-radeon-rx-9070-xt": {
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rx9070xt-o16g-gaming/",
    PRIME:
      "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rx9070xt-o16g/",
  },
  "amd-radeon-rx-9070": {
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rx9070-o16g-gaming/",
    PRIME:
      "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rx9070-o16g/",
  },
  "amd-radeon-rx-9070-gre": {
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/",
    PRIME: "https://www.asus.com/motherboards-components/graphics-cards/prime/",
  },
  "amd-radeon-rx-9060-xt-16gb": {
    "TUF Gaming":
      "https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rx9060xt-o16g-gaming/",
    PRIME:
      "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rx9060xt-o16g/",
    Dual: "https://www.asus.com/motherboards-components/graphics-cards/dual/dual-rx9060xt-16g/",
  },
  "amd-radeon-rx-9060-xt-8gb": {
    PRIME:
      "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rx9060xt-o8g/",
    Dual: "https://www.asus.com/motherboards-components/graphics-cards/dual/dual-rx9060xt-8g/",
  },
};

const AMD_ASUS_VARIANTS_BY_SLUG: Record<
  string,
  Array<{
    series: string;
    dimensions: string;
    slotWidth: number;
    fanCount: number;
    interfaces: string;
  }>
> = {
  "amd-radeon-rx-9070-xt": [
    {
      series: "TUF Gaming",
      dimensions: "330 × 140 × 62.5 mm",
      slotWidth: 3.125,
      fanCount: 3,
      interfaces: AMD_STANDARD_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "312 × 130 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: AMD_STANDARD_INTERFACES,
    },
  ],
  "amd-radeon-rx-9070": [
    {
      series: "TUF Gaming",
      dimensions: "330 × 140 × 62.5 mm",
      slotWidth: 3.125,
      fanCount: 3,
      interfaces: AMD_STANDARD_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "312 × 130 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: AMD_STANDARD_INTERFACES,
    },
  ],
  "amd-radeon-rx-9070-gre": [
    {
      series: "TUF Gaming",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: AMD_STANDARD_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: AMD_STANDARD_INTERFACES,
    },
  ],
  "amd-radeon-rx-9060-xt-16gb": [
    {
      series: "TUF Gaming",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: AMD_DUAL_INTERFACES,
    },
    {
      series: "PRIME",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: AMD_DUAL_INTERFACES,
    },
    {
      series: "Dual",
      dimensions: "202 × 120 × 49 mm",
      slotWidth: 2.5,
      fanCount: 2,
      interfaces: AMD_DUAL_INTERFACES,
    },
  ],
  "amd-radeon-rx-9060-xt-8gb": [
    {
      series: "PRIME",
      dimensions: "304 × 126 × 50 mm",
      slotWidth: 2.5,
      fanCount: 3,
      interfaces: AMD_DUAL_INTERFACES,
    },
    {
      series: "Dual",
      dimensions: "202 × 120 × 49 mm",
      slotWidth: 2.5,
      fanCount: 2,
      interfaces: AMD_DUAL_INTERFACES,
    },
  ],
};

const AMD_RYZEN_9000_DESKTOP_CPUS = [
  {
    slug: "amd-ryzen-9-9950x3d2-dual-edition",
    model: "Ryzen 9 9950X3D2 Dual Edition",
    series: "Ryzen 9",
    totalCores: 16,
    pCores: 16,
    eCores: 0,
    threads: 32,
    maxTurboGhz: 5.6,
    baseClockGhz: 4.3,
    l3CacheMb: 192,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 200,
    maxTurboPowerW: 230,
    launchPriceUsd: 899,
  },
  {
    slug: "amd-ryzen-9-9950x3d",
    model: "Ryzen 9 9950X3D",
    series: "Ryzen 9",
    totalCores: 16,
    pCores: 16,
    eCores: 0,
    threads: 32,
    maxTurboGhz: 5.7,
    baseClockGhz: 4.3,
    l3CacheMb: 128,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 170,
    maxTurboPowerW: 200,
    launchPriceUsd: 699,
  },
  {
    slug: "amd-ryzen-9-9950x",
    model: "Ryzen 9 9950X",
    series: "Ryzen 9",
    totalCores: 16,
    pCores: 16,
    eCores: 0,
    threads: 32,
    maxTurboGhz: 5.7,
    baseClockGhz: 4.3,
    l3CacheMb: 64,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 170,
    maxTurboPowerW: 200,
    launchPriceUsd: 649,
  },
  {
    slug: "amd-ryzen-9-9900x3d",
    model: "Ryzen 9 9900X3D",
    series: "Ryzen 9",
    totalCores: 12,
    pCores: 12,
    eCores: 0,
    threads: 24,
    maxTurboGhz: 5.5,
    baseClockGhz: 4.4,
    l3CacheMb: 128,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 120,
    maxTurboPowerW: 162,
    launchPriceUsd: 599,
  },
  {
    slug: "amd-ryzen-9-9900x",
    model: "Ryzen 9 9900X",
    series: "Ryzen 9",
    totalCores: 12,
    pCores: 12,
    eCores: 0,
    threads: 24,
    maxTurboGhz: 5.6,
    baseClockGhz: 4.4,
    l3CacheMb: 64,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 120,
    maxTurboPowerW: 162,
    launchPriceUsd: 499,
  },
  {
    slug: "amd-ryzen-7-9850x3d",
    model: "Ryzen 7 9850X3D",
    series: "Ryzen 7",
    totalCores: 8,
    pCores: 8,
    eCores: 0,
    threads: 16,
    maxTurboGhz: 5.6,
    baseClockGhz: 4.7,
    l3CacheMb: 96,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 120,
    maxTurboPowerW: 162,
    launchPriceUsd: 499,
  },
  {
    slug: "amd-ryzen-7-9800x3d",
    model: "Ryzen 7 9800X3D",
    series: "Ryzen 7",
    totalCores: 8,
    pCores: 8,
    eCores: 0,
    threads: 16,
    maxTurboGhz: 5.2,
    baseClockGhz: 4.7,
    l3CacheMb: 96,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 120,
    maxTurboPowerW: 162,
    launchPriceUsd: 479,
  },
  {
    slug: "amd-ryzen-7-9700x",
    model: "Ryzen 7 9700X",
    series: "Ryzen 7",
    totalCores: 8,
    pCores: 8,
    eCores: 0,
    threads: 16,
    maxTurboGhz: 5.5,
    baseClockGhz: 3.8,
    l3CacheMb: 32,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 65,
    maxTurboPowerW: 88,
    launchPriceUsd: 359,
  },
  {
    slug: "amd-ryzen-7-9700f",
    model: "Ryzen 7 9700F",
    series: "Ryzen 7",
    totalCores: 8,
    pCores: 8,
    eCores: 0,
    threads: 16,
    maxTurboGhz: 5.5,
    baseClockGhz: 3.8,
    l3CacheMb: 32,
    integratedGpu: null,
    npuTops: 0,
    basePowerW: 65,
    maxTurboPowerW: 88,
    launchPriceUsd: null,
  },
  {
    slug: "amd-ryzen-5-9600x",
    model: "Ryzen 5 9600X",
    series: "Ryzen 5",
    totalCores: 6,
    pCores: 6,
    eCores: 0,
    threads: 12,
    maxTurboGhz: 5.4,
    baseClockGhz: 3.9,
    l3CacheMb: 32,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 65,
    maxTurboPowerW: 88,
    launchPriceUsd: 279,
  },
  {
    slug: "amd-ryzen-5-9600",
    model: "Ryzen 5 9600",
    series: "Ryzen 5",
    totalCores: 6,
    pCores: 6,
    eCores: 0,
    threads: 12,
    maxTurboGhz: 5.2,
    baseClockGhz: 3.8,
    l3CacheMb: 32,
    integratedGpu: "AMD Radeon Graphics (2 CU)",
    npuTops: 0,
    basePowerW: 65,
    maxTurboPowerW: 88,
    launchPriceUsd: null,
  },
  {
    slug: "amd-ryzen-5-9500f",
    model: "Ryzen 5 9500F",
    series: "Ryzen 5",
    totalCores: 6,
    pCores: 6,
    eCores: 0,
    threads: 12,
    maxTurboGhz: 5.0,
    baseClockGhz: 3.8,
    l3CacheMb: 32,
    integratedGpu: null,
    npuTops: 0,
    basePowerW: 65,
    maxTurboPowerW: 88,
    launchPriceUsd: null,
  },
] as const;

const INTEL_15TH_GEN_DESKTOP_CPUS = [
  {
    slug: "intel-core-ultra-9-285k",
    model: "Core Ultra 9 285K",
    series: "Core Ultra 9",
    totalCores: 24,
    pCores: 8,
    eCores: 16,
    threads: 24,
    maxTurboGhz: 5.7,
    baseClockGhz: 3.7,
    l3CacheMb: 36,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 250,
    launchPriceUsd: 589,
  },
  {
    slug: "intel-core-ultra-9-285",
    model: "Core Ultra 9 285",
    series: "Core Ultra 9",
    totalCores: 24,
    pCores: 8,
    eCores: 16,
    threads: 24,
    maxTurboGhz: 5.6,
    baseClockGhz: 2.5,
    l3CacheMb: 36,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 65,
    maxTurboPowerW: 182,
    launchPriceUsd: 549,
  },
  {
    slug: "intel-core-ultra-9-285t",
    model: "Core Ultra 9 285T",
    series: "Core Ultra 9",
    totalCores: 24,
    pCores: 8,
    eCores: 16,
    threads: 24,
    maxTurboGhz: 5.4,
    baseClockGhz: 1.4,
    l3CacheMb: 36,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 35,
    maxTurboPowerW: 112,
    launchPriceUsd: 549,
  },
  {
    slug: "intel-core-ultra-7-270k-plus",
    model: "Core Ultra 7 270K Plus",
    series: "Core Ultra 7",
    totalCores: 24,
    pCores: 8,
    eCores: 16,
    threads: 24,
    maxTurboGhz: 5.5,
    baseClockGhz: 3.7,
    l3CacheMb: 36,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 250,
    launchPriceUsd: 299,
  },
  {
    slug: "intel-core-ultra-7-265k",
    model: "Core Ultra 7 265K",
    series: "Core Ultra 7",
    totalCores: 20,
    pCores: 8,
    eCores: 12,
    threads: 20,
    maxTurboGhz: 5.5,
    baseClockGhz: 3.9,
    l3CacheMb: 30,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 250,
    launchPriceUsd: 394,
  },
  {
    slug: "intel-core-ultra-7-265kf",
    model: "Core Ultra 7 265KF",
    series: "Core Ultra 7",
    totalCores: 20,
    pCores: 8,
    eCores: 12,
    threads: 20,
    maxTurboGhz: 5.5,
    baseClockGhz: 3.9,
    l3CacheMb: 30,
    integratedGpu: null,
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 250,
    launchPriceUsd: 379,
  },
  {
    slug: "intel-core-ultra-7-265",
    model: "Core Ultra 7 265",
    series: "Core Ultra 7",
    totalCores: 20,
    pCores: 8,
    eCores: 12,
    threads: 20,
    maxTurboGhz: 5.3,
    baseClockGhz: 2.4,
    l3CacheMb: 30,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 65,
    maxTurboPowerW: 182,
    launchPriceUsd: 384,
  },
  {
    slug: "intel-core-ultra-7-265f",
    model: "Core Ultra 7 265F",
    series: "Core Ultra 7",
    totalCores: 20,
    pCores: 8,
    eCores: 12,
    threads: 20,
    maxTurboGhz: 5.3,
    baseClockGhz: 2.4,
    l3CacheMb: 30,
    integratedGpu: null,
    npuTops: 13,
    basePowerW: 65,
    maxTurboPowerW: 182,
    launchPriceUsd: 369,
  },
  {
    slug: "intel-core-ultra-7-265t",
    model: "Core Ultra 7 265T",
    series: "Core Ultra 7",
    totalCores: 20,
    pCores: 8,
    eCores: 12,
    threads: 20,
    maxTurboGhz: 5.3,
    baseClockGhz: 1.5,
    l3CacheMb: 30,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 35,
    maxTurboPowerW: 112,
    launchPriceUsd: 384,
  },
  {
    slug: "intel-core-ultra-7-260k",
    model: "Core Ultra 7 260K",
    series: "Core Ultra 7",
    totalCores: 20,
    pCores: 8,
    eCores: 12,
    threads: 20,
    maxTurboGhz: 5.4,
    baseClockGhz: 3.9,
    l3CacheMb: 30,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 250,
    launchPriceUsd: null,
  },
  {
    slug: "intel-core-ultra-5-250k-plus",
    model: "Core Ultra 5 250K Plus",
    series: "Core Ultra 5",
    totalCores: 18,
    pCores: 6,
    eCores: 12,
    threads: 18,
    maxTurboGhz: 5.3,
    baseClockGhz: 4.2,
    l3CacheMb: 30,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 159,
    launchPriceUsd: 199,
  },
  {
    slug: "intel-core-ultra-5-250kf-plus",
    model: "Core Ultra 5 250KF Plus",
    series: "Core Ultra 5",
    totalCores: 18,
    pCores: 6,
    eCores: 12,
    threads: 18,
    maxTurboGhz: 5.3,
    baseClockGhz: 4.2,
    l3CacheMb: 30,
    integratedGpu: null,
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 159,
    launchPriceUsd: 184,
  },
  {
    slug: "intel-core-ultra-5-245k",
    model: "Core Ultra 5 245K",
    series: "Core Ultra 5",
    totalCores: 14,
    pCores: 6,
    eCores: 8,
    threads: 14,
    maxTurboGhz: 5.2,
    baseClockGhz: 4.2,
    l3CacheMb: 24,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 159,
    launchPriceUsd: 309,
  },
  {
    slug: "intel-core-ultra-5-245kf",
    model: "Core Ultra 5 245KF",
    series: "Core Ultra 5",
    totalCores: 14,
    pCores: 6,
    eCores: 8,
    threads: 14,
    maxTurboGhz: 5.2,
    baseClockGhz: 4.2,
    l3CacheMb: 24,
    integratedGpu: null,
    npuTops: 13,
    basePowerW: 125,
    maxTurboPowerW: 159,
    launchPriceUsd: 294,
  },
  {
    slug: "intel-core-ultra-5-245",
    model: "Core Ultra 5 245",
    series: "Core Ultra 5",
    totalCores: 14,
    pCores: 6,
    eCores: 8,
    threads: 14,
    maxTurboGhz: 5.1,
    baseClockGhz: 3.5,
    l3CacheMb: 24,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 65,
    maxTurboPowerW: 121,
    launchPriceUsd: 270,
  },
  {
    slug: "intel-core-ultra-5-245t",
    model: "Core Ultra 5 245T",
    series: "Core Ultra 5",
    totalCores: 14,
    pCores: 6,
    eCores: 8,
    threads: 14,
    maxTurboGhz: 5.1,
    baseClockGhz: 2.2,
    l3CacheMb: 24,
    integratedGpu: "Intel Graphics (4 Xe)",
    npuTops: 13,
    basePowerW: 35,
    maxTurboPowerW: 114,
    launchPriceUsd: 270,
  },
  {
    slug: "intel-core-ultra-5-235",
    model: "Core Ultra 5 235",
    series: "Core Ultra 5",
    totalCores: 14,
    pCores: 6,
    eCores: 8,
    threads: 14,
    maxTurboGhz: 5.0,
    baseClockGhz: 3.4,
    l3CacheMb: 24,
    integratedGpu: "Intel Graphics (3 Xe)",
    npuTops: 13,
    basePowerW: 65,
    maxTurboPowerW: 121,
    launchPriceUsd: 247,
  },
  {
    slug: "intel-core-ultra-5-235t",
    model: "Core Ultra 5 235T",
    series: "Core Ultra 5",
    totalCores: 14,
    pCores: 6,
    eCores: 8,
    threads: 14,
    maxTurboGhz: 5.0,
    baseClockGhz: 2.2,
    l3CacheMb: 24,
    integratedGpu: "Intel Graphics (3 Xe)",
    npuTops: 13,
    basePowerW: 35,
    maxTurboPowerW: 114,
    launchPriceUsd: 247,
  },
  {
    slug: "intel-core-ultra-5-225",
    model: "Core Ultra 5 225",
    series: "Core Ultra 5",
    totalCores: 10,
    pCores: 6,
    eCores: 4,
    threads: 10,
    maxTurboGhz: 4.9,
    baseClockGhz: 3.3,
    l3CacheMb: 20,
    integratedGpu: "Intel Graphics (2 Xe)",
    npuTops: 13,
    basePowerW: 65,
    maxTurboPowerW: 121,
    launchPriceUsd: 236,
  },
  {
    slug: "intel-core-ultra-5-225f",
    model: "Core Ultra 5 225F",
    series: "Core Ultra 5",
    totalCores: 10,
    pCores: 6,
    eCores: 4,
    threads: 10,
    maxTurboGhz: 4.9,
    baseClockGhz: 3.3,
    l3CacheMb: 20,
    integratedGpu: null,
    npuTops: 13,
    basePowerW: 65,
    maxTurboPowerW: 121,
    launchPriceUsd: 221,
  },
  {
    slug: "intel-core-ultra-5-225t",
    model: "Core Ultra 5 225T",
    series: "Core Ultra 5",
    totalCores: 10,
    pCores: 6,
    eCores: 4,
    threads: 10,
    maxTurboGhz: 4.9,
    baseClockGhz: 2.5,
    l3CacheMb: 20,
    integratedGpu: "Intel Graphics (2 Xe)",
    npuTops: 13,
    basePowerW: 35,
    maxTurboPowerW: 114,
    launchPriceUsd: 236,
  },
] as const;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function main() {
  const { db, close } = createDatabase(process.env.DATABASE_URL ?? "");
  try {
    // 1. Update NVIDIA hardware metadata and GPU extra specs
    const existingHardware = await db.select().from(hardware);
    const hardwareBySlug = new Map(existingHardware.map((h) => [h.slug, h]));

    let updatedNvidiaCount = 0;
    let upsertedVariantsCount = 0;

    for (const [slug, hw] of hardwareBySlug) {
      const officialUrl = NVIDIA_PRODUCT_URLS[slug] ?? null;
      const launchPrice = NVIDIA_LAUNCH_PRICES[slug] ?? null;
      const displayName = NVIDIA_DISPLAY_NAMES[slug] ?? null;
      const sortOrder = NVIDIA_SORT_ORDER[slug] ?? null;

      if (
        officialUrl !== null ||
        launchPrice !== null ||
        displayName !== null ||
        sortOrder !== null
      ) {
        await db
          .update(hardware)
          .set({
            officialUrl: officialUrl ?? hw.officialUrl,
            launchPrice: launchPrice ?? hw.launchPrice,
            displayName: displayName ?? hw.displayName,
            sortOrder: sortOrder ?? hw.sortOrder,
            updatedAt: new Date(),
          })
          .where(eq(hardware.id, hw.id));
        updatedNvidiaCount += 1;
      }

      const cpuCores = NVIDIA_CPU_CORES[slug] ?? null;
      const fp4DensePflops = NVIDIA_FP4_DENSE_PFLOPS[slug] ?? null;
      if (cpuCores !== null || fp4DensePflops !== null) {
        await db
          .update(gpuSpecs)
          .set({
            ...(cpuCores !== null ? { cpuCores } : {}),
            ...(fp4DensePflops !== null ? { fp4DensePflops } : {}),
            updatedAt: new Date(),
          })
          .where(eq(gpuSpecs.hardwareId, hw.id));
      }

      // 2. Upsert ASUS board partner variants
      const asusList = ASUS_SERIES_BY_MODEL[slug];
      const modelLabel = ASUS_MODEL_LABELS[slug];
      if (asusList && modelLabel) {
        for (let i = 0; i < asusList.length; i++) {
          const item = asusList[i];
          if (!item) continue;
          const variantSlug = `asus-${slugify(item.series)}-${slug}`;
          const url =
            ASUS_PRODUCT_URLS[slug]?.[item.series] ??
            "https://www.asus.com/motherboards-components/graphics-cards/all-series/";
          await db
            .insert(hardwarePartnerVariants)
            .values({
              id: crypto.randomUUID(),
              hardwareId: hw.id,
              brand: "ASUS",
              slug: variantSlug,
              series: item.series,
              chineseName: SERIES_CHINESE_NAMES[item.series] ?? null,
              productName: `${item.series} ${modelLabel}`,
              dimensions: item.dimensions,
              slotWidth: item.slotWidth,
              fanCount: item.fanCount,
              interfaces: item.interfaces,
              url,
              sortOrder: i,
            })
            .onConflictDoUpdate({
              target: hardwarePartnerVariants.slug,
              set: {
                series: item.series,
                chineseName: SERIES_CHINESE_NAMES[item.series] ?? null,
                productName: `${item.series} ${modelLabel}`,
                dimensions: item.dimensions,
                slotWidth: item.slotWidth,
                fanCount: item.fanCount,
                interfaces: item.interfaces,
                url,
                sortOrder: i,
                updatedAt: new Date(),
              },
            });
          upsertedVariantsCount += 1;
        }
      }
    }

    // 3. Upsert Intel manufacturer, Arrow Lake-S architecture, and 21 Intel CPUs
    let [intelManufacturer] = await db
      .select()
      .from(manufacturers)
      .where(eq(manufacturers.slug, "intel"));

    if (!intelManufacturer) {
      const [inserted] = await db
        .insert(manufacturers)
        .values({
          id: crypto.randomUUID(),
          name: "Intel",
          slug: "intel",
        })
        .returning();
      if (!inserted) throw new Error("Failed to insert Intel manufacturer");
      intelManufacturer = inserted;
    }

    let [arrowLakeArch] = await db
      .select()
      .from(architectures)
      .where(eq(architectures.slug, "arrow-lake-s"));

    if (!arrowLakeArch) {
      const [inserted] = await db
        .insert(architectures)
        .values({
          id: crypto.randomUUID(),
          name: "Arrow Lake-S",
          slug: "arrow-lake-s",
          manufacturerId: intelManufacturer.id,
        })
        .returning();
      if (!inserted)
        throw new Error("Failed to insert Arrow Lake-S architecture");
      arrowLakeArch = inserted;
    }

    let upsertedIntelCpusCount = 0;
    for (let i = 0; i < INTEL_15TH_GEN_DESKTOP_CPUS.length; i++) {
      const cpu = INTEL_15TH_GEN_DESKTOP_CPUS[i];
      if (!cpu) continue;

      let [hwRow] = await db
        .select()
        .from(hardware)
        .where(eq(hardware.slug, cpu.slug));

      if (!hwRow) {
        const [inserted] = await db
          .insert(hardware)
          .values({
            id: crypto.randomUUID(),
            name: cpu.model,
            slug: cpu.slug,
            manufacturerId: intelManufacturer.id,
            kind: "cpu",
            launchPrice:
              cpu.launchPriceUsd !== null ? `$${cpu.launchPriceUsd}` : null,
            sortOrder: i + 1,
          })
          .returning();
        if (!inserted) throw new Error(`Failed to insert CPU ${cpu.slug}`);
        hwRow = inserted;
      } else {
        await db
          .update(hardware)
          .set({
            name: cpu.model,
            launchPrice:
              cpu.launchPriceUsd !== null ? `$${cpu.launchPriceUsd}` : null,
            sortOrder: i + 1,
            updatedAt: new Date(),
          })
          .where(eq(hardware.id, hwRow.id));
      }

      await db
        .insert(cpuSpecs)
        .values({
          hardwareId: hwRow.id,
          hardwareKind: "cpu",
          architectureId: arrowLakeArch.id,
          series: cpu.series,
          socket: "LGA 1851",
          processNode: "TSMC N3B",
          memorySupport: "DDR5-6400",
          totalCores: cpu.totalCores,
          pCores: cpu.pCores,
          eCores: cpu.eCores,
          threads: cpu.threads,
          baseClockGhz: cpu.baseClockGhz,
          maxTurboGhz: cpu.maxTurboGhz,
          l3CacheMb: cpu.l3CacheMb,
          integratedGpu: cpu.integratedGpu,
          npuTops: cpu.npuTops,
          basePowerW: cpu.basePowerW,
          maxTurboPowerW: cpu.maxTurboPowerW,
          launchPriceUsd: cpu.launchPriceUsd,
        })
        .onConflictDoUpdate({
          target: cpuSpecs.hardwareId,
          set: {
            architectureId: arrowLakeArch.id,
            series: cpu.series,
            socket: "LGA 1851",
            processNode: "TSMC N3B",
            memorySupport: "DDR5-6400",
            totalCores: cpu.totalCores,
            pCores: cpu.pCores,
            eCores: cpu.eCores,
            threads: cpu.threads,
            baseClockGhz: cpu.baseClockGhz,
            maxTurboGhz: cpu.maxTurboGhz,
            l3CacheMb: cpu.l3CacheMb,
            integratedGpu: cpu.integratedGpu,
            npuTops: cpu.npuTops,
            basePowerW: cpu.basePowerW,
            maxTurboPowerW: cpu.maxTurboPowerW,
            launchPriceUsd: cpu.launchPriceUsd,
            updatedAt: new Date(),
          },
        });

      upsertedIntelCpusCount += 1;
    }

    // 4. Upsert AMD manufacturer, Zen 5 architecture, and Ryzen 9000 desktop CPUs
    let [amdManufacturer] = await db
      .select()
      .from(manufacturers)
      .where(eq(manufacturers.slug, "amd"));

    if (!amdManufacturer) {
      const [inserted] = await db
        .insert(manufacturers)
        .values({
          id: crypto.randomUUID(),
          name: "AMD",
          slug: "amd",
        })
        .returning();
      if (!inserted) throw new Error("Failed to insert AMD manufacturer");
      amdManufacturer = inserted;
    }

    let [zen5Arch] = await db
      .select()
      .from(architectures)
      .where(eq(architectures.slug, "zen-5"));

    if (!zen5Arch) {
      const [inserted] = await db
        .insert(architectures)
        .values({
          id: crypto.randomUUID(),
          name: "Zen 5",
          slug: "zen-5",
          manufacturerId: amdManufacturer.id,
        })
        .returning();
      if (!inserted) throw new Error("Failed to insert Zen 5 architecture");
      zen5Arch = inserted;
    }

    let upsertedAmdCpusCount = 0;
    for (let i = 0; i < AMD_RYZEN_9000_DESKTOP_CPUS.length; i++) {
      const cpu = AMD_RYZEN_9000_DESKTOP_CPUS[i];
      if (!cpu) continue;

      let [hwRow] = await db
        .select()
        .from(hardware)
        .where(eq(hardware.slug, cpu.slug));

      if (!hwRow) {
        const [inserted] = await db
          .insert(hardware)
          .values({
            id: crypto.randomUUID(),
            name: cpu.model,
            slug: cpu.slug,
            manufacturerId: amdManufacturer.id,
            kind: "cpu",
            launchPrice:
              cpu.launchPriceUsd !== null ? `$${cpu.launchPriceUsd}` : null,
            sortOrder: i + 1,
          })
          .returning();
        if (!inserted) throw new Error(`Failed to insert CPU ${cpu.slug}`);
        hwRow = inserted;
      } else {
        await db
          .update(hardware)
          .set({
            name: cpu.model,
            launchPrice:
              cpu.launchPriceUsd !== null ? `$${cpu.launchPriceUsd}` : null,
            sortOrder: i + 1,
            updatedAt: new Date(),
          })
          .where(eq(hardware.id, hwRow.id));
      }

      await db
        .insert(cpuSpecs)
        .values({
          hardwareId: hwRow.id,
          hardwareKind: "cpu",
          architectureId: zen5Arch.id,
          series: cpu.series,
          socket: "AM5",
          processNode: "TSMC 4nm FinFET",
          memorySupport: "DDR5-5600",
          totalCores: cpu.totalCores,
          pCores: cpu.pCores,
          eCores: cpu.eCores,
          threads: cpu.threads,
          baseClockGhz: cpu.baseClockGhz,
          maxTurboGhz: cpu.maxTurboGhz,
          l3CacheMb: cpu.l3CacheMb,
          integratedGpu: cpu.integratedGpu,
          npuTops: cpu.npuTops,
          basePowerW: cpu.basePowerW,
          maxTurboPowerW: cpu.maxTurboPowerW,
          launchPriceUsd: cpu.launchPriceUsd,
        })
        .onConflictDoUpdate({
          target: cpuSpecs.hardwareId,
          set: {
            architectureId: zen5Arch.id,
            series: cpu.series,
            socket: "AM5",
            processNode: "TSMC 4nm FinFET",
            memorySupport: "DDR5-5600",
            totalCores: cpu.totalCores,
            pCores: cpu.pCores,
            eCores: cpu.eCores,
            threads: cpu.threads,
            baseClockGhz: cpu.baseClockGhz,
            maxTurboGhz: cpu.maxTurboGhz,
            l3CacheMb: cpu.l3CacheMb,
            integratedGpu: cpu.integratedGpu,
            npuTops: cpu.npuTops,
            basePowerW: cpu.basePowerW,
            maxTurboPowerW: cpu.maxTurboPowerW,
            launchPriceUsd: cpu.launchPriceUsd,
            updatedAt: new Date(),
          },
        });

      upsertedAmdCpusCount += 1;
    }

    // 5. Upsert RDNA 4 architecture, AMD Radeon RX 9000 & AI PRO R9000 GPUs, and ASUS variants
    let [rdna4Arch] = await db
      .select()
      .from(architectures)
      .where(eq(architectures.slug, "rdna-4"));

    if (!rdna4Arch) {
      const [inserted] = await db
        .insert(architectures)
        .values({
          id: crypto.randomUUID(),
          name: "RDNA 4",
          slug: "rdna-4",
          manufacturerId: amdManufacturer.id,
        })
        .returning();
      if (!inserted) throw new Error("Failed to insert RDNA 4 architecture");
      rdna4Arch = inserted;
    }

    let upsertedAmdGpusCount = 0;
    let upsertedAmdAsusVariantsCount = 0;
    for (const gpu of AMD_RDNA4_GPUS) {
      let [hwRow] = await db
        .select()
        .from(hardware)
        .where(eq(hardware.slug, gpu.slug));

      if (!hwRow) {
        const [inserted] = await db
          .insert(hardware)
          .values({
            id: crypto.randomUUID(),
            name: gpu.name,
            displayName: gpu.displayName,
            slug: gpu.slug,
            manufacturerId: amdManufacturer.id,
            kind: "gpu",
            officialUrl: gpu.officialUrl,
            launchPrice: gpu.launchPrice,
            sortOrder: gpu.sortOrder,
          })
          .returning();
        if (!inserted) throw new Error(`Failed to insert GPU ${gpu.slug}`);
        hwRow = inserted;
      } else {
        await db
          .update(hardware)
          .set({
            name: gpu.name,
            displayName: gpu.displayName,
            officialUrl: gpu.officialUrl,
            launchPrice: gpu.launchPrice,
            sortOrder: gpu.sortOrder,
            updatedAt: new Date(),
          })
          .where(eq(hardware.id, hwRow.id));
      }

      await db
        .insert(gpuSpecs)
        .values({
          hardwareId: hwRow.id,
          hardwareKind: "gpu",
          architectureId: rdna4Arch.id,
          memoryBytes: gpu.memoryBytes,
          memoryType: gpu.memoryType,
          busWidthBits: gpu.busWidthBits,
          bandwidthGBps: gpu.bandwidthGBps,
          baseClockMHz: gpu.baseClockMHz,
          boostClockMHz: gpu.boostClockMHz,
          boardPowerW: gpu.boardPowerW,
          shaderCores: gpu.shaderCores,
          aiTops: gpu.aiTops,
          rayTracingCores: gpu.rayTracingCores,
        })
        .onConflictDoUpdate({
          target: gpuSpecs.hardwareId,
          set: {
            architectureId: rdna4Arch.id,
            memoryBytes: gpu.memoryBytes,
            memoryType: gpu.memoryType,
            busWidthBits: gpu.busWidthBits,
            bandwidthGBps: gpu.bandwidthGBps,
            baseClockMHz: gpu.baseClockMHz,
            boostClockMHz: gpu.boostClockMHz,
            boardPowerW: gpu.boardPowerW,
            shaderCores: gpu.shaderCores,
            aiTops: gpu.aiTops,
            rayTracingCores: gpu.rayTracingCores,
            updatedAt: new Date(),
          },
        });

      upsertedAmdGpusCount += 1;

      const variants = AMD_ASUS_VARIANTS_BY_SLUG[gpu.slug];
      if (variants) {
        const modelLabel = AMD_ASUS_MODEL_LABELS[gpu.slug] ?? gpu.name;
        for (let i = 0; i < variants.length; i++) {
          const item = variants[i];
          if (!item) continue;
          const seriesSlug = item.series
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-");
          const variantSlug = `${gpu.slug}-asus-${seriesSlug}`;
          const modelName = `${item.series} ${modelLabel}`;
          const seriesZh = SERIES_CHINESE_NAMES[item.series] ?? item.series;
          const url =
            AMD_ASUS_PRODUCT_URLS[gpu.slug]?.[item.series] ??
            "https://www.asus.com/motherboards-components/graphics-cards/all-series/";

          await db
            .insert(hardwarePartnerVariants)
            .values({
              id: crypto.randomUUID(),
              hardwareId: hwRow.id,
              slug: variantSlug,
              brand: "ASUS",
              series: item.series,
              chineseName: seriesZh,
              productName: modelName,
              dimensions: item.dimensions,
              slotWidth: item.slotWidth,
              fanCount: item.fanCount,
              interfaces: item.interfaces,
              url,
              sortOrder: i,
            })
            .onConflictDoUpdate({
              target: hardwarePartnerVariants.slug,
              set: {
                series: item.series,
                chineseName: seriesZh,
                productName: modelName,
                dimensions: item.dimensions,
                slotWidth: item.slotWidth,
                fanCount: item.fanCount,
                interfaces: item.interfaces,
                url,
                sortOrder: i,
                updatedAt: new Date(),
              },
            });
          upsertedAmdAsusVariantsCount += 1;
        }
      }
    }

    let [xe2Arch] = await db
      .select()
      .from(architectures)
      .where(eq(architectures.slug, "xe2"));

    if (!xe2Arch) {
      const [inserted] = await db
        .insert(architectures)
        .values({
          id: crypto.randomUUID(),
          name: "Xe2",
          slug: "xe2",
          manufacturerId: intelManufacturer.id,
        })
        .returning();
      if (!inserted) throw new Error("Failed to insert Xe2 architecture");
      xe2Arch = inserted;
    }

    let upsertedIntelGpusCount = 0;
    for (const gpu of INTEL_XE2_GPUS) {
      let [hwRow] = await db
        .select()
        .from(hardware)
        .where(eq(hardware.slug, gpu.slug));

      if (!hwRow) {
        const [inserted] = await db
          .insert(hardware)
          .values({
            id: crypto.randomUUID(),
            name: gpu.name,
            displayName: gpu.displayName,
            slug: gpu.slug,
            manufacturerId: intelManufacturer.id,
            kind: "gpu",
            officialUrl: gpu.officialUrl,
            launchPrice: gpu.launchPrice,
            sortOrder: gpu.sortOrder,
          })
          .returning();
        if (!inserted) throw new Error(`Failed to insert GPU ${gpu.slug}`);
        hwRow = inserted;
      } else {
        await db
          .update(hardware)
          .set({
            name: gpu.name,
            displayName: gpu.displayName,
            officialUrl: gpu.officialUrl,
            launchPrice: gpu.launchPrice,
            sortOrder: gpu.sortOrder,
            updatedAt: new Date(),
          })
          .where(eq(hardware.id, hwRow.id));
      }

      await db
        .insert(gpuSpecs)
        .values({
          hardwareId: hwRow.id,
          hardwareKind: "gpu",
          architectureId: xe2Arch.id,
          memoryBytes: gpu.memoryBytes,
          memoryType: gpu.memoryType,
          busWidthBits: gpu.busWidthBits,
          bandwidthGBps: gpu.bandwidthGBps,
          baseClockMHz: gpu.baseClockMHz,
          boostClockMHz: gpu.boostClockMHz,
          boardPowerW: gpu.boardPowerW,
          shaderCores: gpu.shaderCores,
          aiTops: gpu.aiTops,
          rayTracingCores: gpu.rayTracingCores,
        })
        .onConflictDoUpdate({
          target: gpuSpecs.hardwareId,
          set: {
            architectureId: xe2Arch.id,
            memoryBytes: gpu.memoryBytes,
            memoryType: gpu.memoryType,
            busWidthBits: gpu.busWidthBits,
            bandwidthGBps: gpu.bandwidthGBps,
            baseClockMHz: gpu.baseClockMHz,
            boostClockMHz: gpu.boostClockMHz,
            boardPowerW: gpu.boardPowerW,
            shaderCores: gpu.shaderCores,
            aiTops: gpu.aiTops,
            rayTracingCores: gpu.rayTracingCores,
            updatedAt: new Date(),
          },
        });

      upsertedIntelGpusCount += 1;
    }

    let [appleManufacturer] = await db
      .select()
      .from(manufacturers)
      .where(eq(manufacturers.slug, "apple"));

    if (!appleManufacturer) {
      const [inserted] = await db
        .insert(manufacturers)
        .values({
          id: crypto.randomUUID(),
          name: "Apple",
          slug: "apple",
        })
        .returning();
      if (!inserted) throw new Error("Failed to insert Apple manufacturer");
      appleManufacturer = inserted;
    }

    const appleArchCache = new Map<string, string>();
    let upsertedAppleChipsCount = 0;

    for (const chip of APPLE_SILICON_CHIPS) {
      let archId = appleArchCache.get(chip.architectureSlug);
      if (!archId) {
        let [archRow] = await db
          .select()
          .from(architectures)
          .where(eq(architectures.slug, chip.architectureSlug));

        if (!archRow) {
          const [inserted] = await db
            .insert(architectures)
            .values({
              id: crypto.randomUUID(),
              name: chip.architectureName,
              slug: chip.architectureSlug,
              manufacturerId: appleManufacturer.id,
            })
            .returning();
          if (!inserted) {
            throw new Error(
              `Failed to insert architecture ${chip.architectureSlug}`,
            );
          }
          archRow = inserted;
        } else if (archRow.name !== chip.architectureName) {
          await db
            .update(architectures)
            .set({
              name: chip.architectureName,
              updatedAt: new Date(),
            })
            .where(eq(architectures.id, archRow.id));
        }
        archId = archRow.id;
        appleArchCache.set(chip.architectureSlug, archId);
      }

      let [hwRow] = await db
        .select()
        .from(hardware)
        .where(eq(hardware.slug, chip.slug));

      if (!hwRow) {
        const [inserted] = await db
          .insert(hardware)
          .values({
            id: crypto.randomUUID(),
            name: chip.name,
            displayName: chip.displayName,
            slug: chip.slug,
            manufacturerId: appleManufacturer.id,
            kind: "gpu",
            releasedOn: chip.releasedOn,
            officialUrl: chip.officialUrl,
            sortOrder: chip.sortOrder,
          })
          .returning();
        if (!inserted) throw new Error(`Failed to insert chip ${chip.slug}`);
        hwRow = inserted;
      } else {
        await db
          .update(hardware)
          .set({
            name: chip.name,
            displayName: chip.displayName,
            releasedOn: chip.releasedOn,
            officialUrl: chip.officialUrl,
            sortOrder: chip.sortOrder,
            updatedAt: new Date(),
          })
          .where(eq(hardware.id, hwRow.id));
      }

      await db
        .insert(gpuSpecs)
        .values({
          hardwareId: hwRow.id,
          hardwareKind: "gpu",
          architectureId: archId,
          memoryBytes: chip.memoryBytes,
          memoryType: chip.memoryType,
          busWidthBits: chip.busWidthBits,
          bandwidthGBps: chip.bandwidthGBps,
          boardPowerW: chip.boardPowerW,
          shaderCores: chip.shaderCores,
          aiTops: chip.aiTops,
          cpuCores: chip.cpuCores,
        })
        .onConflictDoUpdate({
          target: gpuSpecs.hardwareId,
          set: {
            architectureId: archId,
            memoryBytes: chip.memoryBytes,
            memoryType: chip.memoryType,
            busWidthBits: chip.busWidthBits,
            bandwidthGBps: chip.bandwidthGBps,
            boardPowerW: chip.boardPowerW,
            shaderCores: chip.shaderCores,
            aiTops: chip.aiTops,
            cpuCores: chip.cpuCores,
            updatedAt: new Date(),
          },
        });

      upsertedAppleChipsCount += 1;
    }

    console.log(
      JSON.stringify({
        status: "ok",
        updatedNvidiaCount,
        upsertedVariantsCount,
        upsertedIntelCpusCount,
        upsertedIntelGpusCount,
        upsertedAmdCpusCount,
        upsertedAmdGpusCount,
        upsertedAmdAsusVariantsCount,
        upsertedAppleChipsCount,
      }),
    );
  } finally {
    await close();
  }
}

await main();
