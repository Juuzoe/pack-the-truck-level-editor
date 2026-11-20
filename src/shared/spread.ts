/**
 * How the scores on a leaderboard spread out. The result card draws it as a bell curve, the
 * normal distribution with the scores' mean and standard deviation, over the range from 0 to
 * the delivery's best possible score, with the player's own score marked on it. `counts` keeps
 * how many scores fall in each of equal bars of that range, for the curve's description.
 */
export type Spread = { max: number; counts: number[]; mean: number; sd: number };

export const SPREAD_BARS = 10;

/** The bar a score falls in. The best possible score counts in the top bar. */
export function barOf(points: number, max: number, bars = SPREAD_BARS): number {
  if (!(max > 0) || !Number.isFinite(points)) return 0;
  return Math.min(bars - 1, Math.max(0, Math.floor((points / max) * bars)));
}

/**
 * Counts best scores into bars and takes their mean and standard deviation. When the board
 * holds more `players` than the scores given (a big board is read only from the top), the rest
 * scored no more than the lowest one given, so they count at that score.
 */
export function spreadOf(scores: number[], max: number, players = scores.length, bars = SPREAD_BARS): Spread {
  const counts = new Array<number>(bars).fill(0);
  const add = (bar: number, n: number) => (counts[bar] = (counts[bar] ?? 0) + n);
  let lowest = Infinity;
  let n = 0;
  let sum = 0;
  let squares = 0;
  const take = (points: number, times: number) => {
    add(barOf(points, max, bars), times);
    n += times;
    sum += points * times;
    squares += points * points * times;
  };
  for (const points of scores) {
    take(points, 1);
    lowest = Math.min(lowest, points);
  }
  const rest = players - scores.length;
  if (rest > 0) take(Number.isFinite(lowest) ? lowest : 0, rest);
  const mean = n ? sum / n : 0;
  const sd = n ? Math.sqrt(Math.max(0, squares / n - mean * mean)) : 0;
  return { max, counts, mean: Math.round(mean * 10) / 10, sd: Math.round(sd * 10) / 10 };
}

/**
 * Every finished run on a board, as stored: how many runs scored each number of points, with
 * the points as the field and the count as the value. Unlike the board, which keeps one best
 * per player, it grows with every run, so the result card's curve moves after each one.
 */
export type RunTally = Record<string, string>;

/** The tally's [points, runs] pairs, skipping anything that isn't a count of runs. */
function tallied(tally: RunTally): [number, number][] {
  const out: [number, number][] = [];
  for (const [field, value] of Object.entries(tally)) {
    const points = Number(field);
    const runs = Number(value);
    if (Number.isFinite(points) && points >= 0 && Number.isInteger(runs) && runs > 0) out.push([points, runs]);
  }
  return out;
}

/** The spread of every run in the tally: the curve the result card draws. */
export function runSpread(tally: RunTally, max: number, bars = SPREAD_BARS): Spread {
  const counts = new Array<number>(bars).fill(0);
  let n = 0;
  let sum = 0;
  let squares = 0;
  for (const [points, runs] of tallied(tally)) {
    const bar = barOf(points, max, bars);
    counts[bar] = (counts[bar] ?? 0) + runs;
    n += runs;
    sum += points * runs;
    squares += points * points * runs;
  }
  const mean = n ? sum / n : 0;
  const sd = n ? Math.sqrt(Math.max(0, squares / n - mean * mean)) : 0;
  return { max, counts, mean: Math.round(mean * 10) / 10, sd: Math.round(sd * 10) / 10 };
}

/**
 * Where a run of `points` stands among every run in the tally, itself included: 1 plus the
 * runs that scored more, so runs on the same score share a place.
 */
export function runPlace(tally: RunTally, points: number): { rank: number; runs: number } {
  let runs = 0;
  let above = 0;
  for (const [p, n] of tallied(tally)) {
    runs += n;
    if (p > points) above += n;
  }
  return { rank: above + 1, runs: Math.max(runs, above + 1) };
}

/** "Top 5%": the share of drivers at or above this rank, rounded up, and never under 1%. */
export function topShare(rank: number, players: number): number {
  return Math.min(100, Math.max(1, Math.ceil((100 * rank) / Math.max(1, players))));
}

/**
 * The bell curve's height at `x`, 1 at the mean. A spread too narrow to draw (everyone on the
 * same score) is widened to a twentieth of the range.
 */
export function bellAt(x: number, spread: Pick<Spread, 'max' | 'mean' | 'sd'>): number {
  const sd = Math.max(spread.sd, spread.max / 20, 1e-9);
  const z = (x - spread.mean) / sd;
  return Math.exp(-0.5 * z * z);
}

export function isSpread(v: unknown): v is Spread {
  if (typeof v !== 'object' || v === null) return false;
  const { max, counts, mean, sd } = Object.fromEntries(Object.entries(v));
  const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  return (
    finite(max) &&
    finite(mean) &&
    finite(sd) &&
    sd >= 0 &&
    Array.isArray(counts) &&
    counts.length > 0 &&
    counts.length <= 50 &&
    counts.every((c) => typeof c === 'number' && Number.isInteger(c) && c >= 0)
  );
}
