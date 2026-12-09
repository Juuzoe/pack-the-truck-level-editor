import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TIME_SCORES, clockWorth, roadPedals } from './clock.ts';
import { CARGO_KINDS, CUSTOM_LIMITS, EDITOR_KINDS, LEVEL_NAME_MAX, PUBLISH_WITHOUT_PROOF, TEAM_LEVELS_IN_NEW, draftPublishable, publishProof, afterDraftSync, cleanLevelName, unnamed, customLevel, customMaximum, customPieces, customTitle, isWreck, mergeDrafts, obstacleSpot, obstacleStart, parseCustomDraft, parseCustomDrafts, parseCustomRun, parseCustomSpec, provesLevel, threeStars, type CustomDraft, type CustomObstacle, type CustomSpec, balanceHints, balancedSettings } from './custom.ts';
import { OBSTACLES, OBSTACLE_KINDS, obstacleHeight, obstacleSpeed } from './obstacles.ts';
import { CUSTOM_LEVEL, jobAt, levelIndex, setCustomJob, setOf, stepLevel, totalPieces } from './levels.ts';

const SPEC: CustomSpec = {
  v: 1,
  w: 300,
  h: 160,
  roof: false,
  glue: 1,
  cargo: [{ id: 'parcel', count: 3 }, { id: 'carton', count: 4 }, { id: 'bench', count: 1 }],
  animals: ['tortoise'],
  stops: [{ place: 'post', piece: 'parcel', after: 0 }, { place: 'vet', piece: 'tortoise', after: 1 }],
  road: ['bumps', 'hill', 'valley'],
};

void test('a level description is checked against the lists and limits, and rebuilt without extras', () => {
  const parsed = parseCustomSpec({ ...SPEC, note: 'my words', cargo: SPEC.cargo.map((c) => ({ ...c, note: 'x' })) });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.spec, SPEC);
  const bad: [string, unknown][] = [
    ['not a level', null],
    ['wrong version', { ...SPEC, v: 2 }],
    ['unknown cargo', { ...SPEC, cargo: [{ id: 'elephant', count: 1 }] }],
    ['a kind twice', { ...SPEC, cargo: [...SPEC.cargo, { id: 'carton', count: 1 }] }],
    ['unknown animal', { ...SPEC, animals: ['dragon'] }],
    ['empty delivery', { ...SPEC, cargo: [], animals: [], stops: [] }],
    ['unknown road', { ...SPEC, road: ['bumps', 'cliff'] }],
    ['unknown place', { ...SPEC, stops: [{ place: 'moon', piece: 'parcel', after: 0 }] }],
    ['cargo not on board', { ...SPEC, stops: [{ place: 'post', piece: 'rug', after: 0 }] }],
    ['stop off the road', { ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 3 }] }],
    ['stops out of order', { ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 2 }, { place: 'vet', piece: 'tortoise', after: 0 }] }],
    ['same cargo at two stops', { ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 0 }, { place: 'vet', piece: 'parcel', after: 1 }] }],
    ['truck too long', { ...SPEC, w: CUSTOM_LIMITS.w[1] + 1 }],
    ['nothing left for the depot', { ...SPEC, cargo: [{ id: 'parcel', count: 4 }], animals: [], stops: [{ place: 'post', piece: 'parcel', after: 0 }] }],
  ];
  for (const [what, input] of bad) assert.equal(parseCustomSpec(input).ok, false, what);
});

void test('a level becomes a job with its stops in order and a road that is flat under the truck at each', () => {
  const { job, route } = customLevel(SPEC);
  assert.equal(customTitle(SPEC), 'Post office and vet run');
  assert.equal(job.name, 'Post office and vet run');
  assert.equal(totalPieces(job), 9);
  assert.deepEqual(job.stops?.map((s) => [s.name, s.pieces]), [['the post office', ['parcel']], ['the vet', ['tortoise']]]);
  assert.equal(job.mission?.kind, 'stop');
  assert.equal(job.glue, 1);
  // Every hill and ripple ends before a stop's flat stretch begins, and before the depot.
  const features = [...route.hills, ...route.ripples].map(([from, to]) => [from, to] as const);
  for (const stop of job.stops ?? []) {
    for (const [from, to] of features) assert.ok(to <= stop.at - job.w - 150 || from >= stop.at + 100, `${stop.name}: ${from}-${to}`);
  }
  assert.ok(features.every(([from, to]) => from >= 500 && to <= route.length - 200));
  assert.ok((job.stops?.[0]?.at ?? 0) < (job.stops?.[1]?.at ?? 0));
  // Two stops after the same part of the road still get a stretch each.
  const twice = customLevel({ ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 1 }, { place: 'vet', piece: 'tortoise', after: 1 }] }).job.stops ?? [];
  assert.ok((twice[1]?.at ?? 0) - (twice[0]?.at ?? 0) >= SPEC.w + 250);
  assert.equal(customTitle({ ...SPEC, stops: [] }), 'Valley run');
});

