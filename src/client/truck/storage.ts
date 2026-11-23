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

/** Whether this browser has finished any delivery before. */
export function playedBefore(): boolean {
  return Object.keys(readAll()).length > 0;
}

/**
 * A level the game should open on next time instead of the delivery of the day: the home
 * screen's New levels link sets it, and the game takes it once.
 */
const OPEN_KEY = 'pack-the-truck:open-level:v1';

export function requestOpeningLevel(level: number): void {
  try {
    localStorage.setItem(OPEN_KEY, String(level));
  } catch {
    // Without storage the game opens on today's delivery, as before.
  }
}

export function takeOpeningLevel(): number | null {
  try {
    const raw = localStorage.getItem(OPEN_KEY);
    if (raw === null) return null;
    localStorage.removeItem(OPEN_KEY);
    const level = Number(raw);
    return Number.isInteger(level) && level >= 0 ? level : null;
  } catch {
    return null;
  }
}

/**
 * A tab of the Levels list the game should open on next time: the home screen's Levels from
 * players link sets it, and the game takes it once.
 */
const OPEN_MENU_KEY = 'pack-the-truck:open-menu:v1';

export function requestOpeningMenu(tab: string): void {
  try {
    localStorage.setItem(OPEN_MENU_KEY, tab);
  } catch {
    // Without storage the game opens as usual, and the tab is one press away.
  }
}

export function takeOpeningMenu(): string | null {
  try {
    const tab = localStorage.getItem(OPEN_MENU_KEY);
    if (tab !== null) localStorage.removeItem(OPEN_MENU_KEY);
    return tab;
  } catch {
    return null;
  }
}

/**
 * How far the first-run tips got: the tip to show next, or "done" once they are finished or
 * skipped. Kept in memory too, for browsers that block storage.
 */
const COACH_KEY = 'pack-the-truck:coach:v1';
let coachMemory: string | null = null;

/** The tip to show next, or null once the tips are finished or skipped. */
export function coachStep(): number | null {
  let raw = coachMemory;
  try {
    raw = localStorage.getItem(COACH_KEY) ?? raw;
  } catch {
    // Blocked storage: what this page remembers will do.
  }
  if (raw === 'done') return null;
  const n = Number(raw ?? 0);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/** Saves the tip reached, or null when the tips are over. */
export function saveCoachStep(step: number | null): void {
  coachMemory = step === null ? 'done' : String(step);
  try {
    localStorage.setItem(COACH_KEY, coachMemory);
  } catch {
    // Kept for this page only.
  }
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

/**
 * A random version 4 UUID, for the player's key and each run's id. `crypto.randomUUID` is
 * missing on plain HTTP (a phone testing the preview over the local network) and in older
 * browsers, while `getRandomValues` works everywhere.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Saves a new name, keeping this browser's key so its old scores stay its own. */
export function setWebPlayerName(name: string): WebPlayer {
  const player = { name, key: currentWebPlayer()?.key ?? newId() };
  try {
    localStorage.setItem(PLAYER_KEY, JSON.stringify(player));
  } catch {
    // Without storage the name lasts until the page closes, which is enough to save this score.
  }
  sessionPlayer = player;
  return player;
}

/**
 * A name for a web player who hasn't picked one, so their first score goes on the leaderboard
 * by itself: "Driver 4821". They can change it from the result card.
 */
export const madeUpName = (): string => `Driver ${1000 + Math.floor(Math.random() * 9000)}`;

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
