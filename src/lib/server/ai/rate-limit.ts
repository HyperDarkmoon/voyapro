import "server-only";

/**
 * In-memory fixed-window rate limiter.
 *
 * Good enough for a single Next.js instance. A multi-instance deployment
 * should move this to Redis (or a Mongo TTL collection) so limits are shared.
 */
interface Window {
  startedAt: number;
  count: number;
}

const windows = new Map<string, Window>();

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSeconds: number };

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): RateLimitResult {
  if (windows.size > 5_000) {
    for (const [candidate, window] of windows) {
      if (now - window.startedAt >= windowMs) windows.delete(candidate);
    }
  }

  const current = windows.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    windows.set(key, { startedAt: now, count: 1 });
    return { ok: true, remaining: limit - 1 };
  }

  if (current.count >= limit) {
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil((current.startedAt + windowMs - now) / 1_000)),
    };
  }

  current.count += 1;
  return { ok: true, remaining: limit - current.count };
}
