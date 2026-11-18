import { errorMessage, isLeaderboardResponse, isScoreResponse, type Leaderboard } from '../../shared/api';
import type { DeliveryResult } from '../../shared/score';

/**
 * `unavailable` means there is no game server (the web build outside Reddit),
 * `signed-out` means Reddit has no user to save a score for.
 */
export type Failure = { ok: false; kind: 'unavailable' | 'signed-out' | 'offline' | 'failed'; message: string };
export type Outcome<T> = { ok: true; value: T } | Failure;

const TIMEOUT_MS = 6000;

/** Set once a request shows there is no game server, so later calls skip the network. */
let noServer = false;

async function call(path: string, init?: RequestInit): Promise<{ status: number; body: unknown } | null> {
  if (noServer) return { status: 404, body: null };
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(path, { ...init, signal: abort.signal });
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
  if (res.status === 401) return { ok: false, kind: 'signed-out', message: message ?? 'Log in to Reddit to save your score.' };
  if (message === null) return { ok: false, kind: 'unavailable', message: 'Leaderboards work in the Reddit post.' };
  return { ok: false, kind: 'failed', message };
}

export async function fetchLeaderboard(level: number): Promise<Outcome<Leaderboard>> {
  const res = await call(`/api/leaderboard/${level}`);
  if (res && isLeaderboardResponse(res.body)) return { ok: true, value: res.body.leaderboard };
  return failure(res);
}

export async function submitScore(result: DeliveryResult): Promise<Outcome<{ improved: boolean; leaderboard: Leaderboard }>> {
  const res = await call('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(result),
  });
  if (res && isScoreResponse(res.body)) return { ok: true, value: { improved: res.body.improved, leaderboard: res.body.leaderboard } };
  return failure(res);
}
