import { expect, test } from "bun:test";
import type { CatalogModelItem } from "@matrixbase/schemas";
import {
  MAX_COMPARE_ITEMS,
  parseCompareSlugs,
  serializeCompareSlugs,
  summarizeModel,
  toComparisonCsv,
  toggleCompareSlug,
  valuesDiffer,
} from "./compare";

test("compare slug parsing deduplicates, validates and caps at three entries", () => {
  expect(
    parseCompareSlugs("rtx-4090, bad_slug ,rtx-4090,b200-sxm,h100"),
  ).toEqual(["rtx-4090", "b200-sxm", "h100"]);
  expect(parseCompareSlugs("")).toEqual([]);
  expect(MAX_COMPARE_ITEMS).toBe(3);
  expect(serializeCompareSlugs(["a", "a", "BAD", "b"])).toBe("a,b");
});

test("toggleCompareSlug adds, removes and enforces the limit", () => {
  expect(toggleCompareSlug(["a"], "b")).toEqual(["a", "b"]);
  expect(toggleCompareSlug(["a", "b"], "a")).toEqual(["b"]);
  expect(toggleCompareSlug(["a", "b", "c"], "d")).toEqual(["a", "b", "c"]);
});

test("valuesDiffer detects differences across selected records", () => {
  expect(valuesDiffer([1, 1])).toBe(false);
  expect(valuesDiffer([1, 2])).toBe(true);
  expect(valuesDiffer([undefined, undefined])).toBe(false);
  expect(valuesDiffer([undefined, "official"])).toBe(true);
  expect(valuesDiffer([24])).toBe(false);
});

test("summarizeModel aggregates variants honestly and skips unknown values", () => {
  const base = {
    model: {
      id: crypto.randomUUID(),
      slug: "fixture-model",
      name: "Fixture Model",
      developer: "Fixture Labs",
    },
  } as unknown as CatalogModelItem;
  expect(summarizeModel({ ...base, variants: [] })).toEqual({
    variantCount: 0,
    maxParameters: undefined,
    precisions: [],
    maxContextTokens: undefined,
  });
  expect(
    summarizeModel({
      ...base,
      variants: [
        {
          variant: {
            id: crypto.randomUUID(),
            modelId: base.model.id,
            slug: "fixture-8b",
            name: "Fixture 8B",
            parameters: 8_000_000_000,
            precision: "FP16",
            contextTokens: 8_192,
          },
        },
        {
          variant: {
            id: crypto.randomUUID(),
            modelId: base.model.id,
            slug: "fixture-70b",
            name: "Fixture 70B",
            parameters: 70_000_000_000,
            precision: "INT8",
          },
        },
      ],
    }),
  ).toEqual({
    variantCount: 2,
    maxParameters: 70_000_000_000,
    precisions: ["FP16", "INT8"],
    maxContextTokens: 8_192,
  });
});

test("toComparisonCsv escapes commas, quotes and line breaks", () => {
  const csv = toComparisonCsv(
    ["Specification", "Card A", "Card B"],
    [
      { label: "Manufacturer", values: ["NVIDIA", "AMD"] },
      { label: "Note", values: ['Has "quotes", commas', "Line\nbreak"] },
    ],
  );
  expect(csv).toBe(
    [
      "Specification,Card A,Card B",
      "Manufacturer,NVIDIA,AMD",
      'Note,"Has ""quotes"", commas","Line\nbreak"',
      "",
    ].join("\r\n"),
  );
});
