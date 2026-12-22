import { expect, test } from "bun:test";
import type { SearchQuery } from "@matrixbase/schemas";
import { ServiceError } from "../errors";
import {
  ASSISTANT_SYSTEM_PROMPT,
  type AssistantUsage,
  createAssistantService,
  createAssistantServiceFromEnv,
  validateAssistantCitations,
} from "./assistant-service";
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

test("Matrix-Agent uses Responses API with its own credentials", async () => {
  const requests: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const body = (await request.json()) as { model: string };
      requests.push(
        new URL(request.url).pathname,
        request.headers.get("authorization") ?? "",
        body.model,
      );
      return Response.json({
        id: "resp_1",
        object: "response",
        created_at: 1700000000,
        model: body.model,
        status: "completed",
        output: [
          {
            id: "msg_1",
            type: "message",
            role: "assistant",
            status: "completed",
            content: [
              {
                type: "output_text",
                text: "Stacked DRAM [1].",
                annotations: [],
              },
            ],
          },
        ],
        usage: {
          input_tokens: 10,
          output_tokens: 5,
          total_tokens: 15,
        },
      });
    },
  });
  try {
    const assistant = createAssistantServiceFromEnv({
      env: {
        AI_ASSISTANT_BASE_URL: new URL("/v1", server.url).href,
        AI_ASSISTANT_API_KEY: "local-mlx",
        AI_API_KEY: "unused",
        AI_MODEL: "local-model",
      },
      search: {
        async search({ q, limit, offset }) {
          return { query: q, items: [hit], total: 1, limit, offset };
        },
      },
      onUsage: () => {},
    });
    expect((await assistant.ask("HBM")).grounded).toBe(true);
    expect(requests).toEqual([
      "/v1/responses",
      "Bearer local-mlx",
      "local-model",
    ]);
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
