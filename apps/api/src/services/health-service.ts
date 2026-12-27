import type {
  DependencyName,
  SystemDependencyStatus,
  SystemStatus,
  SystemStatusResponse,
} from "@matrix-base/schemas";
import type { MatrixAgentClient } from "./matrix-agent-client";

export interface DependencyProbe {
  name: DependencyName;
  required: boolean;
  check(): Promise<boolean>;
}

export function createMatrixAgentHealthProbe(
  client: Pick<MatrixAgentClient, "checkHealth">,
  options: { timeoutMs?: number } = {},
): DependencyProbe {
  const timeoutMs =
    options.timeoutMs !== undefined &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : 2_000;
  return {
    name: "matrix-agent",
    required: false,
    check: async () => {
      const health = await client.checkHealth({ timeoutMs });
      return health.status === "ok";
    },
  };
}

export interface CollectStatusOptions {
  timeoutMs?: number;
  now?: () => number;
}

async function probeWithTimeout(
  probe: DependencyProbe,
  timeoutMs: number,
): Promise<SystemDependencyStatus> {
  const startedAt = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ok = false;
  try {
    const result = await Promise.race([
      probe.check(),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      }),
    ]);
    ok = result === true;
  } catch {
    ok = false;
  } finally {
    if (timer) clearTimeout(timer);
  }
  const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
  return {
    name: probe.name,
    required: probe.required,
    status: ok ? "ok" : "unavailable",
    latencyMs,
  };
}

export function deriveSystemStatus(
  dependencies: SystemDependencyStatus[],
): SystemStatus {
  if (dependencies.some((item) => item.required && item.status !== "ok")) {
    return "unavailable";
  }
  if (dependencies.some((item) => item.status !== "ok")) {
    return "degraded";
  }
  return "ok";
}

export async function collectSystemStatus(
  probes: DependencyProbe[],
  options: CollectStatusOptions = {},
): Promise<SystemStatusResponse> {
  const timeoutMs = options.timeoutMs ?? 2_000;
  const now = options.now ?? Date.now;
  const dependencies = await Promise.all(
    probes.map((probe) => probeWithTimeout(probe, timeoutMs)),
  );
  return {
    status: deriveSystemStatus(dependencies),
    checkedAt: new Date(now()).toISOString(),
    dependencies,
  };
}
