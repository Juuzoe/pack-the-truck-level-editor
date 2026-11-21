/**
 * Per-client rate limits of the web API. A counter lives under one key for one window, then
 * expires on its own, so nothing here needs cleaning up.
 */

/** Counts one hit on a key and says how many hits the window holds and how long until it ends. */
export type Counter = (key: string, windowSeconds: number) => Promise<{ count: number; retryAfter: number }>;

export type Limits = {
  /** Score posts one client may make per window. A run takes far longer than a few seconds. */
  scores: { max: number; windowSeconds: number };
  /** New names one client may claim per window. Saving under a name already owned is free. */
  names: { max: number; windowSeconds: number };
};

export const LIMITS: Limits = {
  scores: { max: 30, windowSeconds: 60 },
  names: { max: 5, windowSeconds: 60 * 60 },
};

/** The client's address as Vercel reports it, or the first forwarded one; shared when unknown. */
export function clientAddress(get: (name: string) => string | undefined): string {
  const forwarded = get('x-forwarded-for')?.split(',')[0]?.trim();
  return get('x-vercel-forwarded-for')?.trim() || get('x-real-ip')?.trim() || forwarded || 'unknown';
}

/** A counter that lives in memory, for `npm run preview` and tests. */
export function memoryCounter(now: () => number = Date.now): Counter {
  const windows = new Map<string, { count: number; end: number }>();
  return async (key, windowSeconds) => {
    const at = now();
    let entry = windows.get(key);
    if (!entry || entry.end <= at) {
      entry = { count: 0, end: at + windowSeconds * 1000 };
      windows.set(key, entry);
    }
    entry.count += 1;
    return { count: entry.count, retryAfter: Math.max(1, Math.ceil((entry.end - at) / 1000)) };
  };
}
