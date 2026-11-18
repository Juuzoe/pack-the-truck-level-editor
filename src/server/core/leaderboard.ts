import { redis } from '@devvit/web/server';
import type { Leaderboard, LeaderboardEntry } from '../../shared/api';
import { jobAt, totalPieces } from '../../shared/levels';
import { pointsFromRankScore, rankScore, type DeliveryResult } from '../../shared/score';

const TOP = 10;

/** Board keys carry a scope so daily or per-post boards can sit next to these later. */
const boardKey = (level: number) => `board:level:${level}`;
const deliveredKey = (level: number) => `board:level:${level}:delivered`;

/** Keeps the player's best result for the level. Returns whether this one beat it. */
export async function submitResult(username: string, result: DeliveryResult): Promise<boolean> {
  const key = boardKey(result.level);
  const previous = await redis.zScore(key, username);
  if (previous !== undefined && pointsFromRankScore(previous) >= result.points) return false;
  await redis.zAdd(key, { member: username, score: rankScore(result.points, Date.now() / 1000) });
  await redis.hSet(deliveredKey(result.level), { [username]: String(result.delivered) });
  return true;
}

export async function readLeaderboard(level: number, username: string | null): Promise<Leaderboard> {
  const key = boardKey(level);
  const [top, players] = await Promise.all([
    redis.zRange(key, 0, TOP - 1, { by: 'rank', reverse: true }),
    redis.zCard(key),
  ]);
  const names = top.map((t) => t.member);
  const inTop = username !== null && names.includes(username);
  const lookups = inTop || username === null ? names : [...names, username];
  const delivered = lookups.length ? await redis.hMGet(deliveredKey(level), lookups) : [];
  const deliveredFor = (i: number) => Number(delivered[i] ?? 0);

  const entries: LeaderboardEntry[] = top.map((t, i) => ({
    rank: i + 1,
    username: t.member,
    points: pointsFromRankScore(t.score),
    delivered: deliveredFor(i),
  }));

  let you: LeaderboardEntry | null = entries.find((e) => e.username === username) ?? null;
  if (!you && username !== null) {
    const [score, ascending] = await Promise.all([redis.zScore(key, username), redis.zRank(key, username)]);
    if (score !== undefined && ascending !== undefined) {
      you = { rank: players - ascending, username, points: pointsFromRankScore(score), delivered: deliveredFor(names.length) };
    }
  }

  return { level, total: totalPieces(jobAt(level)), players, entries, you };
}
