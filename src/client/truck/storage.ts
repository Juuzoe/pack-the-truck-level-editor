/** Personal bests kept in this browser, so scores still mean something off Reddit. */

import { extendStreak, formatStreak, parseStreak, type Streak } from '../../shared/daily';
import { settingsProfile } from './item-settings';

export type Best = { points: number; delivered: number };

const key = () => 'pack-the-truck:best:v7:' + settingsProfile();

/**
 * The streak of days with the delivery of the day finished, in this browser. The game uses it
 * when there is no leaderboard to ask (a static copy, or offline); otherwise the server's
 * streak, which follows the player's account, wins.
 */
const STREAK_KEY = 'pack-the-truck:streak:v1';

export function localStreak(): Streak | null {
  try {
    return parseStreak(localStorage.getItem(STREAK_KEY));
  } catch {
    return null;
  }
}

/** Counts a finished delivery of the day. Returns the streak after it. */
export function recordLocalDaily(day: number): Streak {
  const after = extendStreak(localStreak(), day);
  try {
    localStorage.setItem(STREAK_KEY, formatStreak(after));
  } catch {
    // Not kept, but this run still shows its streak.
  }
  return after;
}

function readAll(): Record<string, Best> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key()) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    const out: Record<string, Best> = {};
    for (const [level, value] of Object.entries(parsed)) {
      if (typeof value !== 'object' || value === null) continue;
      const { points, delivered } = Object.fromEntries(Object.entries(value));
      if (typeof points === 'number' && typeof delivered === 'number') out[level] = { points, delivered };
    }
    return out;
  } catch {
    // Storage can be blocked (private windows, embedded frames); play on without bests.
    return {};
  }
}

export function localBest(level: number): Best | null {
  return readAll()[level] ?? null;
}

/**
 * The name this browser plays under on the web leaderboard, and the secret key that keeps
 * the name its own. Reddit players never get one: Reddit knows who they are.
 */
export type WebPlayer = { name: string; key: string };
const PLAYER_KEY = 'pack-the-truck:player:v1';

export function webPlayer(): WebPlayer | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PLAYER_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { name, key } = Object.fromEntries(Object.entries(parsed));
    return typeof name === 'string' && typeof key === 'string' ? { name, key } : null;
  } catch {
    return null;
  }
}

/** The name picked this visit, for browsers that block storage. */
let sessionPlayer: WebPlayer | null = null;
export const currentWebPlayer = (): WebPlayer | null => webPlayer() ?? sessionPlayer;

/** Saves a new name, keeping this browser's key so its old scores stay its own. */
export function setWebPlayerName(name: string): WebPlayer {
  const player = { name, key: currentWebPlayer()?.key ?? crypto.randomUUID() };
  try {
    localStorage.setItem(PLAYER_KEY, JSON.stringify(player));
  } catch {
    // Without storage the name lasts until the page closes, which is enough to save this score.
  }
  sessionPlayer = player;
  return player;
}

/** Stores the result if it beats the saved best. Returns whether it did. */
export function recordLocalBest(level: number, best: Best): boolean {
  const all = readAll();
  const previous = all[level];
  if (previous && previous.points >= best.points) return false;
  all[level] = best;
  try {
    localStorage.setItem(key(), JSON.stringify(all));
  } catch {
    // Not saved, but still a new best for this session's result card.
  }
  return true;
}
