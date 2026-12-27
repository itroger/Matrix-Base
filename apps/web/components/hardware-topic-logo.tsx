import { cn } from "@matrix-base/ui/lib/utils";
import Image from "next/image";
import type { HardwareTopic } from "../lib/hardware-topics";

const LOGO_META: Record<
  HardwareTopic,
  { src: string; alt: string; sizeClass: string; darkInvert?: boolean }
> = {
  nvidia: {
    src: "/logos/nvidia.svg",
    alt: "NVIDIA official logo",
    sizeClass: "h-16 w-16",
  },
  intel: {
    src: "/logos/intel.svg",
    alt: "Intel official logo",
    sizeClass: "h-20 w-20",
  },
  amd: {
    src: "/logos/amd.svg",
    alt: "AMD official logo",
    sizeClass: "h-20 w-20",
  },
  apple: {
    src: "/logos/apple.svg",
    alt: "Apple official logo",
    sizeClass: "h-16 w-16",
    darkInvert: true,
  },
  asus: {
    src: "/logos/asus-brand.svg",
    alt: "ASUS official logo",
    sizeClass: "h-20 w-20",
  },
};

export function HardwareTopicLogo({
  topic,
  className,
}: {
  topic: HardwareTopic;
  className?: string;
}) {
  const { src, alt, sizeClass, darkInvert } = LOGO_META[topic];
  return (
    <Image
      src={src}
      alt={alt}
      width={96}
      height={96}
      unoptimized
      className={cn(
        sizeClass,
        "object-contain",
        darkInvert && "dark:invert",
        className,
      )}
    />
  );
}