void test('a level can carry a short name its author gave it, which a test drive does not prove', () => {
  const named = parseCustomSpec({ ...SPEC, name: '  Grandma’s   move! ' });
  assert.ok(named.ok);
  assert.equal(named.spec.name, 'Grandma’s move!');
  assert.equal(customTitle(named.spec), 'Grandma’s move!');
  assert.equal(customLevel(named.spec).job.name, 'Grandma’s move!');
  assert.deepEqual(unnamed(named.spec), SPEC);
  // An empty name leaves the made-up one, and Cyrillic is as good as Latin.
  const blank = parseCustomSpec({ ...SPEC, name: '   ' });
  assert.ok(blank.ok && !('name' in blank.spec));
  assert.equal(cleanLevelName('Переезд 2').ok, true);
  for (const bad of ['x'.repeat(LEVEL_NAME_MAX + 1), 'reddit.com/r/x', 'see: this', '<b>', '!!!', 42]) {
    assert.equal(cleanLevelName(bad).ok, false, String(bad));
    assert.equal(parseCustomSpec({ ...SPEC, name: bad }).ok, false, String(bad));
  }
});

void test('obstacles are checked, stay on their part of the road and never reach a stop', () => {
  const blocks: CustomObstacle[] = OBSTACLE_KINDS.map((kind, i) => ({ kind, part: i % 3, at: (i * 37) % 101 }));
  const parsed = parseCustomSpec({ ...SPEC, obstacles: blocks.map((o) => ({ ...o, note: 'x' })) });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.spec.obstacles, blocks);
  // A level from before obstacles reads back without them.
  const old = parseCustomSpec(SPEC);
  assert.ok(old.ok && !('obstacles' in old.spec));
  const bad: [string, unknown][] = [
    ['unknown kind', [{ kind: 'volcano', part: 0, at: 50 }]],
    ['part off the road', [{ kind: 'log', part: 3, at: 50 }]],
    ['past the end of its part', [{ kind: 'log', part: 0, at: 101 }]],
    ['not a list', { kind: 'log', part: 0, at: 50 }],
  ];
  for (const [what, obstacles] of bad) assert.equal(parseCustomSpec({ ...SPEC, obstacles }).ok, false, what);

  const { job, route } = customLevel({ ...SPEC, obstacles: blocks });
  assert.equal(route.obstacles.length, blocks.length);
  route.obstacles.forEach(([kind, at], i) => {
    const [start, end] = route.parts[blocks[i]?.part ?? 0] ?? [0, 0];
    assert.ok(at >= start && at + OBSTACLES[kind].length <= end + 60, `${kind} at ${at}`);
    for (const stop of job.stops ?? []) assert.ok(at + OBSTACLES[kind].length <= stop.at - job.w - 150 || at >= stop.at + 100, `${kind} by ${stop.name}`);
  });
  assert.match(route.description, /There are 20 obstacles on the way\.$/);
  // A spot picked on the map lands on the nearest part, and back at the same place.
  const [start, end] = route.parts[1] ?? [0, 0];
  assert.deepEqual(obstacleSpot(route.parts, start + (end - start) / 4), { part: 1, at: 25 });
  assert.equal(obstacleSpot(route.parts, 0).part, 0);
  assert.equal(obstacleSpot(route.parts, 1e6).part, 2);
  assert.equal(obstacleStart(route.parts, { kind: 'log', part: 1, at: 25 }), Math.round(start + (end - start) / 4 - 25));
});

