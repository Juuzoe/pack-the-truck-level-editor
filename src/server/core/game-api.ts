import { BALANCE_REVISION } from '../../shared/team-balance.ts';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import {
  parseCrashReport,
  type CustomDeletedResponse,
  type CustomDraftsResponse,
  type CustomLevelResponse,
  type CustomListResponse,
  type CustomMineResponse,
  type CustomPublishResponse,
  type CustomRenamedResponse,
  type CustomRunResponse,
  type DailyResponse,
  type ErrorResponse,
  type Leaderboard,
  type LeaderboardResponse,
  type ReplayResponse,
  type ScoreResponse,
} from '../../shared/api.ts';
import { cleanLevelName, customLevel, customTitle, isDraftId, parseCustomDrafts, parseCustomRun, parseCustomSpec, publishProof } from '../../shared/custom.ts';
import { dayOf, runDay } from '../../shared/daily.ts';
import { JOBS } from '../../shared/levels.ts';
import { isRunId } from '../../shared/player.ts';
import { isReplay } from '../../shared/replay.ts';
import { parseResult } from '../../shared/score.ts';
import { deleteCustom, isCustomId, listCustom, listMine, publishCustom, readCustom, recordCustomRun, renameCustom, syncDrafts, updateCustom } from './custom.ts';
import { readDaily, recordDailyRun } from './daily.ts';
import { readCrashReplay, readLeaderboard, readReplay, submitDayCrash, submitDayResult, submitResult } from './leaderboard.ts';
import { firstSend } from './run-once.ts';
import { readCommunity, readRunStats, recordRun } from './stats.ts';
import { balanceStore, type Store } from './store.ts';

export const fail = (message: string, need?: 'name'): ErrorResponse => ({ status: 'error', message, ...(need ? { need } : {}) });

/** Who is saving a score: their name, or the error to answer with. */
export type Saver = { ok: true; name: string } | { ok: false; status: 200 | 400 | 401 | 409 | 429; body: ErrorResponse; retryAfter?: number };

/** What differs between the Reddit post and the web build. */
export type Platform = {
  store: Store;
  site?: 'web';
  /** The player asking, so the board can show their own row. Null when nobody is known. */
  viewer(c: Context): Promise<string | null>;
  /** The player saving a score. */
  saver(c: Context): Promise<Saver>;
  /**
   * The player asking about their own levels, checked as surely as a saver but without taking a
   * web name for them. Null when nobody is known.
   */
  owner(c: Context): Promise<string | null>;
  /** The community the shared totals belong to: the subreddit's name, or '' on the web. */
  community(): string;
};

/**
 * The largest score the server reads. A result with its recorded ride is 70 KB for a short
 * delivery and stays under a megabyte for the longest ride the game records.
 */
const MAX_SCORE_BYTES = 2 * 1024 * 1024;

/** Ids of deleted drafts one sync may carry. The browser keeps fewer than this. */
const MAX_GONE_SENT = 100;

const levelParam = (raw: string | undefined): number | null => {
  const level = Number(raw);
  return Number.isInteger(level) && level >= 0 && level < JOBS.length ? level : null;
};

