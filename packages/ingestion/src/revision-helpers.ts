import {
  CreateRevisionRequest,
  DataSource,
  type DomainEntityName,
  domainFields,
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

function rawValueFor(value: unknown): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

export function buildDirectRevisions(options: {
  entity: DomainEntityName;
  recordId: string;
  source: RevisionSource;
  values: Record<string, unknown>;
  exclude?: readonly string[];
  rawValues?: Record<string, string | undefined>;
  rawUnits?: Record<string, string | undefined>;
}): CreateRevisionRequest[] {
  const excluded = new Set(options.exclude ?? []);
  return domainFields(options.entity).flatMap(([field]) => {
    if (excluded.has(field)) return [];
    const value = options.values[field];
    if (value === undefined) return [];
    const rawUnit = options.rawUnits?.[field];
    return [
      buildRevision({
        entity: options.entity,
        recordId: options.recordId,
        field,
        value,
        rawValue: options.rawValues?.[field] ?? rawValueFor(value),
        ...(rawUnit === undefined ? {} : { rawUnit }),
        source: options.source,
      }),
    ];
  });
}

export function hardwareFields(
  hardware: import("./manifests").GpuManifest["hardware"],
  hardwareId: string,
  manufacturerId: string,
  manufacturerSlug: string,
  kind: "gpu" | "cpu" | "motherboard",
  source: RevisionSource,
) {
  const { id: _id, ...fields } = hardware;
  return buildDirectRevisions({
    entity: "hardware",
    recordId: hardwareId,
    source,
    values: { ...fields, manufacturerId, kind },
    rawValues: { manufacturerId: manufacturerSlug },
  });
}
