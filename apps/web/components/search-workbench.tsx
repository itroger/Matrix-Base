"use client";

import type {
  SearchResponse,
  SearchType,
  SemanticSearchResponse,
} from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Cpu,
  FileText,
  Layers3,
  Network,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import type { FetchResult } from "../lib/api";
import { fetchSearchClient, fetchSemanticSearchClient } from "../lib/api";

const TYPE_OPTIONS = [
  "all",
  "hardware",
  "aiModel",
  "benchmark",
  "technology",
  "article",
  "marketObservation",
] as const;
type TypeFilter = (typeof TYPE_OPTIONS)[number];
type SearchMode = "keyword" | "semantic";

const TYPE_META: Record<SearchType, { icon: typeof Cpu }> = {
  hardware: { icon: Cpu },
  aiModel: { icon: Layers3 },
  benchmark: { icon: ChartNoAxesCombined },
  technology: { icon: Network },
  article: { icon: FileText },
  marketObservation: { icon: TrendingUp },
};

export function SearchWorkbench({
  initialQuery,
  initialType,
  initialMode = "keyword",
  initialResult,
}: {
  initialQuery: string;
  initialType: TypeFilter;
  initialMode?: SearchMode;
  initialResult?: FetchResult<SearchResponse | SemanticSearchResponse>;
}) {
  const t = useTranslations("Search");
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const [typeParam, setTypeParam] = useQueryState(
    "type",
    parseAsString.withDefault("all"),
  );
  const [modeParam, setModeParam] = useQueryState(
    "mode",
    parseAsString.withDefault("keyword"),
  );
  const type: TypeFilter = (TYPE_OPTIONS as readonly string[]).includes(
    typeParam,
  )
    ? (typeParam as TypeFilter)
    : "all";
  const mode: SearchMode = modeParam === "semantic" ? "semantic" : "keyword";
  const query = q.trim();

  const { data, isPending, isError } = useQuery({
    queryKey: ["search", query, type, mode],
    queryFn: () =>
      mode === "semantic"
        ? fetchSemanticSearchClient({ q: query, type })
        : fetchSearchClient({ q: query, type }),
    enabled: query.length > 0,
    initialData:
      initialResult?.status === "ok" &&
      query === initialQuery &&
      type === initialType &&
      mode === initialMode
        ? initialResult.data
        : undefined,
  });

  const processingTimeMs =
    data && "processingTimeMs" in data ? data.processingTimeMs : undefined;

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
            placeholder={t("placeholder")}
            aria-label={t("inputLabel")}
            className="w-full rounded-lg border border-border bg-card py-2.5 pl-9 pr-9 text-sm focus:border-primary focus:outline-none"
          />
          {q ? (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("clearLabel")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <fieldset
          aria-label={t("modeLabel")}
          className="m-0 flex flex-wrap gap-1.5 border-0 p-0"
        >
          {(["keyword", "semantic"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => setModeParam(option === "keyword" ? null : option)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === option
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card hover:border-primary"
              }`}
            >
              {option === "keyword" ? t("modeKeyword") : t("modeSemantic")}
            </button>
          ))}
        </fieldset>

        <fieldset
          aria-label={t("filterLabel")}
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
              {t(`types.${option}`)}
            </button>
          ))}
        </fieldset>
      </div>

      {!query ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">{t("introTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("introBody")}</p>
        </Card>
      ) : isPending ? (
        <Card className="p-8 text-sm text-muted-foreground">
          {t("searching")}
        </Card>
      ) : isError || !data ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              bun run search:reindex
            </code>{" "}
            /{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              bun run semantic:reindex
            </code>
          </p>
        </Card>
      ) : data.items.length === 0 ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">
            {t("noResultsTitle", { query: data.query })}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("noResultsBody")}
          </p>
        </Card>
      ) : (
        <section aria-label={t("resultsAria")} className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t("resultsMeta", { total: data.total, query: data.query })}
            {typeof processingTimeMs === "number"
              ? ` · ${processingTimeMs} ms`
              : ""}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {data.items.map((item) => {
              const Icon = TYPE_META[item.type].icon;
              const similarity =
                "similarity" in item && typeof item.similarity === "number"
                  ? item.similarity
                  : undefined;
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
                            {t(`types.${item.type}`)} · {item.subtitle}
                            {similarity !== undefined
                              ? ` · ${t("similarity", { score: similarity.toFixed(2) })}`
                              : ""}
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
