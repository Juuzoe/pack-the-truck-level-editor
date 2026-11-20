import type { Leaderboard, LeaderboardEntry } from '../../shared/api';
import { dailyLevel } from '../../shared/daily';
import { jobAt, totalPieces } from '../../shared/levels';
import { isReplay, type Replay } from '../../shared/replay';
import { maxPoints, pointsFromRankScore, rankScore, type DeliveryResult } from '../../shared/score';
import { runPlace, runSpread, spreadOf, type RunTally, type Spread } from '../../shared/spread';
import type { Store } from './store';

const TOP = 10;
/** The spread of scores is read from at most this many best scores; the rest count in the lowest bar read. */
const SPREAD_SAMPLE = 2000;

/**
 * `spread` adds how the board's scores spread out, and `points` where a run of that many
 * points stands among a level's runs: what the result card shows after a run.
 */
export type BoardOptions = { spread?: boolean; points?: number };

/**
 * The keys of one board: the ranking itself (a sorted set), pieces delivered by username,
 * each player's recorded best ride as JSON, and "1" for players who have one, so the board
 * needn't load the rides themselves. A level's board also keeps the tally of every run's
 * points (see RunTally), so its curve counts every attempt for good. A day's board has none:
 * its curve is one best per driver, so it changes with the drivers who play that day.
 */
type BoardKeys = { board: string; delivered: string; replays: string; hasReplay: string; runs?: string };

const keysUnder = (prefix: string): BoardKeys => ({
  board: prefix,
  delivered: `${prefix}:delivered`,
  replays: `${prefix}:replays`,
  hasReplay: `${prefix}:has-replay`,
});

/**
 * Adds a finished run to a level's tally. A board from before runs were counted starts its
 * tally from the players' bests, one run each, so its curve doesn't start over.
 */
async function countRun(store: Store, board: string, runs: string, points: number): Promise<void> {
  if (Object.keys(await store.hGetAll(runs)).length === 0) {
    const bests = await store.zTop(board, SPREAD_SAMPLE);
    if (bests.length) {
      const tally: Record<string, number> = {};
      for (const { score } of bests) {
        const field = String(pointsFromRankScore(score));
        tally[field] = (tally[field] ?? 0) + 1;
      }
      await store.hSet(runs, Object.fromEntries(Object.entries(tally).map(([field, n]) => [field, String(n)])));
    }
  }
  await store.hIncrBy(runs, String(points), 1);
}

/** A level's board, for all time, with every run tallied. */
const levelKeys = (level: number): BoardKeys => {
  const keys = keysUnder(`board:v7:level:${level}`);
  return { ...keys, runs: `${keys.board}:runs` };
};
/** One day's board of the delivery of the day. */
const dayKeys = (day: number) => keysUnder(`daily:v1:${day}`);
/** A day's board stays a week after the day, for anyone who opens an old post. */
const DAY_BOARD_SECONDS = 8 * 24 * 60 * 60;

/**
 * Counts the run on a level's board, and keeps the player's best result on a board, with the
 * ride's replay when one came with it. Returns whether this one beat the previous best.
 */
async function submitTo(store: Store, keys: BoardKeys, username: string, result: DeliveryResult, replay: Replay | null): Promise<boolean> {
  if (keys.runs) await countRun(store, keys.board, keys.runs, result.points);
  const previous = await store.zScore(keys.board, username);
  if (previous !== undefined && pointsFromRankScore(previous) >= result.points) return false;
  await store.zAdd(keys.board, username, rankScore(result.points, Date.now() / 1000));
  await store.hSet(keys.delivered, { [username]: String(result.delivered) });
  if (replay) {
    await store.hSet(keys.replays, { [username]: JSON.stringify(replay) });
    await store.hSet(keys.hasReplay, { [username]: '1' });
  } else {
    // An older ride no longer matches this best score.
    await store.hDel(keys.replays, [username]);
    await store.hDel(keys.hasReplay, [username]);
  }
  return true;
}

export const submitResult = (store: Store, username: string, result: DeliveryResult, replay: Replay | null): Promise<boolean> =>
  submitTo(store, levelKeys(result.level), username, result, replay);

/** The same on the board of `day`, which then lasts a week. */
export async function submitDayResult(store: Store, day: number, username: string, result: DeliveryResult, replay: Replay | null): Promise<boolean> {
  const keys = dayKeys(day);
  const improved = await submitTo(store, keys, username, result, replay);
  if (improved) await Promise.all(Object.values(keys).map((key) => store.expire(key, DAY_BOARD_SECONDS)));
  return improved;
}

/** A player's best ride on a level, or on that day's board when `day` is given. */
export async function readReplay(store: Store, level: number, username: string, day?: number): Promise<Replay | null> {
  if (day !== undefined && dailyLevel(day) !== level) return null;
  const raw = await store.hGet((day === undefined ? levelKeys(level) : dayKeys(day)).replays, username);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isReplay(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function readBoard(store: Store, keys: BoardKeys, level: number, username: string | null, options: BoardOptions = {}): Promise<Leaderboard> {
  const key = keys.board;
  const [top, players] = await Promise.all([store.zTop(key, TOP), store.zCard(key)]);
  let spread: Spread | undefined;
  let run: { rank: number; runs: number } | undefined;
  if (options.spread) {
    // A level: every run. A day's board, or a level from before runs were counted: the
    // players' bests, one each.
    const tally: RunTally = keys.runs ? await store.hGetAll(keys.runs) : {};
    if (Object.keys(tally).length) {
      spread = runSpread(tally, maxPoints(level));
      if (options.points !== undefined) run = runPlace(tally, options.points);
    } else {
      // A small board is all in its top already; a big one needs a longer read.
      const scored = players <= TOP ? top : await store.zTop(key, Math.min(players, SPREAD_SAMPLE));
      spread = spreadOf(
        scored.map((t) => pointsFromRankScore(t.score)),
        maxPoints(level),
        players
      );
    }
  }
  const names = top.map((t) => t.member);
  const inTop = username !== null && names.includes(username);
  const lookups = inTop || username === null ? names : [...names, username];
  const [delivered, recorded] = lookups.length
    ? await Promise.all([store.hMGet(keys.delivered, lookups), store.hMGet(keys.hasReplay, lookups)])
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

  return { level, total: totalPieces(jobAt(level)), players, entries, you, ...(spread ? { spread } : {}), ...(run ? { run } : {}) };
}

export const readLeaderboard = (store: Store, level: number, username: string | null, options: BoardOptions = {}): Promise<Leaderboard> =>
  readBoard(store, levelKeys(level), level, username, options);

/** The board of one day's delivery of the day. */
export async function readDayBoard(store: Store, day: number, username: string | null, options: BoardOptions = {}): Promise<Leaderboard> {
  return { ...(await readBoard(store, dayKeys(day), dailyLevel(day), username, options)), day };
}
