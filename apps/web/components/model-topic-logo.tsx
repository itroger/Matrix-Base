import { cn } from "@matrixbase/ui/lib/utils";
import Image from "next/image";
import type { ModelTopic } from "../lib/model-topics";

const LOGO_META: Record<
  ModelTopic,
  { src: string; alt: string; sizeClass: string }
> = {
  openai: {
    src: "/logos/openai.svg",
    alt: "OpenAI official logo",
    sizeClass: "h-16 w-16",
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
  },
  minimax: {
    src: "/logos/minimax.svg",
    alt: "MiniMax official logo",
    sizeClass: "h-16 w-16",
  },
  grok: {
    src: "/logos/grok.svg",
    alt: "Grok official logo",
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
  const { src, alt, sizeClass } = LOGO_META[topic];
  return (
    <Image
      src={src}
      alt={alt}
      width={96}
      height={96}
      unoptimized
      className={cn(sizeClass, "object-contain", className)}
    />
  );
}
