import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { runIngestion } from "@matrix-base/ingestion";
import type {
  JobDefinition,
  ScheduledJobDefinition,
} from "./services/job-queue";
import type { SearchIndexer } from "./services/search-service";
import type { SemanticIndexer } from "./services/semantic-service";

const repoRoot = resolve(import.meta.dir, "../../..");
const manifestsRoot = resolve(repoRoot, "data/manifests");

async function collectJsonFiles(directory: string): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectJsonFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      files.push(fullPath);
    }
  }
  return files;
}

async function resolveManifestPaths(
  payload: Record<string, unknown>,
): Promise<string[]> {
  if (payload.manifests === undefined) {
    return collectJsonFiles(manifestsRoot);
  }
  if (
    !Array.isArray(payload.manifests) ||
    payload.manifests.some((item) => typeof item !== "string")
  ) {
    throw new Error(
      "ingestion-submit payload.manifests must be an array of manifest paths",
    );
  }
  return payload.manifests.map((item) => {
    const absolute = resolve(repoRoot, item as string);
    if (
      absolute !== manifestsRoot &&
      !absolute.startsWith(`${manifestsRoot}${sep}`)
    ) {
      throw new Error(
        `Manifest path escapes the ingestion manifests directory: ${item as string}`,
      );
    }
    return absolute;
  });
}

export async function runIngestionSubmit(
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const manifestPaths = await resolveManifestPaths(payload);
  if (manifestPaths.length === 0) {
    throw new Error("No ingestion manifest JSON files were found");
  }
  const token = Bun.env.INGESTION_TOKEN?.trim();
  if (!token) {
    throw new Error("INGESTION_TOKEN is required for ingestion-submit jobs");
  }
  const apiUrl = Bun.env.API_BASE_URL ?? "http://127.0.0.1:3080";
  const outcome = await runIngestion({
    manifestPaths,
    apiUrl,
    token,
  });
  if (outcome.dryRun) {
    throw new Error("Ingestion-submit jobs require live submission results");
  }
  const revisionCount = outcome.results.reduce(
    (total, result) => total + result.submittedCount,
    0,
  );
  return {
    submittedFiles: manifestPaths.length,
    bundles: outcome.results.length,
    revisionCount,
  };
}

export function createProductionJobs(options: {
  searchIndex?: SearchIndexer;
  semanticIndex?: SemanticIndexer;
}): JobDefinition[] {
  return [
    {
      name: "search-reindex",
      options: {
        retryLimit: 2,
        retryDelay: 5,
        retryBackoff: true,
        expireInSeconds: 120,
      },
      async handler() {
        if (!options.searchIndex) {
          throw new Error(
            "Search index is not configured (MEILI_URL and DATABASE_URL required)",
          );
        }
        return options.searchIndex.reindex();
      },
    },
    {
      name: "semantic-reindex",
      options: {
        retryLimit: 2,
        retryDelay: 10,
        retryBackoff: true,
        expireInSeconds: 300,
      },
      async handler() {
        if (!options.semanticIndex) {
          throw new Error("Semantic search index is not configured");
        }
        return options.semanticIndex.reindex();
      },
    },
    {
      name: "ingestion-submit",
      options: {
        retryLimit: 2,
        retryDelay: 30,
        retryBackoff: true,
        expireInSeconds: 300,
      },
      async handler(job) {
        return runIngestionSubmit(job.data);
      },
    },
  ];
}

export function createProductionSchedules(options: {
  searchEnabled: boolean;
  semanticEnabled?: boolean;
}): ScheduledJobDefinition[] {
  const schedules: ScheduledJobDefinition[] = [];
  const searchCron = Bun.env.JOBS_SEARCH_REINDEX_CRON ?? "0 */6 * * *";
  if (options.searchEnabled && searchCron && searchCron !== "off") {
    schedules.push({ queue: "search-reindex", cron: searchCron });
  }
  const semanticCron = Bun.env.JOBS_SEMANTIC_REINDEX_CRON ?? "15 */6 * * *";
  if (options.semanticEnabled && semanticCron && semanticCron !== "off") {
    schedules.push({ queue: "semantic-reindex", cron: semanticCron });
  }
  const ingestionCron = Bun.env.JOBS_INGESTION_CRON;
  if (ingestionCron && ingestionCron !== "off") {
    schedules.push({ queue: "ingestion-submit", cron: ingestionCron });
  }
  return schedules;
}
