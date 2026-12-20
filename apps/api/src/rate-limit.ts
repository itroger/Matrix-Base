export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitResult;
}

interface Bucket {
  windowStart: number;
  count: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
}): RateLimiter {
  const { windowMs, max } = options;
  const buckets = new Map<string, Bucket>();

  function prune(now: number): void {
    if (buckets.size < 5_000) return;
    const cutoff = now - windowMs;
    for (const [key, bucket] of buckets) {
      if (bucket.windowStart <= cutoff) buckets.delete(key);
    }
  }

  return {
    check(key, now = Date.now()) {
      prune(now);
      const windowStart = Math.floor(now / windowMs) * windowMs;
      const resetAt = windowStart + windowMs;
      const existing = buckets.get(key);
      let count: number;
      if (!existing || existing.windowStart !== windowStart) {
        count = 1;
        buckets.set(key, { windowStart, count });
      } else {
        count = existing.count + 1;
        existing.count = count;
      }
      const allowed = count <= max;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      return {
        allowed,
        limit: max,
        remaining: Math.max(0, max - count),
        resetAt,
        retryAfterSeconds,
      };
    },
  };
}
