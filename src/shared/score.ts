import { clockWorth, loadPoints } from './clock.ts';
import { itemBasePoints } from './items.ts';
import { JOBS, bonusOf, jobAt, piecesOf, totalPieces } from './levels.ts';

/** How many of one kind of piece were lost or broken on a run. */
export type Loss = { id: string; lost: number; broken: number };

/** A finished delivery as the client reports it. */
export type DeliveryResult = {
  level: number;
  delivered: number;
  broken: number;
  lost: number;
  /** Sum of delivered size-based values multiplied by condition, plus the bonus and the clock. */
  points: number;
  /** What the clock added or took away. Older games leave it out. */
  time?: number;
  /** Points from the optional bonus crate, 0 when it was not delivered. */
  bonus: number;
  /** Losses by kind of piece, for the "how many lost the same thing" stats. */
  losses: Loss[];
  /**
   * Required pieces that scored nothing without being lost or broken: left at the warehouse on
   * a delivery where not everything fits, or carried past their stop. Older games leave it out.
   */
  missed?: number;
};

export const POINTS_PER_PIECE = 100;

/** Points for one delivered piece in the given condition. */
export const piecePoints = (health: number, base = POINTS_PER_PIECE) => Math.round(Math.max(0, Math.min(100, Number.isFinite(health) ? health : 0)) / 100 * Math.max(0, Number.isFinite(base) ? base : 0));

export function pieceValues(level: number, losses: Loss[] = []): number[] {
  return piecesOf(jobAt(level)).filter(d => !d.bonus).flatMap(d => {
    const loss = losses.find(l => l.id === d.id);
    return Array.from({ length: d.limit - (loss?.lost ?? 0) - (loss?.broken ?? 0) }, () => itemBasePoints(d));
  }).sort((a, b) => b - a);
}
export const maxPoints = (level: number) => pieceValues(level).reduce((sum, value) => sum + value, 0) + itemBasePoints(bonusOf(jobAt(level)));
/** The most a run can score: the whole load, the bonus and the clock's full speed points. */
export const bestPoints = (level: number) => maxPoints(level) + clockWorth(jobAt(level));

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

function parseLosses(input: unknown, level: number, lost: number, broken: number): Loss[] | null {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 40) return null;
  const limits = new Map(piecesOf(jobAt(level)).filter((d) => !d.bonus).map((d) => [d.id, d.limit]));
  const out: Loss[] = [];
  for (const row of input) {
    if (typeof row !== 'object' || row === null) return null;
    const fields: Record<string, unknown> = Object.fromEntries(Object.entries(row));
    const { id, lost: l, broken: b } = fields;
    if (typeof id !== 'string' || !isCount(l) || !isCount(b)) return null;
    const limit = limits.get(id);
    if (limit === undefined || l + b > limit || out.some((o) => o.id === id)) return null;
    out.push({ id, lost: l, broken: b });
  }
  const sum = (k: 'lost' | 'broken') => out.reduce((n, o) => n + o[k], 0);
  if (out.length && (sum('lost') !== lost || sum('broken') !== broken)) return null;
  return out;
}

/**
 * Checks a reported result against the level it claims to be from. Scores come from the
 * player's browser, so this only rejects results the game itself could never produce.
 */
export function parseResult(input: unknown): { ok: true; value: DeliveryResult } | { ok: false; error: string } {
  // These reach the player only if the game sends a broken result, followed by "Your score was not saved."
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'The game sent no result.' };
  const fields: Record<string, unknown> = Object.fromEntries(Object.entries(input));
  const { level, delivered, broken, lost, points } = fields;
  const bonus = fields.bonus ?? 0;
  const missed = fields.missed ?? 0;
  const time = fields.time ?? 0;
  if (!isCount(level) || level >= JOBS.length) return { ok: false, error: 'There is no delivery with that number.' };
  if (!isCount(delivered) || !isCount(broken) || !isCount(lost) || !isCount(points) || !isCount(bonus) || !isCount(missed)) {
    return { ok: false, error: 'The counts in the result are not whole numbers.' };
  }
  const job = jobAt(level);
  if (typeof time !== 'number' || !Number.isInteger(time) || Math.abs(time) > clockWorth(job)) return { ok: false, error: 'The time points in the result are not valid.' };
  // A total of 0 with a penalty was cut off at zero, so the load behind it can't be checked.
  const cutOff = points === 0 && time < 0;
  const load = loadPoints(points, time);
  if (load < 0) return { ok: false, error: 'The time points are more than the score.' };
  // Only a delivery with more cargo than fits, or with a stop, can leave pieces unscored.
  if (missed > 0 && !job.par && !job.stops?.length) return { ok: false, error: 'This delivery has nothing to leave behind.' };
  const total = totalPieces(job);
  if (delivered + broken + lost + missed !== total) return { ok: false, error: `The result does not add up to this delivery's ${total} pieces.` };
  if (bonus > itemBasePoints(bonusOf(jobAt(level))) || (!cutOff && bonus > load)) return { ok: false, error: 'The bonus in the result is worth more than the bonus piece.' };
  const losses = parseLosses(fields.losses, level, lost, broken);
  if (!losses) return { ok: false, error: 'The pieces listed as lost or broken do not match the result.' };
  if (!cutOff && load - bonus > pieceValues(level, losses).slice(0, delivered).reduce((sum, value) => sum + value, 0)) return { ok: false, error: 'The score is higher than the delivered pieces are worth.' };
  return { ok: true, value: { level, delivered, broken, lost, points, bonus, losses, ...(missed ? { missed } : {}), ...(time ? { time } : {}) } };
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
