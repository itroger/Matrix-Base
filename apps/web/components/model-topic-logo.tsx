import { cn } from "@matrix-base/ui/lib/utils";
import Image from "next/image";
import type { ModelTopic } from "../lib/model-topics";

const LOGO_META: Record<
  ModelTopic,
  { src: string; alt: string; sizeClass: string; darkInvert?: boolean }
> = {
  openai: {
    src: "/logos/openai.svg",
    alt: "OpenAI official logo",
    sizeClass: "h-16 w-16",
    darkInvert: true,
  },
  google: {
    src: "/logos/google.svg",
    alt: "Google official logo",
    sizeClass: "h-16 w-16",
  },
  anthropic: {
    src: "/logos/anthropic.svg",
    alt: "Anthropic official logo",
    sizeClass: "h-16 w-16",
    darkInvert: true,
  },
  meta: {
    src: "/logos/meta.svg",
    alt: "Meta official logo",
    sizeClass: "h-16 w-16",
  },
  moonshot: {
    src: "/logos/moonshot.svg",
    alt: "Moonshot AI official logo",
    sizeClass: "h-16 w-16",
    darkInvert: true,
  },
  deepseek: {
    src: "/logos/deepseek.svg",
    alt: "DeepSeek official logo",
    sizeClass: "h-16 w-16",
  },
  "z-ai": {
    src: "/logos/z-ai.svg",
    alt: "Z.AI official logo",
    sizeClass: "h-16 w-16",
    darkInvert: true,
  },
  minimax: {
    src: "/logos/minimax.svg",
    alt: "MiniMax official logo",
    sizeClass: "h-16 w-16",
  },
  xai: {
    src: "/logos/xai.svg",
    alt: "xAI official logo",
    sizeClass: "h-16 w-16",
    darkInvert: true,
  },
  alibaba: {
    src: "/logos/alibaba.svg",
    alt: "Alibaba official logo",
    sizeClass: "h-16 w-16",
  },
  "thinking-machines": {
    src: "/logos/thinking-machines.png",
    alt: "Thinking Machines official logo",
    sizeClass: "h-16 w-16 rounded-lg",
  },
  bytedance: {
    src: "/logos/bytedance.svg",
    alt: "ByteDance official logo",
    sizeClass: "h-16 w-16",
  },
  mistral: {
    src: "/logos/mistral.svg",
    alt: "Mistral AI official logo",
    sizeClass: "h-16 w-16",
  },
  nvidia: {
    src: "/logos/nvidia.svg",
    alt: "NVIDIA official logo",
    sizeClass: "h-16 w-16",
  },
  tencent: {
    src: "/logos/tencent.svg",
    alt: "Tencent official logo",
    sizeClass: "h-16 w-16",
  },
};

export function ModelTopicLogo({
  topic,
  className,
}: {
  topic: ModelTopic;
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
