import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";

export type LogLevel = "info" | "warn" | "error";

export interface RequestLogEntry {
  requestId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  errorCode?: string;
  traceId?: string;
}

export function emitJsonLog(
  level: LogLevel,
  message: string,
  fields: Record<string, unknown> = {},
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    service: "matrix-base-api",
    message,
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function createRequestLogger(): (entry: RequestLogEntry) => void {
  return (entry) => {
    const level: LogLevel =
      entry.status >= 500 ? "error" : entry.status >= 400 ? "warn" : "info";
    emitJsonLog(level, "http_request", { ...entry });
  };
}

export interface TelemetryHandle {
  enabled: boolean;
  shutdown(): Promise<void>;
}

export function startTelemetry(
  options: { serviceName?: string; enabled?: boolean } = {},
): TelemetryHandle {
  const serviceName =
    options.serviceName ?? Bun.env.OTEL_SERVICE_NAME ?? "matrix-base-api";
  const enabled =
    options.enabled ??
    (Bun.env.OTEL_ENABLED === "true" ||
      Boolean(Bun.env.OTEL_EXPORTER_OTLP_ENDPOINT));
  if (!enabled) {
    return { enabled: false, async shutdown() {} };
  }

  const tracesEndpoint = Bun.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
  const exporter = new OTLPTraceExporter(
    tracesEndpoint ? { url: tracesEndpoint } : {},
  );
  const sdk = new NodeSDK({
    serviceName,
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
    }),
    traceExporter: exporter,
  });
  sdk.start();
  emitJsonLog("info", "telemetry_started", { serviceName });
  return {
    enabled: true,
    async shutdown() {
      await sdk.shutdown();
    },
  };
}
