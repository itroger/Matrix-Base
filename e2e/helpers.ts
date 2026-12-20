import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const repoRoot = process.cwd();
export const E2E_API_PORT = 4100;
export const E2E_WEB_PORT = 3100;
export const E2E_API_ORIGIN = `http://127.0.0.1:${E2E_API_PORT}`;
export const E2E_WEB_ORIGIN = `http://localhost:${E2E_WEB_PORT}`;
export const E2E_SUBMITTER_TOKEN = "e2e-submitter-token-0001";
export const E2E_SUBMITTER_ID = "00000000-0000-4000-8000-00000000e001";

export function parseDotEnv(): Record<string, string> {
  const path = resolve(repoRoot, ".env");
  if (!existsSync(path)) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

export function mergedEnv(): Record<string, string> {
  const merged: Record<string, string> = { ...parseDotEnv() };
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

export function databaseUrl(): string {
  const value = process.env.DATABASE_URL ?? parseDotEnv().DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL is required for E2E helpers");
  }
  return value;
}

export function promoteReviewer(email: string): void {
  execFileSync("bun", ["run", "auth:role", "--", email, "reviewer"], {
    cwd: repoRoot,
    env: { ...mergedEnv(), DATABASE_URL: databaseUrl() },
    encoding: "utf8",
    stdio: "pipe",
  });
}

export function cleanupE2e(payload: {
  technologyId?: string;
  recordIds?: string[];
  revisionIds?: string[];
  sourceId?: string;
  sourceIds?: string[];
  email?: string;
}): void {
  execFileSync(
    "bun",
    ["apps/api/src/cleanup-e2e.ts", JSON.stringify(payload)],
    {
      cwd: repoRoot,
      env: { ...mergedEnv(), DATABASE_URL: databaseUrl() },
      encoding: "utf8",
      stdio: "pipe",
    },
  );
}
