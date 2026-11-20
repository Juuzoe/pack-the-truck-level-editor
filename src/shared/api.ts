import { isReplay, type Replay } from './replay.ts';
import { isSpread, type Spread } from './spread.ts';

export type LeaderboardEntry = {
  rank: number;
  username: string;
  points: number;
  delivered: number;
  /** A recorded ride of this best score can be watched. */
  replay?: boolean;
};

export type Leaderboard = {
  level: number;
  /** Pieces in this delivery, so the client can show "8 of 8". */
  total: number;
  players: number;
  entries: LeaderboardEntry[];
  /** The viewer's own entry, also when it is outside the top list. */
  you: LeaderboardEntry | null;
  /**
   * 'web' on the leaderboard of the web build, where players pick their own names. Absent in
   * the Reddit post, where every name is a Reddit username.
   */
  site?: 'web';
  /** Set on the board of one day's delivery of the day (see daily.ts), which starts empty each day. */
  day?: number;
  /**
   * How the board's scores spread out, sent with a saved score for the result card. On a
   * level's board every run counts, so it changes after every one (a board from before runs
   * were counted starts from its players' bests). On a day's board it is one best per driver.
   */
  spread?: Spread;
  /** On a level's board: where the run just saved stands among all its runs, itself included. */
  run?: RunPlace;
};

/** A place among runs: `rank` is 1 plus the runs that scored more, of `runs` in all. */
export type RunPlace = { rank: number; runs: number };

/** The delivery of the day, its board for that day, and the viewer's streak. */
export type Daily = {
  day: number;
  level: number;
  board: Leaderboard;
  /** The viewer's days in a row, 0 when they have none going or are not known. */
  streak: number;
  /** The viewer's longest run of days. */
  best: number;
  /** Whether the viewer has finished this day's delivery. */
  played: boolean;
};

export type DailyResponse = { type: 'daily'; daily: Daily };

/**
 * How a player's name is shown. Reddit usernames get their u/ prefix; names picked on the web
 * never do, so nobody there can pass as a Reddit user.
 */
export const handleOf = (name: string, site: Leaderboard['site']): string => (site === 'web' ? name : `u/${name}`);

/** Of all runs of a level in this subreddit, how many lost or broke at least one piece of each kind. */
export type PieceStat = { id: string; lost: number; broken: number };
export type RunStats = { runs: number; pieces: PieceStat[] };

/** The subreddit's totals across every delivery. */
export type Community = { subreddit: string; delivered: number; runs: number };

export type LeaderboardResponse = { type: 'leaderboard'; leaderboard: Leaderboard };

export type ScoreResponse = {
  type: 'score';
  improved: boolean;
  leaderboard: Leaderboard;
  stats: RunStats;
  community: Community;
  /** Present when the run was the delivery of the day. */
  daily?: Daily;
};

export type ReplayResponse = { type: 'replay'; username: string; replay: Replay };

export type CommentResponse = { type: 'comment' };

/** `need: 'name'` asks the web player to pick (another) name before the score can be saved. */
export type ErrorResponse = { status: 'error'; message: string; need?: 'name' };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isEntry(v: unknown): v is LeaderboardEntry {
  return (
    isRecord(v) &&
    isNumber(v.rank) &&
    typeof v.username === 'string' &&
    isNumber(v.points) &&
    isNumber(v.delivered) &&
    (v.replay === undefined || typeof v.replay === 'boolean')
  );
}

export function isLeaderboard(v: unknown): v is Leaderboard {
  return (
    isRecord(v) &&
    isNumber(v.level) &&
    isNumber(v.total) &&
    isNumber(v.players) &&
    Array.isArray(v.entries) &&
    v.entries.every(isEntry) &&
    (v.you === null || isEntry(v.you)) &&
    (v.site === undefined || v.site === 'web') &&
    (v.day === undefined || isNumber(v.day)) &&
    (v.spread === undefined || isSpread(v.spread)) &&
    (v.run === undefined || isRunPlace(v.run))
  );
}

function isRunPlace(v: unknown): v is RunPlace {
  return isRecord(v) && isNumber(v.rank) && isNumber(v.runs) && v.rank >= 1 && v.runs >= v.rank;
}

export function isDaily(v: unknown): v is Daily {
  return (
    isRecord(v) &&
    isNumber(v.day) &&
    isNumber(v.level) &&
    isLeaderboard(v.board) &&
    isNumber(v.streak) &&
    isNumber(v.best) &&
    typeof v.played === 'boolean'
  );
}

export function isDailyResponse(v: unknown): v is DailyResponse {
  return isRecord(v) && v.type === 'daily' && isDaily(v.daily);
}

const isPieceStat = (v: unknown): v is PieceStat =>
  isRecord(v) && typeof v.id === 'string' && isNumber(v.lost) && isNumber(v.broken);

export const isRunStats = (v: unknown): v is RunStats =>
  isRecord(v) && isNumber(v.runs) && Array.isArray(v.pieces) && v.pieces.every(isPieceStat);

export const isCommunity = (v: unknown): v is Community =>
  isRecord(v) && typeof v.subreddit === 'string' && isNumber(v.delivered) && isNumber(v.runs);

export function isLeaderboardResponse(v: unknown): v is LeaderboardResponse {
  return isRecord(v) && v.type === 'leaderboard' && isLeaderboard(v.leaderboard);
}

export function isScoreResponse(v: unknown): v is ScoreResponse {
  return (
    isRecord(v) &&
    v.type === 'score' &&
    typeof v.improved === 'boolean' &&
    isLeaderboard(v.leaderboard) &&
    isRunStats(v.stats) &&
    isCommunity(v.community) &&
    (v.daily === undefined || isDaily(v.daily))
  );
}

export function isReplayResponse(v: unknown): v is ReplayResponse {
  return isRecord(v) && v.type === 'replay' && typeof v.username === 'string' && isReplay(v.replay);
}

export function isCommentResponse(v: unknown): v is CommentResponse {
  return isRecord(v) && v.type === 'comment';
}

export function errorMessage(v: unknown): string | null {
  return isRecord(v) && v.status === 'error' && typeof v.message === 'string' ? v.message : null;
}

export function needsName(v: unknown): boolean {
  return isRecord(v) && v.status === 'error' && v.need === 'name';
}
