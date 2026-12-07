import { context } from '@devvit/web/client';
import { BALANCE_REVISION } from '../../shared/team-balance';
import {
  errorMessage,
  isCommentResponse,
  isCustomDeletedResponse,
  isCustomRenamedResponse,
  isCustomDraftsResponse,
  isCustomLevelResponse,
  isCustomListResponse,
  isCustomMineResponse,
  isCustomPublishResponse,
  isCustomRunResponse,
  isDailyResponse,
  isLeaderboardResponse,
  isRenameResponse,
  isReplayResponse,
  isScoreResponse,
  needsName,
  type Community,
  type CrashReport,
  type CustomRunResponse,
  type CustomSummary,
  type Daily,
  type Leaderboard,
  type RunStats,
} from '../../shared/api';
import { parseCustomDrafts, parseCustomSpec, type CustomDraft, type CustomRun, type CustomSpec } from '../../shared/custom';
import { isRunId } from '../../shared/player';
import type { Replay } from '../../shared/replay';
import { parseResult, type DeliveryResult } from '../../shared/score';
import { currentWebPlayer, madeUpName, setWebPlayerName } from './storage';

/**
 * `unavailable` means there is no leaderboard here (a static copy of the client, or a web copy
 * with no database yet), `signed-out` means Reddit has no user to save a score for,
 * `needs-name` means the web leaderboard wants a (different) name first, `failed` is a server
 * or network trouble worth trying again, and `rejected` an answer that won't change on a retry
 * (a result the server can't take, or a game older than the server's balance).
 */
export type Failure = { ok: false; kind: 'unavailable' | 'signed-out' | 'needs-name' | 'offline' | 'failed' | 'rejected'; message: string };
export type Outcome<T> = { ok: true; value: T } | Failure;

const TIMEOUT_MS = 6000;

/**
 * Whether the game runs in its Reddit post. Reddit hands the post its context; the web build
 * and a static copy have none.
 */
export function inRedditPost(): boolean {
  const given: unknown = context;
  return typeof given === 'object' && given !== null;
}

/**
 * Set once a request shows there is no leaderboard here (a static copy, or a web copy with no
 * database), so later calls skip the network until `askAgain`.
 */
let noServer = false;

/**
 * Lets the next calls reach the network again. A page can be older than the site's database, so
 * publishing a level and opening the Players tab ask the site itself.
 */
export function askAgain(): void {
  noServer = false;
}

async function call(path: string, init?: RequestInit, timeout = TIMEOUT_MS): Promise<{ status: number; body: unknown } | null> {
  if (noServer) return { status: 404, body: null };
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), timeout);
  // On the web build the player is the name this browser picked; Reddit ignores these.
  const headers = new Headers(init?.headers);
  headers.set('X-Balance-Revision', BALANCE_REVISION);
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
    // A static host answers a page or nothing; a web copy with no database says 501.
    if ((res.status === 404 && body === null) || res.status === 501) noServer = true;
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
  // Too many new names from one address also asks for a name, but another made-up one would hit
  // the same limit: the score waits and goes again later.
  if (res.status === 429) return { ok: false, kind: 'failed', message: message ?? 'The leaderboard is busy right now.' };
  if (needsName(res.body)) return { ok: false, kind: 'needs-name', message: message ?? 'Pick a name for the leaderboard.' };
  if (res.status === 401) return { ok: false, kind: 'signed-out', message: message ?? 'Log in to Reddit to save your score.' };
  if (res.status === 501) return { ok: false, kind: 'unavailable', message: message ?? 'Leaderboards work in the Reddit post.' };
  // A crashed or overloaded server often answers with a page rather than JSON: that is worth
  // another try, not a sign that there is no server.
  if (res.status >= 500 || res.status === 408) {
    return { ok: false, kind: 'failed', message: message ?? 'The leaderboard is unavailable right now.' };
  }
  if (message === null) return { ok: false, kind: 'unavailable', message: 'Leaderboards work in the Reddit post.' };
  return { ok: false, kind: 'rejected', message };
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
 * set for a run of the delivery of the day, which also goes on that day's board, and `crash`
 * is the worst moment of such a run, which may become the crash of the day. `runId` stays the
 * same each time a run is sent, so the server counts it once.
 */
