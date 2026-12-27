import { expect, test } from "bun:test";
import type { SearchQuery } from "@matrix-base/schemas";
import { ServiceError } from "../errors";
import {
  ASSISTANT_SYSTEM_PROMPT,
  type AssistantServiceStreamEvent,
  type AssistantUsage,
  createAssistantService,
  createAssistantServiceFromEnv,
  trimAssistantHistory,
  validateAssistantCitations,
} from "./assistant-service";
import { MatrixAgentError } from "./matrix-agent-client";
import type { SearchService } from "./search-service";

const hit = {
  type: "technology" as const,
  recordId: crypto.randomUUID(),
  slug: "high-bandwidth-memory",
  title: "High Bandwidth Memory",
  subtitle: "Memory",
  summary: "Stacked DRAM for accelerators.",
  href: "/technologies/high-bandwidth-memory",
};

test("assistant asks only from search hits and returns citations", async () => {
  const queries: SearchQuery[] = [];
  const search: SearchService = {
    async search(query) {
      queries.push(query);
      return {
        query: query.q,
        items: [hit],
        total: 1,
        limit: query.limit,
        offset: query.offset,
      };
    },
  };
  const prompts: { system: string; prompt: string }[] = [];
  const assistant = createAssistantService({
    search,
    generate: async (input) => {
      prompts.push(input);
      return "High bandwidth memory uses stacked DRAM [1].";
    },
  });
  const result = await assistant.ask("What is HBM?");
  expect(result).toEqual({
    answer: "High bandwidth memory uses stacked DRAM [1].",
    citations: [hit],
    grounded: true,
  });
  expect(queries).toEqual([{ q: "What is HBM?", limit: 8, offset: 0 }]);
  expect(prompts).toHaveLength(1);
  expect(prompts[0]?.system).toBe(ASSISTANT_SYSTEM_PROMPT);
  expect(prompts[0]?.system).toContain(
    "Use ONLY the verified published records",
  );
  expect(prompts[0]?.prompt).toContain(hit.title);
  expect(prompts[0]?.prompt).toContain(hit.href);
  expect(prompts[0]?.prompt).toContain("Question: What is HBM?");
});

test("assistant answers no-record questions without invoking the model", async () => {
  let called = false;
  const assistant = createAssistantService({
    search: {
      async search(query) {
        return {
          query: query.q,
          items: [],
          total: 0,
          limit: query.limit,
          offset: query.offset,
        };
      },
    },
    generate: async () => {
      called = true;
      return "should not be called";
    },
  });
  const result = await assistant.ask("What is unobtainium pricing?");
  expect(called).toBe(false);
  expect(result.grounded).toBe(false);
  expect(result.citations).toEqual([]);
  expect(result.answer).toContain("No verified published records");
});

test("assistant fails closed when unconfigured or the model errors", async () => {
  const search: SearchService = {
    async search() {
      return {
        query: "x",
        items: [hit],
        total: 1,
        limit: 8,
        offset: 0,
      };
    },
  };
  const unconfigured = createAssistantService({ search });
  const unavailable = await unconfigured
    .ask("What is published?")
    .catch((error: unknown) => error);
  expect(unavailable).toBeInstanceOf(ServiceError);
  expect((unavailable as ServiceError).status).toBe(503);
  expect((unavailable as ServiceError).code).toBe("AI_UNAVAILABLE");

  const failing = createAssistantService({
    search,
    generate: async () => {
      throw new Error("provider outage");
    },
  });
  const failed = await failing
    .ask("What is published?")
    .catch((error: unknown) => error);
  expect(failed).toBeInstanceOf(ServiceError);
  expect((failed as ServiceError).code).toBe("AI_UNAVAILABLE");
});

test("citation validation requires in-range markers and rejects invented sources", () => {
  expect(validateAssistantCitations("Answer [1] and [2].", 2)).toEqual({
    valid: true,
    referenced: [1, 2],
    invalid: [],
  });
  expect(
    validateAssistantCitations("Answer with no markers.", 2),
  ).toMatchObject({
    valid: false,
    referenced: [],
  });
  expect(validateAssistantCitations("Answer [3].", 2)).toMatchObject({
    valid: false,
    invalid: [3],
  });
  expect(validateAssistantCitations("Answer [0].", 2)).toMatchObject({
    valid: false,
    invalid: [0],
  });
});

