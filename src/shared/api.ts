import { parseCustomDraft, parseCustomSpec, type CustomDraft, type CustomSpec } from './custom.ts';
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
  /** On a day's board: the crash of the day, once somebody has had one. */
  crash?: DayCrash;
};

/**
 * The crash of the day: the run of the delivery of the day that lost the most within two
 * seconds. `at` is the step of the ride it happened at, for playing just that part back;
 * `value` is the points lost in it (an animal counts double) and `pieces` how many pieces.
 */
export type DayCrash = { username: string; at: number; value: number; pieces: number };

/** The same as a run reports it, before anyone's name is on it. */
export type CrashReport = { at: number; value: number; pieces: number };

const isWhole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

/** Reads the crash a run reports. Nothing here can make a score higher, so the limits are wide. */
export function parseCrashReport(v: unknown): CrashReport | null {
  if (!isRecord(v) || !isWhole(v.at, 100_000) || !isWhole(v.value, 1_000_000) || !isWhole(v.pieces, 200)) return null;
  return v.value > 0 && v.pieces > 0 ? { at: v.at, value: v.value, pieces: v.pieces } : null;
}

const isDayCrash = (v: unknown): v is DayCrash => isRecord(v) && typeof v.username === 'string' && parseCrashReport(v) !== null;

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

/** `photo` says whether the picture sent with the comment is in it. */
export type CommentResponse = { type: 'comment'; photo?: boolean };

/** The name a web player plays under after changing it. */
export type RenameResponse = { type: 'rename'; name: string };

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
    (v.run === undefined || isRunPlace(v.run)) &&
    (v.crash === undefined || isDayCrash(v.crash))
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

export function isRenameResponse(v: unknown): v is RenameResponse {
  return isRecord(v) && v.type === 'rename' && typeof v.name === 'string';
}

export function isCommentResponse(v: unknown): v is CommentResponse {
  return isRecord(v) && v.type === 'comment' && (v.photo === undefined || typeof v.photo === 'boolean');
}

/** The biggest picture a comment can carry, as a data URL. A shared photo is about a tenth of it. */
export const MAX_COMMENT_PHOTO = 1_500_000;

/** Whether a picture sent with a comment is a JPEG data URL of a size the server takes. */
export const isCommentPhoto = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= MAX_COMMENT_PHOTO && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v);

/** A player level in the list: who built it, what it is, and how other trucks fared on it. */
export type CustomSummary = {
  id: string;
  author: string;
  title: string;
  pieces: number;
  stops: number;
  /**
   * Runs by players other than the author, every run and not every player, how many of them
   * lost something or failed the mission, and how many got three stars.
   */
  plays: number;
  wrecks: number;
  threes: number;
};

export type CustomListResponse = { type: 'custom-list'; levels: CustomSummary[]; site?: 'web' };

export type CustomLevelResponse = { type: 'custom-level'; level: CustomSummary; spec: CustomSpec; site?: 'web' };

export type CustomPublishResponse = { type: 'custom-published'; id: string };

/** After a run of a player level: the player's place among its drivers, and the level's totals. */
export type CustomRunResponse = { type: 'custom-run'; rank: number; players: number; best: number; plays: number; wrecks: number };

const isCustomSummary = (v: unknown): v is CustomSummary =>
  isRecord(v) &&
  typeof v.id === 'string' &&
  typeof v.author === 'string' &&
  typeof v.title === 'string' &&
  isNumber(v.pieces) &&
  isNumber(v.stops) &&
  isNumber(v.plays) &&
  isNumber(v.wrecks) &&
  isNumber(v.threes);

const isSite = (v: unknown): boolean => v === undefined || v === 'web';

export function isCustomListResponse(v: unknown): v is CustomListResponse {
  return isRecord(v) && v.type === 'custom-list' && Array.isArray(v.levels) && v.levels.every(isCustomSummary) && isSite(v.site);
}

/** The level's description is checked again by the game with `parseCustomSpec` before it is used. */
export function isCustomLevelResponse(v: unknown): v is CustomLevelResponse {
  return isRecord(v) && v.type === 'custom-level' && isCustomSummary(v.level) && parseCustomSpec(v.spec).ok && isSite(v.site);
}

export function isCustomPublishResponse(v: unknown): v is CustomPublishResponse {
  return isRecord(v) && v.type === 'custom-published' && typeof v.id === 'string';
}

export function isCustomRunResponse(v: unknown): v is CustomRunResponse {
  return isRecord(v) && v.type === 'custom-run' && isNumber(v.rank) && isNumber(v.players) && isNumber(v.best) && isNumber(v.plays) && isNumber(v.wrecks);
}

/** The player's drafts as the server keeps them, after it took in the ones the browser sent. */
export type CustomDraftsResponse = { type: 'custom-drafts'; drafts: CustomDraft[] };

/** The levels the player has published, newest first. */
export type CustomMineResponse = { type: 'custom-mine'; levels: CustomSummary[]; site?: 'web' };

export type CustomDeletedResponse = { type: 'custom-deleted'; id: string };

/** A published level after its author renamed it: its id and the title players now see. */
export type CustomRenamedResponse = { type: 'custom-renamed'; id: string; title: string };

/** Each draft is read again by the game with `parseCustomDrafts` before it is used. */
export function isCustomDraftsResponse(v: unknown): v is CustomDraftsResponse {
  return isRecord(v) && v.type === 'custom-drafts' && Array.isArray(v.drafts) && v.drafts.every((d) => parseCustomDraft(d) !== null);
}

export function isCustomMineResponse(v: unknown): v is CustomMineResponse {
  return isRecord(v) && v.type === 'custom-mine' && Array.isArray(v.levels) && v.levels.every(isCustomSummary) && isSite(v.site);
}

export function isCustomDeletedResponse(v: unknown): v is CustomDeletedResponse {
  return isRecord(v) && v.type === 'custom-deleted' && typeof v.id === 'string';
}

export function isCustomRenamedResponse(v: unknown): v is CustomRenamedResponse {
  return isRecord(v) && v.type === 'custom-renamed' && typeof v.id === 'string' && typeof v.title === 'string';
}

export function errorMessage(v: unknown): string | null {
  return isRecord(v) && v.status === 'error' && typeof v.message === 'string' ? v.message : null;
}

export function needsName(v: unknown): boolean {
  return isRecord(v) && v.status === 'error' && v.need === 'name';
}
