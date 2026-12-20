"use client";

import type { CatalogGpuItem, CatalogModelItem } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import { Download, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { useMemo } from "react";
import {
  formatContextTokens,
  formatMemoryBytes,
  formatOptional,
  formatParameters,
} from "../lib/api";
import {
  gpusFromSlugs,
  MAX_COMPARE_ITEMS,
  modelsFromSlugs,
  parseCompareSlugs,
  serializeCompareSlugs,
  summarizeModel,
  toComparisonCsv,
  toggleCompareSlug,
  valuesDiffer,
} from "../lib/compare";

interface CompareOption {
  slug: string;
  title: string;
  subtitle: string;
  href: string;
}

interface ComparisonRow {
  key: string;
  label: string;
  values: string[];
  differs: boolean;
}

function makeRow(
  key: string,
  label: string,
  rawValues: (string | number | undefined | null)[],
  displayValues: string[],
  notPublished: string,
): ComparisonRow {
  return {
    key,
    label,
    values: displayValues.map((value) => value || notPublished),
    differs: valuesDiffer(rawValues),
  };
}

function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ComparisonSection({
  id,
  title,
  description,
  selectionAria,
  options,
  selectable,
  selectedSlugs,
  onSelectedChange,
  rows,
  unavailable,
  unavailableMessage,
  emptyCatalogMessage,
  csvFilename,
}: {
  id: string;
  title: string;
  description: string;
  selectionAria: string;
  options: CompareOption[];
  selectable: boolean;
  selectedSlugs: string[];
  onSelectedChange: (next: string[]) => void;
  rows: ComparisonRow[];
  unavailable: boolean;
  unavailableMessage: string;
  emptyCatalogMessage: string;
  csvFilename: string;
}) {
  const t = useTranslations("Compare");
  const selectedOptions = selectedSlugs
    .map((slug) => options.find((option) => option.slug === slug))
    .filter((option): option is CompareOption => option !== undefined);

  return (
    <section aria-labelledby={id} className="mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-2xl font-semibold tracking-tight">
          {title}
        </h2>
        <p className="text-xs font-medium tabular-nums text-muted-foreground">
          {t("selectedCount", {
            count: selectedOptions.length,
            max: MAX_COMPARE_ITEMS,
          })}
        </p>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        {description}
      </p>

      {unavailable ? (
        <Card className="mt-5 p-6 text-sm text-muted-foreground">
          {unavailableMessage}
        </Card>
      ) : !selectable ? (
        <Card className="mt-5 p-6 text-sm text-muted-foreground">
          {emptyCatalogMessage}
        </Card>
      ) : (
        <>
          <fieldset
            aria-label={selectionAria}
            className="mt-5 rounded-xl border border-border bg-card p-4"
          >
            <legend className="px-1 text-xs font-medium text-muted-foreground">
              {t("selectLabel")}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {options.map((option) => {
                const checked = selectedSlugs.includes(option.slug);
                const disabled =
                  !checked && selectedSlugs.length >= MAX_COMPARE_ITEMS;
                return (
                  <label
                    key={option.slug}
                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm ${
                      checked
                        ? "border-primary bg-primary/5"
                        : "border-border bg-background"
                    } ${disabled ? "opacity-50" : "cursor-pointer hover:border-primary"}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() =>
                        onSelectedChange(
                          toggleCompareSlug(selectedSlugs, option.slug),
                        )
                      }
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">{option.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {option.subtitle}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            {selectedOptions.length >= MAX_COMPARE_ITEMS && (
              <p className="mt-3 text-xs text-muted-foreground">
                {t("limitReached", { max: MAX_COMPARE_ITEMS })}
              </p>
            )}
          </fieldset>

          {selectedOptions.length === 0 ? (
            <Card className="mt-4 p-6">
              <h3 className="text-base font-semibold">{t("emptyTitle")}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("emptyBody")}
              </p>
            </Card>
          ) : (
            <Card className="mt-4 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <p className="text-xs text-muted-foreground">{description}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectedChange([])}
                    className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:border-primary"
                  >
                    {t("clear")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        csvFilename,
                        toComparisonCsv(
                          [
                            t("specColumn"),
                            ...selectedOptions.map((option) => option.title),
                          ],
                          rows.map((row) => ({
                            label: row.label,
                            values: row.values,
                          })),
                        ),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                  >
                    <Download size={13} aria-hidden="true" />
                    {t("downloadCsv")}
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t("specColumn")}
                      </th>
                      {selectedOptions.map((option) => (
                        <th
                          key={option.slug}
                          scope="col"
                          className="min-w-48 px-4 py-3 align-top font-medium"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Link
                                href={option.href}
                                className="text-sm font-semibold normal-case tracking-normal text-primary hover:underline"
                              >
                                {option.title}
                              </Link>
                              <p className="mt-0.5 text-xs font-normal normal-case tracking-normal text-muted-foreground">
                                {option.subtitle}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onSelectedChange(
                                  selectedSlugs.filter(
                                    (slug) => slug !== option.slug,
                                  ),
                                )
                              }
                              aria-label={t("remove", { name: option.title })}
                              className="rounded-md p-1 text-muted-foreground hover:border-primary hover:text-foreground"
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((row) => (
                      <tr
                        key={row.key}
                        data-differs={row.differs ? "true" : "false"}
                        className={row.differs ? "bg-primary/5" : undefined}
                      >
                        <th
                          scope="row"
                          className="px-4 py-3 align-top font-medium text-muted-foreground"
                        >
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {row.label}
                            {row.differs && (
                              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                                {t("differs")}
                              </span>
                            )}
                          </span>
                        </th>
                        {row.values.map((value, index) => (
                          <td
                            key={`${row.key}-${selectedOptions[index]?.slug ?? index}`}
                            className={`px-4 py-3 align-top ${
                              row.differs ? "font-medium" : ""
                            }`}
                          >
                            {value}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </section>
  );
}

export function CompareWorkbench({
  gpus,
  models,
  gpusUnavailable,
  modelsUnavailable,
}: {
  gpus: CatalogGpuItem[];
  models: CatalogModelItem[];
  gpusUnavailable: boolean;
  modelsUnavailable: boolean;
}) {
  const t = useTranslations("Compare");
  const tCommon = useTranslations("Common");
  const notPublished = tCommon("notPublished");
  const [gpuParam, setGpuParam] = useQueryState(
    "gpus",
    parseAsString.withDefault(""),
  );
  const [modelParam, setModelParam] = useQueryState(
    "models",
    parseAsString.withDefault(""),
  );

  const gpuSlugs = useMemo(() => parseCompareSlugs(gpuParam), [gpuParam]);
  const modelSlugs = useMemo(() => parseCompareSlugs(modelParam), [modelParam]);
  const selectedGpuItems = useMemo(
    () => gpusFromSlugs(gpus, gpuSlugs),
    [gpus, gpuSlugs],
  );
  const selectedModelItems = useMemo(
    () => modelsFromSlugs(models, modelSlugs),
    [models, modelSlugs],
  );
  const selectedGpuSlugs = selectedGpuItems.map((item) => item.hardware.slug);
  const selectedModelSlugs = selectedModelItems.map((item) => item.model.slug);

  const gpuOptions = useMemo<CompareOption[]>(
    () =>
      gpus.map(({ hardware, manufacturer, architecture }) => ({
        slug: hardware.slug,
        title: hardware.name,
        subtitle: `${manufacturer.name} · ${architecture.name}`,
        href: `/hardware/${hardware.slug}`,
      })),
    [gpus],
  );
  const modelOptions = useMemo<CompareOption[]>(
    () =>
      models.map(({ model }) => ({
        slug: model.slug,
        title: model.name,
        subtitle: model.developer,
        href: `/models/${model.slug}`,
      })),
    [models],
  );

  const gpuRows = useMemo<ComparisonRow[]>(() => {
    const items = selectedGpuItems;
    const make = (
      key: string,
      labelKey: string,
      raw: (item: CatalogGpuItem) => string | number | undefined | null,
      display: (item: CatalogGpuItem) => string,
    ) =>
      makeRow(
        key,
        t(`rows.${labelKey}`),
        items.map(raw),
        items.map(display),
        notPublished,
      );
    return [
      make(
        "manufacturer",
        "manufacturer",
        (item) => item.manufacturer.name,
        (item) => item.manufacturer.name,
      ),
      make(
        "architecture",
        "architecture",
        (item) => item.architecture.name,
        (item) => item.architecture.name,
      ),
      make(
        "kind",
        "kind",
        (item) => item.hardware.kind,
        (item) => item.hardware.kind.toUpperCase(),
      ),
      make(
        "releasedOn",
        "releasedOn",
        (item) => item.hardware.releasedOn,
        (item) => item.hardware.releasedOn ?? notPublished,
      ),
      make(
        "memoryCapacity",
        "memoryCapacity",
        (item) => item.specs.memoryBytes,
        (item) => formatMemoryBytes(item.specs.memoryBytes),
      ),
      make(
        "memoryType",
        "memoryType",
        (item) => item.specs.memoryType,
        (item) => item.specs.memoryType,
      ),
      make(
        "busWidth",
        "busWidth",
        (item) => item.specs.busWidthBits,
        (item) => formatOptional(item.specs.busWidthBits, "bit", notPublished),
      ),
      make(
        "memoryBandwidth",
        "memoryBandwidth",
        (item) => item.specs.bandwidthGBps,
        (item) =>
          formatOptional(item.specs.bandwidthGBps, "GB/s", notPublished),
      ),
      make(
        "baseClock",
        "baseClock",
        (item) => item.specs.baseClockMHz,
        (item) => formatOptional(item.specs.baseClockMHz, "MHz", notPublished),
      ),
      make(
        "boostClock",
        "boostClock",
        (item) => item.specs.boostClockMHz,
        (item) => formatOptional(item.specs.boostClockMHz, "MHz", notPublished),
      ),
      make(
        "boardPower",
        "boardPower",
        (item) => item.specs.boardPowerW,
        (item) => formatOptional(item.specs.boardPowerW, "W", notPublished),
      ),
      make(
        "shaderCores",
        "shaderCores",
        (item) => item.specs.shaderCores,
        (item) =>
          item.specs.shaderCores !== undefined
            ? item.specs.shaderCores.toLocaleString("en-US")
            : notPublished,
      ),
    ];
  }, [notPublished, selectedGpuItems, t]);

  const modelRows = useMemo<ComparisonRow[]>(() => {
    const items = selectedModelItems;
    const summaries = items.map((item) => summarizeModel(item));
    const make = (
      key: string,
      labelKey: string,
      raw: (index: number) => string | number | undefined | null,
      display: (index: number) => string,
    ) =>
      makeRow(
        key,
        t(`rows.${labelKey}`),
        items.map((_, index) => raw(index)),
        items.map((_, index) => display(index)),
        notPublished,
      );
    return [
      make(
        "developer",
        "developer",
        (index) => items[index]?.model.developer,
        (index) => items[index]?.model.developer ?? notPublished,
      ),
      make(
        "variantsCount",
        "variantsCount",
        (index) => summaries[index]?.variantCount,
        (index) => String(summaries[index]?.variantCount ?? 0),
      ),
      make(
        "maxParameters",
        "maxParameters",
        (index) => summaries[index]?.maxParameters,
        (index) =>
          formatParameters(summaries[index]?.maxParameters, notPublished),
      ),
      make(
        "precisions",
        "precisions",
        (index) => summaries[index]?.precisions.join(", "),
        (index) => summaries[index]?.precisions.join(", ") || notPublished,
      ),
      make(
        "maxContext",
        "maxContext",
        (index) => summaries[index]?.maxContextTokens,
        (index) =>
          formatContextTokens(summaries[index]?.maxContextTokens, notPublished),
      ),
      make(
        "variantsDetail",
        "variantsDetail",
        (index) =>
          items[index]?.variants
            .map(
              ({ variant }) =>
                `${variant.name}|${variant.parameters ?? ""}|${variant.precision ?? ""}|${variant.contextTokens ?? ""}`,
            )
            .join(";"),
        (index) =>
          items[index]?.variants
            .map(
              ({ variant }) =>
                `${variant.name}: ${formatParameters(variant.parameters, notPublished)} · ${variant.precision ?? notPublished} · ${formatContextTokens(variant.contextTokens, notPublished)}`,
            )
            .join("; ") ?? notPublished,
      ),
    ];
  }, [notPublished, selectedModelItems, t]);

  return (
    <>
      <ComparisonSection
        id="compare-gpu-title"
        title={t("gpuTitle")}
        description={t("gpuDescription")}
        selectionAria={t("gpuSelectionAria")}
        options={gpuOptions}
        selectable={gpuOptions.length > 0}
        selectedSlugs={selectedGpuSlugs}
        onSelectedChange={(next) =>
          void setGpuParam(serializeCompareSlugs(next))
        }
        rows={gpuRows}
        unavailable={gpusUnavailable}
        unavailableMessage={t("gpuUnavailable")}
        emptyCatalogMessage={t("emptyCatalog")}
        csvFilename="matrixbase-hardware-comparison.csv"
      />
      <ComparisonSection
        id="compare-model-title"
        title={t("modelTitle")}
        description={t("modelDescription")}
        selectionAria={t("modelSelectionAria")}
        options={modelOptions}
        selectable={modelOptions.length > 0}
        selectedSlugs={selectedModelSlugs}
        onSelectedChange={(next) =>
          void setModelParam(serializeCompareSlugs(next))
        }
        rows={modelRows}
        unavailable={modelsUnavailable}
        unavailableMessage={t("modelUnavailable")}
        emptyCatalogMessage={t("emptyCatalog")}
        csvFilename="matrixbase-model-comparison.csv"
      />
    </>
  );
}
