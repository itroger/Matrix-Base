import assert from "node:assert/strict";
import { createDatabase } from "@matrix-base/database";
import { RedisClient } from "bun";
import { createApp } from "./app";

const database = createDatabase(Bun.env.DATABASE_URL ?? "");
const valkeyUrl = Bun.env.VALKEY_URL?.trim();
const meiliUrl = Bun.env.MEILI_URL?.trim();
const cache = valkeyUrl
  ? new RedisClient(valkeyUrl, {
      autoReconnect: false,
      connectionTimeout: 3000,
    })
  : undefined;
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

  if (cache) {
    try {
      assert.equal(await cache.send("PING", []), "PONG");
      console.log("Valkey OK");
    } catch (error) {
      console.warn(
        `Valkey configured but unavailable (optional; falling back to local rate limits/cache): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  } else {
    console.log("Valkey not configured (optional)");
  }

  if (meiliUrl) {
    try {
      const health = await fetch(new URL("/health", meiliUrl), {
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(health.status, 200);
      const body = (await health.json()) as { status?: string };
      assert.equal(body.status, "available");
      console.log("Meilisearch OK");
    } catch (error) {
      console.warn(
        `Meilisearch configured but unavailable (optional; falling back to catalog search): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  } else {
    console.log("Meilisearch not configured (optional)");
  }
} finally {
  await server.stop(true);
  cache?.close();
  await database.close();
}
