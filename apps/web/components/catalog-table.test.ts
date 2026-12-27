import { expect, test } from "bun:test";
import { parseCatalogSort, serializeCatalogSort } from "./catalog-table";

test("catalog sorting parses URL state with default fallback", () => {
  expect(parseCatalogSort("name:asc", "name:desc")).toEqual([
    { id: "name", desc: false },
  ]);
  expect(parseCatalogSort("boardPowerW:desc", "name:desc")).toEqual([
    { id: "boardPowerW", desc: true },
  ]);
  expect(parseCatalogSort("", "name:desc")).toEqual([
    { id: "name", desc: true },
  ]);
  expect(parseCatalogSort("malformed", "releasedAt:desc")).toEqual([
    { id: "releasedAt", desc: true },
  ]);
  expect(parseCatalogSort("custom", "custom")).toEqual([]);
  expect(parseCatalogSort("name:asc", "custom")).toEqual([
    { id: "name", desc: false },
  ]);
});

test("catalog sorting serializes sorting state and preserves custom defaults", () => {
  expect(
    serializeCatalogSort([{ id: "memoryBytes", desc: true }], "name:desc"),
  ).toBe("memoryBytes:desc");
  expect(serializeCatalogSort([{ id: "name", desc: false }], "name:desc")).toBe(
    "name:asc",
  );
  expect(serializeCatalogSort([], "custom")).toBe("custom");
  expect(serializeCatalogSort([], "releasedAt:desc")).toBe("releasedAt:desc");
});