test("assistant fails closed on missing or out-of-range citations and reports usage", async () => {
  const search: SearchService = {
    async search(query) {
      return { query: query.q, items: [hit], total: 1, limit: 8, offset: 0 };
    },
  };
  const usageEvents: AssistantUsage[] = [];
  for (const answer of [
    "HBM uses stacked DRAM without citing a source.",
    "HBM uses stacked DRAM [9].",
  ]) {
    const assistant = createAssistantService({
      search,
      model: "test-model",
      pricing: { inputCostPer1M: 1, outputCostPer1M: 2 },
      onUsage: (usage) => usageEvents.push(usage),
      generate: async () => ({
        text: answer,
        usage: { inputTokens: 1_000, outputTokens: 500, totalTokens: 1_500 },
      }),
    });
    const error = await assistant
      .ask("What is HBM?")
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ServiceError);
    expect((error as ServiceError).status).toBe(503);
    expect((error as ServiceError).code).toBe("AI_CITATIONS_INVALID");
  }
  expect(usageEvents).toHaveLength(2);
  expect(usageEvents[0]).toEqual({
    model: "test-model",
    inputTokens: 1_000,
    outputTokens: 500,
    totalTokens: 1_500,
    estimatedCostUsd: 0.002,
    citationValid: false,
  });
});

test("assistant reports model token usage and estimated cost for cited answers", async () => {
  const usageEvents: AssistantUsage[] = [];
  const assistant = createAssistantService({
    search: {
      async search(query) {
        return { query: query.q, items: [hit], total: 1, limit: 8, offset: 0 };
      },
    },
    model: "test-model",
    pricing: { inputCostPer1M: 1, outputCostPer1M: 2 },
    onUsage: (usage) => usageEvents.push(usage),
    generate: async () => ({
      text: "High bandwidth memory uses stacked DRAM [1].",
      usage: { inputTokens: 2_000, outputTokens: 1_000, totalTokens: 3_000 },
    }),
  });
  const result = await assistant.ask("What is HBM?");
  expect(result.grounded).toBe(true);
  expect(result.citations).toEqual([hit]);
  expect(usageEvents).toEqual([
    {
      model: "test-model",
      inputTokens: 2_000,
      outputTokens: 1_000,
      totalTokens: 3_000,
      estimatedCostUsd: 0.004,
      citationValid: true,
    },
  ]);
});

test("Matrix-Agent uses gateway /v1/responses with its own credentials and fails closed without AI_MODEL", async () => {
  const requests: Array<{
    path: string;
    auth: string;
    body: Record<string, unknown>;
  }> = [];
  const usageEvents: AssistantUsage[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const body = (await request.json()) as Record<string, unknown>;
      requests.push({
        path: new URL(request.url).pathname,
        auth: request.headers.get("authorization") ?? "",
        body,
      });
      return Response.json({
        id: "resp_1",
        provider: body.provider,
        model: body.model,
        text: "Stacked DRAM [1].",
        stopReason: "stop",
        usage: {
          inputTokens: 10,
          outputTokens: 5,
          totalTokens: 15,
        },
      });
    },
  });
  try {
    const search: SearchService = {
      async search({ q, limit, offset }) {
        return { query: q, items: [hit], total: 1, limit, offset };
      },
    };
    const withoutModel = createAssistantServiceFromEnv({
      env: {
        MATRIX_AGENT_URL: server.url.href,
        MATRIX_AGENT_TOKEN: "gateway-secret-token",
      },
      search,
    });
    const missing = await withoutModel
      .ask("HBM")
      .catch((error: unknown) => error);
    expect(missing).toBeInstanceOf(ServiceError);
    expect((missing as ServiceError).status).toBe(503);
    expect((missing as ServiceError).code).toBe("AI_UNAVAILABLE");

    const assistant = createAssistantServiceFromEnv({
      env: {
        MATRIX_AGENT_URL: server.url.href,
        MATRIX_AGENT_TOKEN: "gateway-secret-token",
        AI_MODEL: "mlx-vlm:local-model",
      },
      search,
      onUsage: (usage) => usageEvents.push(usage),
    });
    expect((await assistant.ask("HBM")).grounded).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.path).toBe("/v1/responses");
    expect(requests[0]?.auth).toBe("Bearer gateway-secret-token");
    expect(requests[0]?.body).toMatchObject({
      provider: "mlx-vlm",
      model: "local-model",
      stream: false,
    });
    expect(usageEvents[0]).toMatchObject({
      model: "mlx-vlm:local-model",
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
      citationValid: true,
    });
  } finally {
    server.stop(true);
  }
});

