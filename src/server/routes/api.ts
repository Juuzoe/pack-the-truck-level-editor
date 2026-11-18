import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type { CommentResponse, ErrorResponse, LeaderboardResponse, ReplayResponse, ScoreResponse } from '../../shared/api';
import { JOBS } from '../../shared/levels';
import { isReplay } from '../../shared/replay';
import { parseResult } from '../../shared/score';
import { readLeaderboard, readReplay, submitResult } from '../core/leaderboard';
import { readCommunity, readRunStats, recordRun } from '../core/stats';

export const api = new Hono();

const fail = (message: string) => ({ status: 'error', message }) satisfies ErrorResponse;

/** Comments are limited to one every this many seconds per player. */
const COMMENT_COOLDOWN_S = 60;
const MAX_COMMENT = 1000;

async function currentUser(): Promise<string | null> {
  try {
    return (await reddit.getCurrentUsername()) ?? null;
  } catch {
    return null;
  }
}

const levelParam = (raw: string | undefined): number | null => {
  const level = Number(raw);
  return Number.isInteger(level) && level >= 0 && level < JOBS.length ? level : null;
};

api.get('/leaderboard/:level', async (c) => {
  const level = levelParam(c.req.param('level'));
  if (level === null) return c.json(fail('Unknown level.'), 404);
  try {
    const leaderboard = await readLeaderboard(level, await currentUser());
    return c.json<LeaderboardResponse>({ type: 'leaderboard', leaderboard });
  } catch (error) {
    console.error(`Leaderboard read failed for level ${level}:`, error);
    return c.json(fail('The leaderboard is unavailable right now.'), 503);
  }
});

api.post('/score', async (c) => {
  const username = await currentUser();
  if (!username) return c.json(fail('Log in to Reddit to save your score.'), 401);
  const body: unknown = await c.req.json().catch(() => null);
  const parsed = parseResult(body);
  if (!parsed.ok) return c.json(fail(parsed.error), 400);
  const result = parsed.value;
  // A replay is optional; one that doesn't match the result is dropped, not an error.
  const sent = typeof body === 'object' && body !== null && 'replay' in body ? body.replay : null;
  const replay = isReplay(sent) && sent.level === result.level ? sent : null;
  try {
    const improved = await submitResult(username, result, replay);
    await recordRun(result);
    const [leaderboard, stats, community] = await Promise.all([
      readLeaderboard(result.level, username),
      readRunStats(result.level),
      readCommunity(),
    ]);
    return c.json<ScoreResponse>({ type: 'score', improved, leaderboard, stats, community });
  } catch (error) {
    console.error(`Score submit failed for ${username}:`, error);
    return c.json(fail('Your score could not be saved right now.'), 503);
  }
});

api.get('/replay/:level/:username', async (c) => {
  const level = levelParam(c.req.param('level'));
  const username = c.req.param('username');
  if (level === null || !username) return c.json(fail('Unknown replay.'), 404);
  try {
    const replay = await readReplay(level, username);
    if (!replay) return c.json(fail(`u/${username} has no recorded ride for this delivery.`), 404);
    return c.json<ReplayResponse>({ type: 'replay', username, replay });
  } catch (error) {
    console.error(`Replay read failed for ${username} on level ${level}:`, error);
    return c.json(fail('The ride could not be loaded right now.'), 503);
  }
});

api.post('/comment', async (c) => {
  const username = await currentUser();
  if (!username) return c.json(fail('Log in to Reddit to comment.'), 401);
  const body: unknown = await c.req.json().catch(() => null);
  const raw = typeof body === 'object' && body !== null && 'text' in body ? body.text : null;
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return c.json(fail('Write something to post.'), 400);
  if (text.length > MAX_COMMENT) return c.json(fail(`Comments can be up to ${MAX_COMMENT} characters.`), 400);
  const postId = context.postId;
  if (!postId) return c.json(fail('Comments work in the game post.'), 400);
  const cooldown = `comment:cooldown:${username}`;
  try {
    if (await redis.get(cooldown)) return c.json(fail('You just commented. Try again in a minute.'), 429);
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    await redis.set(cooldown, '1', { expiration: new Date(Date.now() + COMMENT_COOLDOWN_S * 1000) });
    return c.json<CommentResponse>({ type: 'comment' });
  } catch (error) {
    console.error(`Comment failed for ${username}:`, error);
    return c.json(fail('Your comment could not be posted right now.'), 503);
  }
});