void test('each obstacle changes the road smoothly and ends where it started', () => {
  for (const kind of OBSTACLE_KINDS) {
    const { length } = OBSTACLES[kind];
    assert.equal(obstacleHeight(kind, 0), 0, kind);
    assert.ok(Math.abs(obstacleHeight(kind, length - 0.001)) < 0.01, kind);
    for (let x = 0; x < length; x += 0.5) assert.ok(Math.abs(obstacleHeight(kind, x + 0.01) - obstacleHeight(kind, x)) < 0.02, `${kind} at ${x}`);
    assert.ok(OBSTACLES[kind].label && OBSTACLES[kind].does.endsWith('.') && OBSTACLES[kind].passing.endsWith('.'));
  }
  assert.ok(obstacleSpeed('stopsign', 20) < -4);
  assert.ok(obstacleSpeed('ice', 130) > 2);
  assert.equal(obstacleSpeed('log', 25), 0);
});

void test('a level sets its own seconds of each pedal, and an older level gets them from its road', () => {
  const parsed = parseCustomSpec({ ...SPEC, faster: 12, slower: 0 });
  assert.ok(parsed.ok);
  assert.deepEqual([parsed.spec.faster, parsed.spec.slower], [12, 0]);
  const set = customLevel(parsed.spec).job;
  assert.deepEqual([set.faster, set.slower], [12, 0]);
  const old = parseCustomSpec(SPEC);
  assert.ok(old.ok && !('faster' in old.spec) && !('slower' in old.spec));
  const { job, route } = customLevel(SPEC);
  assert.deepEqual({ faster: job.faster, slower: job.slower }, roadPedals(route.length));
  for (const bad of [-1, Infinity, 2.5, '5', null]) {
    assert.equal(parseCustomSpec({ ...SPEC, faster: bad }).ok, false, `faster ${String(bad)}`);
    assert.equal(parseCustomSpec({ ...SPEC, slower: bad }).ok, false, `slower ${String(bad)}`);
  }
});

void test('with time scoring off, the clock is worth nothing and a run claiming time points is refused', () => {
  if (TIME_SCORES) return;
  const { job } = customLevel(SPEC);
  assert.equal(clockWorth(job), 0);
  const clean = { delivered: 9, broken: 0, lost: 0, missed: 0, mission: true };
  assert.equal(parseCustomRun({ ...clean, points: 500, time: 50 }, job).ok, false);
  assert.equal(parseCustomRun({ ...clean, points: customMaximum(job) + 1 }, job).ok, false);
  assert.ok(parseCustomRun({ ...clean, points: customMaximum(job) }, job).ok);
});

void test('the clock counts in a run but never proves a level on its own', { skip: !TIME_SCORES && 'time scoring is off' }, () => {
  const { job } = customLevel(SPEC);
  const worth = clockWorth(job);
  const clean = { delivered: 9, broken: 0, lost: 0, missed: 0, mission: true };
  const fast = parseCustomRun({ ...clean, points: customMaximum(job) + worth, time: worth }, job);
  assert.ok(fast.ok);
  assert.equal(fast.run.time, worth);
  assert.equal(parseCustomRun({ ...clean, points: customMaximum(job) + worth + 1, time: worth }, job).ok, false);
  assert.equal(parseCustomRun({ ...clean, points: 100, time: worth + 1 }, job).ok, false);
  const need = Math.ceil(0.65 * customMaximum(job));
  assert.equal(provesLevel({ ...clean, points: need - 1 + worth, time: worth }, job), false, 'speed points are not load');
  assert.equal(provesLevel({ ...clean, points: need - worth, time: -worth }, job), true, 'a slow careful run still proves it');
  assert.equal(provesLevel({ ...clean, points: 0, time: -worth }, job), false);
});

void test('the player level has a slot of its own among the levels', () => {
  const { job } = customLevel(SPEC);
  setCustomJob(job);
  assert.equal(levelIndex(CUSTOM_LEVEL), CUSTOM_LEVEL);
  assert.equal(jobAt(CUSTOM_LEVEL), job);
  assert.equal(setOf(CUSTOM_LEVEL).id, 'player');
  assert.equal(stepLevel(CUSTOM_LEVEL, 1), CUSTOM_LEVEL);
  setCustomJob(null);
  assert.equal(jobAt(CUSTOM_LEVEL).name, jobAt(0).name);
});