test("local GPU answers require an unambiguous published specification", async () => {
  const gpu = {
    ...hit,
    type: "hardware" as const,
    title: "NVIDIA B200 SXM",
    subtitle: "NVIDIA · NVIDIA Blackwell",
    summary: "180 GB HBM3e",
  };
  const items = [gpu];
  let generations = 0;
  const assistant = createAssistantService({
    optimizeLocal: true,
    search: {
      async search({ q, limit, offset }) {
        return { query: q, items, total: items.length, limit, offset };
      },
    },
    generate: async () => {
      generations++;
      return "Generated [1]";
    },
  });
  const question = "NVIDIA B200 SXM 的显存容量是多少？";
  expect(await assistant.ask(question)).toEqual({
    answer: "NVIDIA B200 SXM 的显存容量 180 GB HBM3e [1]。",
    grounded: true,
    citations: [gpu],
  });
  expect(generations).toBe(0);
  expect(
    (await assistant.ask("NVIDIA B200 SXM 属于什么架构？")).answer,
  ).toContain("Blackwell");
  await assistant.ask("NVIDIA B200 SXM 功耗多少？");
  items.push({ ...gpu, recordId: crypto.randomUUID() });
  await assistant.ask(question);
  expect(generations).toBe(2);
});

test("local duplicate requests share generation until the source changes", async () => {
  let generations = 0;
  let summary = hit.summary;
  const assistant = createAssistantService({
    optimizeLocal: true,
    search: {
      async search({ q, limit, offset }) {
        return {
          query: q,
          items: [{ ...hit, summary }],
          total: 1,
          limit,
          offset,
        };
      },
    },
    generate: async () => {
      generations++;
      return generations === 1 ? "Missing citation" : "Generated [1]";
    },
  });
  const ask = () => assistant.ask("What is HBM?");
  await expect(ask()).rejects.toMatchObject({ code: "AI_CITATIONS_INVALID" });
  await Promise.all([ask(), ask()]);
  await ask();
  expect(generations).toBe(2);
  summary = "Updated";
  await ask();
  expect(generations).toBe(3);
});

test("cloud AI_MODEL disables local GPU shortcut and invalid AI_MODEL fails fast", async () => {
  const gpu = {
    ...hit,
    type: "hardware" as const,
    title: "NVIDIA B200 SXM",
    subtitle: "NVIDIA · NVIDIA Blackwell",
    summary: "180 GB HBM3e",
  };
  let calls = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      calls++;
      const body = (await request.json()) as Record<string, unknown>;
      return Response.json({
        id: "resp_cloud",
        provider: body.provider,
        model: body.model,
        text: "NVIDIA B200 SXM has 180 GB HBM3e [1].",
        stopReason: "stop",
        usage: { inputTokens: 8, outputTokens: 8, totalTokens: 16 },
      });
    },
  });
  try {
    const search: SearchService = {
      async search({ q, limit, offset }) {
        return { query: q, items: [gpu], total: 1, limit, offset };
      },
    };
    expect(() =>
      createAssistantServiceFromEnv({
        env: {
          MATRIX_AGENT_URL: server.url.href,
          MATRIX_AGENT_TOKEN: "gateway-secret-token",
          AI_MODEL: "gpt-4o-mini",
        },
        search,
      }),
    ).toThrow(/provider:model/);

    const assistant = createAssistantServiceFromEnv({
      env: {
        MATRIX_AGENT_URL: server.url.href,
        MATRIX_AGENT_TOKEN: "gateway-secret-token",
        AI_MODEL: "openai:gpt-4o-mini",
      },
      search,
      onUsage: () => {},
    });
    const answer = await assistant.ask("NVIDIA B200 SXM 的显存容量是多少？");
    expect(answer.grounded).toBe(true);
    expect(calls).toBe(1);
  } finally {
    server.stop(true);
  }
});

