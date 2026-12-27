import { spawn, spawnSync } from "node:child_process";
import { resolve } from "node:path";

function envValue(name: string): string | undefined {
  return process.env[name];
}

function resolveReviewerToken(): string | undefined {
  const raw = envValue("REVIEWER_TOKENS");
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Record<string, { role?: string } | null>;
    for (const [token, actor] of Object.entries(parsed)) {
      if (
        token.trim().length >= 16 &&
        (actor?.role === "reviewer" || actor?.role === "admin")
      ) {
        return token;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1])
    return process.argv[index + 1] as string;
  return fallback;
}

const mode = arg("mode", "stress") === "soak" ? "soak" : "stress";
const durationSeconds = Number(arg("duration", mode === "soak" ? "60" : "15"));
const concurrency = Number(arg("concurrency", mode === "soak" ? "8" : "20"));
const intervalSeconds = Number(arg("interval", "10"));
const port = Number(arg("port", "4210"));
const externalBaseUrl = arg("base-url", "").replace(/\/+$/, "");
const allowAi = process.argv.includes("--allow-ai");
const maxRssGrowthMb = Number(arg("max-rss-growth-mb", "64"));
if (
  !Number.isFinite(durationSeconds) ||
  durationSeconds <= 0 ||
  !Number.isInteger(concurrency) ||
  concurrency <= 0 ||
  !Number.isFinite(intervalSeconds) ||
  intervalSeconds <= 0 ||
  !Number.isInteger(port)
) {
  throw new Error("Invalid duration, concurrency, interval or port argument");
}

const reviewerToken = resolveReviewerToken();
const authHeaders: Record<string, string> = reviewerToken
  ? { authorization: `Bearer ${reviewerToken}` }
  : {};
const repoRoot = resolve(import.meta.dir, "..");
const baseUrl = externalBaseUrl || `http://127.0.0.1:${port}`;
const apiEnv = {
  ...process.env,
  API_PORT: String(port),
  API_HOST: "127.0.0.1",
  API_BASE_URL: baseUrl,
  RATE_LIMIT_MAX_REQUESTS: "1000000",
  RATE_LIMIT_AUTH_MAX: "1000000",
  RATE_LIMIT_WRITE_MAX: "1000000",
  RATE_LIMIT_ASSISTANT_MAX: "1000000",
};
let child: ReturnType<typeof spawn> | undefined;
let apiLogs = "";

function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function readRssMb(pid: number | undefined): number | null {
  if (!pid) return null;
  const output = spawnSync("ps", ["-o", "rss=", "-p", String(pid)], {
    encoding: "utf8",
  }).stdout.trim();
  const kb = Number(output);
  return Number.isFinite(kb) && kb > 0 ? Number((kb / 1024).toFixed(1)) : null;
}

async function waitForReady(timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "not ready";
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(
        `API process exited early with code ${child.exitCode}\n${apiLogs.slice(-2000)}`,
      );
    }
    try {
      const response = await fetch(`${baseUrl}/ready`, {
        signal: AbortSignal.timeout(2_000),
      });
      await response.arrayBuffer();
      if (response.status === 200) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await sleep(150);
  }
  throw new Error(
    `API did not become ready at ${baseUrl}: ${lastError}\n${apiLogs.slice(-2000)}`,
  );
}

interface Endpoint {
  name: string;
  path: string;
}

interface Sample {
  timeMs: number;
  latencyMs: number;
  endpoint: string;
  status: number;
  ok: boolean;
  error?: string;
}

function percentile(sorted: number[], value: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * value) - 1),
  );
  return Number((sorted[index] ?? 0).toFixed(2));
}