void test('a run is checked against the level, and counts as a wreck or as proof by what happened', () => {
  const { job } = customLevel(SPEC);
  const clean = { delivered: 9, broken: 0, lost: 0, missed: 0, points: customMaximum(job), mission: true };
  const parsed = parseCustomRun(clean, job);
  assert.ok(parsed.ok);
  assert.equal(isWreck(parsed.run), false);
  assert.equal(provesLevel(parsed.run, job), true);
  assert.equal(parseCustomRun({ ...clean, delivered: 8 }, job).ok, false, 'the counts must add up');
  assert.equal(parseCustomRun({ ...clean, points: customMaximum(job) + 1 }, job).ok, false, 'no more points than the load is worth');
  assert.equal(parseCustomRun({ ...clean, mission: 'yes' }, job).ok, false);
  const lossy = { delivered: 7, broken: 1, lost: 1, missed: 0, points: 300, mission: true };
  assert.equal(isWreck(lossy), true);
  assert.equal(provesLevel(lossy, job), false, 'too few points');
  assert.equal(isWreck({ ...clean, mission: false }), true);
  assert.equal(provesLevel({ ...clean, mission: false }, job), false, 'the mission must be complete');
});

void test('a run counts as three stars when the game showed three and the score allows them', () => {
  const { job } = customLevel(SPEC);
  const clean = { delivered: 9, broken: 0, lost: 0, missed: 0, points: customMaximum(job), mission: true };
  const three = parseCustomRun({ ...clean, stars: 3 }, job);
  assert.ok(three.ok);
  assert.equal(three.run.stars, 3);
  assert.equal(threeStars(three.run, job), true);
  assert.equal(threeStars({ ...clean, stars: 2 }, job), false, 'the card showed two');
  assert.equal(threeStars({ ...clean, points: 10, stars: 3 }, job), false, 'too few points for three');
  assert.equal(threeStars({ ...clean, mission: false, stars: 3 }, job), false, 'a failed mission caps the stars');
  assert.equal(threeStars(clean, job), true, 'a game that sent no stars is judged by its score');
  assert.equal(parseCustomRun({ ...clean, stars: 4 }, job).ok, false);
  assert.equal(parseCustomRun({ ...clean, stars: 1.5 }, job).ok, false);
  const plain = parseCustomRun(clean, job);
  assert.ok(plain.ok);
  assert.equal(plain.run.stars, undefined);
});

const DRAFT_SPEC: CustomSpec = { v: 1, w: 300, h: 160, roof: false, glue: 0, cargo: [{ id: 'parcel', count: 3 }, { id: 'carton', count: 4 }], animals: [], stops: [{ place: 'post', piece: 'parcel', after: 0 }], road: ['bumps', 'hill'] };
const draft = (id: string, updated: number, spec: CustomSpec = DRAFT_SPEC): CustomDraft => ({ id, spec, updated });

void test('a draft may be unfinished, but a level to drive or publish may not', () => {
  const tooFew: CustomSpec = { ...DRAFT_SPEC, cargo: [], animals: [], stops: [] };
  assert.equal(parseCustomSpec(tooFew).ok, false);
  assert.equal(parseCustomSpec(tooFew, 'draft').ok, true);
  const nothingLeft: CustomSpec = { ...DRAFT_SPEC, cargo: [{ id: 'parcel', count: 4 }] };
  assert.equal(parseCustomSpec(nothingLeft).ok, false);
  assert.equal(parseCustomSpec(nothingLeft, 'draft').ok, true);
  // The shape is still checked: a draft can't carry something that isn't on the lists.
  assert.equal(parseCustomSpec({ ...DRAFT_SPEC, cargo: [{ id: 'piano', count: 1 }] }, 'draft').ok, false);
  assert.equal(customPieces(tooFew), 0);
});

