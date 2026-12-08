/** How many times a player may drive each built-in delivery. Pressing Drive uses a try. */
export const TRIES = 2;

/**
 * Which count a run uses up. The delivery of the day has two tries of its own that day, so a
 * delivery whose tries are gone still comes round as the day's truck; any other delivery has
 * two for good.
 */
export const triesSlot = (level: number, day: number | null): string => (day === null ? `level:${level}` : `day:${day}`);

/** The tries used so far, by slot, as this browser keeps them. Anything malformed counts as none. */
export function parseTries(raw: string | null): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [slot, used] of Object.entries(parsed)) {
      if (/^(level|day):\d{1,6}$/.test(slot) && typeof used === 'number' && Number.isInteger(used) && used > 0) out[slot] = Math.min(used, TRIES);
    }
    return out;
  } catch {
    return {};
  }
}
