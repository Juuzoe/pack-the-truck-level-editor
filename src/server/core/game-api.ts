import { Hono, type Context } from 'hono';
import type { ErrorResponse, Leaderboard, LeaderboardResponse, ReplayResponse, ScoreResponse } from '../../shared/api';
import { JOBS } from '../../shared/levels';
import { isReplay } from '../../shared/replay';
import { parseResult } from '../../shared/score';
import { readLeaderboard, readReplay, submitResult } from './leaderboard';
import { readCommunity, readRunStats, recordRun } from './stats';
import type { Store } from './store';

export const fail = (message: string, need?: 'name'): ErrorResponse => ({ status: 'error', message, ...(need ? { need } : {}) });

/** Who is saving a score: their name, or the error to answer with. */
export type Saver = { ok: true; name: string } | { ok: false; status: 400 | 401 | 409; body: ErrorResponse };

/** What differs between the Reddit post and the web build. */
export type Platform = {
  store: Store;
  site?: 'web';
  /** The player asking, so the board can show their own row. Null when nobody is known. */
  viewer(c: Context): Promise<string | null>;
  /** The player saving a score. */
  saver(c: Context): Promise<Saver>;
  /** The community the shared totals belong to: the subreddit's name, or '' on the web. */
  community(): string;
};

const levelParam = (raw: string | undefined): number | null => {
  const level = Number(raw);
  return Number.isInteger(level) && level >= 0 && level < JOBS.length ? level : null;
};

/** The leaderboard, score and replay routes, the same in the Reddit post and on the web. */
export function gameApi(platform: Platform): Hono {
  const { store } = platform;
  const api = new Hono();
  const onSite = (board: Leaderboard): Leaderboard => (platform.site ? { ...board, site: platform.site } : board);

  api.get('/leaderboard/:level', async (c) => {
    const level = levelParam(c.req.param('level'));
    if (level === null) return c.json(fail('There is no delivery with that number.'), 404);
    try {
      const leaderboard = onSite(await readLeaderboard(store, level, await platform.viewer(c)));
      return c.json<LeaderboardResponse>({ type: 'leaderboard', leaderboard });
    } catch (error) {
      console.error(`Leaderboard read failed for level ${level}:`, error);
      return c.json(fail('The leaderboard is unavailable right now.'), 503);
    }
  });

  api.post('/score', async (c) => {
    // The result first, so a score that can't be saved never claims a web name.
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseResult(body);
    if (!parsed.ok) return c.json(fail(parsed.error), 400);
    const result = parsed.value;
    const saver = await platform.saver(c);
    if (!saver.ok) return c.json(saver.body, saver.status);
    const username = saver.name;
    // A replay is optional; one that doesn't match the result is dropped, not an error.
    const sent = typeof body === 'object' && body !== null && 'replay' in body ? body.replay : null;
    const replay = isReplay(sent) && sent.level === result.level ? sent : null;
    try {
      const improved = await submitResult(store, username, result, replay);
      await recordRun(store, result);
      const [leaderboard, stats, community] = await Promise.all([
        readLeaderboard(store, result.level, username),
        readRunStats(store, result.level),
        readCommunity(store, platform.community()),
      ]);
      return c.json<ScoreResponse>({ type: 'score', improved, leaderboard: onSite(leaderboard), stats, community });
    } catch (error) {
      console.error(`Score submit failed for ${username}:`, error);
      // The game adds "Your score was not saved." after this.
      return c.json(fail('The leaderboard is unavailable right now.'), 503);
    }
  });

  api.get('/replay/:level/:username', async (c) => {
    const level = levelParam(c.req.param('level'));
    const username = c.req.param('username');
    if (level === null || !username) return c.json(fail('There is no such ride.'), 404);
    try {
      const replay = await readReplay(store, level, username);
      if (!replay) return c.json(fail('That player has no recorded ride for this delivery.'), 404);
      return c.json<ReplayResponse>({ type: 'replay', username, replay });
    } catch (error) {
      console.error(`Replay read failed for ${username} on level ${level}:`, error);
      return c.json(fail('The ride could not be loaded right now.'), 503);
    }
  });

  return api;
}