void test('a draft is read with its id and time, and an unreadable one is left out', () => {
  assert.deepEqual(parseCustomDraft({ id: 'abcd1234', spec: DRAFT_SPEC, updated: 5 }), draft('abcd1234', 5));
  assert.equal(parseCustomDraft({ id: 'short', spec: DRAFT_SPEC, updated: 5 }), null);
  assert.equal(parseCustomDraft({ id: 'abcd1234', spec: DRAFT_SPEC, updated: -1 }), null);
  assert.equal(parseCustomDraft({ id: 'abcd1234', spec: { v: 2 }, updated: 5 }), null);
  assert.deepEqual(parseCustomDrafts([{ id: 'abcd1234', spec: DRAFT_SPEC, updated: 5 }, { id: 'nope' }, 'text']).map((d) => d.id), ['abcd1234']);
  assert.deepEqual(parseCustomDrafts('not a list'), []);
});

void test('drafts merge to their newest copies, without deleted ones, newest first and as many as there are', () => {
  const road: CustomSpec = { ...DRAFT_SPEC, road: ['mountain', 'valley'] };
  const merged = mergeDrafts([draft('aaaa1111', 10), draft('bbbb2222', 30)], [draft('aaaa1111', 20, road), draft('cccc3333', 5)], new Set(['cccc3333']));
  assert.deepEqual(merged.map((d) => [d.id, d.updated]), [['bbbb2222', 30], ['aaaa1111', 20]]);
  assert.deepEqual(merged[1]?.spec.road, ['mountain', 'valley']);
  const many = Array.from({ length: 60 }, (_, i) => draft(`d${String(i).padStart(7, '0')}`, i));
  const kept = mergeDrafts(many, []);
  assert.equal(kept.length, 60, 'a player can have as many drafts as they like');
  assert.equal(kept[0]?.updated, 59, 'the newest first');
});

void test('after a sync the browser keeps what changed while the request was out, and drops what another device deleted', () => {
  const sent = [draft('aaaa1111', 10), draft('bbbb2222', 10), draft('cccc3333', 10)];
  // While the request was out: a was changed, d was started, e was deleted here.
  const local = [draft('aaaa1111', 15), draft('bbbb2222', 10), draft('cccc3333', 10), draft('dddd4444', 12)];
  // The server: b was deleted on another device, e came from another device, c is unchanged.
  const answer = [draft('aaaa1111', 10), draft('cccc3333', 10), draft('eeee5555', 11)];
  const after = afterDraftSync(local, sent, answer, new Set(['eeee5555']));
  assert.deepEqual(after.map((d) => [d.id, d.updated]), [['aaaa1111', 15], ['dddd4444', 12], ['cccc3333', 10]]);
});

void test('a level can balance the pieces on board, within the steps the editor offers', () => {
  const balance = [{ id: 'carton', size: 125, weight: 200, strength: 50 }];
  const parsed = parseCustomSpec({ ...SPEC, balance: balance.map((b) => ({ ...b, note: 'x' })) });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.spec.balance, balance);
  // Balance that changes nothing, or is for a piece left at the warehouse, is dropped.
  const idle = parseCustomSpec({ ...SPEC, balance: [{ id: 'carton', size: 100, weight: 100, strength: 100 }, { id: 'rug', size: 75, weight: 100, strength: 100 }] });
  assert.ok(idle.ok && !('balance' in idle.spec));
  const bad: [string, unknown][] = [
    ['not a list', { id: 'carton' }],
    ['an unknown piece', [{ id: 'volcano', size: 125, weight: 100, strength: 100 }]],
    ['a non-positive size', [{ id: 'carton', size: 0, weight: 100, strength: 100 }]],
    ['an infinite weight', [{ id: 'carton', size: 100, weight: Infinity, strength: 100 }]],
    ['no strength', [{ id: 'carton', size: 100, weight: 200 }]],
    ['one piece twice', [...balance, ...balance]],
  ];
  for (const [what, value] of bad) assert.equal(parseCustomSpec({ ...SPEC, balance: value }).ok, false, what);

  const plain = customLevel(SPEC).job;
  const { job } = customLevel(parsed.spec);
  const scale = (j: typeof job) => j.cargo.find((c) => c.id === 'carton')?.scale ?? 0;
  assert.ok(Math.abs(scale(job) - scale(plain) * 1.25) < 1e-9);
  assert.ok(customMaximum(job) > customMaximum(plain), 'bigger pieces are worth more');
  const usual = { weight: 0.4, safeImpact: 4 } as Parameters<typeof balancedSettings>[0];
  assert.deepEqual(balancedSettings(usual, job, 'carton'), { weight: 0.8, safeImpact: 2 });
  assert.equal(balancedSettings(usual, job, 'parcel'), usual);
  assert.equal(balancedSettings(usual, plain, 'carton'), usual);
  assert.deepEqual(balanceHints(parsed.spec), ['The small cartons are bigger, heavier and easier to break than usual on this level.']);
  assert.deepEqual(balanceHints(SPEC), []);
});

