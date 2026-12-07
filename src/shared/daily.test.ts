import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDaily, isLeaderboard, isScoreResponse, parseCrashReport } from './api.ts';
import { DAY_MS, currentStreak, dailyLevel, dayOf, extendStreak, formatStreak, mergeStreaks, parseStreak, runDay } from './daily.ts';
import { CLASSIC_COUNT, JOBS, animalsOf } from './levels.ts';

void test('a day changes at midnight UTC', () => {
  const day = 20_400;
  assert.equal(dayOf(day * DAY_MS), day);
  assert.equal(dayOf((day + 1) * DAY_MS - 1), day);
  assert.equal(dayOf((day + 1) * DAY_MS), day + 1);
});

void test('every classic delivery comes up once in each round of days, and neighbouring days differ', () => {
  const start = 20_400;
  const round = Array.from({ length: CLASSIC_COUNT }, (_, i) => dailyLevel(start + i));
  assert.deepEqual([...round].sort((a, b) => a - b), Array.from({ length: CLASSIC_COUNT }, (_, i) => i));
  for (let day = start; day < start + 3 * CLASSIC_COUNT; day++) {
    assert.notEqual(dailyLevel(day), dailyLevel(day + 1), `day ${day}`);
    assert.equal(dailyLevel(day), dailyLevel(day + CLASSIC_COUNT));
  }
  assert.ok(dailyLevel(-5) >= 0 && dailyLevel(-5) < CLASSIC_COUNT);
});

void test('the new levels left every day of the rotation as it was', () => {
  // 22 November 2026 was the giraffe convoy before the new levels were added. It carries a
  // crocodile now, as the tall load convoy.
  assert.equal(JOBS[dailyLevel(dayOf(Date.UTC(2026, 10, 22)))]?.name, 'Tall load convoy');
});

void test('a run counts for the day it names, give or take a day of clock drift', () => {
  const today = 20_400;
  for (const day of [today - 1, today, today + 1]) assert.equal(runDay(day, dailyLevel(day), today), day);
  assert.equal(runDay(today - 2, dailyLevel(today - 2), today), null);
  assert.equal(runDay(today, (dailyLevel(today) + 1) % JOBS.length, today), null);
  assert.equal(runDay(today + 0.5, dailyLevel(today), today), null);
  assert.equal(runDay(String(today), dailyLevel(today), today), null);
  assert.equal(runDay(undefined, dailyLevel(today), today), null);
});

void test('a streak grows by one a day, survives the next day, and starts over after a gap', () => {
  let s = extendStreak(null, 100);
  assert.deepEqual(s, { last: 100, count: 1, best: 1 });
  assert.equal(extendStreak(s, 100), s, 'a second run on the same day changes nothing');
  s = extendStreak(extendStreak(s, 101), 102);
  assert.deepEqual(s, { last: 102, count: 3, best: 3 });
  assert.equal(currentStreak(s, 102), 3);
  assert.equal(currentStreak(s, 103), 3, 'still alive the day after');
  assert.equal(currentStreak(s, 104), 0);
  s = extendStreak(s, 105);
  assert.deepEqual(s, { last: 105, count: 1, best: 3 });
  assert.equal(currentStreak(null, 105), 0);
});

void test('two streaks of one driver join when their days touch, and the later one counts when they do not', () => {
  const early = { last: 102, count: 3, best: 3 };
  const joined = { last: 104, count: 5, best: 5 };
  assert.deepEqual(mergeStreaks(early, { last: 104, count: 2, best: 2 }), joined);
  assert.deepEqual(mergeStreaks({ last: 104, count: 2, best: 2 }, early), joined);
  assert.deepEqual(mergeStreaks(early, { last: 103, count: 3, best: 3 }), { last: 103, count: 4, best: 4 }, 'overlapping days count once');
  assert.deepEqual(mergeStreaks(early, { last: 110, count: 2, best: 2 }), { last: 110, count: 2, best: 3 }, 'a gap keeps the later streak and the longer best');
  assert.deepEqual(mergeStreaks(joined, early), joined, 'merging the same streak again changes nothing');
});

void test('a stored streak reads back, and junk reads as none', () => {
  const s = { last: 20_400, count: 4, best: 9 };
  assert.deepEqual(parseStreak(formatStreak(s)), s);
  for (const raw of [null, undefined, '', '1:2', '1:2:3:4', 'a:b:c', '5:0:0', '5:3:2', '5:-1:2', '5:1.5:2']) {
    assert.equal(parseStreak(raw), null, String(raw));
  }
});

void test('the daily answer is checked, and a score without one still passes', () => {
  const board = { level: 3, total: 9, players: 0, entries: [], you: null, day: 20_400 };
  const daily = { day: 20_400, level: 3, board, streak: 2, best: 5, played: true };
  assert.equal(isDaily(daily), true);
  assert.equal(isDaily({ ...daily, played: 'yes' }), false);
  assert.equal(isDaily({ ...daily, board: { ...board, day: '20400' } }), false);
  const score = {
    type: 'score',
    improved: true,
    leaderboard: { ...board, day: undefined },
    stats: { runs: 1, pieces: [] },
    community: { subreddit: '', delivered: 9, runs: 1 },
  };
  assert.equal(isScoreResponse(score), true);
  assert.equal(isScoreResponse({ ...score, daily }), true);
  assert.equal(isScoreResponse({ ...score, daily: { ...daily, streak: null } }), false);
});

void test('every judging day of the hackathon brings an animal, with the petting zoo at the deadline', () => {
  // The deadline is 8 December 2026 at 18:00 PT, already 9 December in UTC.
  const deadline = dayOf(Date.UTC(2026, 11, 9));
  assert.equal(JOBS[dailyLevel(deadline)]?.name, 'Petting zoo run');
  for (let day = deadline; day <= dayOf(Date.UTC(2026, 11, 20)); day++) {
    const job = JOBS[dailyLevel(day)];
    assert.ok(job && animalsOf(job).length > 0, `${new Date(day * DAY_MS).toISOString().slice(0, 10)}: ${job?.name}`);
  }
});

void test('a reported crash is read only when it is whole numbers and something was lost', () => {
  assert.deepEqual(parseCrashReport({ at: 400, value: 600, pieces: 3, extra: 'x' }), { at: 400, value: 600, pieces: 3 });
  for (const bad of [null, {}, { at: 1.5, value: 600, pieces: 3 }, { at: 400, value: 0, pieces: 3 }, { at: 400, value: 600, pieces: 0 }, { at: -1, value: 600, pieces: 3 }, { at: '400', value: 600, pieces: 3 }]) {
    assert.equal(parseCrashReport(bad), null, JSON.stringify(bad));
  }
  const board = { level: 3, total: 9, players: 0, entries: [], you: null, day: 20_400 };
  assert.equal(isLeaderboard({ ...board, crash: { username: 'ana', at: 400, value: 600, pieces: 3 } }), true);
  assert.equal(isLeaderboard({ ...board, crash: { at: 400, value: 600, pieces: 3 } }), false);
});
