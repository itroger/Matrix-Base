import { RedisClient } from "bun";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitResult | Promise<RateLimitResult>;
}

interface Bucket {
  windowStart: number;
  count: number;
}

export interface SyncRateLimiter extends RateLimiter {
  check(key: string, now?: number): RateLimitResult;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  maxBuckets?: number;
}): SyncRateLimiter {
  const { windowMs, max, maxBuckets = 10_000 } = options;
  const buckets = new Map<string, Bucket>();

  function prune(now: number): void {
    const cutoff = now - windowMs;
    for (const [key, bucket] of buckets) {
      if (bucket.windowStart <= cutoff) buckets.delete(key);
    }
  }

  return {
    check(key, now = Date.now()) {
      const windowStart = Math.floor(now / windowMs) * windowMs;
      const resetAt = windowStart + windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      if (buckets.size >= maxBuckets) prune(now);
      const existing = buckets.get(key);
      let count: number;
      if (!existing || existing.windowStart !== windowStart) {
        if (!existing && buckets.size >= maxBuckets) {
          return {
            allowed: false,
            limit: max,
            remaining: 0,
            resetAt,
            retryAfterSeconds,
          };
        }
        count = 1;
        buckets.set(key, { windowStart, count });
      } else {
        count = existing.count + 1;
        existing.count = count;
      }
      const allowed = count <= max;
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

export interface RateLimitStore {
  /** Atomically increments the fixed-window counter and returns the new count. */
  increment(key: string, ttlMs: number): Promise<number>;
  ping(): Promise<boolean>;
  close(): void;
}

/** Shared fixed-window counter backed by Valkey/Redis. */
export function createValkeyRateLimitStore(
  url: string,
  options: { connectionTimeoutMs?: number } = {},
): RateLimitStore {
  const client = new RedisClient(url, {
    autoReconnect: true,
    connectionTimeout: options.connectionTimeoutMs ?? 750,
    idleTimeout: 30_000,
  });

  return {
    async increment(key, ttlMs) {
      const count = await client.incr(key);
      if (count === 1) {
        // The key embeds the window start, so a missed expiry can never be
        // reused by a later window; TTL still bounds storage usage.
        await client
          .expire(key, Math.max(1, Math.ceil(ttlMs / 1000)))
          .catch(() => undefined);
      }
      return count;
    },
    async ping() {
      try {
        await client.ping();
        return true;
      } catch {
        return false;
      }
    },
    close: () => client.close(),
  };
}

export interface DistributedRateLimiterOptions {
  store: RateLimitStore;
  windowMs: number;
  max: number;
  namespace?: string;
  fallback?: RateLimiter;
  now?: () => number;
  cooldownMs?: number;
  onStoreError?: (error: unknown) => void;
}

/**
 * Fixed-window limiter that shares counters across API instances through a
 * RateLimitStore. When the store is unavailable it degrades to an in-process
 * limiter after a short cooldown so the API keeps enforcing local limits.
 */
export function createDistributedRateLimiter(
  options: DistributedRateLimiterOptions,
): RateLimiter {
  const {
    store,
    windowMs,
    max,
    namespace = "matrix-base:ratelimit:v1",
    fallback = createRateLimiter({ windowMs, max }),
    now = Date.now,
    cooldownMs = 5_000,
    onStoreError = (error) =>
      console.warn(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "warn",
          service: "matrix-base-api",
          message: "rate_limit_store_unavailable",
          error: error instanceof Error ? error.message : String(error),
        }),
      ),
  } = options;
  let skipUntil = 0;
  let reported = false;

  return {
    async check(key, at = now()) {
      if (at < skipUntil) return fallback.check(key, at);
      const windowStart = Math.floor(at / windowMs) * windowMs;
      const resetAt = windowStart + windowMs;
      try {
        const count = await store.increment(
          `${namespace}:${key}:${windowStart}`,
          windowMs,
        );
        if (!Number.isFinite(count) || count < 1) {
          throw new Error("Rate limit store returned an invalid counter");
        }
        reported = false;
        const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - at) / 1000));
        return {
          allowed: count <= max,
          limit: max,
          remaining: Math.max(0, max - count),
          resetAt,
          retryAfterSeconds,
        };
      } catch (error) {
        skipUntil = at + cooldownMs;
        if (!reported) {
          reported = true;
          onStoreError(error);
        }
        return fallback.check(key, at);
      }
    },
  };
}
