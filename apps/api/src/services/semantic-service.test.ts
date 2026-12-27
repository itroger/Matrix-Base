import { expect, test } from "bun:test";
import { ServiceError } from "../errors";
import { withSemanticFallback } from "./semantic-service";

test("fallback preserves keyword hits, pagination and the search response schema", async () => {
  const query = { q: "显存", limit: 1, offset: 0 };
  const hit = {
    type: "hardware" as const,
    recordId: crypto.randomUUID(),
    slug: "b200",
    title: "B200",
    subtitle: "NVIDIA",
    summary: "HBM",
    href: "/hardware/b200",
  };
  let total = 1;
  const keyword = {
    async search() {
      return {
        query: query.q,
        items: total ? [hit] : [],
        total,
        limit: 1,
        offset: 0,
      };
    },
  };
  let calls = 0;
  const semantic = {
    async search(input: typeof query, threshold?: number) {
      calls++;
      expect(input).toEqual(query);
      expect(threshold).toBe(0.72);
      return {
        query: input.q,
        items: [{ ...hit, similarity: 0.8 }],
        total: 1,
        offset: 0,
        limit: 1,
      };
    },
  };
  const search = withSemanticFallback(keyword, semantic, 0.72);
  expect((await search.search(query)).items).toEqual([hit]);
  expect(calls).toBe(0);
  total = 0;
  expect((await search.search(query)).items).toEqual([hit]);
  expect(calls).toBe(1);
  expect(withSemanticFallback(keyword, semantic)).toBe(keyword);
  const offline = withSemanticFallback(
    keyword,
    {
      async search() {
        throw new ServiceError(503, "SEMANTIC_UNAVAILABLE", "offline");
      },
    },
    0.72,
  );
  expect((await offline.search(query)).total).toBe(0);
});

test("fallback forwards requestId and signal to both keyword and semantic search", async () => {
  const query = { q: "显存", limit: 1, offset: 0 };
  const controller = new AbortController();
  const callOptions = { requestId: "req-search-1", signal: controller.signal };
  let seenKeywordOptions: unknown;
  let seenSemanticOptions: unknown;
  const fallback = withSemanticFallback(
    {
      async search(_input, options) {
        seenKeywordOptions = options;
        return { query: query.q, items: [], total: 0, limit: 1, offset: 0 };
      },
    },
    {
      async search(_input, _minSimilarity, options) {
        seenSemanticOptions = options;
        return { query: query.q, items: [], total: 0, limit: 1, offset: 0 };
      },
    },
    0.72,
  );
  await fallback.search(query, callOptions);
  expect(seenKeywordOptions).toBe(callOptions);
  expect(seenSemanticOptions).toBe(callOptions);
});