export async function submitScore(result: DeliveryResult, replay: Replay | null, day: number | null, runId: string | null, crash: CrashReport | null = null): Promise<Outcome<Saved>> {
  const res = await call('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...result, ...(replay ? { replay } : {}), ...(day !== null ? { day } : {}), ...(day !== null && crash ? { crash } : {}), ...(runId ? { runId } : {}) }),
  });
  if (res && isScoreResponse(res.body)) {
    const { improved, leaderboard, stats, community, daily } = res.body;
    settled(result.level, day, result.points);
    return { ok: true, value: { improved, leaderboard, stats, community, daily: daily ?? null } };
  }
  return failure(res);
}

/**
 * Scores that could not be saved (offline, or the server failed) wait in this browser and go
 * on the leaderboard by themselves later: when the browser is back online, when the next
 * delivery opens, or with the next score saved. Only the best per delivery and day waits. The
 * ride's replay stays behind: it is too big to keep, and the board then shows no replay for it.
 */
const KEPT_KEY = 'pack-the-truck:unsaved:v1' + (BALANCE_REVISION === 'standard' ? '' : ':' + BALANCE_REVISION);
type Kept = { result: DeliveryResult; day: number | null; runId: string | null };

function readKept(): Kept[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEPT_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const kept: Kept[] = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const { result, day, runId } = Object.fromEntries(Object.entries(item));
      const checked = parseResult(result);
      // A score kept before runs had ids has none, and counts as a new run.
      if (checked.ok && (day === null || (typeof day === 'number' && Number.isInteger(day)))) kept.push({ result: checked.value, day, runId: isRunId(runId) ? runId : null });
    }
    return kept;
  } catch {
    return [];
  }
}

function writeKept(kept: Kept[]): void {
  try {
    if (kept.length) localStorage.setItem(KEPT_KEY, JSON.stringify(kept));
    else localStorage.removeItem(KEPT_KEY);
  } catch {
    // Without storage the score is lost with the page, as before.
  }
}

const sameBoard = (a: Kept, level: number, day: number | null) => a.result.level === level && a.day === day;

/** Keeps a score that couldn't be saved, unless a better one for the same board already waits. */
export function keepForLater(result: DeliveryResult, day: number | null, runId: string): void {
  const kept = readKept();
  const waiting = kept.find((k) => sameBoard(k, result.level, day));
  if (waiting && waiting.result.points >= result.points) return;
  writeKept([...kept.filter((k) => k !== waiting), { result, day, runId }]);
}

/** Forgets a waiting score for this board that is no better than one just saved. */
function settled(level: number, day: number | null, points: number): void {
  const kept = readKept();
  const left = kept.filter((k) => !(sameBoard(k, level, day) && k.result.points <= points));
  if (left.length !== kept.length) writeKept(left);
}

let sending = false;

/** Sent on `window` when a waiting score reaches the leaderboard, so an open result card can show it. */
export const KEPT_SAVED = 'pack-the-truck:kept-saved';
export type KeptSaved = { result: DeliveryResult; day: number | null; saved: Saved };

/**
 * Sends the scores waiting in this browser. A score leaves the queue once saved, or when it
 * never could be (no server, signed out, rejected); offline or a failing server keeps it.
 */
export async function sendKept(): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    for (const k of readKept()) {
      let outcome = await submitScore(k.result, null, k.day, k.runId);
      // A web player who went offline before their first score has no name yet: give them one.
      if (!outcome.ok && outcome.kind === 'needs-name') {
        setWebPlayerName(madeUpName());
        outcome = await submitScore(k.result, null, k.day, k.runId);
      }
      if (!outcome.ok && (outcome.kind === 'offline' || outcome.kind === 'failed')) break;
      if (outcome.ok) {
        const detail: KeptSaved = { result: k.result, day: k.day, saved: outcome.value };
        window.dispatchEvent(new CustomEvent(KEPT_SAVED, { detail }));
      }
      writeKept(readKept().filter((w) => !(sameBoard(w, k.result.level, k.day) && w.result.points === k.result.points)));
    }
  } finally {
    sending = false;
  }
}

