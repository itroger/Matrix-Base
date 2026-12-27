import { RevisionValidationError } from "./errors";

function escapeJsonString(value: string): string {
  return JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * Serialize JSON with sorted keys and canonical formatting so deterministic
 * revision identifiers remain stable across runtimes.
 */
export function canonicalJsonDumps(
  value: unknown,
  options: { float?: boolean } = {},
): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new RevisionValidationError(
        `Cannot serialize non-finite revision value: ${String(value)}`,
      );
    }
    if (options.float && Number.isInteger(value)) {
      return `${String(value)}.0`;
    }
    return String(value);
  }
  if (typeof value === "string") return escapeJsonString(value);
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJsonDumps(entry)).join(", ")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(
      ([left], [right]) => (left < right ? -1 : left > right ? 1 : 0),
    );
    return `{${entries
      .map(
        ([key, entry]) =>
          `${escapeJsonString(key)}: ${canonicalJsonDumps(entry)}`,
      )
      .join(", ")}}`;
  }
  throw new RevisionValidationError(
    `Cannot serialize revision value of type ${typeof value}`,
  );
}

export function canonicalFloatJson(value: number): string {
  return canonicalJsonDumps(value, { float: true });
}
