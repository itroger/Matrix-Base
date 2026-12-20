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