test("assistant maps gateway timeout, context limit, and abort errors and propagates requestId", async () => {
  const search: SearchService = {
    async search({ q, limit, offset }) {
      return { query: q, items: [hit], total: 1, limit, offset };
    },
  };
  const timeoutAssistant = createAssistantService({
    search,
    generate: async () => {
      throw new MatrixAgentError(504, "GATEWAY_TIMEOUT", "timed out");
    },
  });
  await expect(timeoutAssistant.ask("HBM")).rejects.toMatchObject({
    status: 504,
    code: "AI_TIMEOUT",
  });

  const contextAssistant = createAssistantService({
    search,
    generate: async () => {
      throw new MatrixAgentError(400, "CONTEXT_LIMIT", "overflow");
    },
  });
  await expect(contextAssistant.ask("HBM")).rejects.toMatchObject({
    status: 400,
    code: "AI_CONTEXT_LIMIT",
  });

  const abortAssistant = createAssistantService({
    search,
    generate: async () => {
      throw new MatrixAgentError(499, "REQUEST_ABORTED", "aborted");
    },
  });
  await expect(abortAssistant.ask("HBM")).rejects.toMatchObject({
    status: 499,
    code: "REQUEST_ABORTED",
  });

  const usageEvents: AssistantUsage[] = [];
  const tracingAssistant = createAssistantService({
    search,
    onUsage: (usage) => usageEvents.push(usage),
    generate: async ({ requestId }) => {
      expect(requestId).toBe("req-trace-123");
      return {
        text: "HBM uses stacked DRAM [1].",
        requestId: "req-trace-123",
        usage: { inputTokens: 5, outputTokens: 6, totalTokens: 11 },
      };
    },
  });
  await tracingAssistant.ask("HBM", { requestId: "req-trace-123" });
  expect(usageEvents[0]?.requestId).toBe("req-trace-123");
});

test("local dedupe isolates caller cancellation until all waiters abort", async () => {
  const search: SearchService = {
    async search({ q, limit, offset }) {
      return { query: q, items: [hit], total: 1, limit, offset };
    },
  };
  let upstreamAborted = false;
  let resolveGen: ((value: string) => void) | undefined;
  let calls = 0;
  const assistant = createAssistantService({
    optimizeLocal: true,
    search,
    generate: ({ signal }) => {
      calls += 1;
      signal?.addEventListener("abort", () => {
        upstreamAborted = true;
      });
      return new Promise<string>((resolve) => {
        resolveGen = resolve;
      });
    },
  });

  const controllerA = new AbortController();
  const controllerB = new AbortController();
  const askA = assistant.ask("What is HBM?", { signal: controllerA.signal });
  const askB = assistant.ask("What is HBM?", { signal: controllerB.signal });
  await Bun.sleep(10);
  expect(calls).toBe(1);

  controllerA.abort();
  await expect(askA).rejects.toMatchObject({
    status: 499,
    code: "REQUEST_ABORTED",
  });
  expect(upstreamAborted).toBe(false);

  resolveGen?.("High bandwidth memory uses stacked DRAM [1].");
  const answerB = await askB;
  expect(answerB.grounded).toBe(true);
  expect(upstreamAborted).toBe(false);

  // When the sole waiter cancels, the upstream signal IS aborted.
  const assistantSolo = createAssistantService({
    optimizeLocal: true,
    search,
    generate: ({ signal }) =>
      new Promise<string>((_, reject) => {
        signal?.addEventListener("abort", () => {
          upstreamAborted = true;
          reject(new MatrixAgentError(499, "REQUEST_ABORTED", "aborted"));
        });
      }),
  });
  const soloController = new AbortController();
  const soloAsk = assistantSolo.ask("What is HBM?", {
    signal: soloController.signal,
  });
  await Bun.sleep(10);
  soloController.abort();
  await expect(soloAsk).rejects.toMatchObject({
    status: 499,
    code: "REQUEST_ABORTED",
  });
  expect(upstreamAborted).toBe(true);
});

