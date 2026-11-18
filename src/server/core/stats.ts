import { context, redis } from '@devvit/web/server';
import type { Community, RunStats } from '../../shared/api';
import { jobAt, piecesOf } from '../../shared/levels';
import type { DeliveryResult } from '../../shared/score';

/**
 * Per-level counts of runs, and of runs that lost or broke at least one piece of each
 * kind. Each install is one subreddit, so these are that subreddit's numbers.
 */
const statsKey = (level: number) => `stats:level:${level}`;
const COMMUNITY_KEY = 'stats:community';

export async function recordRun(result: DeliveryResult): Promise<void> {
  const key = statsKey(result.level);
  await redis.hIncrBy(key, 'runs', 1);
  for (const loss of result.losses) {
    if (loss.lost > 0) await redis.hIncrBy(key, `lost:${loss.id}`, 1);
    if (loss.broken > 0) await redis.hIncrBy(key, `broken:${loss.id}`, 1);
  }
  await redis.hIncrBy(COMMUNITY_KEY, 'runs', 1);
  if (result.delivered > 0) await redis.hIncrBy(COMMUNITY_KEY, 'delivered', result.delivered);
}

export async function readRunStats(level: number): Promise<RunStats> {
  const all = await redis.hGetAll(statsKey(level));
  const n = (field: string) => Number(all[field] ?? 0) || 0;
  const pieces = piecesOf(jobAt(level))
    .filter((d) => !d.bonus)
    .map((d) => ({ id: d.id, lost: n(`lost:${d.id}`), broken: n(`broken:${d.id}`) }));
  return { runs: n('runs'), pieces };
}

export async function readCommunity(): Promise<Community> {
  const all = await redis.hGetAll(COMMUNITY_KEY);
  return {
    subreddit: context.subredditName ?? 'this subreddit',
    delivered: Number(all.delivered ?? 0) || 0,
    runs: Number(all.runs ?? 0) || 0,
  };
}
