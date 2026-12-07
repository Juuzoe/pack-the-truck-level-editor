import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_STATS, REWARDS, countRun, earned, isEarned, parseGarageStats, progressText, type GarageRun } from './garage.ts';

const run = (over: Partial<GarageRun> = {}): GarageRun => ({ level: 0, stars: 0, mission: false, animals: 0, unloaded: 0, bestStreak: 0, ...over });
const reward = (id: string) => {
  const found = REWARDS.find((r) => r.id === id);
  assert.ok(found, `no reward called ${id}`);
  return found;
};

/** What a player starts with: the first paint, the plain hubcaps, no extra, Sam and the usual cap. */
const STARTERS = ['classic', 'hubcaps', 'none', 'plain', 'sam'];

void test('a new player has the first of each kind, and nothing else', () => {
  assert.deepEqual([...earned(EMPTY_STATS)].sort(), STARTERS);
});

void test('the garage has something to earn of every kind', () => {
  for (const kind of ['paint', 'wheels', 'extra', 'driver', 'outfit']) {
    const all = REWARDS.filter((r) => r.kind === kind);
    assert.ok(all.length >= 4, kind);
    assert.equal(all.filter((r) => isEarned(r, EMPTY_STATS)).length, 1, kind);
  }
});

void test('every reward has its own id, a name, and a rule that is a sentence', () => {
  assert.equal(new Set(REWARDS.map((r) => r.id)).size, REWARDS.length);
  for (const r of REWARDS) {
    assert.ok(r.name.length > 0);
    if (STARTERS.includes(r.id)) continue;
    assert.match(r.rule, /^[A-Z].*\.$/, r.id);
    assert.equal(isEarned(r, EMPTY_STATS), false, r.id);
  }
});

void test('the first finished delivery earns the first paint, whatever arrived', () => {
  const after = countRun(EMPTY_STATS, run());
  assert.equal(after.deliveries, 1);
  assert.ok(earned(after).has('sky'));
  assert.equal(earned(after).has('sunny'), false);
});

void test('three stars on the same level count once', () => {
  let s = EMPTY_STATS;
  for (let i = 0; i < 6; i++) s = countRun(s, run({ level: 4, stars: 3 }));
  assert.deepEqual(s.threeStars, [4]);
  assert.ok(earned(s).has('sunny'));
  assert.equal(earned(s).has('midnight'), false);
  for (const level of [5, 6, 7, 8]) s = countRun(s, run({ level, stars: 3 }));
  assert.ok(earned(s).has('midnight'));
});

void test('a player level counts as a delivery but earns no stars or missions', () => {
  const s = countRun(EMPTY_STATS, run({ level: null, stars: 3, mission: true, animals: 2, unloaded: 3 }));
  assert.deepEqual(s, { deliveries: 1, threeStars: [], missions: [], animals: 2, unloaded: 3, bestStreak: 0 });
});

void test('animals, unloaded pieces and missions add up across runs', () => {
  let s = EMPTY_STATS;
  s = countRun(s, run({ level: 1, animals: 2, unloaded: 4, mission: true }));
  s = countRun(s, run({ level: 2, animals: 1, unloaded: 6, mission: true }));
  assert.ok(earned(s).has('cap'));
  assert.ok(earned(s).has('flower'));
  assert.equal(earned(s).has('rose'), false);
  assert.equal(progressText(reward('rose'), s), '2 of 3');
  assert.equal(progressText(reward('shades'), s), '3 of 15');
});

void test('the streak rewards follow the longest streak, which never shrinks', () => {
  let s = countRun(EMPTY_STATS, run({ bestStreak: 3 }));
  assert.ok(earned(s).has('party'));
  assert.ok(earned(s).has('plum'));
  assert.equal(earned(s).has('crown'), false);
  s = countRun(s, run({ bestStreak: 1 }));
  assert.equal(s.bestStreak, 3);
});

void test('each driver after Sam comes with a different kind of play', () => {
  let s = EMPTY_STATS;
  for (let i = 0; i < 4; i++) s = countRun(s, run({ level: i, stars: i < 2 ? 3 : 0, mission: true, animals: i < 2 ? 1 : 0, unloaded: 1 }));
  assert.deepEqual([...earned(s)].filter((id) => reward(id).kind === 'driver').sort(), ['ayo', 'ben', 'joe', 'rosa', 'sam']);
  assert.equal(progressText(reward('mei'), s), '4 of 5');
  s = countRun(s, run({ level: 9, unloaded: 1 }));
  assert.ok(earned(s).has('mei'));
});

void test('progress never reads past what a reward takes', () => {
  const s = { ...EMPTY_STATS, deliveries: 40 };
  assert.equal(progressText(reward('mint'), s), '5 of 5');
});

void test('stats from storage are read with care', () => {
  assert.deepEqual(parseGarageStats(null), EMPTY_STATS);
  assert.deepEqual(parseGarageStats('x'), EMPTY_STATS);
  assert.deepEqual(parseGarageStats({ deliveries: -3, animals: 2.5, unloaded: '9', bestStreak: 1e9 }), EMPTY_STATS);
  assert.deepEqual(parseGarageStats({ deliveries: 7, threeStars: [1, 1, 'a', 2, -1], missions: 'no', animals: 4, unloaded: 9, bestStreak: 2 }), {
    deliveries: 7,
    threeStars: [1, 2],
    missions: [],
    animals: 4,
    unloaded: 9,
    bestStreak: 2,
  });
});
