import { Hono, type Context } from 'hono';
import { cleanName, isPlayerKey } from '../../shared/player';
import { fail, gameApi, type Saver } from '../core/game-api';
import type { Store } from '../core/store';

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

/** The name as it is stored on the board, or null when nobody has saved under it. */
async function storedName(store: Store, name: string): Promise<{ owner: string; name: string } | null> {
  const entry = await store.hGet(NAMES_KEY, name.toLowerCase());
  if (!entry) return null;
  const at = entry.indexOf(':');
  return { owner: entry.slice(0, at), name: entry.slice(at + 1) };
}

/** Checks the browser's name and key, and claims the name for it when the name is free. */
async function saver(store: Store, c: Context): Promise<Saver> {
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
  const taken = await storedName(store, checked.name);
  if (taken && taken.owner !== owner) {
    return { ok: false, status: 409, body: fail(`Someone already plays as ${taken.name}. Pick another name.`, 'name') };
  }
  if (taken) return { ok: true, name: taken.name };
  await store.hSet(NAMES_KEY, { [checked.name.toLowerCase()]: `${owner}:${checked.name}` });
  return { ok: true, name: checked.name };
}

/**
 * The leaderboard API of the web build. Players there have no Reddit account, so each browser
 * picks a name and keeps a secret key for it. With no store, every call says the leaderboard
 * isn't set up, and the game carries on without it.
 */
export function createWebApp(store: Store | null): Hono {
  const app = new Hono().basePath('/api');
  app.notFound((c) => c.json(fail('There is nothing at this address.'), 404));
  if (!store) {
    // 501, not 503: nothing will change on a retry, so the game stops asking until a reload.
    const notYet = (c: Context) => c.json(fail('The leaderboard is not set up on this site yet.'), 501);
    app.get('/leaderboard/:level', notYet);
    app.get('/daily', notYet);
    app.get('/replay/:level/:username', notYet);
    app.post('/score', notYet);
    app.post('/comment', notYet);
    return app;
  }
  const api = gameApi({
    store,
    site: 'web',
    viewer: async (c) => {
      const checked = cleanName(header(c, 'x-player-name'));
      if (!checked.ok) return null;
      return (await storedName(store, checked.name))?.name ?? null;
    },
    saver: (c) => saver(store, c),
    community: () => '',
  });
  api.post('/comment', (c) => c.json(fail('Comments work in the Reddit post.'), 404));
  app.route('/', api);
  return app;
}
