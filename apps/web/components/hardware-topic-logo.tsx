import Image from "next/image";
import type { HardwareTopic } from "../lib/hardware-topics";

const LOGO_META: Record<HardwareTopic, { alt: string; sizeClass: string }> = {
  nvidia: { alt: "NVIDIA official logo", sizeClass: "h-16 w-16" },
  intel: { alt: "Intel official logo", sizeClass: "h-20 w-20" },
  amd: { alt: "AMD official logo", sizeClass: "h-20 w-20" },
  apple: { alt: "Apple official logo", sizeClass: "h-16 w-16" },
};

export function HardwareTopicLogo({ topic }: { topic: HardwareTopic }) {
  const { alt, sizeClass } = LOGO_META[topic];
  return (
    <Image
      src={`/logos/${topic}.svg`}
      alt={alt}
      width={96}
      height={96}
      unoptimized
      className={`${sizeClass} object-contain`}
    />
  );
}
