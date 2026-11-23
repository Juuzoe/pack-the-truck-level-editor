import type { Daily } from '../../shared/api.ts';
import { currentStreak, dailyLevel, extendStreak, formatStreak, parseStreak } from '../../shared/daily.ts';
import { readDayBoard, type BoardOptions } from './leaderboard.ts';
import type { Store } from './store.ts';

/** Each player's streak of days with the delivery of the day finished, as "last:count:best". */
const STREAKS_KEY = 'daily:v1:streaks';

/** Counts a finished run of the delivery of `day` towards the player's streak. */
export async function recordDailyRun(store: Store, username: string, day: number): Promise<void> {
  const before = parseStreak(await store.hGet(STREAKS_KEY, username));
  const after = extendStreak(before, day);
  if (after !== before) await store.hSet(STREAKS_KEY, { [username]: formatStreak(after) });
}

/** The delivery of `day`, its board, and the player's streak as of that day. */
export async function readDaily(store: Store, day: number, username: string | null, options: BoardOptions = {}): Promise<Daily> {
  const [board, raw] = await Promise.all([
    readDayBoard(store, day, username, options),
    username === null ? Promise.resolve(undefined) : store.hGet(STREAKS_KEY, username),
  ]);
  const streak = parseStreak(raw);
  return {
    day,
    level: dailyLevel(day),
    board,
    streak: currentStreak(streak, day),
    best: streak?.best ?? 0,
    played: board.you !== null,
  };
}
