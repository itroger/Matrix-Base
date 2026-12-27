import { readFile } from "node:fs/promises";
import { type SubmitOptions, submitRevisions } from "./client";
import { ConfigurationError, ManifestReadError } from "./errors";
import { parseManifestJson } from "./manifests";
import {
  type BenchmarkBundleIds,
  buildManifestRevisions,
  type GpuBundleIds,
  type ManifestBundle,
  type ModelBundleIds,
} from "./revisions";

export type ManifestKind = "gpu" | "model" | "benchmark";

export interface IngestionSubmission<K extends ManifestKind, Ids> {
  kind: K;
  ids: Ids;
  submittedCount: number;
  revisionIds: string[];
}

export type GpuIngestionResult = IngestionSubmission<"gpu", GpuBundleIds>;
export type ModelIngestionResult = IngestionSubmission<"model", ModelBundleIds>;
export type BenchmarkIngestionResult = IngestionSubmission<
  "benchmark",
  BenchmarkBundleIds
>;
export type IngestionResult =
  GpuIngestionResult | ModelIngestionResult | BenchmarkIngestionResult;

export interface RunIngestionOptions {
  manifestPaths: readonly string[];
  apiUrl?: string;
  token?: string;
  dryRun?: boolean;
  timeoutMs?: number;
  fetchImpl?: SubmitOptions["fetchImpl"];
}

export type IngestionRunResult =
  | { dryRun: true; bundles: ManifestBundle[] }
  | { dryRun: false; results: IngestionResult[] };

export async function readManifestFile(path: string): Promise<ManifestBundle> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    throw new ManifestReadError(path, { cause: error });
  }
  return buildManifestRevisions(parseManifestJson(text, path));
}

export async function submitBundle<B extends ManifestBundle>(
  bundle: B,
  options: SubmitOptions,
): Promise<IngestionSubmission<B["kind"], B["ids"]>> {
  const created = await submitRevisions(bundle.revisions, options);
  return {
    kind: bundle.kind,
    ids: bundle.ids,
    submittedCount: created.length,
    revisionIds: created.map((revision) => revision.id),
  } as IngestionSubmission<B["kind"], B["ids"]>;
}

/**
 * Parse and normalize manifest files, then either return the dry-run bundles
 * or submit every revision as pending through the Matrix-Base revisions API.
 */
export async function runIngestion(
  options: RunIngestionOptions,
): Promise<IngestionRunResult> {
  if (options.manifestPaths.length === 0) {
    throw new ConfigurationError(
      "At least one manifest path is required for ingestion",
    );
  }
  const dryRun = options.dryRun ?? false;
  if (!dryRun) {
    if (!options.apiUrl) {
      throw new ConfigurationError("apiUrl is required for live ingestion");
    }
    if (!options.token || options.token.trim().length === 0) {
      throw new ConfigurationError("token is required for live ingestion");
    }
  }

  const bundles: ManifestBundle[] = [];
  for (const path of options.manifestPaths) {
    bundles.push(await readManifestFile(path));
  }

  if (dryRun) {
    return { dryRun: true, bundles };
  }

  const submitOptions: SubmitOptions = {
    apiUrl: options.apiUrl as string,
    token: options.token as string,
    ...(options.timeoutMs !== undefined
      ? { timeoutMs: options.timeoutMs }
      : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
  };
  const results: IngestionResult[] = [];
  for (const bundle of bundles) {
    if (bundle.kind === "gpu") {
      results.push(await submitBundle(bundle, submitOptions));
    } else if (bundle.kind === "model") {
      results.push(await submitBundle(bundle, submitOptions));
    } else {
      results.push(await submitBundle(bundle, submitOptions));
    }
  }
  return { dryRun: false, results };
}