test("trimAssistantHistory bounds turn count and total character budget", () => {
  const longHistory = Array.from({ length: 15 }, (_, idx) => ({
    role: (idx % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
    content: `msg-${idx}`,
  }));
  const trimmed = trimAssistantHistory(longHistory);
  expect(trimmed).toHaveLength(10);
  expect(trimmed[0]?.content).toBe("msg-5");
  expect(trimmed.at(-1)?.content).toBe("msg-14");

  const huge = [
    { role: "user" as const, content: "a".repeat(8_000) },
    { role: "assistant" as const, content: "b".repeat(8_000) },
    { role: "user" as const, content: "latest" },
  ];
  expect(trimAssistantHistory(huge)).toEqual([
    { role: "assistant", content: "b".repeat(8_000) },
    { role: "user", content: "latest" },
  ]);
});

test("askStream emits incremental deltas, validates citations, tracks modelFirstTokenMs, and supports multi-turn history", async () => {
  const seenInputs: Array<{
    messages?: Array<{ role: "user" | "assistant"; content: string }>;
    prompt: string;
    requestId?: string;
  }> = [];
  const usageEvents: AssistantUsage[] = [];
  const search: SearchService = {
    async search(query) {
      return {
        query: query.q,
        items: [hit],
        total: 1,
        limit: query.limit,
        offset: query.offset,
      };
    },
  };

  const assistant = createAssistantService({
    search,
    model: "mlx-vlm:gemma-stream",
    onUsage: (u) => usageEvents.push(u),
    streamGenerate: async function* (input) {
      seenInputs.push({
        ...(input.messages ? { messages: input.messages } : {}),
        prompt: input.prompt,
        ...(input.requestId ? { requestId: input.requestId } : {}),
      });
      await Bun.sleep(15);
      yield {
        event: "response.output_text.delta",
        data: {
          id: "s1",
          delta: "高带宽内存 ",
          receivedAtMs: performance.now(),
        },
      };
      yield {
        event: "response.output_text.delta",
        data: {
          id: "s1",
          delta: "使用堆叠 DRAM [1]。",
          receivedAtMs: performance.now(),
        },
      };
      yield {
        event: "response.completed",
        data: {
          id: "s1",
          requestId: input.requestId ?? "s1",
          provider: "mlx-vlm",
          model: "gemma-stream",
          text: "高带宽内存 使用堆叠 DRAM [1]。",
          stopReason: "stop",
          usage: { inputTokens: 14, outputTokens: 9, totalTokens: 23 },
        },
      };
    },
  });

  const events: AssistantServiceStreamEvent[] = [];
  for await (const event of assistant.askStream("它的结构是什么？", {
    requestId: "req-stream-1",
    history: [
      { role: "user", content: "什么是 HBM？" },
      { role: "assistant", content: "HBM 是高带宽内存 [1]。" },
    ],
  })) {
    events.push(event);
  }

  expect(events.map((e) => e.event)).toEqual([
    "response.created",
    "citations",
    "response.output_text.delta",
    "response.output_text.delta",
    "citations",
    "response.completed",
  ]);
  expect(events[1]).toMatchObject({
    event: "citations",
    data: { grounded: true, validated: false },
  });
  expect(events[4]).toMatchObject({
    event: "citations",
    data: { grounded: true, validated: true, referenced: [1] },
  });
  const completed = events[5];
  expect(completed?.event).toBe("response.completed");
  if (completed?.event === "response.completed") {
    expect(completed.data.metrics.modelFirstTokenMs).toBeGreaterThanOrEqual(10);
    expect(completed.data.citationValidation?.valid).toBe(true);
    expect(completed.data.usage?.totalTokens).toBe(23);
  }
  expect(seenInputs[0]?.messages).toHaveLength(3);
  expect(seenInputs[0]?.messages?.[0]).toEqual({
    role: "user",
    content: "什么是 HBM？",
  });
  expect(usageEvents[0]?.citationValid).toBe(true);
});

test("askStream fails closed on invalid citations and isolates concurrent callers", async () => {
  const search: SearchService = {
    async search(query) {
      return {
        query: query.q,
        items: [
          {
            ...hit,
            title: `Record for ${query.q}`,
            summary: `Summary for ${query.q}`,
          },
        ],
        total: 1,
        limit: query.limit,
        offset: query.offset,
      };
    },
  };

  const invalidAssistant = createAssistantService({
    search,
    streamGenerate: async function* () {
      yield {
        event: "response.output_text.delta",
        data: {
          id: "inv1",
          delta: "Out of range [9].",
          receivedAtMs: performance.now(),
        },
      };
      yield {
        event: "response.completed",
        data: {
          id: "inv1",
          requestId: "inv1",
          provider: "mlx-vlm",
          model: "gemma",
          text: "Out of range [9].",
          stopReason: "stop",
          usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 },
        },
      };
    },
  });
  const invalidEvents: AssistantServiceStreamEvent[] = [];
  for await (const event of invalidAssistant.askStream("HBM")) {
    invalidEvents.push(event);
  }
  expect(invalidEvents.at(-1)).toMatchObject({
    event: "response.failed",
    data: { code: "AI_CITATIONS_INVALID", retryable: false },
  });

  // 8-way concurrent stream isolation
  const concurrentAssistant = createAssistantService({
    search,
    optimizeLocal: true,
    streamGenerate: async function* (input) {
      const id = input.requestId ?? "unknown";
      for (let part = 0; part < 4; part++) {
        await Bun.sleep(Math.floor(Math.random() * 8));
        yield {
          event: "response.output_text.delta",
          data: {
            id,
            delta: `${id}-p${part} `,
            receivedAtMs: performance.now(),
          },
        };
      }
      yield {
        event: "response.completed",
        data: {
          id,
          requestId: id,
          provider: "mlx-vlm",
          model: "gemma",
          text: `${id}-p0 ${id}-p1 ${id}-p2 ${id}-p3 [1]`,
          stopReason: "stop",
          usage: { inputTokens: 2, outputTokens: 4, totalTokens: 6 },
        },
      };
    },
  });

  const runs = await Promise.all(
    Array.from({ length: 8 }, async (_, idx) => {
      const reqId = `user-${idx}`;
      const deltas: string[] = [];
      let completedAnswer = "";
      for await (const event of concurrentAssistant.askStream("What is HBM?", {
        requestId: reqId,
      })) {
        if (event.event === "response.output_text.delta") {
          deltas.push(event.data.delta);
        }
        if (event.event === "response.completed") {
          completedAnswer = event.data.answer;
        }
      }
      return { reqId, deltas: deltas.join(""), completedAnswer };
    }),
  );

  for (const run of runs) {
    expect(run.deltas).toBe(
      `${run.reqId}-p0 ${run.reqId}-p1 ${run.reqId}-p2 ${run.reqId}-p3 `,
    );
    expect(run.completedAnswer).toBe(
      `${run.reqId}-p0 ${run.reqId}-p1 ${run.reqId}-p2 ${run.reqId}-p3 [1]`,
    );
  }
});