function summarize(samples: Sample[]) {
  const latencies = samples
    .map((sample) => sample.latencyMs)
    .sort((a, b) => a - b);
  const errors = samples.filter((sample) => !sample.ok);
  const byEndpoint = new Map<string, Sample[]>();
  for (const sample of samples) {
    const list = byEndpoint.get(sample.endpoint) ?? [];
    list.push(sample);
    byEndpoint.set(sample.endpoint, list);
  }
  const endpointSummary: Record<
    string,
    { requests: number; errors: number; p95Ms: number; maxMs: number }
  > = {};
  for (const [endpoint, list] of [...byEndpoint.entries()].sort()) {
    const values = list.map((sample) => sample.latencyMs).sort((a, b) => a - b);
    endpointSummary[endpoint] = {
      requests: list.length,
      errors: list.filter((sample) => !sample.ok).length,
      p95Ms: percentile(values, 0.95),
      maxMs: percentile(values, 1),
    };
  }
  return {
    requests: samples.length,
    errors: errors.length,
    errorRate:
      samples.length === 0
        ? 0
        : Number((errors.length / samples.length).toFixed(6)),
    p50Ms: percentile(latencies, 0.5),
    p95Ms: percentile(latencies, 0.95),
    p99Ms: percentile(latencies, 0.99),
    maxMs: percentile(latencies, 1),
    endpointSummary,
  };
}

