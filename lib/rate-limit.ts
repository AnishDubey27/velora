export type RateLimitConfig = {
  limit: number;
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

const globalStore = globalThis as typeof globalThis & {
  __veloraRateLimitBuckets?: Map<string, RateLimitEntry>;
};

const rateLimitBuckets: Map<string, RateLimitEntry> =
  globalStore.__veloraRateLimitBuckets ??
  (globalStore.__veloraRateLimitBuckets = new Map<string, RateLimitEntry>());

const PRUNE_THRESHOLD = 1000;

function pruneExpiredBuckets(now: number) {
  if (rateLimitBuckets.size < PRUNE_THRESHOLD) return;
  for (const [key, entry] of rateLimitBuckets.entries()) {
    if (entry.resetAt <= now) {
      rateLimitBuckets.delete(key);
    }
  }
}

/**
 * Checks and increments an in-memory fixed-window rate limit counter.
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  now: number = Date.now()
): RateLimitResult {
  pruneExpiredBuckets(now);

  const existing = rateLimitBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + config.windowMs;
    rateLimitBuckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      limit: config.limit,
      remaining: Math.max(0, config.limit - 1),
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil(config.windowMs / 1000)),
    };
  }

  const nextCount = existing.count + 1;
  existing.count = nextCount;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

  if (nextCount > config.limit) {
    return {
      allowed: false,
      limit: config.limit,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - nextCount),
    resetAt: existing.resetAt,
    retryAfterSeconds,
  };
}

/**
 * Extracts the best-effort client IP address from standard proxy headers.
 */
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstHop = forwardedFor.split(",")[0]?.trim();
    if (firstHop) return firstHop;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  return "unknown";
}

/**
 * Builds standard rate-limit response headers.
 */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }
  return headers;
}
