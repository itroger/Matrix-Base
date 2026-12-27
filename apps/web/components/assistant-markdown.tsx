"use client";

import { cjk } from "@streamdown/cjk";
import { createMathPlugin } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import { Streamdown } from "streamdown";

const plugins = {
  cjk,
  math: createMathPlugin({ singleDollarTextMath: true }),
  mermaid,
};

export function AssistantMarkdown({
  children,
  isStreaming = false,
}: {
  children: string;
  isStreaming?: boolean;
}) {
  return (
    <Streamdown
      mode="streaming"
      isAnimating={isStreaming}
      plugins={plugins}
      className="min-w-0 space-y-3 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere] [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1"
    >
      {children}
    </Streamdown>
  );
}
