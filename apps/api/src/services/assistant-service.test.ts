import { expect, test } from "bun:test";
import type { SearchQuery } from "@matrixbase/schemas";
import { ServiceError } from "../errors";
import {
  ASSISTANT_SYSTEM_PROMPT,
  createAssistantService,
} from "./assistant-service";
import type { SearchService } from "./search-service";

const hit = {
  type: "benchmark" as const,
  recordId: crypto.randomUUID(),
  slug: "mlperf-inference-v5-0-llama2-70b-offline",
  title: "MLPerf Inference v5.0 Datacenter Llama 2 70B Offline",
  subtitle: "Version 5.0 · Offline throughput (tokens/s)",
  summary: "1 verified result across 1 scope",
  href: "/benchmarks/mlperf-inference-v5-0-llama2-70b-offline",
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
      return "MLPerf reported 12269.3 tokens/s [1].";
    },
  });
  const result = await assistant.ask("What did MLPerf report?");
  expect(result).toEqual({
    answer: "MLPerf reported 12269.3 tokens/s [1].",
    citations: [hit],
    grounded: true,
  });
  expect(queries).toEqual([
    { q: "What did MLPerf report?", limit: 8, offset: 0 },
  ]);
  expect(prompts).toHaveLength(1);
  expect(prompts[0]?.system).toBe(ASSISTANT_SYSTEM_PROMPT);
  expect(prompts[0]?.system).toContain(
    "Use ONLY the verified published records",
  );
  expect(prompts[0]?.prompt).toContain(hit.title);
  expect(prompts[0]?.prompt).toContain(hit.href);
  expect(prompts[0]?.prompt).toContain("Question: What did MLPerf report?");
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