if (typeof window !== 'undefined') window.addEventListener('online', () => void sendKept());

/**
 * Changes this browser's web name. The server moves its scores, streak and player levels, and
 * the browser plays under the name it answers with.
 */
export async function renamePlayer(name: string): Promise<Outcome<string>> {
  const res = await call('/api/rename', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (res && isRenameResponse(res.body)) {
    setWebPlayerName(res.body.name);
    return { ok: true, value: res.body.name };
  }
  return failure(res);
}

/** A player's best ride on a level, or on one day's board of the delivery of the day. */
export async function fetchReplay(level: number, username: string, day?: number): Promise<Outcome<Replay>> {
  const res = await call(`/api/replay/${level}/${encodeURIComponent(username)}${day === undefined ? '' : `?day=${day}`}`);
  if (res && isReplayResponse(res.body)) return { ok: true, value: res.body.replay };
  return failure(res);
}

/** The newest player levels. `site` says whose names these are, for `handleOf`. */
export async function fetchCustomList(): Promise<Outcome<{ levels: CustomSummary[]; site: 'web' | undefined }>> {
  const res = await call('/api/custom');
  if (res && isCustomListResponse(res.body)) return { ok: true, value: { levels: res.body.levels, site: res.body.site } };
  return failure(res);
}

/** One player level, to play it. */
export async function fetchCustom(id: string): Promise<Outcome<{ level: CustomSummary; spec: CustomSpec; site: 'web' | undefined }>> {
  const res = await call(`/api/custom/${encodeURIComponent(id)}`);
  if (res && isCustomLevelResponse(res.body)) {
    // The guard checked the description; reading it again gives it its type without a cast.
    const parsed = parseCustomSpec(res.body.spec);
    if (parsed.ok) return { ok: true, value: { level: res.body.level, spec: parsed.spec, site: res.body.site } };
  }
  return failure(res);
}

/**
 * Publishes a level with the author's own run of it as proof, in place of their level `of` if there
 * is one. With no run, while `PUBLISH_WITHOUT_PROOF` allows it, the level goes alone. Returns its id.
 */
export async function publishCustom(spec: CustomSpec, proof: CustomRun | null, of?: string): Promise<Outcome<string>> {
  askAgain();
  const res = await call('/api/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spec, ...(proof ? { proof } : {}), ...(of ? { of } : {}) }) });
  if (res && isCustomPublishResponse(res.body)) return { ok: true, value: res.body.id };
  return failure(res);
}

/**
 * What to tell the player when publishing did not work, starting with whether the level is
 * online. A request that got no proper answer may still have published it.
 */
export function notPublished(title: string, outcome: Failure, changes: boolean): string {
  const what = changes ? `The changes to ${title}` : title;
  if (outcome.kind === 'failed') return `${what} may not be online. ${outcome.message} Check Your levels before you publish again.`;
  const not = `${what} ${changes ? 'are' : 'is'} not online`;
  switch (outcome.kind) {
    case 'unavailable':
      return `${not}, because this copy of the game has no server.`;
    case 'offline':
      return `${not}, because you are offline.`;
    case 'signed-out':
      return `${not}. Log in to Reddit to publish.`;
    default:
      return `${not}. ${outcome.message}`;
  }
}

/** The levels this player has published, newest first. `site` says whose names these are. */
export async function fetchMyLevels(): Promise<Outcome<{ levels: CustomSummary[]; site: 'web' | undefined }>> {
  const res = await call('/api/custom/mine');
  if (res && isCustomMineResponse(res.body)) return { ok: true, value: { levels: res.body.levels, site: res.body.site } };
  return failure(res);
}

/** Deletes one of this player's published levels. */
export async function deleteCustomLevel(id: string): Promise<Outcome<string>> {
  const res = await call(`/api/custom/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (res && isCustomDeletedResponse(res.body)) return { ok: true, value: res.body.id };
  return failure(res);
}

/** Renames one of this player's published levels. An empty name takes the name away. Returns its new title. */
export async function renameCustomLevel(id: string, name: string): Promise<Outcome<string>> {
  const res = await call(`/api/custom/${encodeURIComponent(id)}/name`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
  if (res && isCustomRenamedResponse(res.body)) return { ok: true, value: res.body.title };
  return failure(res);
}

/**
 * Sends every draft in this browser and the ids of the ones deleted here, and returns the
 * player's whole list of drafts as the server now keeps it.
 */
export async function sendDrafts(drafts: readonly CustomDraft[], deleted: readonly string[]): Promise<Outcome<CustomDraft[]>> {
  const res = await call('/api/custom/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ drafts, deleted }) });
  // The guard checked every draft; reading them again gives them their type without a cast.
  if (res && isCustomDraftsResponse(res.body)) return { ok: true, value: parseCustomDrafts(res.body.drafts) };
  return failure(res);
}

/** Saves a run of a player level. */
export async function submitCustomRun(id: string, run: CustomRun): Promise<Outcome<CustomRunResponse>> {
  const res = await call(`/api/custom/${encodeURIComponent(id)}/run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(run) });
  if (res && isCustomRunResponse(res.body)) return { ok: true, value: res.body };
  return failure(res);
}

/** The ride of the crash of the day, and whose it was. */
export async function fetchCrashReplay(day: number): Promise<Outcome<{ username: string; replay: Replay }>> {
  const res = await call(`/api/crash/${day}`);
  if (res && isReplayResponse(res.body)) return { ok: true, value: { username: res.body.username, replay: res.body.replay } };
  return failure(res);
}

/**
 * Posts a comment on the game's Reddit post, as the player, with a picture (a JPEG data URL)
 * when there is one. The value says whether the picture made it into the comment.
 */
export async function postComment(text: string, photo: string | null = null): Promise<Outcome<{ photo: boolean }>> {
  const res = await call('/api/comment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(photo ? { text, photo } : { text }),
    // Reddit takes a while to upload a picture.
  }, photo ? 20000 : TIMEOUT_MS);
  if (res && isCommentResponse(res.body)) return { ok: true, value: { photo: !!res.body.photo } };
  return failure(res);
}

