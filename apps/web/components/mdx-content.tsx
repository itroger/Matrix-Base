import { evaluate } from "@mdx-js/mdx";
import type { MDXComponents } from "mdx/types";
import type { ComponentType, ReactNode } from "react";
import * as runtime from "react/jsx-runtime";
import remarkGfm from "remark-gfm";

function safeHref(href: unknown): string | undefined {
  if (typeof href !== "string") return undefined;
  const trimmed = href.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (trimmed.startsWith("#")) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.href;
    }
  } catch {
    // Reject malformed or non-HTTP(S) links.
  }
  return undefined;
}

const components: MDXComponents = {
  h1: (props) => (
    <h2 className="mt-8 text-2xl font-bold tracking-tight" {...props} />
  ),
  h2: (props) => (
    <h2 className="mt-8 text-xl font-semibold tracking-tight" {...props} />
  ),
  h3: (props) => <h3 className="mt-6 text-lg font-semibold" {...props} />,
  h4: (props) => <h4 className="mt-5 text-base font-semibold" {...props} />,
  p: (props) => (
    <p className="mt-4 leading-relaxed text-foreground/90" {...props} />
  ),
  ul: (props) => (
    <ul
      className="mt-4 list-disc space-y-1.5 pl-6 text-foreground/90"
      {...props}
    />
  ),
  ol: (props) => (
    <ol
      className="mt-4 list-decimal space-y-1.5 pl-6 text-foreground/90"
      {...props}
    />
  ),
  li: (props) => <li className="leading-relaxed" {...props} />,
  a: ({ href, ...props }) => {
    const safe = safeHref(href);
    if (!safe) return <span {...props} />;
    return (
      <a
        className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
        {...props}
        href={safe}
        target="_blank"
        rel="noopener noreferrer"
      />
    );
  },
  blockquote: (props) => (
    <blockquote
      className="mt-5 border-l-4 border-primary/50 bg-muted/40 px-4 py-2 text-muted-foreground italic"
      {...props}
    />
  ),
  code: (props) => (
    <code
      className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]"
      {...props}
    />
  ),
  pre: (props) => (
    <pre
      className="mt-5 overflow-x-auto rounded-lg border border-border bg-muted/50 p-4 font-mono text-xs leading-relaxed"
      {...props}
    />
  ),
  hr: (props) => <hr className="my-8 border-border" {...props} />,
  table: (props) => (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm" {...props} />
    </div>
  ),
  th: (props) => (
    <th
      className="border-b border-border bg-muted/40 px-3 py-2 font-semibold"
      {...props}
    />
  ),
  td: (props) => (
    <td className="border-b border-border px-3 py-2 align-top" {...props} />
  ),
  strong: (props) => <strong className="font-semibold" {...props} />,
};

function FallbackMdxBody({ source, title }: { source: string; title: string }) {
  return (
    <div className="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
      <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
        {title}
      </p>
      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-xs text-muted-foreground">
        {source}
      </pre>
    </div>
  );
}

export async function MdxContent({
  source,
  fallbackTitle = "Unable to render MDX body",
}: {
  source: string;
  fallbackTitle?: string;
}): Promise<ReactNode> {
  try {
    // Treat published bodies strictly as Markdown: format "md" disables MDX
    // JSX/expressions and strips raw HTML, preventing server-side code execution.
    const compiled = await evaluate(source, {
      format: "md",
      ...runtime,
      remarkPlugins: [remarkGfm],
    });
    const Content = compiled.default as ComponentType<{
      components?: MDXComponents;
    }>;
    return <Content components={components} />;
  } catch {
    return <FallbackMdxBody source={source} title={fallbackTitle} />;
  }
}
