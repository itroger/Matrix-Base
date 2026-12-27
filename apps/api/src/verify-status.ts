import assert from "node:assert/strict";
import { createDatabase } from "@matrix-base/database";
import { SystemStatusResponse } from "@matrix-base/schemas";
import { createApp } from "./app";
import {
  createDistributedRateLimiter,
  createRateLimiter,
  createValkeyRateLimitStore,
} from "./rate-limit";
import { createMatrixAgentHealthProbe } from "./services/health-service";
import { createMeilisearchClient } from "./services/search-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for Status verification");
}
const valkeyUrl = Bun.env.VALKEY_URL?.trim();
const meiliUrl = Bun.env.MEILI_URL?.trim();

const database = createDatabase(connectionString);
const rateLimitStore = valkeyUrl
  ? createValkeyRateLimitStore(valkeyUrl)
  : undefined;
const meili = meiliUrl
  ? createMeilisearchClient({
      baseUrl: meiliUrl,
      ...(Bun.env.MEILI_MASTER_KEY ? { apiKey: Bun.env.MEILI_MASTER_KEY } : {}),
    })
  : undefined;
const namespace = `matrix-base:verify-status:${crypto.randomUUID()}`;
const clientKey = `verify-status-${crypto.randomUUID()}`;

try {
  // 1. Real dependency probes report honest live status.
  const dependencies = [
    { name: "postgresql" as const, required: true, check: database.ready },
    ...(meili
      ? [
          {
            name: "meilisearch" as const,
            required: false,
            check: () => meili.health(),
          },
        ]
      : []),
    ...(rateLimitStore
      ? [
          {
            name: "valkey" as const,
            required: false,
            check: () => rateLimitStore.ping(),
          },
        ]
      : []),
  ];
  const statusApp = createApp(database.ready, { dependencies });
  const statusResponse = await statusApp.request("/api/v1/status");
  assert.equal(statusResponse.status, 200);
  const status = SystemStatusResponse.parse(await statusResponse.json());
  assert.equal(status.status, "ok");
  assert.equal(
    status.dependencies.find((item) => item.name === "postgresql")?.status,
    "ok",
  );
  if (rateLimitStore) {
    assert.equal(
      status.dependencies.find((item) => item.name === "valkey")?.status,
      "ok",
    );
  }
  if (meili) {
    assert.equal(
      status.dependencies.find((item) => item.name === "meilisearch")?.status,
      "ok",
    );
  }
  console.log("Status probes OK:", status.status);

  // 2. Same dependency list degrades when an optional dependency fails.
  const degradedApp = createApp(database.ready, {
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      { name: "meilisearch", required: false, check: async () => false },
    ],
  });
  const degraded = SystemStatusResponse.parse(
    await (await degradedApp.request("/api/v1/status")).json(),
  );
  assert.equal(degraded.status, "degraded");

  // 2b. Optional matrix-agent probe marks status ok vs degraded.
  const gatewayOkApp = createApp(database.ready, {
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      createMatrixAgentHealthProbe({
        checkHealth: async () => ({
          reachable: true,
          ok: true,
          gatewayEnabled: true,
          status: "ok",
          latencyMs: 1,
        }),
      }),
    ],
  });
  const gatewayOk = SystemStatusResponse.parse(
    await (await gatewayOkApp.request("/api/v1/status")).json(),
  );
  assert.equal(gatewayOk.status, "ok");

  const gatewayDisabledApp = createApp(database.ready, {
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      createMatrixAgentHealthProbe({
        checkHealth: async () => ({
          reachable: true,
          ok: true,
          gatewayEnabled: false,
          status: "disabled",
          reason: "gateway_disabled",
          latencyMs: 1,
        }),
      }),
    ],
  });
  const gatewayDisabled = SystemStatusResponse.parse(
    await (await gatewayDisabledApp.request("/api/v1/status")).json(),
  );
  assert.equal(gatewayDisabled.status, "degraded");
  console.log("Degraded & Matrix-Agent status OK");

  if (rateLimitStore) {
    // 3. Two independent API instances share Valkey-backed rate limit quotas.
    const store = rateLimitStore;
    const createLimiter = (options: {
      scope: "global" | "auth" | "write" | "assistant";
      windowMs: number;
      max: number;
    }) =>
      createDistributedRateLimiter({
        store,
        namespace: `${namespace}:${options.scope}`,
        windowMs: options.windowMs,
        max: options.max,
      });
    const createRateLimitedApp = () =>
      createApp(database.ready, {
        rateLimit: {
          windowMs: 60_000,
          globalMax: 2,
          createLimiter,
        },
        getClientIp: (c) =>
          c.req.header("x-forwarded-for")?.split(",")[0]?.trim(),
      });
    const instanceA = createRateLimitedApp();
    const instanceB = createRateLimitedApp();
    const headers = { "x-forwarded-for": clientKey };

    const first = await instanceA.request("/api/v1", { headers });
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("x-ratelimit-limit"), "2");
    assert.equal(first.headers.get("x-ratelimit-remaining"), "1");

    const second = await instanceB.request("/api/v1", { headers });
    assert.equal(second.status, 200);
    assert.equal(second.headers.get("x-ratelimit-remaining"), "0");

    const third = await instanceA.request("/api/v1", { headers });
    assert.equal(third.status, 429);
    assert.equal(third.headers.get("x-ratelimit-remaining"), "0");
    assert.ok(third.headers.get("retry-after"));
    const thirdBody = (await third.json()) as {
      error?: { code?: string };
    };
    assert.equal(thirdBody.error?.code, "RATE_LIMITED");

    const fromOtherInstance = await instanceB.request("/api/v1", { headers });
    assert.equal(fromOtherInstance.status, 429);

    // Distinct clients are unaffected.
    const otherClient = await instanceA.request("/api/v1", {
      headers: { "x-forwarded-for": `${clientKey}-other` },
    });
    assert.equal(otherClient.status, 200);
    console.log("Distributed rate limiting OK");
  } else {
    const memoryLimiter = createRateLimiter({ windowMs: 60_000, max: 2 });
    assert.equal(memoryLimiter.check(clientKey).allowed, true);
    assert.equal(memoryLimiter.check(clientKey).allowed, true);
    const limited = memoryLimiter.check(clientKey);
    assert.equal(limited.allowed, false);
    assert.equal(limited.remaining, 0);
    console.log(
      "VALKEY_URL unset: in-memory rate limiting verified; distributed quota check skipped",
    );
  }
  console.log("verify-status completed successfully");
} finally {
  rateLimitStore?.close();
  await database.close();
}