async function callEndpoint(
  endpoint: Endpoint,
  runStart: number,
): Promise<Sample> {
  const startedAt = performance.now();
  const timeMs = startedAt - runStart;
  try {
    const response = await fetch(`${baseUrl}${endpoint.path}`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(10_000),
    });
    await response.arrayBuffer();
    const latencyMs = performance.now() - startedAt;
    return {
      timeMs,
      latencyMs,
      endpoint: endpoint.name,
      status: response.status,
      ok: response.status === 200,
      ...(response.status === 200 ? {} : { error: `HTTP ${response.status}` }),
    };
  } catch (error) {
    return {
      timeMs,
      latencyMs: performance.now() - startedAt,
      endpoint: endpoint.name,
      status: 0,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function discoverEndpoints(): Promise<Endpoint[]> {
  const endpoints: Endpoint[] = [
    { name: "health", path: "/health" },
    { name: "status", path: "/api/v1/status" },
    { name: "catalog.gpus", path: "/api/v1/catalog/gpus" },
    { name: "catalog.models", path: "/api/v1/catalog/models" },
    { name: "catalog.benchmarks", path: "/api/v1/catalog/benchmarks" },
    ...(reviewerToken
      ? [
          {
            name: "revisions.list",
            path: "/api/v1/revisions?status=pending",
          },
        ]
      : []),
    { name: "search.keyword", path: "/api/v1/search?q=rtx" },
  ];
  try {
    const gpuResponse = await fetch(`${baseUrl}/api/v1/catalog/gpus`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (gpuResponse.ok) {
      const payload = (await gpuResponse.json()) as {
        items?: { hardware?: { slug?: string } }[];
      };
      const slug = payload.items?.[0]?.hardware?.slug;
      if (slug) {
        endpoints.push({
          name: "catalog.gpuDetail",
          path: `/api/v1/catalog/gpus/${encodeURIComponent(slug)}`,
        });
      }
    }
    const modelResponse = await fetch(`${baseUrl}/api/v1/catalog/models`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (modelResponse.ok) {
      const payload = (await modelResponse.json()) as {
        items?: { model?: { slug?: string } }[];
      };
      const slug = payload.items?.[0]?.model?.slug;
      if (slug) {
        endpoints.push({
          name: "catalog.modelDetail",
          path: `/api/v1/catalog/models/${encodeURIComponent(slug)}`,
        });
      }
    }
  } catch {
    // Detail endpoints are optional; base endpoints still run.
  }
  const embeddingProvider = (
    envValue("EMBEDDING_PROVIDER") ?? "local"
  ).toLowerCase();
  if (embeddingProvider === "local" || allowAi) {
    endpoints.push({
      name: "search.semantic",
      path: "/api/v1/search/semantic?q=rtx%20memory",
    });
  }
  return endpoints;
}

async function stopChild(): Promise<number | null> {
  if (!child || child.exitCode !== null) return child?.exitCode ?? null;
  const processChild = child;
  return await new Promise<number | null>((resolveExit) => {
    const timer = setTimeout(() => {
      processChild.kill("SIGKILL");
    }, 8_000);
    processChild.once("exit", (code) => {
      clearTimeout(timer);
      resolveExit(code);
    });
    processChild.kill("SIGTERM");
  });
}

try {
  if (!externalBaseUrl) {
    child = spawn("bun", ["apps/api/src/index.ts"], {
      cwd: repoRoot,
      env: apiEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const appendLogs = (chunk: Buffer) => {
      apiLogs += chunk.toString();
      if (apiLogs.length > 20_000) apiLogs = apiLogs.slice(-10_000);
    };
    child.stdout?.on("data", appendLogs);
    child.stderr?.on("data", appendLogs);
  }

  await waitForReady(30_000);
  const endpoints = await discoverEndpoints();
  const warmupSamples: Sample[] = [];
  const warmupStart = performance.now();
  for (const endpoint of endpoints) {
    warmupSamples.push(await callEndpoint(endpoint, warmupStart));
  }
  const warmupFailures = warmupSamples.filter((sample) => !sample.ok);
  if (warmupFailures.length > 0) {
    throw new Error(
      `Warmup failed: ${warmupFailures
        .map((sample) => `${sample.endpoint}: ${sample.error ?? sample.status}`)
        .join(", ")}`,
    );
  }

  const samples: Sample[] = [];
  const errorSamples: string[] = [];
  const runStart = performance.now();
  const deadline = runStart + durationSeconds * 1000;
  const rssStartMb = readRssMb(child?.pid);
  const rssTimeline: { atSeconds: number; rssMb: number | null }[] = [
    { atSeconds: 0, rssMb: rssStartMb },
  ];
  const timer = setInterval(() => {
    rssTimeline.push({
      atSeconds: Number(((performance.now() - runStart) / 1000).toFixed(2)),
      rssMb: readRssMb(child?.pid),
    });
  }, Math.max(1, intervalSeconds) * 1000);

  async function worker(workerIndex: number): Promise<void> {
    let index = workerIndex;
    while (performance.now() < deadline) {
      const endpoint = endpoints[index % endpoints.length] as Endpoint;
      index += 1;
      const sample = await callEndpoint(endpoint, runStart);
      samples.push(sample);
      if (!sample.ok && errorSamples.length < 10) {
        errorSamples.push(
          `${endpoint.name}: ${sample.error ?? `HTTP ${sample.status}`}`,
        );
      }
    }
  }

  try {
    await Promise.all(
      Array.from({ length: concurrency }, (_, index) => worker(index)),
    );
  } finally {
    clearInterval(timer);
  }
  const runDurationMs = performance.now() - runStart;
  const rssEndMb = readRssMb(child?.pid);
  rssTimeline.push({
    atSeconds: Number((runDurationMs / 1000).toFixed(2)),
    rssMb: rssEndMb,
  });

  let readyAfter = false;
  try {
    const readyResponse = await fetch(`${baseUrl}/ready`, {
      signal: AbortSignal.timeout(5_000),
    });
    await readyResponse.arrayBuffer();
    readyAfter = readyResponse.status === 200;
  } catch {
    readyAfter = false;
  }

  const overall = summarize(samples);
  const rssValues = rssTimeline
    .map((entry) => entry.rssMb)
    .filter((value): value is number => value !== null);
  const rssGrowthMb =
    rssValues.length >= 2
      ? Number(
          ((rssValues.at(-1) as number) - (rssValues[0] as number)).toFixed(1),
        )
      : null;
  // Steady-state growth ignores initial runtime allocation during the first
  // sampling interval so soak checks detect leaks rather than JIT warm-up.
  const steadyThresholdSeconds = Math.min(intervalSeconds, durationSeconds / 2);
  const steadyTimeline = rssTimeline.filter(
    (entry) => entry.atSeconds >= steadyThresholdSeconds,
  );
  const steadyRssValues = (
    steadyTimeline.length >= 2 ? steadyTimeline : rssTimeline
  )
    .map((entry) => entry.rssMb)
    .filter((value): value is number => value !== null);
  const steadyStateRssGrowthMb =
    steadyRssValues.length >= 2
      ? Number(
          (
            (steadyRssValues.at(-1) as number) - (steadyRssValues[0] as number)
          ).toFixed(1),
        )
      : null;
  const failures: string[] = [];
  if (overall.requests === 0) failures.push("No requests were completed");
  if (overall.errors > 0) {
    failures.push(
      `${overall.errors}/${overall.requests} requests failed: ${errorSamples.join("; ")}`,
    );
  }
  if (!readyAfter) failures.push("/ready returned a non-200 status after load");
  if (
    mode === "soak" &&
    steadyStateRssGrowthMb !== null &&
    steadyStateRssGrowthMb > maxRssGrowthMb
  ) {
    failures.push(
      `API steady-state RSS grew by ${steadyStateRssGrowthMb} MB, exceeding ${maxRssGrowthMb} MB stability threshold`,
    );
  }

  const report = {
    mode,
    baseUrl,
    durationSeconds: Number((runDurationMs / 1000).toFixed(2)),
    concurrency,
    endpoints: endpoints.map((endpoint) => endpoint.name),
    requests: overall.requests,
    throughputRps: Number(
      (overall.requests / (runDurationMs / 1000)).toFixed(1),
    ),
    errors: overall.errors,
    errorRate: overall.errorRate,
    latencyMs: {
      p50: overall.p50Ms,
      p95: overall.p95Ms,
      p99: overall.p99Ms,
      max: overall.maxMs,
    },
    endpointSummary: overall.endpointSummary,
    serverRssMb: {
      start: rssStartMb,
      end: rssEndMb,
      growth: rssGrowthMb,
      steadyStateGrowth: steadyStateRssGrowthMb,
      timeline: rssTimeline,
    },
    readyAfter,
    errorSamples,
    passed: failures.length === 0,
    failures,
  };

  console.log(
    `Matrix-Base ${mode} test ${failures.length === 0 ? "PASSED" : "FAILED"}`,
  );
  console.log(
    `- Target: ${baseUrl}, duration=${report.durationSeconds}s, concurrency=${concurrency}`,
  );
  console.log(`- Endpoints: ${report.endpoints.join(", ")}`);
  console.log(
    `- Requests: ${report.requests} (${report.throughputRps} req/s), errors=${report.errors} (${(overall.errorRate * 100).toFixed(3)}%)`,
  );
  console.log(
    `- Latency ms: p50=${overall.p50Ms}, p95=${overall.p95Ms}, p99=${overall.p99Ms}, max=${overall.maxMs}`,
  );
  for (const [endpoint, summary] of Object.entries(overall.endpointSummary)) {
    console.log(
      `  · ${endpoint}: ${summary.requests} req, p95=${summary.p95Ms} ms, max=${summary.maxMs} ms, errors=${summary.errors}`,
    );
  }
  console.log(
    `- API RSS MB: start=${rssStartMb ?? "n/a"}, end=${rssEndMb ?? "n/a"}, totalGrowth=${rssGrowthMb ?? "n/a"}, steadyStateGrowth=${steadyStateRssGrowthMb ?? "n/a"}`,
  );
  if (mode === "soak") {
    for (const entry of rssTimeline) {
      const bucket = samples.filter(
        (sample) =>
          sample.timeMs >= (entry.atSeconds - intervalSeconds) * 1000 &&
          sample.timeMs < entry.atSeconds * 1000,
      );
      if (bucket.length > 0) {
        const bucketSummary = summarize(bucket);
        console.log(
          `  t≈${entry.atSeconds}s: requests=${bucketSummary.requests} errors=${bucketSummary.errors} p95=${bucketSummary.p95Ms} ms rss=${entry.rssMb ?? "n/a"} MB`,
        );
      }
    }
  }
  console.log(`- Ready after load: ${readyAfter}`);
  if (failures.length > 0) {
    for (const failure of failures) console.error(`- FAIL: ${failure}`);
    process.exitCode = 1;
  }
} finally {
  const exitCode = await stopChild();
  if (child) {
    console.log(`- API process graceful stop exit code: ${String(exitCode)}`);
  }
}
