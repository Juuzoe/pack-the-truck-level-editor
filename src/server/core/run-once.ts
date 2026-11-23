import { dayOf } from '../../shared/daily.ts';
import type { Store } from './store.ts';

/**
 * Run ids already counted, one hash per day so a whole day expires at once. A score is sent
 * again after a timeout or under a new name, usually within minutes, so today's and
 * yesterday's ids are enough to recognise it.
 */
const seenKey = (day: number) => `runs:seen:${day}`;
const SEEN_SECONDS = 3 * 24 * 60 * 60;

/**
 * Whether this is the first time the run has reached the server. It is marked before the
 * counters are written, so a save that fails halfway undercounts one run rather than doubling it.
 */
export async function firstSend(store: Store, runId: string, now = Date.now()): Promise<boolean> {
  const today = dayOf(now);
  if (await store.hGet(seenKey(today - 1), runId)) return false;
  if (!(await store.hSetNX(seenKey(today), runId, '1'))) return false;
  await store.expire(seenKey(today), SEEN_SECONDS);
  return true;
}