void test('a draft remembers which published level it changes', () => {
  const draft = parseCustomDraft({ id: 'abcdefgh', spec: SPEC, updated: 5, of: 'abc123' });
  assert.equal(draft?.of, 'abc123');
  const other = parseCustomDraft({ id: 'abcdefgh', spec: SPEC, updated: 5, of: '<script>' });
  assert.ok(other && !('of' in other));
});

void test('a bed laid out by hand is checked, kept, and its fixtures stay inside the bed', () => {
  const layout = [{ kind: 'grip', at: 0 }, { kind: 'shelf', at: 100, high: 60 }, { kind: 'divider', at: 50 }] as const;
  const parsed = parseCustomSpec({ ...SPEC, layout });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.spec.layout, layout);
  const { job } = customLevel(parsed.spec);
  assert.equal(job.layout?.length, 3);
  for (const p of job.layout ?? []) {
    assert.ok(p.x - p.w / 2 >= 0 && p.x + p.w / 2 <= SPEC.w, `${p.kind} is inside the bed`);
    assert.ok(p.y + p.h / 2 <= SPEC.h, `${p.kind} is below the top of the bed`);
  }
  // An empty bed is a layout too: no fixtures at all, rather than the usual ones.
  const empty = parseCustomSpec({ ...SPEC, layout: [] });
  assert.ok(empty.ok);
  assert.deepEqual(customLevel(empty.spec).job.layout, []);
  // Without one, the level keeps the fixtures every player level gets.
  assert.equal(customLevel(SPEC).job.layout, undefined);
  const bad: unknown[] = [
    [{ kind: 'trapdoor', at: 10 }],
    [{ kind: 'grip', at: 120 }],
    [{ kind: 'shelf', at: 10 }],
  ];
  for (const b of bad) assert.equal(parseCustomSpec({ ...SPEC, layout: b }).ok, false);
});

void test('a level made before the other animals left still loads, with a kept animal in each one’s place', () => {
  const old = parseCustomSpec({
    ...SPEC,
    animals: ['rabbit', 'cat', 'elephant'],
    stops: [{ place: 'post', piece: 'parcel', after: 0 }, { place: 'vet', piece: 'rabbit', after: 1 }, { place: 'pond', piece: 'cat', after: 2 }],
    balance: [{ id: 'elephant', size: 110, weight: 100, strength: 100 }, { id: 'cat', size: 90, weight: 100, strength: 100 }],
  });
  assert.ok(old.ok);
  assert.deepEqual(old.spec.animals, ['tortoise', 'tortoise', 'crocodile']);
  // The rabbit's stop and the cat's are both for the tortoises now: the first one takes them.
  assert.deepEqual(old.spec.stops, [{ place: 'post', piece: 'parcel', after: 0 }, { place: 'vet', piece: 'tortoise', after: 1 }]);
  assert.deepEqual(old.spec.balance, [{ id: 'crocodile', size: 110, weight: 100, strength: 100 }, { id: 'tortoise', size: 90, weight: 100, strength: 100 }]);
  // The tortoise's own settings win over those of the rabbit it replaced.
  const both = parseCustomSpec({ ...SPEC, balance: [{ id: 'rabbit', size: 125, weight: 100, strength: 100 }, { id: 'tortoise', size: 75, weight: 100, strength: 100 }] });
  assert.ok(both.ok);
  assert.deepEqual(both.spec.balance, [{ id: 'tortoise', size: 75, weight: 100, strength: 100 }]);
  assert.equal(customLevel(old.spec).job.animals?.find((a) => a.shape === 'tortoise')?.count, 2);
});

