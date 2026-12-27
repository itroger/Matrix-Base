import { createHash } from "node:crypto";
import {
  AmbiguousUnitError,
  NumericValidationError,
  ValueValidationError,
} from "./errors";

export const MATRIX_BASE_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const MEMORY_UNIT_MULTIPLIERS = {
  B: 1n,
  MiB: 1024n ** 2n,
  GiB: 1024n ** 3n,
  MB: 1000n ** 2n,
  GB: 1000n ** 3n,
} as const satisfies Record<string, bigint>;

export type MemoryUnit = keyof typeof MEMORY_UNIT_MULTIPLIERS;

const MAX_SAFE_INTEGER = BigInt(Number.MAX_SAFE_INTEGER);

function uuidBytes(uuid: string): Buffer {
  const hex = uuid.replaceAll("-", "");
  if (!/^[0-9a-f]{32}$/i.test(hex)) {
    throw new Error(`Invalid UUID constant: ${uuid}`);
  }
  return Buffer.from(hex, "hex");
}

/** Deterministic RFC 4122 UUIDv5 for an entity kind and canonical key. */
export function deterministicUuid(kind: string, key: string): string {
  const namespace = uuidBytes(MATRIX_BASE_NAMESPACE);
  const name = Buffer.from(`matrix-base:${kind}:${key}`, "utf8");
  const digest = createHash("sha1")
    .update(Buffer.concat([namespace, name]))
    .digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function validateSlug(value: string): string {
  if (typeof value !== "string" || !SLUG_PATTERN.test(value)) {
    throw new ValueValidationError(`Invalid slug: ${JSON.stringify(value)}`);
  }
  return value;
}

export function validateHttpUrl(value: string): string {
  if (typeof value !== "string") {
    throw new ValueValidationError(
      `Invalid HTTP(S) URL: ${JSON.stringify(value)}`,
    );
  }
  const trimmed = value.trim();
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname.length > 0
    ) {
      return trimmed;
    }
  } catch {
    // Fall through to unified validation error.
  }
  throw new ValueValidationError(
    `Invalid HTTP(S) URL: ${JSON.stringify(value)}`,
  );
}

interface ExactDecimal {
  coefficient: bigint;
  scale: number;
}

function parseExactPositiveDecimal(rawValue: string): ExactDecimal {
  if (typeof rawValue !== "string") {
    throw new NumericValidationError(
      `Invalid numeric memory value: ${JSON.stringify(rawValue)}`,
    );
  }
  const trimmed = rawValue.trim();
  const match =
    /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(trimmed);
  if (!match) {
    throw new NumericValidationError(
      `Invalid numeric memory value: ${JSON.stringify(rawValue)}`,
    );
  }
  const sign = match[1] ?? "";
  const integerPart = match[2] ?? "";
  const fractionPart = match[3] ?? match[4] ?? "";
  const exponent = Number(match[5] ?? "0");
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1000) {
    throw new NumericValidationError(
      `Memory exponent is out of range: ${JSON.stringify(rawValue)}`,
    );
  }
  const digits = `${integerPart}${fractionPart}`;
  let coefficient = BigInt(digits.length > 0 ? digits : "0");
  if (sign === "-") coefficient = -coefficient;
  if (coefficient <= 0n) {
    throw new NumericValidationError(
      `Memory value must be positive and finite: ${JSON.stringify(rawValue)}`,
    );
  }
  return {
    coefficient,
    scale: fractionPart.length - exponent,
  };
}

/**
 * Convert an explicit memory capacity string and unit to exact integer bytes.
 * Binary units (MiB/GiB) use powers of 2; decimal units (MB/GB) use powers of 10.
 */
export function parseMemoryBytes(rawValue: string, rawUnit: string): number {
  const unit = rawUnit.trim();
  if (!Object.hasOwn(MEMORY_UNIT_MULTIPLIERS, unit)) {
    throw new AmbiguousUnitError(
      `Unsupported or ambiguous memory unit ${JSON.stringify(rawUnit)}; hold for review`,
    );
  }
  const multiplier = MEMORY_UNIT_MULTIPLIERS[unit as MemoryUnit];
  const { coefficient, scale } = parseExactPositiveDecimal(rawValue);

  let bytes: bigint;
  if (scale > 0) {
    const numerator = coefficient * multiplier;
    const divisor = 10n ** BigInt(scale);
    if (numerator % divisor !== 0n) {
      throw new NumericValidationError(
        `Capacity ${JSON.stringify(rawValue)} ${unit} does not resolve to an exact integer byte count`,
      );
    }
    bytes = numerator / divisor;
  } else {
    bytes = coefficient * multiplier * 10n ** BigInt(-scale);
  }

  if (bytes <= 0n || bytes > MAX_SAFE_INTEGER) {
    throw new NumericValidationError(
      `Memory capacity exceeds exact integer precision: ${JSON.stringify(rawValue)} ${unit}`,
    );
  }
  return Number(bytes);
}

export function parsePositiveInt(rawValue: string): number {
  if (typeof rawValue !== "string") {
    throw new NumericValidationError(
      `Expected positive integer: ${JSON.stringify(rawValue)}`,
    );
  }
  const cleaned = rawValue.trim().replaceAll(",", "");
  if (!/^\d+$/.test(cleaned)) {
    throw new NumericValidationError(
      `Expected positive integer: ${JSON.stringify(rawValue)}`,
    );
  }
  const value = BigInt(cleaned);
  if (value <= 0n) {
    throw new NumericValidationError(
      `Expected positive integer: ${JSON.stringify(rawValue)}`,
    );
  }
  if (value > MAX_SAFE_INTEGER) {
    throw new NumericValidationError(
      `Integer exceeds exact precision: ${JSON.stringify(rawValue)}`,
    );
  }
  return Number(value);
}

export function parseNonNegativeInt(rawValue: string): number {
  if (typeof rawValue !== "string") {
    throw new NumericValidationError(
      `Expected non-negative integer: ${JSON.stringify(rawValue)}`,
    );
  }
  const cleaned = rawValue.trim().replaceAll(",", "");
  if (!/^\d+$/.test(cleaned)) {
    throw new NumericValidationError(
      `Expected non-negative integer: ${JSON.stringify(rawValue)}`,
    );
  }
  const value = BigInt(cleaned);
  if (value > MAX_SAFE_INTEGER) {
    throw new NumericValidationError(
      `Integer exceeds exact precision: ${JSON.stringify(rawValue)}`,
    );
  }
  return Number(value);
}

export function parseNonNegativeFloat(rawValue: string): number {
  if (typeof rawValue !== "string") {
    throw new NumericValidationError(
      `Expected non-negative number: ${JSON.stringify(rawValue)}`,
    );
  }
  const cleaned = rawValue.trim().replaceAll(",", "");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(cleaned)) {
    throw new NumericValidationError(
      `Expected non-negative number: ${JSON.stringify(rawValue)}`,
    );
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) {
    throw new NumericValidationError(
      `Expected finite non-negative number: ${JSON.stringify(rawValue)}`,
    );
  }
  return value;
}

export function parsePositiveFloat(rawValue: string): number {
  if (typeof rawValue !== "string") {
    throw new NumericValidationError(
      `Expected positive number: ${JSON.stringify(rawValue)}`,
    );
  }
  const cleaned = rawValue.trim().replaceAll(",", "");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(cleaned)) {
    throw new NumericValidationError(
      `Expected positive number: ${JSON.stringify(rawValue)}`,
    );
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    throw new NumericValidationError(
      `Expected positive finite number: ${JSON.stringify(rawValue)}`,
    );
  }
  return value;
}
