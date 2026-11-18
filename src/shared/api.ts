export type LeaderboardEntry = {
  rank: number;
  username: string;
  points: number;
  delivered: number;
};

export type Leaderboard = {
  level: number;
  /** Pieces in this delivery, so the client can show "8 of 8". */
  total: number;
  players: number;
  entries: LeaderboardEntry[];
  /** The viewer's own entry, also when it is outside the top list. */
  you: LeaderboardEntry | null;
};

export type LeaderboardResponse = { type: 'leaderboard'; leaderboard: Leaderboard };

export type ScoreResponse = { type: 'score'; improved: boolean; leaderboard: Leaderboard };

export type ErrorResponse = { status: 'error'; message: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isEntry(v: unknown): v is LeaderboardEntry {
  return isRecord(v) && isNumber(v.rank) && typeof v.username === 'string' && isNumber(v.points) && isNumber(v.delivered);
}

export function isLeaderboard(v: unknown): v is Leaderboard {
  return (
    isRecord(v) &&
    isNumber(v.level) &&
    isNumber(v.total) &&
    isNumber(v.players) &&
    Array.isArray(v.entries) &&
    v.entries.every(isEntry) &&
    (v.you === null || isEntry(v.you))
  );
}

export function isLeaderboardResponse(v: unknown): v is LeaderboardResponse {
  return isRecord(v) && v.type === 'leaderboard' && isLeaderboard(v.leaderboard);
}

export function isScoreResponse(v: unknown): v is ScoreResponse {
  return isRecord(v) && v.type === 'score' && typeof v.improved === 'boolean' && isLeaderboard(v.leaderboard);
}

export function errorMessage(v: unknown): string | null {
  return isRecord(v) && v.status === 'error' && typeof v.message === 'string' ? v.message : null;
}
