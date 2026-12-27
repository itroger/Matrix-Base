import assert from "node:assert/strict";
import { createDatabase } from "@matrix-base/database";
import { RedisClient } from "bun";
import { createApp } from "./app";

const database = createDatabase(Bun.env.DATABASE_URL ?? "");
const cache = new RedisClient(Bun.env.VALKEY_URL ?? "redis://127.0.0.1:6379", {
  autoReconnect: false,
  connectionTimeout: 3000,
});
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: createApp(database.ready).fetch,
});
try {
  const ready = await fetch(new URL("/ready", server.url), {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(ready.status, 200, "PostgreSQL or pgvector unavailable");
  console.log("PostgreSQL + pgvector OK via HTTP /ready");
  assert.equal(await cache.send("PING", []), "PONG");
  console.log("Valkey OK");
  const health = await fetch(
    new URL("/health", Bun.env.MEILI_URL ?? "http://127.0.0.1:7700"),
    { signal: AbortSignal.timeout(5000) },
  );
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "available" });
  console.log("Meilisearch OK");
} finally {
  await server.stop(true);
  cache.close();
  await database.close();
}
