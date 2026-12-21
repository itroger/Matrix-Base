const LAUNCH_PRICES: Record<string, string> = {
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

export function getGpuLaunchPrice(hardwareSlug: string): string | undefined {
  return LAUNCH_PRICES[hardwareSlug];
}
