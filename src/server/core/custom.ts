import type { CustomSummary } from '../../shared/api.ts';
import { customLevel, customTitle, isCustomId, isWreck, mergeDrafts, parseCustomDraft, parseCustomSpec, threeStars, unnamed, type CustomDraft, type CustomRun, type CustomSpec } from '../../shared/custom.ts';
import { totalPieces } from '../../shared/levels.ts';
import { pointsFromRankScore, rankScore } from '../../shared/score.ts';
import type { Ranked, Store } from './store.ts';

/**
 * Player levels on the server. Each is its description as JSON under an id, listed newest
 * first. Runs by players other than the author are counted, every run and not every player, and
 * those that lost something or failed the mission count as wrecks, which is what an author
 * builds a level for. Those that got three stars are counted too. Every
 * level has a small board of its own: each player's best score on it. Each author also has a
 * list of their own levels, and a hash of the drafts they are still building.
 */
const RECENT = 'custom:recent';
const SPECS = 'custom:specs';
const PLAYS = 'custom:plays';
const WRECKS = 'custom:wrecks';
/** Of the plays, how many got three stars. */
const THREES = 'custom:threes';
/** How many levels each author has published. */
const PUBLISHED = 'custom:published';
const boardOf = (id: string) => `custom:board:${id}`;
/** One author's levels, by when they were published. */
const mineOf = (author: string) => `custom:mine:${author}`;
/** One player's drafts: id to `{ spec, updated }`. */
const draftsOf = (player: string) => `custom:drafts:${player}`;
/** Drafts the player deleted, id to when, so a device that still has one can't bring it back. */
const goneDraftsOf = (player: string) => `custom:drafts-gone:${player}`;
/** Deleted drafts remembered per player. Ids are never reused, so the oldest can be forgotten. */
const GONE_KEPT = 200;

/** A player can keep this many levels published. */
export const MAX_PER_AUTHOR = 20;
/** The list shows this many, newest first. */
const LISTED = 30;
/** An author's own list is read this far; they can only keep `MAX_PER_AUTHOR`. */
const LISTED_MINE = 100;
/** Levels read and rewritten at a time when every level has to be looked at. */
const MOVE_BATCH = 50;

export { isCustomId };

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

type Tally = { plays: number; wrecks: number; threes: number };

function summary(id: string, stored: Stored, tally: Tally): CustomSummary {
  return {
    id,
    author: stored.author,
    title: customTitle(stored.spec),
    pieces: totalPieces(customLevel(stored.spec).job),
    stops: stored.spec.stops.length,
    ...tally,
  };
}

/** The counts of runs of these levels, in the same order. */
async function talliesOf(store: Store, ids: string[]): Promise<Tally[]> {
  const [plays, wrecks, threes] = await Promise.all([store.hMGet(PLAYS, ids), store.hMGet(WRECKS, ids), store.hMGet(THREES, ids)]);
  return ids.map((_, i) => ({ plays: count(plays[i]), wrecks: count(wrecks[i]), threes: count(threes[i]) }));
}

export type Published = { ok: true; id: string } | { ok: false; error: string };

/** Stores a new level under a fresh id. `now` is in milliseconds. */
export async function publishCustom(store: Store, author: string, spec: CustomSpec, now: number, random: () => number = Math.random): Promise<Published> {
  const made = count(await store.hGet(PUBLISHED, author));
  if (made >= MAX_PER_AUTHOR) return { ok: false, error: `You have published ${MAX_PER_AUTHOR} levels, which is the most one player can. Delete one to publish another.` };
  const id = `${Math.floor(now / 1000).toString(36)}${Math.floor(random() * 36 ** 4).toString(36).padStart(4, '0')}`;
  await Promise.all([
    store.hSet(SPECS, { [id]: JSON.stringify({ author, spec }) }),
    store.zAdd(RECENT, id, now),
    store.zAdd(mineOf(author), id, now),
    store.hIncrBy(PUBLISHED, author, 1),
  ]);
  return { ok: true, id };
}

export type Updated = { ok: true } | { ok: false; status: 403 | 404; error: string };

/**
 * Replaces a published level with a changed one, under the same id and in the same place in the
 * lists. Scores on the old one don't compare with the new one, so its board and its counts start
 * again. Only its author can.
 */
export async function updateCustom(store: Store, author: string, id: string, spec: CustomSpec): Promise<Updated> {
  const stored = parseStored(await store.hGet(SPECS, id));
  if (!stored) return { ok: false, status: 404, error: 'That player level is gone.' };
  if (stored.author !== author) return { ok: false, status: 403, error: 'Only the player who built a level can change it.' };
  const board = boardOf(id);
  const rows = await store.zTop(board, await store.zCard(board));
  await Promise.all([
    store.hSet(SPECS, { [id]: JSON.stringify({ author, spec }) }),
    store.hDel(PLAYS, [id]),
    store.hDel(WRECKS, [id]),
    store.hDel(THREES, [id]),
    // Row by row: the key itself goes on being used.
    ...rows.map((r) => store.zRem(board, r.member)),
  ]);
  return { ok: true };
}

