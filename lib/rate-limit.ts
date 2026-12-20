// A small in-memory rate limiter for the message route: the same buyer may send
// at most 3 messages about the same listing in 10 minutes.
// (The database has the same rule in a trigger, which also works across servers.)

export const MESSAGE_LIMIT = 3;
export const MESSAGE_WINDOW_MS = 10 * 60 * 1000;

export function createRateLimiter(limit = MESSAGE_LIMIT, windowMs = MESSAGE_WINDOW_MS) {
  const hits = new Map<string, number[]>();

  return {
    /** Records one try. Returns { ok: false, retryAfterSeconds } when over the limit. */
    hit(key: string, now = Date.now()): { ok: true } | { ok: false; retryAfterSeconds: number } {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
      }
      recent.push(now);
      hits.set(key, recent);
      // Keep memory small: forget old keys now and then.
      if (hits.size > 5000) {
        for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k);
      }
      return { ok: true };
    },
  };
}

export const messageKey = (buyerEmail: string, listingId: string) =>
  `${buyerEmail.trim().toLowerCase()}|${listingId.toLowerCase()}`;
