"use client";

import {
  type SearchResponse,
  SearchResponse as SearchResponseSchema,
  type SearchType,
} from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Cpu,
  Layers3,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import type { FetchResult } from "../lib/api";

const TYPE_OPTIONS = ["all", "hardware", "aiModel", "benchmark"] as const;
type TypeFilter = (typeof TYPE_OPTIONS)[number];

const TYPE_META: Record<SearchType, { label: string; icon: typeof Cpu }> = {
  hardware: { label: "Hardware", icon: Cpu },
  aiModel: { label: "AI Model", icon: Layers3 },
  benchmark: { label: "Benchmark", icon: ChartNoAxesCombined },
};

const TYPE_TAB_LABELS: Record<TypeFilter, string> = {
  all: "All",
  hardware: "Hardware",
  aiModel: "AI Models",
  benchmark: "Benchmarks",
};

export function SearchWorkbench({
  initialQuery,
  initialType,
  initialResult,
}: {
  initialQuery: string;
  initialType: TypeFilter;
  initialResult?: FetchResult<SearchResponse>;
}) {
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const [typeParam, setTypeParam] = useQueryState(
    "type",
    parseAsString.withDefault("all"),
  );
  const type: TypeFilter = (TYPE_OPTIONS as readonly string[]).includes(
    typeParam,
  )
    ? (typeParam as TypeFilter)
    : "all";
  const [result, setResult] = useState<FetchResult<SearchResponse> | null>(
    initialResult ?? null,
  );
  const [loading, setLoading] = useState(false);
  const initialKey = useRef<string | null>(
    initialQuery && initialResult ? `${initialQuery}|${initialType}` : null,
  );

  useEffect(() => {
    const query = q.trim();
    if (!query) {
      setResult(null);
      setLoading(false);
      return;
    }
    const key = `${query}|${type}`;
    if (initialKey.current === key && initialResult) {
      initialKey.current = null;
      setResult(initialResult);
      setLoading(false);
      return;
    }
    initialKey.current = null;

    const controller = new AbortController();
    setResult(null);
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: query,
          limit: "20",
          offset: "0",
        });
        if (type !== "all") params.set("type", type);
        const response = await fetch(`/api/v1/search?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Search request failed");
        const parsed = SearchResponseSchema.safeParse(await response.json());
        if (!parsed.success) throw new Error("Unexpected search response");
        setResult({ status: "ok", data: parsed.data });
      } catch {
        if (controller.signal.aborted) return;
        setResult({ status: "unavailable" });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, type, initialResult]);

  return (
    <div className="mt-8 space-y-5">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            size={16}
            aria-hidden="true"
          />
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search published hardware, AI models, or benchmarks…"
            aria-label="Search published catalog"
            className="w-full rounded-lg border border-border bg-card py-2.5 pl-9 pr-9 text-sm focus:border-primary focus:outline-none"
          />
          {q ? (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="Clear search query"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <fieldset
        aria-label="Filter search results by record type"
        className="m-0 flex flex-wrap gap-2 border-0 p-0"
      >
        {TYPE_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={type === option}
            onClick={() => setTypeParam(option === "all" ? null : option)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              type === option
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card hover:border-primary"
            }`}
          >
            {TYPE_TAB_LABELS[option]}
          </button>
        ))}
      </fieldset>

      {loading ? (
        <Card className="p-8 text-sm text-muted-foreground">
          Searching published records…
        </Card>
      ) : !q.trim() ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">
            Search the published catalog
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter a hardware name, model family, developer, benchmark metric, or
            scope. Only verified and published records are indexed.
          </p>
        </Card>
      ) : result === null ? null : result.status !== "ok" ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">
            Search is currently unavailable
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            The search index may not be built yet. Ensure Meilisearch and the
            API are running, then run{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              bun run search:reindex
            </code>
            .
          </p>
        </Card>
      ) : result.data.items.length === 0 ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">
            No published records match “{result.data.query}”
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Try a different term or widen the record type filter. Pending or
            unverified revisions are never searchable.
          </p>
        </Card>
      ) : (
        <section aria-label="Search results" className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {result.data.total} {result.data.total === 1 ? "result" : "results"}{" "}
            for “{result.data.query}”
            {typeof result.data.processingTimeMs === "number"
              ? ` · ${result.data.processingTimeMs} ms`
              : ""}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {result.data.items.map((item) => {
              const meta = TYPE_META[item.type];
              const Icon = meta.icon;
              return (
                <Link
                  key={`${item.type}:${item.recordId}`}
                  href={item.href}
                  className="group rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <Card className="h-full p-6 transition-colors group-hover:border-primary">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-muted p-2.5 text-primary">
                          <Icon size={20} aria-hidden="true" />
                        </div>
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            {meta.label} · {item.subtitle}
                          </p>
                          <h2 className="mt-0.5 text-lg font-semibold">
                            {item.title}
                          </h2>
                        </div>
                      </div>
                      <ArrowUpRight
                        className="shrink-0 text-muted-foreground group-hover:text-primary"
                        size={18}
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">
                      {item.summary}
                    </p>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
