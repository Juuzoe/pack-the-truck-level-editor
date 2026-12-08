/** Personal bests kept in this browser, so scores still mean something off Reddit. */

import { extendStreak, formatStreak, parseStreak, type Streak } from '../../shared/daily';
import { cleanName } from '../../shared/player';
import { BOARD_SEASON } from '../../shared/team-balance';
import { TRIES, parseTries } from '../../shared/tries';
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
 * The tries used on each delivery (shared/tries.ts), kept with the boards' season so a fresh
 * start of the boards gives everyone their tries back.
 */
const TRIES_KEY = 'pack-the-truck:tries:v1:' + BOARD_SEASON;

function readTries(): Record<string, number> {
  try {
    return parseTries(localStorage.getItem(TRIES_KEY));
  } catch {
    return {};
  }
}

/** How many tries are used in `slot`, from 0 to TRIES. */
export const triesUsed = (slot: string): number => readTries()[slot] ?? 0;

/** Uses one try in `slot`. Where storage is blocked it is not kept, and the next run starts afresh. */
export function useTry(slot: string): void {
  const all = readTries();
  all[slot] = Math.min(TRIES, (all[slot] ?? 0) + 1);
  try {
    localStorage.setItem(TRIES_KEY, JSON.stringify(all));
  } catch {
    // Not kept.
  }
}

/** Set once the tutorial has been finished in this browser. It keeps no best of its own. */
const TUTORIAL_DONE_KEY = 'pack-the-truck:tutorial-done:v1';

export function markTutorialDone(): void {
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, '1');
  } catch {
    // Without storage the home screen offers the tutorial again next time, which is harmless.
  }
}

function tutorialDone(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) !== null;
  } catch {
    return false;
  }
}

/** Whether this browser has finished any delivery before, the tutorial included. */
export function playedBefore(): boolean {
  return Object.keys(readAll()).length > 0 || tutorialDone();
}

/**
 * The Levels list the game should open with next time: the home screen's level links set it,
 * and the game takes it once.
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
 * The home screen's Tutorial button: the game opens on the first delivery with Sam's tips from
 * the start. On the web the link's `?tutorial` does the same where storage is blocked. Taken once,
 * so a restart afterwards opens as usual.
 */
const TUTORIAL_KEY = 'pack-the-truck:tutorial:v1';
let tutorialTaken = false;

export function requestTutorial(): void {
  try {
    localStorage.setItem(TUTORIAL_KEY, '1');
  } catch {
    // The web link carries ?tutorial; in the Reddit post the game opens on today's truck.
  }
}

export function takeTutorial(): boolean {
  if (tutorialTaken) return false;
  tutorialTaken = true;
  let asked = false;
  try {
    asked = localStorage.getItem(TUTORIAL_KEY) !== null;
    if (asked) localStorage.removeItem(TUTORIAL_KEY);
  } catch {
    // Blocked storage: only the address can ask.
  }
  return asked || new URLSearchParams(window.location.search).has('tutorial');
}

/**
 * The home screen's Play button: the game opens on the next delivery the player has not
 * finished. On the web the link's `?level=` does the same where storage is blocked. Taken once.
 */
const LEVEL_KEY = 'pack-the-truck:open-level:v1';
let levelTaken = false;

export function requestLevel(level: number): void {
  try {
    localStorage.setItem(LEVEL_KEY, String(level));
  } catch {
    // The web link carries ?level=; in the Reddit post the game opens on today's truck.
  }
}

export function takeLevel(): number | null {
  if (levelTaken) return null;
  levelTaken = true;
  let asked: string | null = null;
  try {
    asked = localStorage.getItem(LEVEL_KEY);
    if (asked !== null) localStorage.removeItem(LEVEL_KEY);
  } catch {
    // Blocked storage: only the address can ask.
  }
  asked ??= new URLSearchParams(window.location.search).get('level');
  const level = asked === null ? NaN : Number(asked);
  return Number.isInteger(level) && level >= 0 ? level : null;
}

/** The next delivery to play: the first one, in order, that this browser has not finished. */
export function nextUnfinished(order: readonly number[]): number | null {
  const all = readAll();
  return order.find((level) => !all[level]) ?? null;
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
/** The name just picked couldn't be saved (storage full), so a saved one is out of date. */
let unsaved = false;
export const currentWebPlayer = (): WebPlayer | null => (unsaved ? sessionPlayer : (webPlayer() ?? sessionPlayer));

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
    unsaved = false;
  } catch {
    // Without storage the name lasts until the page closes, which is enough to save this score.
    unsaved = true;
  }
  sessionPlayer = player;
  return player;
}

/**
 * A name for a web player who hasn't picked one, so their first score goes on the leaderboard
 * by itself: "Driver 4821". They can change it from the result card.
 */
export function madeUpName(): string {
  // A few numbers read as words to the server's name check ("Driver 7175"): those are skipped.
  for (;;) {
    const name = `Driver ${1000 + Math.floor(Math.random() * 9000)}`;
    if (cleanName(name).ok) return name;
  }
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
