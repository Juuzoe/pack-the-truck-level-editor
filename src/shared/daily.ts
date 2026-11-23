import { CLASSIC_COUNT } from './levels.ts';

/**
 * The delivery of the day. A day is a whole UTC day counted from 1 January 1970, so every
 * player gets the new truck at the same moment, and the client and both servers agree on it.
 */
export const DAY_MS = 86_400_000;

export const dayOf = (ms: number): number => Math.floor(ms / DAY_MS);

/**
 * The order the deliveries come round in: a fixed shuffle, so neighbouring days get different
 * trucks and every classic delivery comes up once in each round of `CLASSIC_COUNT` days. The
 * new levels stay out of it, so adding them left every day's truck as it was.
 */
function shuffled(n: number): number[] {
  const list = Array.from({ length: n }, (_, i) => i);
  // Picked so the judging days of the hackathon (9 to 20 December 2026) all carry an animal,
  // with the petting zoo at the deadline. Adding or removing a delivery reshuffles every day:
  // daily.test.ts then fails, and a new seed has to be picked.
  let seed = 0xb2c793;
  const next = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 2 ** 32;
  };
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const a = list[i] ?? 0;
    list[i] = list[j] ?? 0;
    list[j] = a;
  }
  return list;
}

const ORDER = shuffled(CLASSIC_COUNT);

/** The level index of the delivery of the day. */
export function dailyLevel(day: number): number {
  const n = ORDER.length;
  return ORDER[((day % n) + n) % n] ?? 0;
}

/**
 * The day a reported run belongs to, or null when it is not a run of the delivery of the
 * day. The player's clock may be a little off, and a run can start just before midnight, so
 * the day before and after the server's own day count too.
 */
export function runDay(sent: unknown, level: number, today: number): number | null {
  if (typeof sent !== 'number' || !Number.isInteger(sent) || Math.abs(sent - today) > 1) return null;
  return dailyLevel(sent) === level ? sent : null;
}

/** Days in a row with a finished delivery of the day. `last` is the latest such day. */
export type Streak = { last: number; count: number; best: number };

/** The streak once the delivery of `day` is finished. A second run on the same day changes nothing. */
export function extendStreak(streak: Streak | null, day: number): Streak {
  if (!streak) return { last: day, count: 1, best: 1 };
  if (day <= streak.last) return streak;
  const count = day === streak.last + 1 ? streak.count + 1 : 1;
  return { last: day, count, best: Math.max(streak.best, count) };
}

/** One driver's two streaks as one. Days that overlap or run on join up; otherwise the later streak counts. */
export function mergeStreaks(a: Streak, b: Streak): Streak {
  const [early, late] = a.last <= b.last ? [a, b] : [b, a];
  const lateStart = late.last - late.count + 1;
  const count = early.last >= lateStart - 1 ? late.last - Math.min(lateStart, early.last - early.count + 1) + 1 : late.count;
  return { last: late.last, count, best: Math.max(a.best, b.best, count) };
}

/** The days in a row as of `today`. It survives until the end of the day after the last one. */
export const currentStreak = (streak: Streak | null, today: number): number =>
  streak && streak.last >= today - 1 ? streak.count : 0;

/** Stored as "last:count:best". */
export const formatStreak = (s: Streak): string => `${s.last}:${s.count}:${s.best}`;

export function parseStreak(raw: string | null | undefined): Streak | null {
  const parts = (raw ?? '').split(':').map(Number);
  const [last, count, best] = parts;
  if (parts.length !== 3 || last === undefined || count === undefined || best === undefined) return null;
  if (![last, count, best].every((n) => Number.isInteger(n) && n >= 0) || count < 1 || best < count) return null;
  return { last, count, best };
}