/** Team publishing talks only to this repository. Tokens stay in tab memory and go only to GitLab. */
export async function gitlabBalanceRequest(token: string, branch: string, method: 'GET' | 'PUT' = 'GET', payload?: unknown): Promise<unknown> {
  const url = 'https://gitlab.com/api/v4/projects/89084165/repository/files/src%2Fshared%2Fteam-balance.json' + (method === 'GET' ? '?ref=' + encodeURIComponent(branch) : '');
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), 15000);
  try {
    const response = await fetch(url, {
      method, signal: abort.signal, credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, ...(method === 'PUT' ? { 'Content-Type': 'application/json' } : {}) },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    if (!response.ok) {
      if (response.status === 401) throw new Error('GitLab rejected this token. Connect again with a valid API token.');
      if (response.status === 403) throw new Error('Your GitLab account cannot write to this branch. Ask the project owner for access, or use a branch you can write to.');
      if (response.status === 404) throw new Error('GitLab could not find the balance file on this branch, or your account cannot read the project.');
      if (response.status === 400 || response.status === 409) throw new Error('GitLab could not save this edit. Another teammate may have changed the file. Your draft is safe. Export it before reconnecting.');
      throw new Error('GitLab returned an error. Your draft has not been discarded.');
    }
    const body: unknown = await response.json();
    return body;
  } catch (error) {
    if (error instanceof Error && error.name !== 'TypeError' && error.name !== 'AbortError') throw error;
    throw new Error('GitLab did not answer. Check your connection or use the web version to publish. Your draft is safe.', { cause: error });
  } finally { window.clearTimeout(timer); }
}
