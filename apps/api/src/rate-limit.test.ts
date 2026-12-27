import { expect, test } from "bun:test";
import { createRateLimiter } from "./rate-limit";

test("fixed-window rate limiter counts per key and resets after the window", () => {
  const limiter = createRateLimiter({ windowMs: 1_000, max: 2 });
  const first = limiter.check("client-a", 0);
  expect(first).toMatchObject({ allowed: true, remaining: 1, limit: 2 });
  const second = limiter.check("client-a", 100);
  expect(second).toMatchObject({ allowed: true, remaining: 0 });
  const third = limiter.check("client-a", 200);
  expect(third.allowed).toBe(false);
  expect(third.remaining).toBe(0);
  expect(third.retryAfterSeconds).toBe(1);

  expect(limiter.check("client-b", 200).allowed).toBe(true);
  const nextWindow = limiter.check("client-a", 1_050);
  expect(nextWindow.allowed).toBe(true);
  expect(nextWindow.remaining).toBe(1);
});

test("in-memory limiter bounds tracked keys and fails closed when full", () => {
  const limiter = createRateLimiter({ windowMs: 1_000, max: 5, maxBuckets: 2 });
  expect(limiter.check("client-a", 0).allowed).toBe(true);
  expect(limiter.check("client-b", 0).allowed).toBe(true);
  expect(limiter.check("client-c", 0).allowed).toBe(false);
  // Expired buckets are pruned before rejecting a new client.
  expect(limiter.check("client-c", 1_000).allowed).toBe(true);
});

import {
  createDistributedRateLimiter,
  type RateLimitStore,
  type SyncRateLimiter,
} from "./rate-limit";

function createFakeStore(): RateLimitStore & { counters: Map<string, number> } {
  const counters = new Map<string, number>();
  return {
    counters,
    async increment(key) {
      const next = (counters.get(key) ?? 0) + 1;
      counters.set(key, next);
      return next;
    },
    async ping() {
      return true;
    },
    close() {},
  };
}

test("distributed limiter shares fixed-window counters across instances", async () => {
  const store = createFakeStore();
  const namespace = "matrix-base:test:shared";
  const options = { store, windowMs: 1_000, max: 2, namespace };
  const instanceA = createDistributedRateLimiter(options);
  const instanceB = createDistributedRateLimiter(options);

  expect(await instanceA.check("client-a", 0)).toMatchObject({
    allowed: true,
    remaining: 1,
  });
  expect(await instanceB.check("client-a", 100)).toMatchObject({
    allowed: true,
    remaining: 0,
  });
  const blocked = await instanceA.check("client-a", 200);
  expect(blocked).toMatchObject({
    allowed: false,
    remaining: 0,
    retryAfterSeconds: 1,
    resetAt: 1_000,
  });
  expect([...store.counters.keys()]).toEqual([`${namespace}:client-a:0`]);
  expect(await instanceB.check("client-a", 1_000)).toMatchObject({
    allowed: true,
    remaining: 1,
  });
});

test("distributed limiter falls back locally during store outages and recovers", async () => {
  let failing = true;
  const errors: unknown[] = [];
  let now = 0;
  const fallback: SyncRateLimiter = createRateLimiter({
    windowMs: 1_000,
    max: 1,
  });
  const limiter = createDistributedRateLimiter({
    store: {
      async increment() {
        if (failing) throw new Error("valkey down");
        return 1;
      },
      async ping() {
        return !failing;
      },
      close() {},
    },
    windowMs: 1_000,
    max: 1,
    namespace: "matrix-base:test:fallback",
    fallback,
    now: () => now,
    cooldownMs: 500,
    onStoreError: (error) => errors.push(error),
  });

  expect(await limiter.check("client-a", 0)).toMatchObject({ allowed: true });
  expect(await limiter.check("client-a", 100)).toMatchObject({
    allowed: false,
  });
  // Still inside cooldown: fallback used without another store attempt.
  expect(await limiter.check("client-a", 200)).toMatchObject({
    allowed: false,
  });
  expect(errors).toHaveLength(1);

  failing = false;
  now = 600;
  // New window after cooldown uses the shared store again.
  expect(await limiter.check("client-a", 600)).toMatchObject({
    allowed: true,
    remaining: 0,
  });
});

test("distributed limiter rejects invalid store counters", async () => {
  const errors: unknown[] = [];
  const limiter = createDistributedRateLimiter({
    store: {
      async increment() {
        return 0;
      },
      async ping() {
        return false;
      },
      close() {},
    },
    windowMs: 1_000,
    max: 5,
    now: () => 0,
    onStoreError: (error) => errors.push(error),
  });
  expect(await limiter.check("client-a", 0)).toMatchObject({
    allowed: true,
    limit: 5,
  });
  expect(errors).toHaveLength(1);
});
