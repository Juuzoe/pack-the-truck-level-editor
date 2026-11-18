import { Hono } from 'hono';
import { reddit } from '@devvit/web/server';
import type { ErrorResponse, LeaderboardResponse, ScoreResponse } from '../../shared/api';
import { JOBS } from '../../shared/levels';
import { parseResult } from '../../shared/score';
import { readLeaderboard, submitResult } from '../core/leaderboard';

export const api = new Hono();

const fail = (message: string) => ({ status: 'error', message }) satisfies ErrorResponse;

async function currentUser(): Promise<string | null> {
  try {
    return (await reddit.getCurrentUsername()) ?? null;
  } catch {
    return null;
  }
}

api.get('/leaderboard/:level', async (c) => {
  const level = Number(c.req.param('level'));
  if (!Number.isInteger(level) || level < 0 || level >= JOBS.length) return c.json(fail('Unknown level.'), 404);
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
  const parsed = parseResult(await c.req.json().catch(() => null));
  if (!parsed.ok) return c.json(fail(parsed.error), 400);
  try {
    const improved = await submitResult(username, parsed.value);
    const leaderboard = await readLeaderboard(parsed.value.level, username);
    return c.json<ScoreResponse>({ type: 'score', improved, leaderboard });
  } catch (error) {
    console.error(`Score submit failed for ${username}:`, error);
    return c.json(fail('Your score could not be saved right now.'), 503);
  }
});
