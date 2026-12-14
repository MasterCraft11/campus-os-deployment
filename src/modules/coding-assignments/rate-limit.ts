interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForCodingRate = globalThis as unknown as {
  codingRateBuckets?: Map<string, RateBucket>;
};

const buckets = globalForCodingRate.codingRateBuckets ?? new Map<string, RateBucket>();
if (!globalForCodingRate.codingRateBuckets) {
  globalForCodingRate.codingRateBuckets = buckets;
}

export interface CodingRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export function checkCodingRateLimit(
  userId: string,
  action: "submit" | "configure" | "teacher-run",
  maxRequests = 20,
  windowMs = 60_000
): CodingRateLimitResult {
  const key = `${action}:${userId}`;
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, maxRequests - 1),
    };
  }

  if (current.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  current.count += 1;
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, maxRequests - current.count),
  };
}