void test('a player level can carry multiple large and special pieces', () => {
  const parsed = parseCustomSpec({ ...SPEC, cargo: [{ id: 'aquarium', count: 1 }, { id: 'glass', count: 2 }, { id: 'carton', count: 2 }], animals: ['crocodile', 'sheep'], stops: [] });
  assert.ok(parsed.ok);
  assert.ok(customLevel(parsed.spec).job.cargo.some((c) => c.id === 'aquarium'));
  assert.equal(parseCustomSpec({ ...SPEC, cargo: [{ id: 'aquarium', count: 2 }, { id: 'carton', count: 3 }], stops: [] }).ok, true);
});

void test('players see only the real Publish: the team tool that puts a draft in the New tab on one device is off', () => {
  // On the website a draft row showed that tool's upload arrow to every player. Pressing it kept
  // the level on their own device, so a player who meant to publish never sent it to the server.
  assert.equal(TEAM_LEVELS_IN_NEW, false);
});

void test('PUBLISH_WITHOUT_PROOF on: a whole draft publishes with no run, and a run that is sent must still prove it', () => {
  const spec: CustomSpec = { ...SPEC, cargo: [{ id: 'carton', count: 3 }, { id: 'medium', count: 2 }], stops: [], road: ['bumps', 'hill', 'valley'] };
  const { job } = customLevel(spec);
  const perfect = { delivered: totalPieces(job), broken: 0, lost: 0, missed: 0, points: customMaximum(job), mission: true };
  assert.deepEqual(publishProof(undefined, job, true), { ok: true, run: null });
  assert.deepEqual(publishProof(perfect, job, true), { ok: true, run: perfect });
  assert.equal(publishProof({ ...perfect, points: 0 }, job, true).ok, false);
  assert.equal(draftPublishable(spec, false, true), true, 'Publish shows on a draft that was never driven');
  assert.equal(draftPublishable({ ...spec, cargo: [], animals: [] }, false, true), false, 'a draft that is not a whole level gets no Publish');
});

void test('PUBLISH_WITHOUT_PROOF off: publishing needs a run with two stars and its mission complete, as before', () => {
  const { job } = customLevel(SPEC);
  const n = totalPieces(job);
  const perfect = { delivered: n, broken: 0, lost: 0, missed: 0, points: customMaximum(job), mission: true };
  assert.deepEqual(publishProof(undefined, job, false), { ok: false, error: 'The game sent no result.' });
  assert.deepEqual(publishProof({ ...perfect, mission: false }, job, false), { ok: false, error: 'Finish your level with its mission complete and two stars before you publish it.' });
  assert.deepEqual(publishProof({ ...perfect, points: 10 }, job, false), { ok: false, error: 'Finish your level with its mission complete and two stars before you publish it.' });
  assert.deepEqual(publishProof(perfect, job, false), { ok: true, run: perfect });
  assert.equal(draftPublishable(SPEC, false, false), false, 'no Publish before a test drive proves it');
  assert.equal(draftPublishable(SPEC, true, false), true);
});

void test('players publish only a level a test drive proved: the team switch that skips the proof is off', () => {
  // On, it is on for every player, so anyone could publish a level that cannot be finished.
  assert.equal(PUBLISH_WITHOUT_PROOF, false);
});

void test('the editor offers each picture once, and a level with a left-out kind still loads', async () => {
  const { ITEM_CATALOG } = await import('./items.ts');
  const shapes = EDITOR_KINDS.map((id) => ITEM_CATALOG.get(id)?.shape);
  assert.equal(new Set(shapes).size, shapes.length, 'no two kinds in the editor look the same');
  for (const left of ['medium', 'parcel', 'books', 'orchid', 'clock', 'flour', 'antique_lamp', 'mirror', 'bust']) assert.ok(!EDITOR_KINDS.includes(left), left);
  for (const kept of ['carton', 'plant', 'wardrobe', 'barrel', 'lamp', 'glass', 'statue', 'fallenbranch', 'trident']) assert.ok(EDITOR_KINDS.includes(kept), kept);
  assert.ok(CARGO_KINDS.includes('parcel') && CARGO_KINDS.includes('bust'), 'old levels with them still load');
});
