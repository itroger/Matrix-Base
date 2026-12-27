import {
  CreateRevisionRequest,
  DataSource,
  type DomainEntityName,
} from "@matrix-base/schemas";
import { canonicalJsonDumps } from "./canonical";
import { ManifestValidationError, RevisionValidationError } from "./errors";
import type { ManifestSource } from "./manifests";
import { deterministicUuid } from "./normalize";

type RevisionSource = CreateRevisionRequest["source"];

export function buildSource(rawSource: ManifestSource): RevisionSource {
  const id =
    rawSource.id ??
    deterministicUuid(
      "source",
      `${rawSource.url}|${rawSource.retrievedAt}|${rawSource.locator}`,
    );
  const parsed = DataSource.safeParse({
    id,
    kind: rawSource.kind,
    publisher: rawSource.publisher,
    url: rawSource.url,
    retrievedAt: rawSource.retrievedAt,
    locator: rawSource.locator,
  });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new ManifestValidationError(
      "Invalid source snapshot in manifest",
      issues,
    );
  }
  return parsed.data;
}

export function buildRevision(options: {
  entity: DomainEntityName;
  recordId: string;
  field: string;
  value: unknown;
  rawValue: string;
  rawUnit?: string;
  source: RevisionSource;
  canonicalValue?: string;
}): CreateRevisionRequest {
  const {
    entity,
    recordId,
    field,
    value,
    rawValue,
    rawUnit,
    source,
    canonicalValue,
  } = options;
  const revisionId = deterministicUuid(
    "revision",
    `${source.id}|${entity}|${recordId}|${field}|${canonicalValue ?? canonicalJsonDumps(value)}|${rawValue}|${rawUnit ?? ""}`,
  );
  const payload: Record<string, unknown> = {
    id: revisionId,
    entity,
    recordId,
    field,
    value,
    rawValue,
    source,
  };
  if (rawUnit !== undefined) {
    payload.rawUnit = rawUnit;
  }
  const parsed = CreateRevisionRequest.safeParse(payload);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new RevisionValidationError(
      `Generated revision ${entity}.${field} failed schema validation`,
      issues,
    );
  }
  return parsed.data;
}

export function resolveClaimUnit(
  rawUnit: string | undefined,
  defaultUnit: string | undefined,
): string | undefined {
  const unit = rawUnit ?? defaultUnit;
  if (unit === undefined) return undefined;
  const trimmed = unit.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
