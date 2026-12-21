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

export function getNvidiaProductUrl(hardwareSlug: string): string | undefined {
  return NVIDIA_PRODUCT_URLS[hardwareSlug];
}