/** The leaderboard, score and replay routes, the same in the Reddit post and on the web. */
export function gameApi(platform: Platform): Hono {
  const store = balanceStore(platform.store);
  const api = new Hono();
  api.use('*', async (c, next) => {
    // Older clients do not send a revision and belong to the unchanged original balance.
    if ((c.req.header('X-Balance-Revision') ?? 'standard') !== BALANCE_REVISION) return c.json(fail('The game balance changed. Reload the game before saving or viewing scores.'), 409);
    await next();
  });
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

  /** The board of the delivery of the day, today by the server's clock. */
  api.get('/daily', async (c) => {
    try {
      const daily = await readDaily(store, dayOf(Date.now()), await platform.viewer(c));
      return c.json<DailyResponse>({ type: 'daily', daily: { ...daily, board: onSite(daily.board) } });
    } catch (error) {
      console.error('Daily read failed:', error);
      return c.json(fail('The leaderboard is unavailable right now.'), 503);
    }
  });

  api.post(
    '/score',
    bodyLimit({ maxSize: MAX_SCORE_BYTES, onError: (c) => c.json(fail('The result is too large to save.'), 413) }),
    async (c) => {
      // The result first, so a score that can't be saved never claims a web name.
      const body: unknown = await c.req.json().catch(() => null);
      const parsed = parseResult(body);
      if (!parsed.ok) return c.json(fail(parsed.error), 400);
      const result = parsed.value;
      let username = '';
      try {
        const saver = await platform.saver(c);
        if (!saver.ok) {
          if (saver.retryAfter !== undefined) c.header('Retry-After', String(saver.retryAfter));
          return c.json(saver.body, saver.status);
        }
        username = saver.name;
        // A replay is optional; one that doesn't match the result is dropped, not an error.
        const fields: Record<string, unknown> = typeof body === 'object' && body !== null ? Object.fromEntries(Object.entries(body)) : {};
        const sent = fields.replay;
        const replay = isReplay(sent) && sent.level === result.level ? sent : null;
        // A run of the delivery of the day also goes on that day's board and counts for the streak.
        const day = runDay(fields.day, result.level, dayOf(Date.now()));
        // A crash only counts on a run that did lose or break something.
        const crash = result.lost + result.broken > 0 ? parseCrashReport(fields.crash) : null;
        // A retry or a new name sends the same run again: the boards take it, the counts don't.
        const counts = !isRunId(fields.runId) || (await firstSend(store, fields.runId));
        // The boards, the counters and the streak are separate keys, so they are written together.
        const [improved] = await Promise.all([
          submitResult(store, username, result, replay, counts),
          counts ? recordRun(store, result) : null,
          day === null ? null : submitDayResult(store, day, username, result, replay),
          day === null ? null : recordDailyRun(store, username, day),
          // The day's biggest crash is kept with its ride, whatever the run scored.
          day === null || !replay || !crash ? null : submitDayCrash(store, day, username, crash, replay),
        ]);
        // The result card shows where the score sits among everyone's: the board of the day on
        // the delivery of the day, otherwise the delivery's board for all time.
        const [leaderboard, stats, community, daily] = await Promise.all([
          readLeaderboard(store, result.level, username, day === null ? { spread: true, points: result.points } : {}),
          readRunStats(store, result.level),
          readCommunity(store, platform.community()),
          // The day's curve is one best per driver: it changes with the drivers, not every run.
          day === null ? Promise.resolve(null) : readDaily(store, day, username, { spread: true }),
        ]);
        return c.json<ScoreResponse>({
          type: 'score',
          improved,
          leaderboard: onSite(leaderboard),
          stats,
          community,
          ...(daily ? { daily: { ...daily, board: onSite(daily.board) } } : {}),
        });
      } catch (error) {
        console.error(`Score submit failed${username ? ` for ${username}` : ''}:`, error);
        // The game keeps the score and sends it again later.
        return c.json(fail('The leaderboard is unavailable right now.'), 503);
      }
    }
  );

  // ---- Player levels: deliveries built by players (shared/custom.ts, core/custom.ts).

  /** The levels the player asking has published. Nobody known has none. */
  api.get('/custom/mine', async (c) => {
    try {
      const owner = await platform.owner(c);
      const levels = owner ? await listMine(store, owner) : [];
      return c.json<CustomMineResponse>({ type: 'custom-mine', levels, ...(platform.site ? { site: platform.site } : {}) });
    } catch (error) {
      console.error('A player’s own levels could not be listed:', error);
      return c.json(fail('Your levels are unavailable right now.'), 503);
    }
  });

  /**
   * Drafts: the browser sends every draft it has and the ids of the ones it deleted, and gets
   * the player's whole list back.
   */
  // A player can have as many drafts as they like; the size cap only keeps one request sane,
  // at well over a thousand drafts.
  api.post('/custom/drafts', bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (c) => c.json(fail('Your drafts are too large to save.'), 413) }), async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const fields: Record<string, unknown> = typeof body === 'object' && body !== null ? Object.fromEntries(Object.entries(body)) : {};
    const { drafts, deleted = [] } = fields;
    if (!Array.isArray(drafts)) return c.json(fail('Your drafts could not be read.'), 400);
    const sent = parseCustomDrafts(drafts);
    if (sent.length !== drafts.length) return c.json(fail('One of your drafts could not be read.'), 400);
    if (!Array.isArray(deleted) || deleted.length > MAX_GONE_SENT || !deleted.every(isDraftId)) return c.json(fail('Your deleted drafts could not be read.'), 400);
    try {
      // A browser with nothing to send only reads, which claims no web name.
      if (!sent.length && !deleted.length) {
        const owner = await platform.owner(c);
        const kept = owner ? await syncDrafts(store, owner, [], [], Date.now()) : [];
        return c.json<CustomDraftsResponse>({ type: 'custom-drafts', drafts: kept });
      }
      const saver = await platform.saver(c);
      if (!saver.ok) {
        if (saver.retryAfter !== undefined) c.header('Retry-After', String(saver.retryAfter));
        return c.json(saver.body, saver.status);
      }
      const kept = await syncDrafts(store, saver.name, sent, deleted, Date.now());
      return c.json<CustomDraftsResponse>({ type: 'custom-drafts', drafts: kept });
    } catch (error) {
      console.error('Drafts could not be saved:', error);
      return c.json(fail('Your drafts could not be saved right now.'), 503);
    }
  });

  /** Deletes a published level with its board. Only its author can. */
  api.delete('/custom/:id', async (c) => {
    const id = c.req.param('id');
    if (!isCustomId(id)) return c.json(fail('There is no player level with that name.'), 404);
    try {
      const owner = await platform.owner(c);
      if (!owner) return c.json(fail('Only the player who built a level can delete it.'), 403);
      const deleted = await deleteCustom(store, owner, id);
      if (!deleted.ok) return c.json(fail(deleted.error), deleted.status);
      return c.json<CustomDeletedResponse>({ type: 'custom-deleted', id });
    } catch (error) {
      console.error(`Player level ${id} could not be deleted:`, error);
      return c.json(fail('Your level could not be deleted right now.'), 503);
    }
  });

  /** Renames a published level, keeping its board. Only its author can. An empty name takes the name away. */
  api.post('/custom/:id/name', bodyLimit({ maxSize: 1024, onError: (c) => c.json(fail('That name is too long.'), 413) }), async (c) => {
    const id = c.req.param('id');
    if (!isCustomId(id)) return c.json(fail('There is no player level with that name.'), 404);
    const body: unknown = await c.req.json().catch(() => null);
    const named = cleanLevelName(typeof body === 'object' && body !== null && 'name' in body ? body.name : undefined);
    if (!named.ok) return c.json(fail(named.error), 400);
    try {
      const owner = await platform.owner(c);
      if (!owner) return c.json(fail('Only the player who built a level can rename it.'), 403);
      const renamed = await renameCustom(store, owner, id, named.name);
      if (!renamed.ok) return c.json(fail(renamed.error), renamed.status);
      const found = await readCustom(store, id);
      if (!found) return c.json(fail('That player level is gone.'), 404);
      return c.json<CustomRenamedResponse>({ type: 'custom-renamed', id, title: customTitle(found.spec) });
    } catch (error) {
      console.error(`Player level ${id} could not be renamed:`, error);
      return c.json(fail('Your level could not be renamed right now.'), 503);
    }
  });

  api.get('/custom', async (c) => {
    try {
      const levels = await listCustom(store);
      return c.json<CustomListResponse>({ type: 'custom-list', levels, ...(platform.site ? { site: platform.site } : {}) });
    } catch (error) {
      console.error('Player levels could not be listed:', error);
      return c.json(fail('The levels from players are unavailable right now.'), 503);
    }
  });

  api.get('/custom/:id', async (c) => {
    const id = c.req.param('id');
    if (!isCustomId(id)) return c.json(fail('There is no player level with that name.'), 404);
    try {
      const found = await readCustom(store, id);
      if (!found) return c.json(fail('That player level is gone.'), 404);
      return c.json<CustomLevelResponse>({ type: 'custom-level', ...found, ...(platform.site ? { site: platform.site } : {}) });
    } catch (error) {
      console.error(`Player level ${id} could not be read:`, error);
      return c.json(fail('That player level is unavailable right now.'), 503);
    }
  });

  /**
   * Publishing: the level's description, and the author's own run of it as proof it can be done.
   * With `of`, it replaces the level the author published under that id. While the temporary
   * `PUBLISH_WITHOUT_PROOF` is on, a level may come without a run.
   */
  api.post('/custom', bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json(fail('The level is too large to save.'), 413) }), async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const fields: Record<string, unknown> = typeof body === 'object' && body !== null ? Object.fromEntries(Object.entries(body)) : {};
    const parsed = parseCustomSpec(fields.spec);
    if (!parsed.ok) return c.json(fail(parsed.error), 400);
    const { job } = customLevel(parsed.spec);
    const proof = publishProof(fields.proof, job);
    if (!proof.ok) return c.json(fail(proof.error), 400);
    try {
      const saver = await platform.saver(c);
      if (!saver.ok) {
        if (saver.retryAfter !== undefined) c.header('Retry-After', String(saver.retryAfter));
        return c.json(saver.body, saver.status);
      }
      if (isCustomId(fields.of)) {
        const updated = await updateCustom(store, saver.name, fields.of, parsed.spec);
        if (updated.ok) {
          if (proof.run) await recordCustomRun(store, fields.of, saver.name, proof.run, Date.now());
          return c.json<CustomPublishResponse>({ type: 'custom-published', id: fields.of });
        }
        // A level deleted in the meantime is published afresh; someone else's is not touched.
        if (updated.status === 403) return c.json(fail(updated.error), 403);
      }
      const published = await publishCustom(store, saver.name, parsed.spec, Date.now());
      if (!published.ok) return c.json(fail(published.error), 409);
      // The author's proof run, if there is one, opens the level's board.
      if (proof.run) await recordCustomRun(store, published.id, saver.name, proof.run, Date.now());
      return c.json<CustomPublishResponse>({ type: 'custom-published', id: published.id });
    } catch (error) {
      console.error('A player level could not be published:', error);
      return c.json(fail('Your level could not be published right now.'), 503);
    }
  });

  api.post('/custom/:id/run', bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json(fail('The result is too large to save.'), 413) }), async (c) => {
    const id = c.req.param('id');
    if (!isCustomId(id)) return c.json(fail('There is no player level with that name.'), 404);
    try {
      const found = await readCustom(store, id);
      if (!found) return c.json(fail('That player level is gone.'), 404);
      const run = parseCustomRun(await c.req.json().catch(() => null), customLevel(found.spec).job);
      if (!run.ok) return c.json(fail(run.error), 400);
      const saver = await platform.saver(c);
      if (!saver.ok) {
        if (saver.retryAfter !== undefined) c.header('Retry-After', String(saver.retryAfter));
        return c.json(saver.body, saver.status);
      }
      const placed = await recordCustomRun(store, id, saver.name, run.run, Date.now());
      if (!placed) return c.json(fail('That player level is gone.'), 404);
      return c.json<CustomRunResponse>({ type: 'custom-run', ...placed });
    } catch (error) {
      console.error(`A run of player level ${id} could not be saved:`, error);
      return c.json(fail('Your run could not be saved right now.'), 503);
    }
  });

  /** The ride of the crash of the day, for the Today board's Watch button. */
  api.get('/crash/:day', async (c) => {
    const day = Number(c.req.param('day'));
    if (!Number.isInteger(day) || day < 0) return c.json(fail('There is no such ride.'), 404);
    try {
      const found = await readCrashReplay(store, day);
      if (!found) return c.json(fail('That day has no recorded crash.'), 404);
      return c.json<ReplayResponse>({ type: 'replay', username: found.username, replay: found.replay });
    } catch (error) {
      console.error(`The crash of day ${day} could not be read:`, error);
      return c.json(fail('The ride could not be loaded right now.'), 503);
    }
  });

  api.get('/replay/:level/:username', async (c) => {
    const level = levelParam(c.req.param('level'));
    const username = c.req.param('username');
    if (level === null || !username) return c.json(fail('There is no such ride.'), 404);
    // `?day=` asks for the ride on that day's board of the delivery of the day.
    const dayParam = c.req.query('day');
    const day = dayParam === undefined ? undefined : Number(dayParam);
    if (day !== undefined && !Number.isInteger(day)) return c.json(fail('There is no such ride.'), 404);
    try {
      const replay = await readReplay(store, level, username, day);
      if (!replay) return c.json(fail('That player has no recorded ride for this delivery.'), 404);
      return c.json<ReplayResponse>({ type: 'replay', username, replay });
    } catch (error) {
      console.error(`Replay read failed for ${username} on level ${level}:`, error);
      return c.json(fail('The ride could not be loaded right now.'), 503);
    }
  });

  return api;
}
