import { execFileSync } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createDatabase, type Database, sql } from "@matrix-base/database";

const json = process.argv.includes("--json");
const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for ops:backup-drill");
}
const repoRoot = resolve(import.meta.dir, "../../..");
const startedAt = new Date();
const startedAtMs = performance.now();
const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
const restoreDb = `matrix-base_restore_drill_${suffix}`;
const tempDir = await mkdtemp(join(tmpdir(), "matrix-base-backup-drill-"));
const dumpPath = join(tempDir, "matrix-base.dump");

function runCommand(
  command: string,
  args: string[],
  options: { cwd?: string; env?: Record<string, string | undefined> } = {},
): string {
  return execFileSync(command, args, {
    cwd: options.cwd ?? repoRoot,
    env: { ...process.env, ...options.env },
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
}

function extractRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  if (
    typeof result === "object" &&
    result !== null &&
    "rows" in result &&
    Array.isArray((result as { rows?: unknown }).rows)
  ) {
    return (result as { rows: Record<string, unknown>[] }).rows;
  }
  return [];
}

interface TableFingerprint {
  table: string;
  rows: number;
  digest: string;
}

async function tableFingerprints(db: Database): Promise<TableFingerprint[]> {
  const tablesResult = await db.execute(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `);
  const fingerprints: TableFingerprint[] = [];
  for (const row of extractRows(tablesResult)) {
    const table = String(row.table_name ?? "");
    if (!table) continue;
    const quoted = `"${table.replaceAll('"', '""')}"`;
    const result = await db.execute(
      sql.raw(
        `SELECT count(*)::bigint AS row_count, md5(coalesce(string_agg(t::text, E'\\n' ORDER BY t::text), '')) AS digest FROM public.${quoted} AS t`,
      ),
    );
    const summary = extractRows(result)[0];
    fingerprints.push({
      table,
      rows: Number(summary?.row_count ?? 0),
      digest: String(summary?.digest ?? ""),
    });
  }
  return fingerprints;
}

let restoreCreated = false;
let sourceConnection: ReturnType<typeof createDatabase> | undefined;
let sourceDb: Database | undefined;
let restoreConnection: ReturnType<typeof createDatabase> | undefined;
let restoreDatabase: Database | undefined;
let resultPayload: Record<string, unknown> | undefined;

try {
  runCommand("pg_dump", [
    "--format=custom",
    "--no-owner",
    "--no-privileges",
    "--file",
    dumpPath,
    connectionString,
  ]);
  const dumpBytes = (await stat(dumpPath)).size;

  sourceConnection = createDatabase(connectionString);
  sourceDb = sourceConnection.db;
  const expectedFingerprints = await tableFingerprints(sourceDb);

  runCommand("psql", [
    "--dbname",
    connectionString,
    "--set",
    "ON_ERROR_STOP=1",
    "--command",
    `CREATE DATABASE "${restoreDb}"`,
  ]);
  restoreCreated = true;

  const restoreUrl = new URL(connectionString);
  restoreUrl.pathname = `/${restoreDb}`;
  const restoreConnectionString = restoreUrl.toString();
  runCommand("pg_restore", [
    "--dbname",
    restoreConnectionString,
    "--no-owner",
    "--no-privileges",
    "--exit-on-error",
    dumpPath,
  ]);

  // Re-applying migrations to the restore proves the restored schema is
  // idempotent and current before running constraint verification.
  runCommand("bun", ["--filter", "@matrix-base/database", "db:migrate"], {
    env: { ...process.env, DATABASE_URL: restoreConnectionString },
  });
  runCommand("bun", ["--filter", "@matrix-base/database", "db:verify"], {
    env: { ...process.env, DATABASE_URL: restoreConnectionString },
  });

  restoreConnection = createDatabase(restoreConnectionString);
  restoreDatabase = restoreConnection.db;
  const restoredFingerprints = await tableFingerprints(restoreDatabase);
  const expectedByTable = new Map(
    expectedFingerprints.map((entry) => [entry.table, entry]),
  );
  const restoredByTable = new Map(
    restoredFingerprints.map((entry) => [entry.table, entry]),
  );
  const tableNames = new Set([
    ...expectedByTable.keys(),
    ...restoredByTable.keys(),
  ]);
  const mismatches: string[] = [];
  let rowsCompared = 0;
  for (const tableName of tableNames) {
    const expected = expectedByTable.get(tableName);
    const restored = restoredByTable.get(tableName);
    if (!expected || !restored) {
      mismatches.push(`${tableName}: missing on one side`);
      continue;
    }
    rowsCompared += expected.rows;
    if (
      expected.rows !== restored.rows ||
      expected.digest !== restored.digest
    ) {
      mismatches.push(
        `${tableName}: source ${expected.rows} rows/${expected.digest}, restored ${restored.rows} rows/${restored.digest}`,
      );
    }
  }
  if (mismatches.length > 0) {
    throw new Error(
      `Restored database content does not match source:\n${mismatches.join("\n")}`,
    );
  }

  const extensionRows = extractRows(
    await restoreDatabase.execute(sql`
      SELECT extname FROM pg_extension WHERE extname = 'vector'
    `),
  );
  if (extensionRows.length === 0) {
    throw new Error("Restored database is missing the pgvector extension");
  }
  await restoreConnection.close();
  restoreConnection = undefined;
  restoreDatabase = undefined;

  resultPayload = {
    status: "ok",
    startedAt: startedAt.toISOString(),
    durationMs: Math.round((performance.now() - startedAtMs) * 100) / 100,
    dumpBytes,
    restoreDatabase: restoreDb,
    tablesCompared: tableNames.size,
    rowsCompared,
    contentMatches: true,
    migrationsIdempotent: true,
    constraintsVerified: true,
    pgvectorInstalled: true,
  };
} finally {
  await restoreConnection?.close().catch(() => undefined);
  await sourceConnection?.close().catch(() => undefined);
  try {
    if (restoreCreated) {
      runCommand("psql", [
        "--dbname",
        connectionString,
        "--set",
        "ON_ERROR_STOP=1",
        "--command",
        `DROP DATABASE IF EXISTS "${restoreDb}" WITH (FORCE)`,
      ]);
    }
  } catch (error) {
    console.error(`Failed to drop ${restoreDb}:`, error);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

if (!resultPayload) {
  throw new Error("Backup restore drill did not complete");
}
if (json) {
  console.log(JSON.stringify(resultPayload, null, 2));
} else {
  const report = resultPayload as {
    startedAt: string;
    durationMs: number;
    dumpBytes: number;
    restoreDatabase: string;
    tablesCompared: number;
    rowsCompared: number;
  };
  console.log("Matrix-Base backup/restore drill PASSED");
  console.log(`- Started: ${report.startedAt}`);
  console.log(`- Duration: ${report.durationMs} ms`);
  console.log(`- Dump size: ${report.dumpBytes} bytes`);
  console.log(
    `- Restored temporary database: ${report.restoreDatabase} (dropped)`,
  );
  console.log(
    `- Logical content verified: ${report.tablesCompared} tables, ${report.rowsCompared} rows, all row counts and content digests match`,
  );
  console.log(
    "- Migrations re-applied idempotently and storage constraints verified",
  );
  console.log("- pgvector extension present after restore");
}
