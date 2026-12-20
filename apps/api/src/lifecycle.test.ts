import { expect, test } from "bun:test";
import { createGracefulShutdown } from "./lifecycle";

test("graceful shutdown drains connections, closes resources and is idempotent", async () => {
  const events: string[] = [];
  const logs: string[] = [];
  let exits = 0;
  const shutdown = createGracefulShutdown({
    server: {
      async stop(closeActiveConnections) {
        events.push(`stop:${closeActiveConnections}`);
      },
    },
    onDrainStart: () => events.push("drain"),
    resources: [
      { name: "telemetry", close: () => void events.push("close:telemetry") },
      {
        name: "database",
        close: async () => void events.push("close:database"),
      },
    ],
    timeoutMs: 500,
    log: (_level, message) => void logs.push(message),
    exit: () => void exits++,
  });

  const first = shutdown("SIGTERM");
  const second = shutdown("SIGINT");
  expect(first).toBe(second);
  await Promise.all([first, second]);

  expect(events).toEqual([
    "drain",
    "stop:false",
    "close:telemetry",
    "close:database",
  ]);
  expect(logs).toContain("shutdown_started");
  expect(logs).toContain("shutdown_complete");
  expect(exits).toBe(1);
});

test("graceful shutdown force-closes after the drain timeout and continues past closer errors", async () => {
  const events: string[] = [];
  const logs: { message: string; fields?: Record<string, unknown> }[] = [];
  let exitCode: number | undefined;
  const shutdown = createGracefulShutdown({
    server: {
      stop(closeActiveConnections) {
        events.push(`stop:${closeActiveConnections}`);
        if (closeActiveConnections === false) {
          return new Promise<void>(() => {});
        }
      },
    },
    resources: [
      {
        name: "broken",
        close: () => {
          events.push("close:broken");
          throw new Error("closer failed");
        },
      },
      { name: "database", close: () => void events.push("close:database") },
    ],
    timeoutMs: 20,
    log: (level, message, fields) => {
      logs.push({ message, fields });
      if (level === "error") events.push(message);
    },
    exit: (code) => {
      exitCode = code;
    },
  });

  await shutdown("SIGINT");

  expect(events).toEqual([
    "stop:false",
    "stop:true",
    "close:broken",
    "shutdown_resource_failed",
    "close:database",
  ]);
  expect(logs.some((entry) => entry.message === "shutdown_drain_timeout")).toBe(
    true,
  );
  expect(exitCode).toBe(0);
});
