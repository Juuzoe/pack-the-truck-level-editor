import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeaderboardResponse, isScoreResponse, type ScoreResponse } from '../../shared/api.ts';
import { dailyLevel, dayOf } from '../../shared/daily.ts';
import { jobAt, totalPieces } from '../../shared/levels.ts';
import { bestPoints, pieceValues } from '../../shared/score.ts';
import { spreadOf } from '../../shared/spread.ts';
import { BALANCE_REVISION } from '../../shared/team-balance.ts';
import { createWebApp } from './app.ts';
import { memoryCounter } from './limit.ts';
import { memoryStore } from './memory.ts';

/**
 * Several players' runs, end to end through the score route, checked against what the result
 * card is built from: the board, the curve of every run, this run's place, and the counts.
 */

const PLAYERS = {
  anna: { name: 'Anna', key: '1b4e28ba-2fa1-41d2-883f-0016d3cca427' },
  ben: { name: 'Bennet', key: '6fa459ea-ee8a-4ca4-894e-db77e160355e' },
  cy: { name: 'Cyril', key: '16fd2706-8baf-433b-82eb-8c7fada847da' },
} as const;
type Player = keyof typeof PLAYERS;

let lastRun = 0;
/** A fresh run id, as the browser makes one for each delivery. */
const newRunId = () => `00000000-0000-4000-8000-${String(++lastRun).padStart(12, '0')}`;

/** The most a run of `level` scores with every piece delivered whole and no bonus. */
const fullLoad = (level: number) => pieceValues(level).reduce((sum, value) => sum + value, 0);

type App = ReturnType<typeof createWebApp>;

async function send(app: App, who: Player, level: number, points: number, runId: string, day?: number): Promise<ScoreResponse> {
  const { name, key } = PLAYERS[who];
  const res = await app.request('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Balance-Revision': BALANCE_REVISION, 'X-Player-Name': name, 'X-Player-Key': key },
    body: JSON.stringify({ level, delivered: totalPieces(jobAt(level)), broken: 0, lost: 0, points, bonus: 0, losses: [], runId, ...(day === undefined ? {} : { day }) }),
  });
  const body: unknown = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.ok(isScoreResponse(body), JSON.stringify(body));
  return body;
}

void test("every player's runs reach the board, the curve and the counts", async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  const today = dayOf(Date.now());
  // A level that is not today's delivery of the day, so these runs go on its own board only.
  const level = dailyLevel(today) === 0 ? 1 : 0;
  const at = (share: number) => Math.round(fullLoad(level) * share);

  // Anna improves, Bennet does worse the second time, Cyril leads, then Anna equals her best
  // (a second three-star run, say) and that same run is sent again.
  const first = await send(app, 'anna', level, at(0.3), newRunId());
  assert.equal(first.improved, true);
  assert.equal((await send(app, 'anna', level, at(0.6), newRunId())).improved, true);
  assert.equal((await send(app, 'ben', level, at(0.45), newRunId())).improved, true);
  assert.equal((await send(app, 'ben', level, at(0.2), newRunId())).improved, false);
  assert.equal((await send(app, 'cy', level, at(0.9), newRunId())).improved, true);
  const repeat = newRunId();
  const again = await send(app, 'anna', level, at(0.6), repeat);
  assert.equal(again.improved, false);
  const resent = await send(app, 'anna', level, at(0.6), repeat);

  // Every run counts once in the curve and the counts, the repeat of a best included; the
  // run sent again doesn't count a second time.
  const runs = [0.3, 0.6, 0.45, 0.2, 0.9, 0.6].map(at);
  for (const answer of [again, resent]) {
    const board = answer.leaderboard;
    assert.equal(board.players, 3);
    assert.deepEqual(
      board.entries.map((e) => [e.username, e.points]),
      [
        ['Cyril', at(0.9)],
        ['Anna', at(0.6)],
        ['Bennet', at(0.45)],
      ]
    );
    assert.equal(board.you?.username, 'Anna');
    assert.equal(board.you?.rank, 2);
    assert.deepEqual(board.spread, spreadOf(runs, bestPoints(level)));
    // Anna's 60% among the six runs: only Cyril's scored more.
    assert.deepEqual(board.run, { rank: 2, runs: 6 });
    assert.equal(answer.stats.runs, 6);
    assert.deepEqual(answer.community, { subreddit: '', runs: 6, delivered: 6 * totalPieces(jobAt(level)) });
  }

  // The board anyone opens lists each player once.
  const res = await app.request(`/api/leaderboard/${level}`, { headers: { 'X-Balance-Revision': BALANCE_REVISION } });
  const body: unknown = await res.json();
  assert.ok(isLeaderboardResponse(body));
  assert.deepEqual(
    body.leaderboard.entries.map((e) => e.username),
    ['Cyril', 'Anna', 'Bennet']
  );
});

void test("the delivery of the day's curve has one best per driver, and the level's board still gets every run", async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  const today = dayOf(Date.now());
  const level = dailyLevel(today);
  const at = (share: number) => Math.round(fullLoad(level) * share);

  await send(app, 'anna', level, at(0.5), newRunId(), today);
  await send(app, 'ben', level, at(0.7), newRunId(), today);
  const last = await send(app, 'anna', level, at(0.8), newRunId(), today);

  const daily = last.daily;
  assert.ok(daily);
  assert.equal(daily.day, today);
  assert.equal(daily.board.players, 2);
  assert.deepEqual(
    daily.board.entries.map((e) => [e.username, e.points]),
    [
      ['Anna', at(0.8)],
      ['Bennet', at(0.7)],
    ]
  );
  // One best each: Anna's first run left the day's curve when she beat it.
  assert.deepEqual(daily.board.spread, spreadOf([at(0.8), at(0.7)], bestPoints(level)));
  // The level's own board has the same two drivers, and the counts have all three runs.
  assert.equal(last.leaderboard.players, 2);
  assert.equal(last.stats.runs, 3);
  assert.equal(last.community.runs, 3);
});
