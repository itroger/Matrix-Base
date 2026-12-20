import { expect, test } from "bun:test";
import { formatMemoryBytes, formatOptional } from "./api";

test("formatMemoryBytes distinguishes binary GiB and decimal GB accurately", () => {
  expect(formatMemoryBytes(24 * 1024 ** 3)).toBe("24 GiB");
  expect(formatMemoryBytes(16 * 1000 ** 3)).toBe("16 GB");
  expect(formatMemoryBytes(1_500_000_000)).toBe("1.40 GiB");
});

test("formatOptional renders omitted fields honestly instead of zero", () => {
  expect(formatOptional(undefined, "W")).toBe("Not published");
  expect(formatOptional(450, "W")).toBe("450 W");
});
