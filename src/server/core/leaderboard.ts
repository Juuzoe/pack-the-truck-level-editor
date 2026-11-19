import type { Leaderboard, LeaderboardEntry } from '../../shared/api';
import { jobAt, totalPieces } from '../../shared/levels';
import { isReplay, type Replay } from '../../shared/replay';
import { pointsFromRankScore, rankScore, type DeliveryResult } from '../../shared/score';
import type { Store } from './store';

const TOP = 10;

/** Board keys carry a scope so daily or per-post boards can sit next to these later. */
const boardKey = (level: number) => `board:v7:level:${level}`;
const deliveredKey = (level: number) => `board:v7:level:${level}:delivered`;
/** Each player's recorded best ride, as JSON, by username. */
const replaysKey = (level: number) => `board:v7:level:${level}:replays`;
/** "1" for players who have a recorded ride, so the board needn't load the rides themselves. */
const hasReplayKey = (level: number) => `board:v7:level:${level}:has-replay`;

/**
 * Keeps the player's best result for the level, with the ride's replay when one came with
 * it. Returns whether this one beat the previous best.
 */
export async function submitResult(store: Store, username: string, result: DeliveryResult, replay: Replay | null): Promise<boolean> {
  const key = boardKey(result.level);
  const previous = await store.zScore(key, username);
  if (previous !== undefined && pointsFromRankScore(previous) >= result.points) return false;
  await store.zAdd(key, username, rankScore(result.points, Date.now() / 1000));
  await store.hSet(deliveredKey(result.level), { [username]: String(result.delivered) });
  if (replay) {
    await store.hSet(replaysKey(result.level), { [username]: JSON.stringify(replay) });
    await store.hSet(hasReplayKey(result.level), { [username]: '1' });
  } else {
    // An older ride no longer matches this best score.
    await store.hDel(replaysKey(result.level), [username]);
    await store.hDel(hasReplayKey(result.level), [username]);
  }
  return true;
}

export async function readReplay(store: Store, level: number, username: string): Promise<Replay | null> {
  const raw = await store.hGet(replaysKey(level), username);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isReplay(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function readLeaderboard(store: Store, level: number, username: string | null): Promise<Leaderboard> {
  const key = boardKey(level);
  const [top, players] = await Promise.all([store.zTop(key, TOP), store.zCard(key)]);
  const names = top.map((t) => t.member);
  const inTop = username !== null && names.includes(username);
  const lookups = inTop || username === null ? names : [...names, username];
  const [delivered, recorded] = lookups.length
    ? await Promise.all([store.hMGet(deliveredKey(level), lookups), store.hMGet(hasReplayKey(level), lookups)])
    : [[], []];
  const deliveredFor = (i: number) => Number(delivered[i] ?? 0);
  const replayFor = (i: number) => recorded[i] === '1';

  const entries: LeaderboardEntry[] = top.map((t, i) => ({
    rank: i + 1,
    username: t.member,
    points: pointsFromRankScore(t.score),
    delivered: deliveredFor(i),
    replay: replayFor(i),
  }));

  let you: LeaderboardEntry | null = entries.find((e) => e.username === username) ?? null;
  if (!you && username !== null) {
    const [score, ascending] = await Promise.all([store.zScore(key, username), store.zRank(key, username)]);
    if (score !== undefined && ascending !== undefined) {
      you = {
        rank: players - ascending,
        username,
        points: pointsFromRankScore(score),
        delivered: deliveredFor(names.length),
        replay: replayFor(names.length),
      };
    }
  }

  return { level, total: totalPieces(jobAt(level)), players, entries, you };
}
