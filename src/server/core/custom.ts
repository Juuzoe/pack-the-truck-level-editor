import type { CustomSummary } from '../../shared/api.ts';
import { customLevel, customTitle, isWreck, parseCustomSpec, type CustomRun, type CustomSpec } from '../../shared/custom.ts';
import { totalPieces } from '../../shared/levels.ts';
import { pointsFromRankScore, rankScore } from '../../shared/score.ts';
import type { Store } from './store.ts';

/**
 * Player levels on the server. Each is its description as JSON under an id, listed newest
 * first. Runs by players other than the author are counted, and those that lost something or
 * failed the mission count as wrecks, which is what an author builds a level for. Every
 * level has a small board of its own: each player's best score on it.
 */
const RECENT = 'custom:recent';
const SPECS = 'custom:specs';
const PLAYS = 'custom:plays';
const WRECKS = 'custom:wrecks';
/** How many levels each author has published. */
const PUBLISHED = 'custom:published';
const boardOf = (id: string) => `custom:board:${id}`;

/** A player can keep this many levels published. */
export const MAX_PER_AUTHOR = 20;
/** The list shows this many, newest first. */
const LISTED = 30;

export const isCustomId = (id: string): boolean => /^[a-z0-9]{6,16}$/.test(id);

type Stored = { author: string; spec: CustomSpec };

function storedFields(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  return typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value)) : null;
}

/** Reads a stored level back, checked like anything else that comes from outside the code. */
function parseStored(raw: string | null | undefined): Stored | null {
  const fields = storedFields(raw);
  if (!fields) return null;
  const parsed = parseCustomSpec(fields.spec);
  return typeof fields.author === 'string' && parsed.ok ? { author: fields.author, spec: parsed.spec } : null;
}

const count = (raw: string | null | undefined): number => Math.max(0, Number(raw ?? 0) || 0);

function summary(id: string, stored: Stored, plays: number, wrecks: number): CustomSummary {
  return {
    id,
    author: stored.author,
    title: customTitle(stored.spec),
    pieces: totalPieces(customLevel(stored.spec).job),
    stops: stored.spec.stops.length,
    plays,
    wrecks,
  };
}

export type Published = { ok: true; id: string } | { ok: false; error: string };

/** Stores a new level under a fresh id. `now` is in milliseconds. */
export async function publishCustom(store: Store, author: string, spec: CustomSpec, now: number, random: () => number = Math.random): Promise<Published> {
  const made = count(await store.hGet(PUBLISHED, author));
  if (made >= MAX_PER_AUTHOR) return { ok: false, error: `You have published ${MAX_PER_AUTHOR} levels, which is the most one player can.` };
  const id = `${Math.floor(now / 1000).toString(36)}${Math.floor(random() * 36 ** 4).toString(36).padStart(4, '0')}`;
  await Promise.all([
    store.hSet(SPECS, { [id]: JSON.stringify({ author, spec }) }),
    store.zAdd(RECENT, id, now),
    store.hIncrBy(PUBLISHED, author, 1),
  ]);
  return { ok: true, id };
}

/** The newest levels, with how other trucks fared on each. */
export async function listCustom(store: Store): Promise<CustomSummary[]> {
  const ids = (await store.zTop(RECENT, LISTED)).map((r) => r.member);
  if (!ids.length) return [];
  const [specs, plays, wrecks] = await Promise.all([store.hMGet(SPECS, ids), store.hMGet(PLAYS, ids), store.hMGet(WRECKS, ids)]);
  return ids.flatMap((id, i) => {
    const stored = parseStored(specs[i]);
    return stored ? [summary(id, stored, count(plays[i]), count(wrecks[i]))] : [];
  });
}

/** One level, to play it. */
export async function readCustom(store: Store, id: string): Promise<{ level: CustomSummary; spec: CustomSpec } | null> {
  const [raw, plays, wrecks] = await Promise.all([store.hGet(SPECS, id), store.hGet(PLAYS, id), store.hGet(WRECKS, id)]);
  const stored = parseStored(raw);
  return stored ? { level: summary(id, stored, count(plays), count(wrecks)), spec: stored.spec } : null;
}

/** Levels read and rewritten at a time when a player's name changes. */
const MOVE_BATCH = 50;

async function moveBoardRow(store: Store, board: string, from: string, to: string): Promise<void> {
  const moving = await store.zScore(board, from);
  if (moving === undefined) return;
  const waiting = await store.zScore(board, to);
  if (waiting === undefined || moving > waiting) await store.zAdd(board, to, moving);
  await store.zRem(board, from);
}

/**
 * Moves a player to a new name on the player levels: the levels they built, their count of
 * them and their row on every level's board. The count is taken from the levels themselves,
 * so a move that failed halfway can simply be made again.
 */
export async function moveCustom(store: Store, from: string, to: string): Promise<void> {
  const total = await store.zCard(RECENT);
  if (!total) return;
  const ids = (await store.zTop(RECENT, total)).map((r) => r.member);
  let built = 0;
  for (let at = 0; at < ids.length; at += MOVE_BATCH) {
    const batch = ids.slice(at, at + MOVE_BATCH);
    const specs = await store.hMGet(SPECS, batch);
    const rewritten: Record<string, string> = {};
    batch.forEach((id, i) => {
      const fields = storedFields(specs[i]);
      if (fields?.author === from) rewritten[id] = JSON.stringify({ ...fields, author: to });
      if (fields?.author === from || fields?.author === to) built += 1;
    });
    await Promise.all([store.hSet(SPECS, rewritten), ...batch.map((id) => moveBoardRow(store, boardOf(id), from, to))]);
  }
  if ((await store.hGet(PUBLISHED, from)) === undefined) return;
  await store.hSet(PUBLISHED, { [to]: String(built) });
  await store.hDel(PUBLISHED, [from]);
}

export type RunPlaced = { rank: number; players: number; best: number; plays: number; wrecks: number };

/**
 * Saves a run of a level: the player's best on its board, and, unless the player built the
 * level, one more play and perhaps one more wreck. Returns the player's place and the totals.
 */
export async function recordCustomRun(store: Store, id: string, username: string, run: CustomRun, now: number): Promise<RunPlaced | null> {
  const stored = parseStored(await store.hGet(SPECS, id));
  if (!stored) return null;
  const board = boardOf(id);
  const before = await store.zScore(board, username);
  const best = Math.max(run.points, before === undefined ? 0 : pointsFromRankScore(before));
  const writes: Promise<void>[] = [];
  if (before === undefined || run.points > pointsFromRankScore(before)) writes.push(store.zAdd(board, username, rankScore(run.points, Math.floor(now / 1000))));
  // An author driving their own level proves nothing about it.
  if (username !== stored.author) {
    writes.push(store.hIncrBy(PLAYS, id, 1));
    if (isWreck(run)) writes.push(store.hIncrBy(WRECKS, id, 1));
  }
  await Promise.all(writes);
  const [players, fromLowest, plays, wrecks] = await Promise.all([store.zCard(board), store.zRank(board, username), store.hGet(PLAYS, id), store.hGet(WRECKS, id)]);
  return { rank: fromLowest === undefined ? players : players - fromLowest, players, best, plays: count(plays), wrecks: count(wrecks) };
}
