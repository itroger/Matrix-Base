export interface ShutdownServer {
  stop(closeActiveConnections?: boolean): void | Promise<void>;
}

export interface ShutdownResource {
  name: string;
  close(): void | Promise<void>;
}

export interface GracefulShutdownOptions {
  server: ShutdownServer;
  resources: ShutdownResource[];
  onDrainStart?: () => void;
  timeoutMs?: number;
  log?: (
    level: "info" | "warn" | "error",
    message: string,
    fields?: Record<string, unknown>,
  ) => void;
  exit?: (code: number) => void;
}

/**
 * Returns an idempotent shutdown handler: readiness flips first, the HTTP
 * server stops accepting connections and drains in-flight requests up to the
 * timeout, then remaining active connections are closed and resources are
 * released even if an individual closer throws.
 */
export function createGracefulShutdown(
  options: GracefulShutdownOptions,
): (signal: string) => Promise<void> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const log =
    options.log ??
    ((level, message, fields = {}) => {
      const payload = {
        timestamp: new Date().toISOString(),
        level,
        service: "matrix-base-api",
        message,
        ...fields,
      };
      if (level === "error") console.error(JSON.stringify(payload));
      else if (level === "warn") console.warn(JSON.stringify(payload));
      else console.log(JSON.stringify(payload));
    });
  let running: Promise<void> | undefined;

  return (signal: string) => {
    if (running) return running;
    running = (async () => {
      log("info", "shutdown_started", { signal, timeoutMs });
      options.onDrainStart?.();
      const drainStartedAt = performance.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      });
      const drain = Promise.resolve()
        .then(() => options.server.stop(false))
        .then(() => "stopped" as const)
        .catch(() => "stopped" as const);
      const outcome = await Promise.race([drain, timeout]);
      if (timer) clearTimeout(timer);
      if (outcome === "timeout") {
        log("warn", "shutdown_drain_timeout", {
          signal,
          timeoutMs,
          durationMs:
            Math.round((performance.now() - drainStartedAt) * 100) / 100,
        });
        try {
          await options.server.stop(true);
        } catch {
          // Force-closing may fail if the server already stopped; continue.
        }
      }
      for (const resource of options.resources) {
        try {
          await resource.close();
        } catch (error) {
          log("error", "shutdown_resource_failed", {
            resource: resource.name,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      log("info", "shutdown_complete", {
        signal,
        timedOut: outcome === "timeout",
        durationMs:
          Math.round((performance.now() - drainStartedAt) * 100) / 100,
      });
      options.exit?.(0);
    })();
    return running;
  };
}
