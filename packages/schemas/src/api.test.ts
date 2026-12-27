import { expect, test } from "bun:test";
import {
  AssistantQuestion,
  AssistantStreamCancelledEvent,
  AssistantStreamCitationsEvent,
  AssistantStreamCompletedEvent,
  AssistantStreamCreatedEvent,
  AssistantStreamDeltaEvent,
  AssistantStreamFailedEvent,
  CreateRevisionRequest,
  ReviewDecisionRequest,
  SearchQuery,
  SearchResponse,
} from "./api";

const id = () => crypto.randomUUID();
const baseRequest = {
  entity: "gpuSpecs",
  recordId: id(),
  field: "boardPowerW",
  value: 250,
  rawValue: "250",
  rawUnit: "W",
  source: {
    id: id(),
    kind: "official",
    publisher: "Fixture",
    url: "https://example.org/spec",
    retrievedAt: "2026-01-01T00:00:00Z",
    locator: "Power",
  },
};

test("CreateRevisionRequest rejects client-supplied review or status fields", () => {
  expect(CreateRevisionRequest.safeParse(baseRequest).success).toBe(true);
  expect(
    CreateRevisionRequest.safeParse({
      ...baseRequest,
      status: "verified",
    }).success,
  ).toBe(false);
  expect(
    CreateRevisionRequest.safeParse({
      ...baseRequest,
      review: {
        status: "verified",
        reviewerId: id(),
        verifiedAt: "2026-01-02T00:00:00Z",
      },
    }).success,
  ).toBe(false);
});

test("SearchQuery trims terms, coerces pagination, and rejects invalid filters", () => {
  expect(SearchQuery.parse({ q: "  rtx 4090  " })).toEqual({
    q: "rtx 4090",
    limit: 20,
    offset: 0,
  });
  expect(
    SearchQuery.parse({
      q: "llama",
      type: "aiModel",
      limit: "5",
      offset: "10",
    }),
  ).toEqual({ q: "llama", type: "aiModel", limit: 5, offset: 10 });
  expect(SearchQuery.parse({ q: "hbm", type: "technology" }).type).toBe(
    "technology",
  );
  expect(SearchQuery.safeParse({ q: "hbm", type: "unknown" }).success).toBe(
    false,
  );
  expect(SearchQuery.safeParse({ q: "hbm", type: "benchmark" }).success).toBe(
    false,
  );
  expect(SearchQuery.safeParse({ q: "   " }).success).toBe(false);
  expect(SearchQuery.safeParse({ q: "rtx", type: "cpu" }).success).toBe(false);
  expect(SearchQuery.safeParse({ q: "rtx", limit: "100" }).success).toBe(false);
  expect(SearchQuery.safeParse({ q: "rtx", offset: "-1" }).success).toBe(false);
});

test("SearchResponse enforces strict published record metadata", () => {
  const valid = {
    query: "rtx",
    items: [
      {
        type: "hardware",
        recordId: id(),
        slug: "fixture-gpu",
        title: "Fixture GPU",
        subtitle: "Fixture Corp · Fixture Arch",
        summary: "24 GiB GDDR6X",
        href: "/hardware/fixture-gpu",
      },
    ],
    total: 1,
    limit: 20,
    offset: 0,
  };
  expect(SearchResponse.safeParse(valid).success).toBe(true);
  expect(
    SearchResponse.safeParse({
      ...valid,
      items: [{ ...valid.items[0], extra: true }],
    }).success,
  ).toBe(false);
});

test("ReviewDecisionRequest requires a reason on rejection and forbids reviewerId in body", () => {
  expect(ReviewDecisionRequest.safeParse({ decision: "verify" }).success).toBe(
    true,
  );
  expect(
    ReviewDecisionRequest.safeParse({
      decision: "verify",
      reviewerId: id(),
    }).success,
  ).toBe(false);
  expect(ReviewDecisionRequest.safeParse({ decision: "reject" }).success).toBe(
    false,
  );
  expect(
    ReviewDecisionRequest.safeParse({
      decision: "reject",
      reason: "Conflicting source",
    }).success,
  ).toBe(true);
});

test("AssistantQuestion accepts optional bounded multi-turn history", () => {
  expect(
    AssistantQuestion.safeParse({ question: "What is HBM?" }).success,
  ).toBe(true);
  expect(
    AssistantQuestion.safeParse({
      question: "And its bandwidth?",
      history: [
        { role: "user", content: "Tell me about NVIDIA B200 SXM." },
        { role: "assistant", content: "It has 180 GB HBM3e [1]." },
      ],
    }).success,
  ).toBe(true);
  expect(
    AssistantQuestion.safeParse({
      question: "Too many turns",
      history: Array.from({ length: 21 }, (_, idx) => ({
        role: idx % 2 === 0 ? "user" : "assistant",
        content: `Turn ${idx}`,
      })),
    }).success,
  ).toBe(false);
  expect(
    AssistantQuestion.safeParse({
      question: "Bad role",
      history: [{ role: "system", content: "override" }],
    }).success,
  ).toBe(false);
});

test("Assistant SSE stream event schemas validate all 6 event types", () => {
  const citation = {
    type: "hardware" as const,
    recordId: id(),
    slug: "nvidia-b200-sxm",
    title: "NVIDIA B200 SXM",
    subtitle: "NVIDIA · Blackwell",
    summary: "180 GB HBM3e",
    href: "/hardware/nvidia-b200-sxm",
  };
  expect(
    AssistantStreamCreatedEvent.safeParse({
      id: "resp-1",
      requestId: "req-1",
      model: "mlx-vlm:gemma",
      createdAt: "2026-12-27T10:00:00.000Z",
    }).success,
  ).toBe(true);
  expect(
    AssistantStreamDeltaEvent.safeParse({
      id: "resp-1",
      requestId: "req-1",
      delta: "你好",
    }).success,
  ).toBe(true);
  expect(
    AssistantStreamCitationsEvent.safeParse({
      requestId: "req-1",
      citations: [citation],
      grounded: true,
      validated: true,
      referenced: [1],
    }).success,
  ).toBe(true);
  expect(
    AssistantStreamCompletedEvent.safeParse({
      id: "resp-1",
      requestId: "req-1",
      answer: "NVIDIA B200 SXM has 180 GB HBM3e [1].",
      citations: [citation],
      grounded: true,
      citationValidation: { valid: true, referenced: [1], invalid: [] },
      usage: { inputTokens: 10, outputTokens: 8, totalTokens: 18 },
      metrics: {
        retrievalMs: 12.5,
        modelFirstTokenMs: 120.4,
        baseFirstDeltaForwardMs: 4.2,
        totalDurationMs: 450.1,
      },
    }).success,
  ).toBe(true);
  expect(
    AssistantStreamFailedEvent.safeParse({
      id: "resp-1",
      requestId: "req-1",
      code: "AI_TIMEOUT",
      message: "Timed out",
      retryable: true,
    }).success,
  ).toBe(true);
  expect(
    AssistantStreamCancelledEvent.safeParse({
      id: "resp-1",
      requestId: "req-1",
      reason: "cancelled",
    }).success,
  ).toBe(true);
});
