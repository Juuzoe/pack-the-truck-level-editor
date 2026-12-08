import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDaily, isLeaderboard, isScoreResponse, parseCrashReport } from './api.ts';
import { DAY_MS, currentStreak, dailyLevel, dayOf, extendStreak, formatStreak, mergeStreaks, parseStreak, runDay } from './daily.ts';
import { ANIMALS } from './items.ts';
import { JOBS, LEVELS, animalsOf, levelsOf } from './levels.ts';
import { SCENES, sceneFor } from './scenes.ts';

void test('a day changes at midnight UTC', () => {
  const day = 20_400;
  assert.equal(dayOf(day * DAY_MS), day);
  assert.equal(dayOf((day + 1) * DAY_MS - 1), day);
  assert.equal(dayOf((day + 1) * DAY_MS), day + 1);
});

void test('the levels come round one a day in the order of the list, and neighbouring days differ', () => {
  const levels = levelsOf(LEVELS);
  const first = dayOf(Date.UTC(2026, 11, 9));
  assert.deepEqual(Array.from({ length: levels.length }, (_, i) => dailyLevel(first + i)), levels, 'the first judging day brings the first level');
  for (let day = first - 30; day < first + 30; day++) {
    assert.notEqual(dailyLevel(day), dailyLevel(day + 1), `day ${day}`);
    assert.equal(dailyLevel(day), dailyLevel(day + levels.length));
    assert.ok(levels.includes(dailyLevel(day)));
  }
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

void test('the judging days of the hackathon bring every level, every animal and every world', () => {
  // The deadline is 8 December 2026 at 18:00 PT, already 9 December in UTC.
  const days = Array.from({ length: 12 }, (_, i) => dailyLevel(dayOf(Date.UTC(2026, 11, 9)) + i));
  assert.deepEqual([...new Set(days)].sort((a, b) => a - b), [...levelsOf(LEVELS)].sort((a, b) => a - b));
  const jobs = days.map((level) => ({ level, job: JOBS[level]! }));
  assert.deepEqual([...new Set(jobs.flatMap(({ job }) => animalsOf(job).map((a) => a.shape)))].sort(), [...ANIMALS].sort());
  assert.deepEqual([...new Set(jobs.map(({ level, job }) => sceneFor(level, job)))].sort(), [...SCENES].sort());
  assert.ok(DAY_MS > 0);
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
