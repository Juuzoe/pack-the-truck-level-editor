import { JOBS, jobAt, totalPieces } from './levels.ts';

/** A finished delivery as the client reports it. */
export type DeliveryResult = {
  level: number;
  delivered: number;
  broken: number;
  lost: number;
  /** Sum of each delivered piece's condition (0-100). */
  points: number;
};

export const POINTS_PER_PIECE = 100;

/** Points for one delivered piece in the given condition. */
export const piecePoints = (health: number) => Math.round(Math.max(0, Math.min(POINTS_PER_PIECE, health)));

export const maxPoints = (level: number) => totalPieces(jobAt(level)) * POINTS_PER_PIECE;

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/**
 * Checks a reported result against the level it claims to be from. Scores come from the
 * player's browser, so this only rejects results the game itself could never produce.
 */
export function parseResult(input: unknown): { ok: true; value: DeliveryResult } | { ok: false; error: string } {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'Expected a result object.' };
  const fields: Record<string, unknown> = Object.fromEntries(Object.entries(input));
  const { level, delivered, broken, lost, points } = fields;
  if (!isCount(level) || level >= JOBS.length) return { ok: false, error: 'Unknown level.' };
  if (!isCount(delivered) || !isCount(broken) || !isCount(lost) || !isCount(points)) {
    return { ok: false, error: 'Counts must be whole numbers.' };
  }
  const total = totalPieces(jobAt(level));
  if (delivered + broken + lost !== total) return { ok: false, error: `This delivery has ${total} pieces.` };
  if (points > delivered * POINTS_PER_PIECE) return { ok: false, error: 'Points exceed what was delivered.' };
  return { ok: true, value: { level, delivered, broken, lost, points } };
}

/**
 * Leaderboards rank by points, then by who got there first. Both fit in one sorted-set
 * score: points in the high digits, inverted submit time (seconds) in the low ten digits.
 */
const TIME_SLOTS = 1e10;

export function rankScore(points: number, epochSeconds: number): number {
  return points * TIME_SLOTS + (TIME_SLOTS - 1 - Math.max(0, Math.min(TIME_SLOTS - 1, Math.floor(epochSeconds))));
}

export function pointsFromRankScore(score: number): number {
  return Math.floor(score / TIME_SLOTS);
}
