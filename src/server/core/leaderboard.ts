import { parseCrashReport, type CrashReport, type DayCrash, type Leaderboard, type LeaderboardEntry } from '../../shared/api.ts';
import { dailyLevel } from '../../shared/daily.ts';
import { jobAt, totalPieces } from '../../shared/levels.ts';
import { isReplay, type Replay } from '../../shared/replay.ts';
import { maxPoints, pointsFromRankScore, rankScore, type DeliveryResult } from '../../shared/score.ts';
import { runPlace, runSpread, spreadOf, type RunTally, type Spread } from '../../shared/spread.ts';
import { pack, unpack } from './packed.ts';
import type { Store } from './store.ts';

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
type BoardKeys = { board: string; delivered: string; replays: string; hasReplay: string; runs?: string; bests?: string };

const keysUnder = (prefix: string): BoardKeys => ({
  board: prefix,
  delivered: `${prefix}:delivered`,
  replays: `${prefix}:replays`,
  hasReplay: `${prefix}:has-replay`,
});

/**
 * Starts an empty tally (a level's runs or a day's bests) from the scores already on its
 * board, one each, so a board from before the tally existed doesn't start its curve over.
 */
async function seedTally(store: Store, board: string, tally: string): Promise<void> {
  if (Object.keys(await store.hGetAll(tally)).length) return;
  const scored = await store.zTop(board, SPREAD_SAMPLE);
  if (!scored.length) return;
  const counts: Record<string, number> = {};
  for (const { score } of scored) {
    const field = String(pointsFromRankScore(score));
    counts[field] = (counts[field] ?? 0) + 1;
  }
  await store.hSet(tally, Object.fromEntries(Object.entries(counts).map(([field, n]) => [field, String(n)])));
}

/** Adds a finished run to a level's tally of runs. */
async function countRun(store: Store, board: string, runs: string, points: number): Promise<void> {
  await seedTally(store, board, runs);
  await store.hIncrBy(runs, String(points), 1);
}

/** A level's board, for all time, with every run tallied. */
const levelKeys = (level: number): BoardKeys => {
  const keys = keysUnder(`board:v7:level:${level}`);
  return { ...keys, runs: `${keys.board}:runs` };
};
/**
 * One day's board of the delivery of the day, with a tally of the drivers' bests (one each),
 * kept as they change, so the day's curve is read from one small hash rather than from the
 * top 2000 scores on every run of the most played delivery.
 */
const dayKeys = (day: number): BoardKeys => {
  const keys = keysUnder(`daily:v1:${day}`);
  return { ...keys, bests: `${keys.board}:bests` };
};

/** Moves a driver's best in a day's tally of bests from `before` (undefined for a first run) to `after`. */
async function tallyBest(store: Store, board: string, bests: string, before: number | undefined, after: number): Promise<void> {
  await seedTally(store, board, bests);
  await Promise.all([
    store.hIncrBy(bests, String(after), 1),
    before === undefined ? Promise.resolve() : store.hIncrBy(bests, String(before), -1),
  ]);
}

/** A day's board stays a week after the day, for anyone who opens an old post. */
const DAY_BOARD_SECONDS = 8 * 24 * 60 * 60;

/**
 * Counts the run on a level's board, and keeps the player's best result on a board, with the
 * ride's replay when one came with it. Returns whether this one beat the previous best.
 */
