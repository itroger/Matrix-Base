import { expect, test } from "bun:test";
import {
  AmbiguousUnitError,
  NumericValidationError,
  ValueValidationError,
} from "./errors";
import {
  deterministicUuid,
  parseMemoryBytes,
  parsePositiveFloat,
  parsePositiveInt,
  validateHttpUrl,
  validateSlug,
} from "./normalize";

const UUID_V5_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test("deterministic UUIDv5 matches canonical Matrix-Base identities", () => {
  expect(
    deterministicUuid(
      "source",
      "https://example.org/specs/fixture-gpu|2026-01-15T00:00:00Z|Specifications Table",
    ),
  ).toBe("4495dca8-d545-59fa-aeff-17088aa0c060");
  expect(deterministicUuid("manufacturer", "fixture-vendor")).toBe(
    "e664af80-0de0-5703-a591-fbc0379ca5cc",
  );
  expect(deterministicUuid("hardware", "fixture-gpu-24g")).toBe(
    "bf287907-588d-56e5-ab72-c0cf3ee21de7",
  );
  expect(deterministicUuid("revision", "test")).toBe(
    "d273dc04-6291-558d-9ba1-f8e13e3af9a3",
  );
  expect(deterministicUuid("revision", "test")).toMatch(UUID_V5_PATTERN);
  expect(deterministicUuid("revision", "other")).not.toBe(
    deterministicUuid("revision", "test"),
  );
  expect(deterministicUuid("hardware", "key")).not.toBe(
    deterministicUuid("modelVariant", "key"),
  );
});

test("memory conversion distinguishes binary and decimal units exactly", () => {
  expect(parseMemoryBytes("24", "GiB")).toBe(24 * 1024 ** 3);
  expect(parseMemoryBytes("24", "GB")).toBe(24 * 1000 ** 3);
  expect(parseMemoryBytes("512", "MiB")).toBe(512 * 1024 ** 2);
  expect(parseMemoryBytes("512", "MB")).toBe(512 * 1000 ** 2);
  expect(parseMemoryBytes("1.5", "GiB")).toBe(1610612736);
  expect(parseMemoryBytes("0.1", "GB")).toBe(100_000_000);
  expect(parseMemoryBytes("288", "GB")).toBe(288_000_000_000);
  expect(parseMemoryBytes("8191", "GiB")).toBe(8795019280384);
});

test("ambiguous, non-positive, fractional and overflowing memory values fail closed", () => {
  expect(() => parseMemoryBytes("24", "G")).toThrow(AmbiguousUnitError);
  expect(() => parseMemoryBytes("24", "GiBs")).toThrow(AmbiguousUnitError);
  expect(() => parseMemoryBytes("0", "GiB")).toThrow(NumericValidationError);
  expect(() => parseMemoryBytes("-8", "GiB")).toThrow(NumericValidationError);
  expect(() => parseMemoryBytes("1.1", "B")).toThrow(NumericValidationError);
  expect(() => parseMemoryBytes("20000000", "GiB")).toThrow(
    NumericValidationError,
  );
  expect(() => parseMemoryBytes("abc", "GB")).toThrow(NumericValidationError);
});

test("integer, float, slug and URL validation preserve precision and reject invalid input", () => {
  expect(parsePositiveInt("21,760")).toBe(21760);
  expect(parsePositiveInt("8,030,261,248")).toBe(8030261248);
  expect(parsePositiveInt("9007199254740991")).toBe(Number.MAX_SAFE_INTEGER);
  expect(() => parsePositiveInt("9007199254740992")).toThrow(
    NumericValidationError,
  );
  expect(() => parsePositiveInt("0")).toThrow(NumericValidationError);
  expect(() => parsePositiveInt("12.5")).toThrow(NumericValidationError);

  expect(parsePositiveFloat("2407.5")).toBe(2407.5);
  expect(parsePositiveFloat("1,792.0")).toBe(1792);
  for (const invalid of ["0", "-1", "nan", "NaN", "Infinity", "abc"]) {
    expect(() => parsePositiveFloat(invalid)).toThrow(NumericValidationError);
  }

  expect(validateSlug("rtx-5090")).toBe("rtx-5090");
  expect(() => validateSlug("Bad_Slug")).toThrow(ValueValidationError);
  expect(validateHttpUrl("https://example.org/specs")).toBe(
    "https://example.org/specs",
  );
  expect(() => validateHttpUrl("ftp://example.org")).toThrow(
    ValueValidationError,
  );
  expect(() => validateHttpUrl("https://?")).toThrow(ValueValidationError);
});
