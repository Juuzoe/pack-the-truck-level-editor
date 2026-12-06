import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { RenameResponse } from '../../shared/api.ts';
import { dayOf } from '../../shared/daily.ts';
import { cleanName, isPlayerKey } from '../../shared/player.ts';
import { moveCustom } from '../core/custom.ts';
import { moveStreak } from '../core/daily.ts';
import { fail, gameApi, type Saver } from '../core/game-api.ts';
import { moveResults } from '../core/leaderboard.ts';
import { balanceStore, type Store } from '../core/store.ts';
import { clientAddress, LIMITS, memoryCounter, type Counter, type Limits } from './limit.ts';

/**
 * Names taken on the web leaderboard: lower-cased name to "<sha-256 of the owner's key>:<name
 * as first written>". The first browser to save a score under a name keeps it.
 */
const NAMES_KEY = 'web:names';

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function header(c: Context, name: string): string {
  const raw = c.req.header(name) ?? '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}

const address = (c: Context): string => clientAddress((name) => c.req.header(name));

/** The name as it is stored on the board, or null when nobody has saved under it. */
async function storedName(store: Store, name: string): Promise<{ owner: string; name: string } | null> {
  const entry = await store.hGet(NAMES_KEY, name.toLowerCase());
  if (!entry) return null;
  const at = entry.indexOf(':');
  return { owner: entry.slice(0, at), name: entry.slice(at + 1) };
}

type Refused = Extract<Saver, { ok: false }>;

const takenBy = (name: string): Refused => ({ ok: false, status: 409, body: fail(`Someone already plays as ${name}. Pick another name.`, 'name') });

/** Checks the browser's name and key. `held` says the name is already this browser's. */
async function checkPlayer(store: Store, c: Context): Promise<Refused | { ok: true; owner: string; name: string; held: boolean }> {
  const raw = header(c, 'x-player-name');
  const key = c.req.header('x-player-key') ?? '';
  if (!raw || !isPlayerKey(key)) {
    // Asking for a name is a normal step, not a failure: a 401 here showed up as a red error
    // in every first-time player's console. The client reads `need: 'name'` either way.
    return { ok: false, status: 200, body: fail('Pick a name to put your score on the leaderboard.', 'name') };
  }
  const checked = cleanName(raw);
  if (!checked.ok) return { ok: false, status: 400, body: fail(checked.error, 'name') };
  const owner = await sha256(key);
  const stored = await storedName(store, checked.name);
  if (stored && stored.owner !== owner) return takenBy(stored.name);
  return { ok: true, owner, name: stored?.name ?? checked.name, held: stored !== null };
}

/**
 * A new name is the one write a script could repeat for ever with a fresh key each time, so
 * each client address gets a few an hour. A failing counter fails the save (503), not open.
 */
async function overNameLimit(count: Counter, limits: Limits, c: Context): Promise<Refused | null> {
  const claims = await count(`limit:names:${await sha256(address(c))}`, limits.names.windowSeconds);
  if (claims.count <= limits.names.max) return null;
  return { ok: false, status: 429, retryAfter: claims.retryAfter, body: fail('Too many new names from here. Try again later.', 'name') };
}

/** Checks the browser's name and key, and claims the name for it when the name is free. */
async function saver(store: Store, count: Counter, limits: Limits, c: Context): Promise<Saver> {
  const player = await checkPlayer(store, c);
  if (!player.ok) return player;
  if (player.held) return { ok: true, name: player.name };
  const refused = await overNameLimit(count, limits, c);
  if (refused) return refused;
  return claim(store, player.owner, player.name);
}

/**
 * Takes a free name for `owner`. Only one of two browsers asking for the same new name at once
 * gets it; the other hears that it is taken.
 */
async function claim(store: Store, owner: string, name: string): Promise<Saver> {
  if (await store.hSetNX(NAMES_KEY, name.toLowerCase(), `${owner}:${name}`)) return { ok: true, name };
  const now = await storedName(store, name);
  return now && now.owner === owner ? { ok: true, name: now.name } : takenBy(now?.name ?? name);
}

/**
 * Gives the browser a new name: claims it, moves the old name's scores, streak and player
 * levels, then frees the old name. Each step can be repeated, so a browser that never got the
 * answer can send the same rename again.
 */
async function renamePlayer(store: Store, count: Counter, limits: Limits, c: Context, wanted: string): Promise<Saver> {
  const player = await checkPlayer(store, c);
  if (!player.ok) return player;
  // The same name in other capitals is the same entry in the names, written differently.
  const sameName = wanted.toLowerCase() === player.name.toLowerCase();
  const target = sameName ? null : await storedName(store, wanted);
  if (target && target.owner !== player.owner) return takenBy(target.name);
  const name = target?.name ?? wanted;
  // Rows under a name nobody holds are not this browser's to take.
  const moving = player.held && name !== player.name;
  // A move reads every board, so it counts like a new name. Repeating a finished rename is free.
  if (moving || (!target && !player.held)) {
    const refused = await overNameLimit(count, limits, c);
    if (refused) return refused;
  }
  // A name this browser holds already may change its capitals; a new one must still be free.
  if (target || (sameName && player.held)) await store.hSet(NAMES_KEY, { [name.toLowerCase()]: `${player.owner}:${name}` });
  else {
    const claimed = await claim(store, player.owner, name);
    if (!claimed.ok) return claimed;
  }
  if (moving) {
    const scores = balanceStore(store);
    await Promise.all([moveResults(scores, dayOf(Date.now()), player.name, name), moveStreak(scores, player.name, name), moveCustom(scores, player.name, name)]);
  }
  if (player.held && !sameName) await store.hDel(NAMES_KEY, [player.name.toLowerCase()]);
  return { ok: true, name };
}

/**
 * The leaderboard API of the web build. Players there have no Reddit account, so each browser
 * picks a name and keeps a secret key for it. With no store, every call says the leaderboard
 * isn't set up, and the game carries on without it.
 */
export function createWebApp(store: Store | null, count: Counter = memoryCounter(), limits: Limits = LIMITS): Hono {
  const app = new Hono().basePath('/api');
  app.notFound((c) => c.json(fail('There is nothing at this address.'), 404));
  if (!store) {
    // 501, not 503: nothing will change on a retry, so the game stops asking until the player
    // publishes a level, opens the Players tab or reloads.
    const notYet = (c: Context) => c.json(fail('The leaderboard is not set up on this site yet.'), 501);
    app.get('/leaderboard/:level', notYet);
    app.get('/daily', notYet);
    app.get('/replay/:level/:username', notYet);
    app.post('/score', notYet);
    app.post('/rename', notYet);
    app.post('/comment', notYet);
    app.all('/custom', notYet);
    app.all('/custom/*', notYet);
    return app;
  }
  // Over the limit a client waits for the window to end. A counter that can't be read lets the
  // request through: the store behind it would be failing too. Publishing, renaming or deleting
  // a player level, saving a run of one, saving drafts and changing a name count against the same
  // limit as scores.
  const limited = async (c: Context, next: () => Promise<void>) => {
    const hits = await count(`limit:scores:${await sha256(address(c))}`, limits.scores.windowSeconds).catch(() => null);
    if (hits && hits.count > limits.scores.max) {
      c.header('Retry-After', String(hits.retryAfter));
      return c.json(fail('Too many scores saved from here. Try again in a moment.'), 429);
    }
    await next();
  };
  app.post('/score', limited);
  app.post('/rename', limited);
  app.post('/custom', limited);
  app.post('/custom/:id/run', limited);
  app.post('/custom/:id/name', limited);
  app.post('/custom/drafts', limited);
  app.delete('/custom/:id', limited);
  const api = gameApi({
    store,
    site: 'web',
    // A name counts as the viewer's only with its key, so nobody sees another player's streak
    // or rows marked as theirs by sending that name.
    viewer: async (c) => {
      const player = await checkPlayer(store, c);
      return player.ok && player.held ? player.name : null;
    },
    saver: (c) => saver(store, count, limits, c),
    // Only a name this browser's key already holds: asking about your levels claims nothing.
    owner: async (c) => {
      const player = await checkPlayer(store, c);
      return player.ok && player.held ? player.name : null;
    },
    community: () => '',
  });
  api.post('/comment', (c) => c.json(fail('Comments work in the Reddit post.'), 404));
  // On `api`, so a game from before a balance change is turned away here as it is from scores.
  api.post('/rename', bodyLimit({ maxSize: 1024, onError: (c) => c.json(fail('That name is too long.', 'name'), 413) }), async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const fields: Record<string, unknown> = typeof body === 'object' && body !== null ? Object.fromEntries(Object.entries(body)) : {};
    const wanted = cleanName(typeof fields.name === 'string' ? fields.name : '');
    if (!wanted.ok) return c.json(fail(wanted.error, 'name'), 400);
    try {
      const renamed = await renamePlayer(store, count, limits, c, wanted.name);
      if (!renamed.ok) {
        if (renamed.retryAfter !== undefined) c.header('Retry-After', String(renamed.retryAfter));
        return c.json(renamed.body, renamed.status);
      }
      return c.json<RenameResponse>({ type: 'rename', name: renamed.name });
    } catch (error) {
      console.error('A name change failed:', error);
      return c.json(fail('The leaderboard is unavailable right now.'), 503);
    }
  });
  app.route('/', api);
  return app;
}
