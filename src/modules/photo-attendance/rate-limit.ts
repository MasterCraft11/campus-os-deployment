interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  photoAttendanceRateBuckets?: Map<string, RateBucket>;
};

const buckets =
  globalForRateLimit.photoAttendanceRateBuckets ?? new Map<string, RateBucket>();

if (!globalForRateLimit.photoAttendanceRateBuckets) {
  globalForRateLimit.photoAttendanceRateBuckets = buckets;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

/**
 * Simple per-user fixed-window limiter for upload and AI processing routes.
 */
export function checkPhotoRateLimit(
  userId: string,
  action: "upload" | "process" | "enrol",
  maxRequests = 12,
  windowMs = 60_000
): RateLimitResult {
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