async function submitTo(store: Store, keys: BoardKeys, username: string, result: DeliveryResult, replay: Replay | null, firstSend = true): Promise<boolean> {
  const [previous] = await Promise.all([store.zScore(keys.board, username), keys.runs && firstSend ? countRun(store, keys.board, keys.runs, result.points) : null]);
  const before = previous === undefined ? undefined : pointsFromRankScore(previous);
  if (before !== undefined && before >= result.points) return false;
  // The tally of bests reads the board before this score goes on it.
  if (keys.bests) await tallyBest(store, keys.board, keys.bests, before, result.points);
  await Promise.all([
    store.zAdd(keys.board, username, rankScore(result.points, Date.now() / 1000)),
    store.hSet(keys.delivered, { [username]: String(result.delivered) }),
    replay
      ? // The flag goes on only once the ride is there to load.
        store.hSet(keys.replays, { [username]: pack(JSON.stringify(replay)) }).then(() => store.hSet(keys.hasReplay, { [username]: '1' }))
      : // An older ride no longer matches this best score.
        Promise.all([store.hDel(keys.replays, [username]), store.hDel(keys.hasReplay, [username])]),
  ]);
  return true;
}

/** `firstSend` is false for a run sent again: its best still counts, its run already has. */
export const submitResult = (store: Store, username: string, result: DeliveryResult, replay: Replay | null, firstSend = true): Promise<boolean> =>
  submitTo(store, levelKeys(result.level), username, result, replay, firstSend);

/** The same on the board of `day`, which then lasts a week. */
export async function submitDayResult(store: Store, day: number, username: string, result: DeliveryResult, replay: Replay | null): Promise<boolean> {
  const keys = dayKeys(day);
  const improved = await submitTo(store, keys, username, result, replay);
  if (improved) await Promise.all(Object.values(keys).map((key) => store.expire(key, DAY_BOARD_SECONDS)));
  return improved;
}

/**
 * The crash of the day: the one run of that day's delivery that lost the most in two seconds,
 * with its ride, so anyone can watch it. A bigger crash replaces it. Kept as long as the day's
 * board.
 */
const crashKey = (day: number): string => `daily:v1:${day}:crash`;

export async function submitDayCrash(store: Store, day: number, username: string, crash: CrashReport, replay: Replay): Promise<boolean> {
  const key = crashKey(day);
  const before = Number((await store.hGet(key, 'value')) ?? 0) || 0;
  if (crash.value <= before) return false;
  await store.hSet(key, {
    username,
    at: String(crash.at),
    value: String(crash.value),
    pieces: String(crash.pieces),
    replay: pack(JSON.stringify(replay)),
  });
  await store.expire(key, DAY_BOARD_SECONDS);
  return true;
}

async function readDayCrash(store: Store, day: number): Promise<DayCrash | null> {
  const [username, at, value, pieces] = await store.hMGet(crashKey(day), ['username', 'at', 'value', 'pieces']);
  const report = parseCrashReport({ at: Number(at), value: Number(value), pieces: Number(pieces) });
  return username && report ? { username, ...report } : null;
}

/** The ride of the crash of the day, with the name of whoever had it. */
export async function readCrashReplay(store: Store, day: number): Promise<{ username: string; replay: Replay } | null> {
  const [username, stored] = await store.hMGet(crashKey(day), ['username', 'replay']);
  const raw = stored ? unpack(stored) : null;
  if (!username || !raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isReplay(parsed) && parsed.level === dailyLevel(day) ? { username, replay: parsed } : null;
  } catch {
    return null;
  }
}

/** A player's best ride on a level, or on that day's board when `day` is given. */
export async function readReplay(store: Store, level: number, username: string, day?: number): Promise<Replay | null> {
  if (day !== undefined && dailyLevel(day) !== level) return null;
  const stored = await store.hGet((day === undefined ? levelKeys(level) : dayKeys(day)).replays, username);
  const raw = stored ? unpack(stored) : null;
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
    // A level: every run. A day's board: the drivers' bests, one each. A board from before
    // either tally existed: its top scores.
    const tallyKey = keys.runs ?? keys.bests;
    const tally: RunTally = tallyKey ? await store.hGetAll(tallyKey) : {};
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
  const [board, crash] = await Promise.all([readBoard(store, dayKeys(day), dailyLevel(day), username, options), readDayCrash(store, day)]);
  return { ...board, day, ...(crash ? { crash } : {}) };
}