/**
 * Gives a published level a new name, or takes its name away with an empty one so it is called
 * after its stops and road again. The level is the same, so its board and its counts stay. Only
 * its author can. `name` is checked by `cleanLevelName` first.
 */
export async function renameCustom(store: Store, author: string, id: string, name: string): Promise<Updated> {
  const stored = parseStored(await store.hGet(SPECS, id));
  if (!stored) return { ok: false, status: 404, error: 'That player level is gone.' };
  if (stored.author !== author) return { ok: false, status: 403, error: 'Only the player who built a level can rename it.' };
  const spec = name ? { ...unnamed(stored.spec), name } : unnamed(stored.spec);
  await store.hSet(SPECS, { [id]: JSON.stringify({ author, spec }) });
  return { ok: true };
}

/** Every published level, newest first, with when it was published. */
async function allLevels(store: Store): Promise<Ranked[]> {
  const total = await store.zCard(RECENT);
  return total ? store.zTop(RECENT, total) : [];
}

/**
 * Builds an author's list of levels from the levels themselves, and puts their count right.
 * Levels published before authors had lists are found this way, once.
 */
async function rebuildMine(store: Store, author: string): Promise<Ranked[]> {
  const found: Ranked[] = [];
  const levels = await allLevels(store);
  for (let at = 0; at < levels.length; at += MOVE_BATCH) {
    const batch = levels.slice(at, at + MOVE_BATCH);
    const specs = await store.hMGet(SPECS, batch.map((r) => r.member));
    batch.forEach((r, i) => {
      if (parseStored(specs[i])?.author === author) found.push(r);
    });
  }
  const mine = mineOf(author);
  const listed = await store.zTop(mine, LISTED_MINE);
  const stale = listed.filter((r) => !found.some((f) => f.member === r.member));
  await Promise.all([
    ...found.map((r) => store.zAdd(mine, r.member, r.score)),
    ...stale.map((r) => store.zRem(mine, r.member)),
    store.hSet(PUBLISHED, { [author]: String(found.length) }),
  ]);
  return found;
}

/** The levels a player has published, newest first, with how other trucks fared on each. */
export async function listMine(store: Store, author: string): Promise<CustomSummary[]> {
  const [listed, made] = await Promise.all([store.zTop(mineOf(author), LISTED_MINE), store.hGet(PUBLISHED, author)]);
  const ranked = listed.length === count(made) ? listed : await rebuildMine(store, author);
  const ids = ranked.map((r) => r.member);
  if (!ids.length) return [];
  const [specs, tallies] = await Promise.all([store.hMGet(SPECS, ids), talliesOf(store, ids)]);
  return ids.flatMap((id, i) => {
    const stored = parseStored(specs[i]);
    const tally = tallies[i];
    return stored?.author === author && tally ? [summary(id, stored, tally)] : [];
  });
}

export type Deleted = { ok: true } | { ok: false; status: 403 | 404; error: string };

/** Deletes a level, with its board and its counts. Only its author can. */
export async function deleteCustom(store: Store, author: string, id: string): Promise<Deleted> {
  const stored = parseStored(await store.hGet(SPECS, id));
  if (!stored) return { ok: false, status: 404, error: 'That player level is gone.' };
  if (stored.author !== author) return { ok: false, status: 403, error: 'Only the player who built a level can delete it.' };
  await Promise.all([
    store.hDel(SPECS, [id]),
    store.zRem(RECENT, id),
    store.zRem(mineOf(author), id),
    store.hDel(PLAYS, [id]),
    store.hDel(WRECKS, [id]),
    store.hDel(THREES, [id]),
    store.hIncrBy(PUBLISHED, author, -1),
    // The board has no other use; it goes by itself a moment later.
    store.expire(boardOf(id), 1),
  ]);
  return { ok: true };
}

function storedDrafts(held: Record<string, string>): CustomDraft[] {
  return Object.entries(held).flatMap(([id, raw]) => {
    const fields = storedFields(raw);
    return parseCustomDraft(fields ? { ...fields, id } : null) ?? [];
  });
}

const draftValue = (draft: CustomDraft): string => JSON.stringify({ spec: draft.spec, updated: draft.updated, ...(draft.of ? { of: draft.of } : {}) });

/**
 * Takes in the drafts a browser sent and the ones it deleted, and answers with the player's
 * whole list: each draft in its newest version, newest first. Sending the same thing twice
 * changes nothing, so a browser that never got the answer can simply send again.
 */
