import type { Community, RunStats } from '../../shared/api.ts';
import { jobAt, piecesOf } from '../../shared/levels.ts';
import type { DeliveryResult } from '../../shared/score.ts';
import type { Store } from './store.ts';

/**
 * Per-level counts of runs, and of runs that lost or broke at least one piece of each
 * kind. In the Reddit post each install is one subreddit, so these are that subreddit's
 * numbers; on the web build they cover everyone who plays there.
 */
const statsKey = (level: number) => `stats:level:${level}`;
const COMMUNITY_KEY = 'stats:community';

export async function recordRun(store: Store, result: DeliveryResult): Promise<void> {
  const key = statsKey(result.level);
  // Separate counters, so they go out together rather than one round trip after another.
  const counts: Promise<void>[] = [store.hIncrBy(key, 'runs', 1), store.hIncrBy(COMMUNITY_KEY, 'runs', 1)];
  for (const loss of result.losses) {
    if (loss.lost > 0) counts.push(store.hIncrBy(key, `lost:${loss.id}`, 1));
    if (loss.broken > 0) counts.push(store.hIncrBy(key, `broken:${loss.id}`, 1));
  }
  if (result.delivered > 0) counts.push(store.hIncrBy(COMMUNITY_KEY, 'delivered', result.delivered));
  await Promise.all(counts);
}

export async function readRunStats(store: Store, level: number): Promise<RunStats> {
  const all = await store.hGetAll(statsKey(level));
  const n = (field: string) => Number(all[field] ?? 0) || 0;
  const pieces = piecesOf(jobAt(level))
    .filter((d) => !d.bonus)
    .map((d) => ({ id: d.id, lost: n(`lost:${d.id}`), broken: n(`broken:${d.id}`) }));
  return { runs: n('runs'), pieces };
}

/** `subreddit` is the community's name, or '' on the web build, which has none. */
export async function readCommunity(store: Store, subreddit: string): Promise<Community> {
  const all = await store.hGetAll(COMMUNITY_KEY);
  return {
    subreddit,
    delivered: Number(all.delivered ?? 0) || 0,
    runs: Number(all.runs ?? 0) || 0,
  };
}
