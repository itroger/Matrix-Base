import { createDatabase } from "@matrix-base/database";
import { JobRunQuery } from "@matrix-base/schemas";
import { PgBoss } from "pg-boss";
import { createJobRunReader } from "./services/job-queue";

const [command, ...rest] = process.argv.slice(2);
const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  console.error("DATABASE_URL is required for job commands");
  process.exit(1);
}
const schema = Bun.env.PG_BOSS_SCHEMA;

if (command === "trigger") {
  const queue = rest[0];
  if (!queue) {
    console.error("Usage: jobs-cli.ts trigger <queue> [jsonPayload]");
    process.exit(1);
  }
  let payload: Record<string, unknown> = {};
  if (rest[1]) {
    try {
      const parsed: unknown = JSON.parse(rest[1]);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        throw new Error("Payload must be a JSON object");
      }
      payload = parsed as Record<string, unknown>;
    } catch (error) {
      console.error(
        `Invalid payload JSON: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    }
  }
  const boss = new PgBoss({
    connectionString,
    ...(schema ? { schema } : {}),
  });
  boss.on("error", (error) => console.error("pg-boss error", error));
  await boss.start();
  try {
    await boss.createQueue(queue);
    const jobId = await boss.send(queue, payload);
    console.log(JSON.stringify({ status: "enqueued", queue, jobId, payload }));
  } finally {
    await boss.stop({ graceful: true });
  }
} else if (command === "runs") {
  const args = rest;
  const rawQuery: Record<string, string> = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--queue" && args[index + 1]) {
      rawQuery.queue = args[index + 1] as string;
      index += 1;
    } else if (arg === "--status" && args[index + 1]) {
      rawQuery.status = args[index + 1] as string;
      index += 1;
    } else if (arg === "--limit" && args[index + 1]) {
      rawQuery.limit = args[index + 1] as string;
      index += 1;
    }
  }
  const parsed = JobRunQuery.safeParse(rawQuery);
  if (!parsed.success) {
    console.error(
      "Usage: jobs-cli.ts runs [--queue <name>] [--status running|succeeded|failed] [--limit 1-100]",
    );
    process.exit(1);
  }
  const database = createDatabase(connectionString);
  try {
    const items = await createJobRunReader(database.db).list(parsed.data);
    console.log(JSON.stringify({ items }, null, 2));
  } finally {
    await database.close();
  }
} else {
  console.error("Usage: jobs-cli.ts <trigger|runs> ...");
  process.exit(1);
}