export async function syncDrafts(store: Store, player: string, sent: readonly CustomDraft[], deleted: readonly string[], now: number): Promise<CustomDraft[]> {
  const drafts = draftsOf(player);
  const gone = goneDraftsOf(player);
  if (deleted.length) await store.hSet(gone, Object.fromEntries(deleted.map((id) => [id, String(now)])));
  const [held, goneAt] = await Promise.all([store.hGetAll(drafts), store.hGetAll(gone)]);
  const stored = storedDrafts(held);
  const merged = mergeDrafts(stored, sent, new Set(Object.keys(goneAt)));
  const before = new Map(stored.map((d) => [d.id, d.updated]));
  const changed = merged.filter((d) => before.get(d.id) !== d.updated);
  const kept = new Set(merged.map((d) => d.id));
  const dropped = Object.keys(held).filter((id) => !kept.has(id));
  const forgotten = Object.entries(goneAt)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(GONE_KEPT)
    .map(([id]) => id);
  await Promise.all([
    changed.length ? store.hSet(drafts, Object.fromEntries(changed.map((d) => [d.id, draftValue(d)]))) : null,
    dropped.length ? store.hDel(drafts, dropped) : null,
    forgotten.length ? store.hDel(gone, forgotten) : null,
  ]);
  return merged;
}

/** Moves a player's drafts, and the list of the ones they deleted, to a new name. */
async function moveDrafts(store: Store, from: string, to: string): Promise<void> {
  const [moving, waiting, movingGone] = await Promise.all([store.hGetAll(draftsOf(from)), store.hGetAll(draftsOf(to)), store.hGetAll(goneDraftsOf(from))]);
  const merged = mergeDrafts(storedDrafts(waiting), storedDrafts(moving));
  if (merged.length) await store.hSet(draftsOf(to), Object.fromEntries(merged.map((d) => [d.id, draftValue(d)])));
  if (Object.keys(movingGone).length) await store.hSet(goneDraftsOf(to), movingGone);
  await Promise.all([store.hDel(draftsOf(from), Object.keys(moving)), store.hDel(goneDraftsOf(from), Object.keys(movingGone))]);
}

/** The newest levels, with how other trucks fared on each. */
export async function listCustom(store: Store): Promise<CustomSummary[]> {
  const ids = (await store.zTop(RECENT, LISTED)).map((r) => r.member);
  if (!ids.length) return [];
  const [specs, tallies] = await Promise.all([store.hMGet(SPECS, ids), talliesOf(store, ids)]);
  return ids.flatMap((id, i) => {
    const stored = parseStored(specs[i]);
    const tally = tallies[i];
    return stored && tally ? [summary(id, stored, tally)] : [];
  });
}

/** One level, to play it. */
export async function readCustom(store: Store, id: string): Promise<{ level: CustomSummary; spec: CustomSpec } | null> {
  const [raw, [tally]] = await Promise.all([store.hGet(SPECS, id), talliesOf(store, [id])]);
  const stored = parseStored(raw);
  return stored && tally ? { level: summary(id, stored, tally), spec: stored.spec } : null;
}

async function moveBoardRow(store: Store, board: string, from: string, to: string): Promise<void> {
  const moving = await store.zScore(board, from);
  if (moving === undefined) return;
  const waiting = await store.zScore(board, to);
  if (waiting === undefined || moving > waiting) await store.zAdd(board, to, moving);
  await store.zRem(board, from);
}

/**
 * Moves a player to a new name on the player levels: their drafts, the levels they built, their
 * list and count of them, and their row on every level's board. The count is taken from the
 * levels themselves, so a move that failed halfway can simply be made again.
 */
export async function moveCustom(store: Store, from: string, to: string): Promise<void> {
  await moveDrafts(store, from, to);
  const levels = await allLevels(store);
  if (!levels.length) return;
  let built = 0;
  for (let at = 0; at < levels.length; at += MOVE_BATCH) {
    const batch = levels.slice(at, at + MOVE_BATCH);
    const specs = await store.hMGet(SPECS, batch.map((r) => r.member));
    const rewritten: Record<string, string> = {};
    const listed: Promise<void>[] = [];
    batch.forEach(({ member: id, score: when }, i) => {
      const fields = storedFields(specs[i]);
      if (fields?.author === from) {
        rewritten[id] = JSON.stringify({ ...fields, author: to });
        listed.push(store.zAdd(mineOf(to), id, when), store.zRem(mineOf(from), id));
      }
      if (fields?.author === from || fields?.author === to) built += 1;
    });
    await Promise.all([store.hSet(SPECS, rewritten), ...listed, ...batch.map(({ member: id }) => moveBoardRow(store, boardOf(id), from, to))]);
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
    if (threeStars(run, customLevel(stored.spec).job)) writes.push(store.hIncrBy(THREES, id, 1));
  }
  await Promise.all(writes);
  const [players, fromLowest, plays, wrecks] = await Promise.all([store.zCard(board), store.zRank(board, username), store.hGet(PLAYS, id), store.hGet(WRECKS, id)]);
  return { rank: fromLowest === undefined ? players : players - fromLowest, players, best, plays: count(plays), wrecks: count(wrecks) };
}
