import { expect, test } from "bun:test";
import { SystemStatusResponse } from "@matrix-base/schemas";
import {
  collectSystemStatus,
  createMatrixAgentHealthProbe,
  deriveSystemStatus,
} from "./health-service";

test("system status derives ok, degraded and unavailable states", () => {
  expect(
    deriveSystemStatus([
      { name: "postgresql", required: true, status: "ok" },
      { name: "meilisearch", required: false, status: "ok" },
    ]),
  ).toBe("ok");
  expect(
    deriveSystemStatus([
      { name: "postgresql", required: true, status: "ok" },
      { name: "meilisearch", required: false, status: "unavailable" },
    ]),
  ).toBe("degraded");
  expect(
    deriveSystemStatus([
      { name: "postgresql", required: true, status: "unavailable" },
      { name: "meilisearch", required: false, status: "ok" },
    ]),
  ).toBe("unavailable");
  expect(
    deriveSystemStatus([
      { name: "postgresql", required: true, status: "ok" },
      { name: "matrix-agent", required: false, status: "unavailable" },
    ]),
  ).toBe("degraded");
  expect(
    deriveSystemStatus([
      { name: "postgresql", required: true, status: "ok" },
      { name: "matrix-agent", required: false, status: "ok" },
    ]),
  ).toBe("ok");
});

test("collectSystemStatus validates optional matrix-agent dependency status", async () => {
  const degraded = await collectSystemStatus([
    { name: "postgresql", required: true, check: async () => true },
    { name: "matrix-agent", required: false, check: async () => false },
  ]);
  expect(SystemStatusResponse.safeParse(degraded).success).toBe(true);
  expect(degraded.status).toBe("degraded");

  const healthy = await collectSystemStatus([
    { name: "postgresql", required: true, check: async () => true },
    { name: "matrix-agent", required: false, check: async () => true },
  ]);
  expect(SystemStatusResponse.safeParse(healthy).success).toBe(true);
  expect(healthy.status).toBe("ok");
});

test("collectSystemStatus probes dependencies in parallel and times out hung probes", async () => {
  const startedAt = Date.now();
  const result = await collectSystemStatus(
    [
      {
        name: "postgresql",
        required: true,
        check: async () => true,
      },
      {
        name: "meilisearch",
        required: false,
        check: async () => false,
      },
      {
        name: "valkey",
        required: false,
        check: () => new Promise<boolean>(() => {}),
      },
      {
        name: "valkey",
        required: false,
        check: async () => {
          throw new Error("private driver detail");
        },
      },
    ],
    { timeoutMs: 25, now: () => Date.parse("2026-01-01T00:00:00.000Z") },
  );
  expect(Date.now() - startedAt).toBeLessThan(1_000);
  expect(SystemStatusResponse.safeParse(result).success).toBe(true);
  expect(result.status).toBe("degraded");
  expect(result.checkedAt).toBe("2026-01-01T00:00:00.000Z");
  expect(result.dependencies.map((item) => item.status)).toEqual([
    "ok",
    "unavailable",
    "unavailable",
    "unavailable",
  ]);
  expect(JSON.stringify(result)).not.toContain("private driver detail");
  for (const dependency of result.dependencies) {
    expect(dependency.latencyMs).toBeGreaterThanOrEqual(0);
  }
});

test("createMatrixAgentHealthProbe maps ok, disabled, and unavailable gateway states", async () => {
  const okProbe = createMatrixAgentHealthProbe({
    checkHealth: async () => ({
      reachable: true,
      ok: true,
      gatewayEnabled: true,
      status: "ok",
      latencyMs: 2,
    }),
  });
  expect(await okProbe.check()).toBe(true);

  const disabledProbe = createMatrixAgentHealthProbe({
    checkHealth: async () => ({
      reachable: true,
      ok: true,
      gatewayEnabled: false,
      status: "disabled",
      reason: "gateway_disabled",
      latencyMs: 2,
    }),
  });
  expect(await disabledProbe.check()).toBe(false);

  const downProbe = createMatrixAgentHealthProbe({
    checkHealth: async () => ({
      reachable: false,
      ok: false,
      gatewayEnabled: false,
      status: "unavailable",
      reason: "GATEWAY_UNAVAILABLE",
      latencyMs: 2,
    }),
  });
  expect(await downProbe.check()).toBe(false);
});