test("askStream emits response.cancelled on abort and response.failed on timeout", async () => {
  const search: SearchService = {
    async search(query) {
      return {
        query: query.q,
        items: [hit],
        total: 1,
        limit: query.limit,
        offset: query.offset,
      };
    },
  };
  let upstreamAborted = false;
  const cancellingAssistant = createAssistantService({
    search,
    streamGenerate: async function* (input) {
      input.signal?.addEventListener("abort", () => {
        upstreamAborted = true;
      });
      yield {
        event: "response.output_text.delta",
        data: { id: "c1", delta: "first ", receivedAtMs: performance.now() },
      };
      await Bun.sleep(50);
      if (input.signal?.aborted) {
        throw new MatrixAgentError(499, "REQUEST_ABORTED", "aborted");
      }
    },
  });
  const ctrl = new AbortController();
  const cancelledEvents: AssistantServiceStreamEvent[] = [];
  for await (const event of cancellingAssistant.askStream("HBM", {
    signal: ctrl.signal,
  })) {
    cancelledEvents.push(event);
    if (event.event === "response.output_text.delta") {
      ctrl.abort();
    }
  }
  expect(cancelledEvents.at(-1)?.event).toBe("response.cancelled");
  expect(upstreamAborted).toBe(true);

  const timeoutAssistant = createAssistantService({
    search,
    streamGenerate: () => ({
      [Symbol.asyncIterator]: () => ({
        async next() {
          throw new MatrixAgentError(504, "GATEWAY_TIMEOUT", "timed out");
        },
      }),
    }),
  });
  const timeoutEvents: AssistantServiceStreamEvent[] = [];
  for await (const event of timeoutAssistant.askStream("HBM")) {
    timeoutEvents.push(event);
  }
  expect(timeoutEvents.at(-1)).toMatchObject({
    event: "response.failed",
    data: { code: "AI_TIMEOUT", retryable: true },
  });
});
