"use client";

import type {
  SearchResponse,
  SearchType,
  SemanticSearchResponse,
} from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { Card } from "@matrixbase/ui/components/card";
import { Input } from "@matrixbase/ui/components/input";
import { TabsList, TabsTrigger } from "@matrixbase/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Cpu,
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
  "technology",
  "marketObservation",
] as const;
type TypeFilter = (typeof TYPE_OPTIONS)[number];
type SearchMode = "keyword" | "semantic";

const TYPE_META: Record<
  Extract<
    SearchType,
    "hardware" | "aiModel" | "technology" | "marketObservation"
  >,
  { icon: typeof Cpu }
> = {
  hardware: { icon: Cpu },
  aiModel: { icon: Layers3 },
  technology: { icon: Network },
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
          <Input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={t("placeholder")}
            aria-label={t("inputLabel")}
            className="h-10 bg-card pl-9 pr-9"
          />
          {q ? (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("clearLabel")}
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <fieldset aria-label={t("modeLabel")} className="m-0 border-0 p-0">
          <TabsList>
            {(["keyword", "semantic"] as const).map((option) => (
              <TabsTrigger
                key={option}
                active={mode === option}
                aria-pressed={mode === option}
                onClick={() =>
                  setModeParam(option === "keyword" ? null : option)
                }
              >
                {option === "keyword" ? t("modeKeyword") : t("modeSemantic")}
              </TabsTrigger>
            ))}
          </TabsList>
        </fieldset>

        <fieldset aria-label={t("filterLabel")} className="m-0 border-0 p-0">
          <TabsList>
            {TYPE_OPTIONS.map((option) => (
              <TabsTrigger
                key={option}
                active={type === option}
                aria-pressed={type === option}
                onClick={() => setTypeParam(option === "all" ? null : option)}
              >
                {t(`types.${option}`)}
              </TabsTrigger>
            ))}
          </TabsList>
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
              const Icon =
                item.type in TYPE_META
                  ? TYPE_META[item.type as keyof typeof TYPE_META].icon
                  : Search;
              const similarity =
                "similarity" in item && typeof item.similarity === "number"
                  ? item.similarity
                  : undefined;
              return (
                <Link
                  key={`${item.type}:${item.recordId}`}
                  href={item.href}
                  className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Card className="h-full p-6 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/60 group-hover:shadow-sm">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-secondary p-2.5 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <Icon size={20} aria-hidden="true" />
                        </div>
                        <div>
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-[11px]">
                              {t(`types.${item.type}`)}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {item.subtitle}
                            </span>
                            {similarity !== undefined && (
                              <Badge
                                variant="secondary"
                                className="text-[11px]"
                              >
                                {t("similarity", {
                                  score: similarity.toFixed(2),
                                })}
                              </Badge>
                            )}
                          </div>
                          <h2 className="text-lg font-semibold tracking-tight">
                            {item.title}
                          </h2>
                        </div>
                      </div>
                      <ArrowUpRight
                        className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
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
