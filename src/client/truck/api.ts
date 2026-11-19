import {
  errorMessage,
  isCommentResponse,
  isDailyResponse,
  isLeaderboardResponse,
  isReplayResponse,
  isScoreResponse,
  needsName,
  type Community,
  type Daily,
  type Leaderboard,
  type RunStats,
} from '../../shared/api';
import type { Replay } from '../../shared/replay';
import type { DeliveryResult } from '../../shared/score';
import { currentWebPlayer } from './storage';

/**
 * `unavailable` means there is no game server (a static copy of the client),
 * `signed-out` means Reddit has no user to save a score for, and `needs-name` means the web
 * leaderboard wants a (different) name first.
 */
export type Failure = { ok: false; kind: 'unavailable' | 'signed-out' | 'needs-name' | 'offline' | 'failed'; message: string };
export type Outcome<T> = { ok: true; value: T } | Failure;

const TIMEOUT_MS = 6000;

/** Set once a request shows there is no game server, so later calls skip the network. */
let noServer = false;

async function call(path: string, init?: RequestInit): Promise<{ status: number; body: unknown } | null> {
  if (noServer) return { status: 404, body: null };
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), TIMEOUT_MS);
  // On the web build the player is the name this browser picked; Reddit ignores these.
  const headers = new Headers(init?.headers);
  const player = currentWebPlayer();
  if (player) {
    headers.set('X-Player-Name', encodeURIComponent(player.name));
    headers.set('X-Player-Key', player.key);
  }
  try {
    const res = await fetch(path, { ...init, headers, signal: abort.signal });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (res.status === 404 && body === null) noServer = true;
    return { status: res.status, body };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function failure(res: { status: number; body: unknown } | null): Failure {
  if (!res) {
    return navigator.onLine
      ? { ok: false, kind: 'failed', message: 'The leaderboard did not answer in time.' }
      : { ok: false, kind: 'offline', message: 'You are offline.' };
  }
  const message = errorMessage(res.body);
  if (needsName(res.body)) return { ok: false, kind: 'needs-name', message: message ?? 'Pick a name for the leaderboard.' };
  if (res.status === 401) return { ok: false, kind: 'signed-out', message: message ?? 'Log in to Reddit to save your score.' };
  if (message === null) return { ok: false, kind: 'unavailable', message: 'Leaderboards work in the Reddit post.' };
  return { ok: false, kind: 'failed', message };
}

export async function fetchLeaderboard(level: number): Promise<Outcome<Leaderboard>> {
  const res = await call(`/api/leaderboard/${level}`);
  if (res && isLeaderboardResponse(res.body)) return { ok: true, value: res.body.leaderboard };
  return failure(res);
}

/** Today's delivery of the day by the server's clock, its board, and the player's streak. */
export async function fetchDaily(): Promise<Outcome<Daily>> {
  const res = await call('/api/daily');
  if (res && isDailyResponse(res.body)) return { ok: true, value: res.body.daily };
  return failure(res);
}

export type Saved = { improved: boolean; leaderboard: Leaderboard; stats: RunStats; community: Community; daily: Daily | null };

/**
 * Saves the result, with the ride's replay for others to watch if it is a new best. `day` is
 * set for a run of the delivery of the day, which also goes on that day's board.
 */
export async function submitScore(result: DeliveryResult, replay: Replay | null, day: number | null = null): Promise<Outcome<Saved>> {
  const res = await call('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...result, ...(replay ? { replay } : {}), ...(day !== null ? { day } : {}) }),
  });
  if (res && isScoreResponse(res.body)) {
    const { improved, leaderboard, stats, community, daily } = res.body;
    return { ok: true, value: { improved, leaderboard, stats, community, daily: daily ?? null } };
  }
  return failure(res);
}

/** A player's best ride on a level, or on one day's board of the delivery of the day. */
export async function fetchReplay(level: number, username: string, day?: number): Promise<Outcome<Replay>> {
  const res = await call(`/api/replay/${level}/${encodeURIComponent(username)}${day === undefined ? '' : `?day=${day}`}`);
  if (res && isReplayResponse(res.body)) return { ok: true, value: res.body.replay };
  return failure(res);
}

/** Posts a comment on the game's Reddit post, as the player. */
export async function postComment(text: string): Promise<Outcome<null>> {
  const res = await call('/api/comment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (res && isCommentResponse(res.body)) return { ok: true, value: null };
  return failure(res);
}
