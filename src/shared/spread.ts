/**
 * How the scores on a leaderboard spread out: the range from 0 to the delivery's best possible
 * score cut into equal bars, and how many drivers' best scores fall in each. The result card
 * draws it as a small chart with the player's own bar picked out.
 */
export type Spread = { max: number; counts: number[] };

export const SPREAD_BARS = 10;

/** The bar a score falls in. The best possible score counts in the top bar. */
export function barOf(points: number, max: number, bars = SPREAD_BARS): number {
  if (!(max > 0) || !Number.isFinite(points)) return 0;
  return Math.min(bars - 1, Math.max(0, Math.floor((points / max) * bars)));
}

/**
 * Counts best scores into bars. When the board holds more `players` than the scores given (a
 * big board is read only from the top), the rest scored no more than the lowest one given, so
 * they count in its bar.
 */
export function spreadOf(scores: number[], max: number, players = scores.length, bars = SPREAD_BARS): Spread {
  const counts = new Array<number>(bars).fill(0);
  let lowest = Infinity;
  const add = (bar: number, n: number) => (counts[bar] = (counts[bar] ?? 0) + n);
  for (const points of scores) {
    add(barOf(points, max, bars), 1);
    lowest = Math.min(lowest, points);
  }
  const rest = players - scores.length;
  if (rest > 0) add(barOf(Number.isFinite(lowest) ? lowest : 0, max, bars), rest);
  return { max, counts };
}

/** "Top 5%": the share of drivers at or above this rank, rounded up, and never under 1%. */
export function topShare(rank: number, players: number): number {
  return Math.min(100, Math.max(1, Math.ceil((100 * rank) / Math.max(1, players))));
}

export function isSpread(v: unknown): v is Spread {
  if (typeof v !== 'object' || v === null) return false;
  const { max, counts } = Object.fromEntries(Object.entries(v));
  return (
    typeof max === 'number' &&
    Number.isFinite(max) &&
    Array.isArray(counts) &&
    counts.length > 0 &&
    counts.length <= 50 &&
    counts.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0)
  );
}
