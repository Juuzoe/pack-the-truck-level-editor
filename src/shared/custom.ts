import { ANIMALS, ITEM_CATALOG, RETIRED_ANIMALS, itemBasePoints, type ItemSettings } from './items.ts';
import { clockWorth, loadPoints, roadPedals } from './clock.ts';
import { bonusOf, piecesOf, totalPieces, type CargoDef, type Fixture, type FixtureKind, type Job, type Passenger, type Stop } from './levels.ts';
import { OBSTACLES, isObstacleKind, type ObstacleKind } from './obstacles.ts';
import { isSceneName, type SceneName } from './scenes.ts';

/**
 * Player levels: deliveries built by players. A player picks a truck, a load, stops and a road
 * from fixed lists, drives it to prove it can be done, and publishes it. The description is a
 * small `CustomSpec`, checked here on both sides, and `customLevel` turns it into the same
 * `Job` and road the built-in levels use. The only free text is the name its author may give it
 * when they publish it, kept short and to letters, numbers and a few marks by `cleanLevelName`.
 */

/** One stretch of road. */
export type RoadPart = 'flat' | 'hill' | 'mountain' | 'valley' | 'bumps' | 'washboard';
export const ROAD_PARTS: Readonly<Record<RoadPart, { label: string; says: string }>> = {
  flat: { label: 'Flat road', says: 'a flat stretch' },
  hill: { label: 'Hill', says: 'a hill' },
  mountain: { label: 'Mountain', says: 'a mountain' },
  valley: { label: 'Valley', says: 'a valley' },
  bumps: { label: 'Bumps', says: 'a few bumps' },
  washboard: { label: 'Washboard', says: 'a washboard road' },
};

/** Where a stop can be: its name in a sentence and its in-world sign. */
export const PLACES: Readonly<Record<string, { name: string; sign: string }>> = {
  post: { name: 'the post office', sign: 'POST OFFICE' },
  bakery: { name: 'the bakery', sign: 'BAKERY' },
  school: { name: 'the school', sign: 'SCHOOL' },
  museum: { name: 'the museum', sign: 'MUSEUM' },
  vet: { name: 'the vet', sign: 'VET' },
  pond: { name: 'the pond', sign: 'POND' },
  market: { name: 'the market', sign: 'MARKET' },
};

/**
 * The cargo a player level can carry: every canonical object the game has, at its usual size.
 * Reading the catalogue keeps new objects available without a second allowlist.
 */
export const CARGO_KINDS: readonly string[] = [...ITEM_CATALOG.values()]
  .filter(d => !d.bonus && !ANIMALS.has(d.shape)).map(d => d.id);
/** Passenger ids come from the same catalogue as the cargo and their icons. */
export const ANIMAL_KINDS: readonly string[] = [...ITEM_CATALOG.values()]
  .filter(d => !d.bonus && ANIMALS.has(d.shape)).map(d => d.id);

/**
 * The fixtures a player can put in the bed, and each one's size in bed units. `y` is how high
 * its centre stands; a shelf and a canopy take their height from the author instead.
 */
export const FIXTURE_KINDS = ['grip', 'divider', 'shelf', 'canopy', 'step', 'ramp', 'arch'] as const satisfies readonly FixtureKind[];
const FIXTURE_SIZES: Record<FixtureKind, { w: number; h: number; y: number; angle?: number }> = {
  grip: { w: 90, h: 4, y: 2 },
  divider: { w: 8, h: 50, y: 25 },
  shelf: { w: 68, h: 7, y: 70 },
  canopy: { w: 86, h: 7, y: 95 },
  step: { w: 40, h: 22, y: 11 },
  ramp: { w: 55, h: 9, y: 7, angle: -0.17 },
  arch: { w: 36, h: 16, y: 8 },
};
/** A shelf or canopy stands this far up the bed, in percent of its height. */
export const FIXTURE_HIGH = [25, 85] as const;
export const FIXTURES_MOST = Number.MAX_SAFE_INTEGER;

/**
 * One fixture of a bed laid out by the author: its kind, where its middle is along the bed in
 * percent from the open back, and for a shelf or a canopy how high it is in percent of the bed.
 */
export type CustomFixture = { kind: FixtureKind; at: number; high?: number };

/** The bed's fixtures in the game's bed units: kept inside the bed and below the roof. */
export function customLayout(spec: Pick<CustomSpec, 'w' | 'h' | 'layout'>): Fixture[] {
  return (spec.layout ?? []).map((p) => {
    const size = FIXTURE_SIZES[p.kind];
    const w = Math.min(size.w, spec.w * 0.45);
    const h = p.kind === 'divider' ? Math.min(size.h, spec.h * 0.4) : size.h;
    const y = p.kind === 'shelf' || p.kind === 'canopy' ? Math.round((spec.h * (p.high ?? 50)) / 100) : p.kind === 'divider' ? h / 2 : size.y;
    const x = Math.min(spec.w - w / 2, Math.max(w / 2, (spec.w * p.at) / 100));
    return { kind: p.kind, x: Math.round(x), y, w, h, ...(size.angle ? { angle: size.angle } : {}) };
  });
}

export const CUSTOM_LIMITS = {
  w: [1, Number.MAX_SAFE_INTEGER],
  h: [1, Number.MAX_SAFE_INTEGER],
  glue: [0, Number.MAX_SAFE_INTEGER],
  /** Of one kind of cargo. */
  count: [1, Number.MAX_SAFE_INTEGER],
  /** Pieces in all, the animals included. */
  pieces: [1, Number.MAX_SAFE_INTEGER],
  stops: Number.MAX_SAFE_INTEGER,
  road: [1, Number.MAX_SAFE_INTEGER],
  /** Obstacles on the road in all. */
  obstacles: Number.MAX_SAFE_INTEGER,
  /** How far the workers at a stop reach, in bed units. */
  reach: 105,
} as const;

/** An obstacle on a part of the road: `at` is how far along the part its middle is, in percent. */
export type CustomObstacle = { kind: ObstacleKind; part: number; at: number };

/** What an author can change about a kind of piece on their level, in percent of its usual value. */
export const BALANCE_STEPS = {
  size: [75, 90, 100, 110, 125],
  weight: [50, 75, 100, 150, 200, 300],
  strength: [25, 50, 100, 200, 400],
} as const;
export type BalanceSide = keyof typeof BALANCE_STEPS;
export const BALANCE_SIDES = ['size', 'weight', 'strength'] as const satisfies readonly BalanceSide[];
/** One kind of piece, changed for this level only. */
export type CustomBalance = { id: string } & Record<BalanceSide, number>;
export const isUsual = (b: CustomBalance): boolean => BALANCE_SIDES.every((side) => b[side] === 100);

export type CustomStop = {
  /** A key of `PLACES`. */
  place: string;
  /** The kind of cargo or animal unloaded there. */
  piece: string;
  /** The stop stands after this part of the road, counted from 0. */
  after: number;
};

export type CustomSpec = {
  v: 1;
  /** Bed length and height in bed units (50 per metre). */
  w: number;
  h: number;
  roof: boolean;
  glue: number;
  cargo: { id: string; count: number }[];
  animals: string[];
  stops: CustomStop[];
  road: RoadPart[];
  /** Missing on levels made before there were obstacles. */
  obstacles?: CustomObstacle[];
  /** Seconds of each pedal. Without them the level gets what its road's length suggests. */
  faster?: number;
  slower?: number;
  /** Pieces that are not their usual size, weight or strength on this level. */
  balance?: CustomBalance[];
  /** The world it drives through. Without one it is the green hills. */
  scene?: SceneName;
  /** The name its author gave it. Without one the level is named after its stops or its road. */
  name?: string;
  /** The bed laid out by hand. Without it the bed has the fixtures a player level always gets. */
  layout?: CustomFixture[];
};

/** How long a level's name can be, in characters. */
export const LEVEL_NAME_MAX = 32;

/**
 * Checks a name a player typed for their level. Spaces are tidied, and an empty name is fine:
 * the level keeps the name made from what it is. Letters of any language, numbers and a few
 * marks are allowed, but no dots, slashes or colons, so a name can't be a link.
 */
export function cleanLevelName(input: unknown): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof input !== 'string') return { ok: false, error: 'The level name is not valid.' };
  const name = input.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!name) return { ok: true, name };
  if ([...name].length > LEVEL_NAME_MAX) return { ok: false, error: `A level name has ${LEVEL_NAME_MAX} characters at most.` };
  if (!/^[\p{L}\p{M}\p{N} '’!?,&-]+$/u.test(name)) return { ok: false, error: 'A level name can only have letters, numbers, spaces, apostrophes, hyphens, commas, ampersands, and question or exclamation marks.' };
  if (!/[\p{L}\p{N}]/u.test(name)) return { ok: false, error: 'A level name needs at least one letter or number.' };
  return { ok: true, name };
}

/** The level without its name: a test drive proves the level, whatever it is called. */
export function unnamed(spec: CustomSpec): CustomSpec {
  const { name: _name, ...rest } = spec;
  return rest;
}

/** What a test drive proves: the level without its name and its world, which change nothing about the drive. */
export function proven(spec: CustomSpec): CustomSpec {
  const { name: _name, scene: _scene, ...rest } = spec;
  return rest;
}

/** The road of a player level, in the shape road.ts uses for the built-in ones. */
export type CustomRoute = {
  name: string;
  description: string;
  hills: [number, number, number, number][];
  ripples: [number, number, number, number][];
  slow: number[];
  length: number;
  /** Where each part of the road starts and ends. */
  parts: [number, number][];
  /** Each obstacle of the spec, in the same order, and where it starts. */
  obstacles: [ObstacleKind, number][];
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const isRoadPart = (v: unknown): v is RoadPart => typeof v === 'string' && Object.hasOwn(ROAD_PARTS, v);
const isCargoKind = (v: unknown): v is string => typeof v === 'string' && (CARGO_KINDS as readonly string[]).includes(v);
const isAnimalKind = (v: unknown): v is string => typeof v === 'string' && (ANIMAL_KINDS as readonly string[]).includes(v);
/** An animal the game no longer has becomes the one that took its place; anything else stays as it is. */
const current = (v: unknown): unknown => (typeof v === 'string' && Object.hasOwn(RETIRED_ANIMALS, v) ? RETIRED_ANIMALS[v] : v);
const retired = (v: unknown): boolean => typeof v === 'string' && Object.hasOwn(RETIRED_ANIMALS, v);

/**
 * Reads a level description from the network or from storage. Everything is checked against
 * the lists and limits above, and the result is rebuilt field by field, so nothing unknown
 * rides along. A `draft` is a level still being built: it may have no pieces,
 * or nothing left for the depot, which the editor shows as the thing to fix.
 */
export function parseCustomSpec(input: unknown, rules: 'level' | 'draft' = 'level'): { ok: true; spec: CustomSpec } | { ok: false; error: string } {
  const finished = rules === 'level';
  const no = (error: string) => ({ ok: false as const, error });
  const L = CUSTOM_LIMITS;
  if (!isRecord(input) || input.v !== 1) return no('This is not a player level.');
  const { w, h, roof, glue, cargo, animals, stops, road } = input;
  if (!isInt(w, L.w[0], L.w[1]) || !isInt(h, L.h[0], L.h[1])) return no('The truck is too small or too big.');
  if (typeof roof !== 'boolean' || !isInt(glue, L.glue[0], L.glue[1])) return no('The truck settings are not valid.');
  if (!Array.isArray(cargo) || !Array.isArray(animals) || !Array.isArray(stops) || !Array.isArray(road)) return no('This is not a player level.');

  const load: CustomSpec['cargo'] = [];
  for (const row of cargo) {
    if (!isRecord(row) || !isCargoKind(row.id) || !isInt(row.count, L.count[0], L.count[1])) return no('A kind of cargo is not valid.');
    if (load.some((c) => c.id === row.id)) return no('A kind of cargo is listed twice.');
    load.push({ id: row.id, count: row.count });
  }
  const riders: string[] = [];
  for (const raw of animals) {
    const a = current(raw);
    if (!isAnimalKind(a)) return no('An animal is not valid.');
    riders.push(a);
  }
  const pieces = load.reduce((n, c) => n + c.count, 0) + riders.length;
  if (!Number.isSafeInteger(pieces) || (finished && pieces < 1)) return no('Add at least one piece to the delivery.');

  const way: RoadPart[] = [];
  for (const part of road) {
    if (!isRoadPart(part)) return no('A part of the road is not valid.');
    way.push(part);
  }
  if (!way.length) return no('Add at least one part to the road.');

  const calls: CustomStop[] = [];
  for (const s of stops) {
    if (!isRecord(s) || typeof s.place !== 'string' || !Object.hasOwn(PLACES, s.place) || typeof s.piece !== 'string') return no('A stop is not valid.');
    if (!isInt(s.after, 0, way.length - 1)) return no('A stop is not on the road.');
    const piece = current(s.piece) as string;
    if (!load.some((c) => c.id === piece) && !riders.includes(piece)) return no('A stop asks for cargo the truck does not carry.');
    // Two retired animals with stops of their own can now be the same animal: the first stop takes them.
    if (retired(s.piece) && calls.some((c) => c.piece === piece)) continue;
    if (calls.some((c) => c.place === s.place || c.piece === piece)) return no('Two stops are the same place or ask for the same cargo.');
    const last = calls.at(-1);
    if (last && s.after < last.after) return no('The stops are out of order.');
    calls.push({ place: s.place, piece, after: s.after });
  }
  // Something has to ride on to the depot.
  if (finished && calls.length && pieces - calls.reduce((n, s) => n + (load.find((c) => c.id === s.piece)?.count ?? riders.filter(a => a === s.piece).length), 0) < 1) return no('Leave at least one piece for the depot.');

  const blocks: CustomObstacle[] = [];
  const obstacles = input.obstacles ?? [];
  if (!Array.isArray(obstacles)) return no('The obstacles are not valid.');
  for (const o of obstacles) {
    if (!isRecord(o) || !isObstacleKind(o.kind) || !isInt(o.part, 0, way.length - 1) || !isInt(o.at, 0, 100)) return no('An obstacle is not valid.');
    blocks.push({ kind: o.kind, part: o.part, at: o.at });
  }
  const { faster, slower } = input;
  const isSeconds = (v: unknown): v is number | undefined => v === undefined || isInt(v, 0, Number.MAX_SAFE_INTEGER);
  if (!isSeconds(faster) || !isSeconds(slower)) return no('The pedal times are not valid.');

  const tuned: CustomBalance[] = [];
  const balance = input.balance ?? [];
  if (!Array.isArray(balance) || balance.length > CARGO_KINDS.length + ANIMAL_KINDS.length) return no('The balance is not valid.');
  for (const b of balance) {
    const id = isRecord(b) ? current(b.id) : undefined;
    if (!isRecord(b) || (!isCargoKind(id) && !isAnimalKind(id))) return no('The balance is not valid.');
    const { size, weight, strength } = b;
    const allowed = (_side: BalanceSide, v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
    if (!allowed('size', size) || !allowed('weight', weight) || !allowed('strength', strength)) return no('The balance is not valid.');
    // A retired animal's settings give way to those of the animal that took its place.
    if (retired(b.id) && (tuned.some((t) => t.id === id) || balance.some((o) => isRecord(o) && o.id === id))) continue;
    if (tuned.some((t) => t.id === id)) return no('A piece is balanced twice.');
    const entry = { id, size, weight, strength };
    // Balance for a piece that is not on board, or that changes nothing, says nothing.
    if (!isUsual(entry) && (load.some((c) => c.id === entry.id) || riders.includes(entry.id))) tuned.push(entry);
  }
  const bed: CustomFixture[] = [];
  const layout = input.layout;
  if (layout !== undefined) {
    if (!Array.isArray(layout)) return no('The bed fixtures are not valid.');
    for (const p of layout) {
      if (!isRecord(p) || !(FIXTURE_KINDS as readonly unknown[]).includes(p.kind) || !isInt(p.at, 0, 100)) return no('A fixture in the bed is not valid.');
      const kind = p.kind as FixtureKind;
      const raised = kind === 'shelf' || kind === 'canopy';
      if (raised && !isInt(p.high, FIXTURE_HIGH[0], FIXTURE_HIGH[1])) return no('A shelf in the bed is not valid.');
      bed.push({ kind, at: p.at, ...(raised ? { high: p.high as number } : {}) });
    }
  }
  const { scene } = input;
  if (scene !== undefined && !isSceneName(scene)) return no('The world is not one the game has.');
  const named = input.name === undefined ? { ok: true as const, name: '' } : cleanLevelName(input.name);
  if (!named.ok) return no(named.error);
  return {
    ok: true,
    spec: {
      v: 1, w, h, roof, glue, cargo: load, animals: riders, stops: calls, road: way,
      ...(blocks.length ? { obstacles: blocks } : {}),
      ...(faster === undefined ? {} : { faster }),
      ...(slower === undefined ? {} : { slower }),
      ...(tuned.length ? { balance: tuned } : {}),
      // The green hills are what a level without a world gets, so they are not written down.
      ...(scene && scene !== 'meadow' ? { scene } : {}),
      ...(named.name ? { name: named.name } : {}),
      ...(layout !== undefined ? { layout: bed } : {}),
    },
  };
}

/**
 * A level the player is still building. Drafts live in the browser, and on the server under the
 * player's name when the server knows who they are, so they follow the player to other devices.
 * `updated` is when the draft last changed, in milliseconds: the newest copy of a draft wins.
 */
export type CustomDraft = {
  id: string;
  spec: CustomSpec;
  updated: number;
  /** The published level this draft changes: publishing the draft replaces that level. */
  of?: string;
};

/** The id of a published level. */
export const isCustomId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{6,16}$/.test(v);

/** A player can start a new draft while they have fewer than this many. */
export const MAX_DRAFTS = 5;
/**
 * The most drafts kept for one player. It is above `MAX_DRAFTS` so the drafts of players who
 * made more before the limit came down are kept until they delete them.
 */
export const DRAFTS_KEPT = 12;

/**
 * A tool for the team while levels are being made, not a feature for players: each draft that
 * is a whole level gets a button that puts it in the New tab of the levels, in this browser
 * only, with no server and no test drive. It is never on in the Reddit post (see
 * `teamLevelsOn`). Off for release: on the website its upload arrow looked like publishing to
 * players, and pressing it kept their level on their own device.
 */
export const TEAM_LEVELS_IN_NEW = false;

export const isDraftId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{8,16}$/.test(v);

/** Reads a draft from the network or from storage, or null when it is not one. */
export function parseCustomDraft(input: unknown): CustomDraft | null {
  if (!isRecord(input) || !isDraftId(input.id) || !isInt(input.updated, 0, Number.MAX_SAFE_INTEGER)) return null;
  const parsed = parseCustomSpec(input.spec, 'draft');
  return parsed.ok ? { id: input.id, spec: parsed.spec, updated: input.updated, ...(isCustomId(input.of) ? { of: input.of } : {}) } : null;
}

/** Reads a list of drafts, leaving out any that can't be read. */
export const parseCustomDrafts = (input: unknown): CustomDraft[] =>
  Array.isArray(input) ? input.flatMap((d) => parseCustomDraft(d) ?? []) : [];

/**
 * Puts sets of drafts together: each draft once in its newest version, none that was deleted,
 * newest first, and no more than `DRAFTS_KEPT`.
 */
export function mergeDrafts(a: readonly CustomDraft[], b: readonly CustomDraft[], gone: ReadonlySet<string> = new Set()): CustomDraft[] {
  const byId = new Map<string, CustomDraft>();
  for (const draft of [...a, ...b]) {
    if (gone.has(draft.id)) continue;
    const had = byId.get(draft.id);
    if (!had || draft.updated > had.updated) byId.set(draft.id, draft);
  }
  return [...byId.values()].sort((x, y) => y.updated - x.updated).slice(0, DRAFTS_KEPT);
}

/**
 * The browser's drafts once the server has answered a sync. The answer is the server's whole
 * list. A draft that was sent and is missing from it was deleted on another device, so it goes,
 * unless it changed while the request was out. Drafts made or deleted in the meantime count too.
 */
export function afterDraftSync(local: readonly CustomDraft[], sent: readonly CustomDraft[], answer: readonly CustomDraft[], goneSince: ReadonlySet<string>): CustomDraft[] {
  const sentAt = new Map(sent.map((d) => [d.id, d.updated]));
  const answered = new Set(answer.map((d) => d.id));
  const kept = local.filter((d) => answered.has(d.id) || sentAt.get(d.id) !== d.updated);
  return mergeDrafts(kept, answer, goneSince);
}

/** How many pieces a level carries, its animals included. */
export const customPieces = (spec: CustomSpec): number => spec.cargo.reduce((n, c) => n + c.count, 0) + spec.animals.length;

const listed =(names: string[]) => names.reduce((said, name, i, all) => (i === 0 ? name : `${said}${i === all.length - 1 ? ' and ' : ', '}${name}`), '');
const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

/**
 * A level's name: the one its author gave it, or one made from what it is, "Bakery and school
 * run", or "Mountain run" with no stops.
 */
export function customTitle(spec: CustomSpec): string {
  if (spec.name) return spec.name;
  const places = spec.stops.map((s) => (PLACES[s.place]?.name ?? 'the stop').replace(/^the /, ''));
  if (places.length) return `${cap(listed(places))} run`;
  const rough = (['mountain', 'washboard', 'valley', 'hill', 'bumps'] as const).find((p) => spec.road.includes(p));
  return `${cap(rough ? ROAD_PARTS[rough].label : 'Flat road')} run`;
}

/** Lengths of each part of the road, and the hills or ripples it adds from `x` on. */
function addPart(route: CustomRoute, part: RoadPart, x: number): number {
  if (part === 'hill') route.hills.push([x, x + 700, 60, 0.45]);
  else if (part === 'mountain') route.hills.push([x, x + 1000, 120, 0.45]);
  else if (part === 'valley') route.hills.push([x, x + 700, -60, 0.5]);
  else if (part === 'bumps') route.ripples.push([x, x + 600, 16, 4]);
  else if (part === 'washboard') route.ripples.push([x, x + 900, 24, 5]);
  return part === 'flat' ? 400 : part === 'mountain' ? 1000 : part === 'washboard' ? 900 : part === 'bumps' ? 600 : 700;
}

/**
 * Where an obstacle starts on the road. It stays whole on its part and the short gap after it,
 * so it never reaches the flat stretch of a stop: one placed at an end is moved in until it fits.
 */
export function obstacleStart(parts: readonly [number, number][], o: CustomObstacle): number {
  const [start, end] = parts[o.part] ?? parts.at(-1) ?? [520, 920];
  const length = OBSTACLES[o.kind].length;
  const room = end + 60 - start;
  const middle = length >= room ? start + room / 2 : Math.min(Math.max(start + ((end - start) * o.at) / 100, start + length / 2), end + 60 - length / 2);
  return Math.round(middle - length / 2);
}

/** The part of the road and the place along it for an obstacle whose middle is meant to be at `x`. */
export function obstacleSpot(parts: readonly [number, number][], x: number): { part: number; at: number } {
  let best = 0;
  let gap = Infinity;
  parts.forEach(([start, end], i) => {
    const d = x < start ? start - x : x > end + 60 ? x - end - 60 : 0;
    if (d < gap) {
      gap = d;
      best = i;
    }
  });
  const [start, end] = parts[best] ?? [0, 1];
  return { part: best, at: Math.round(Math.min(100, Math.max(0, ((x - start) / Math.max(1, end - start)) * 100))) };
}

/**
 * The job and the road of a player level. The road is its parts end to end from a flat start;
 * after a part with a stop comes a flat stretch as long as the truck, with the stop line at
 * its far end, and the depot stands on flat ground past the last part.
 */
export function customLevel(spec: CustomSpec, name = customTitle(spec)): { job: Job; route: CustomRoute } {
  const def = (id: string): CargoDef => {
    const found = ITEM_CATALOG.get(id);
    if (!found) throw new Error(`Unknown piece in a player level: ${id}`);
    return found;
  };
  const tuned = new Map((spec.balance ?? []).map((b) => [b.id, b]));
  // A changed size is a changed scale, which the points follow; weight and strength go with the job.
  const scaleOf = (id: string, scale: number) => (scale * (tuned.get(id)?.size ?? 100)) / 100;
  const cargo: CargoDef[] = spec.cargo.map((c) => {
    const d = def(c.id);
    return { ...d, scale: scaleOf(c.id, d.scale), limit: c.count };
  });
  const animalCounts = new Map<string, number>();
  for (const id of spec.animals) animalCounts.set(id, (animalCounts.get(id) ?? 0) + 1);
  const animals: Passenger[] = [...animalCounts].map(([id,count]) => {
    const d = def(id);
    return { shape: d.shape, label: cap(d.single), scale: scaleOf(id, d.scale), mass: d.mass, count };
  });

  const blocks = spec.obstacles ?? [];
  const along = blocks.length ? ` There ${blocks.length === 1 ? 'is 1 obstacle' : `are ${blocks.length} obstacles`} on the way.` : '';
  const route: CustomRoute = { name: `${name} road`, description: `${cap(listed(spec.road.map((p) => ROAD_PARTS[p].says)))}.${along}`, hills: [], ripples: [], slow: [], length: 0, parts: [], obstacles: [] };
  const stops: Stop[] = [];
  let x = 520;
  spec.road.forEach((part, i) => {
    const start = x;
    x += addPart(route, part, x);
    route.parts.push([start, x]);
    x += 60;
    for (const s of spec.stops.filter((c) => c.after === i)) {
      const place = PLACES[s.place] ?? { name: 'the stop', sign: 'STOP' };
      const at = x + spec.w + 160;
      stops.push({ at, name: place.name, sign: place.sign, pieces: [s.piece], reach: CUSTOM_LIMITS.reach });
      x = at + 120;
    }
  });
  route.length = x + 240;
  route.obstacles = blocks.map((o) => [o.kind, obstacleStart(route.parts, o)]);

  const names = stops.map((s) => s.name);
  const pedals = roadPedals(route.length);
  const job: Job = {
    name,
    w: spec.w,
    h: spec.h,
    faster: spec.faster ?? pedals.faster,
    slower: spec.slower ?? pedals.slower,
    scene: spec.scene ?? 'meadow',
    ...(spec.roof ? { roof: true } : {}),
    ...(spec.layout ? { layout: customLayout(spec) } : {}),
    ...(spec.glue ? { glue: spec.glue } : {}),
    ...(animals.length ? { animals } : {}),
    ...(tuned.size ? { balance: Object.fromEntries([...tuned].map(([id, b]) => [id, { weight: b.weight / 100, strength: b.strength / 100 }])) } : {}),
    ...(stops.length
      ? {
          stops,
          mission: {
            kind: 'stop' as const,
            goal: `Mission: unload at ${listed(names)}${names.length > 1 ? ', in that order' : ''}.`,
            chip: names.length > 1 ? `Mission: serve all ${names.length} stops` : `Mission: unload at ${names[0] ?? 'the stop'}`,
            done: `Mission complete: ${listed(names)} got ${names.length > 1 ? 'their deliveries' : 'its delivery'}.`,
            failed: 'Mission failed: a stop did not get its whole delivery.',
          },
        }
      : {}),
    cargo,
  };
  return { job, route };
}

/** A piece's settings on a level, with the level's own balance on top of the game's. */
export function balancedSettings(settings: ItemSettings, job: Pick<Job, 'balance'>, id: string): ItemSettings {
  const b = job.balance?.[id];
  // A tougher piece takes a faster hit to break.
  return b ? { ...settings, weight: settings.weight * b.weight, safeImpact: Math.min(50, settings.safeImpact * b.strength) } : settings;
}

/** What is unusual about a level's pieces, a sentence for each, so nobody is caught out by it. */
export function balanceHints(spec: CustomSpec): string[] {
  return (spec.balance ?? []).flatMap((b) => {
    const d = ITEM_CATALOG.get(b.id);
    if (!d) return [];
    const words = [
      b.size > 100 ? 'bigger' : b.size < 100 ? 'smaller' : '',
      b.weight > 100 ? 'heavier' : b.weight < 100 ? 'lighter' : '',
      b.strength > 100 ? 'tougher' : b.strength < 100 ? 'easier to break' : '',
    ].filter(Boolean);
    const many = (spec.cargo.find((c) => c.id === b.id)?.count ?? spec.animals.filter(id => id === b.id).length) > 1;
    return words.length ? [`The ${many ? d.name.toLowerCase() : d.single} ${many ? 'are' : 'is'} ${listed(words)} than usual on this level.`] : [];
  });
}

/**
 * A finished run of a player level, as the game reports it. `stars` is what the result card
 * showed; games from before it was sent leave it out.
 */
export type CustomRun = { delivered: number; broken: number; lost: number; missed: number; points: number; mission: boolean; time?: number; stars?: number };

/** The share of the required load each star asks for, as the result card counts them. */
export const STAR_SHARES = [0.35, 0.65, 0.9] as const;

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Checks a reported run against the level: the counts add up and the score is one it can give. */
export function parseCustomRun(input: unknown, job: Job): { ok: true; run: CustomRun } | { ok: false; error: string } {
  if (!isRecord(input)) return { ok: false, error: 'The game sent no result.' };
  const { delivered, broken, lost, points, mission } = input;
  const missed = input.missed ?? 0;
  const time = input.time ?? 0;
  if (!isCount(delivered) || !isCount(broken) || !isCount(lost) || !isCount(missed) || !isCount(points) || typeof mission !== 'boolean') {
    return { ok: false, error: 'The result is not valid.' };
  }
  const worth = clockWorth(job);
  if (typeof time !== 'number' || !Number.isInteger(time) || Math.abs(time) > worth) return { ok: false, error: 'The result is not valid.' };
  if (delivered + broken + lost + missed !== totalPieces(job)) return { ok: false, error: 'The result does not add up to this delivery’s pieces.' };
  if (loadPoints(points, time) > customMaximum(job)) return { ok: false, error: 'The score is higher than this delivery is worth.' };
  const { stars } = input;
  if (stars !== undefined && (!isCount(stars) || stars > 3)) return { ok: false, error: 'The result is not valid.' };
  return { ok: true, run: { delivered, broken, lost, missed, points, mission, ...(time ? { time } : {}), ...(stars === undefined ? {} : { stars }) } };
}

/** Everything a level's load is worth, the bonus piece included. */
export const customMaximum = (job: Job): number => piecesOf(job).reduce((sum, d) => sum + d.limit * itemBasePoints(d), 0);

/** The same without the bonus: what the stars count against. */
export const customRequired = (job: Job): number => customMaximum(job) - itemBasePoints(bonusOf(job));

/** A run that lost, broke or missed something, or failed its mission: one more wreck for the author. */
export const isWreck = (run: CustomRun): boolean => run.broken + run.lost + run.missed > 0 || !run.mission;

/**
 * Whether a run proves the level can be done, which publishing asks of its author: the
 * mission complete, and two stars' worth of the load delivered, whatever the clock said.
 */
export const provesLevel = (run: CustomRun, job: Job): boolean => run.mission && loadPoints(run.points, run.time ?? 0) >= STAR_SHARES[1] * customRequired(job);

/**
 * A switch for the team while levels are being made, to be scrapped after the hackathon. On, every
 * draft that is a whole level gets Publish in its row at once, with no test drive, and the server
 * takes a level without its author's run. Off for release: it is on for every player, not only
 * the team, so anyone could publish a level that cannot be finished. Off, publishing needs a run
 * of the level with two stars and its mission complete.
 */
export const PUBLISH_WITHOUT_PROOF = false;

const UNPROVEN = 'Finish your level with its mission complete and two stars before you publish it.';

/**
 * Checks the author's run sent with a level to publish: it must prove the level. With
 * `withoutProof`, a level may also come with no run at all.
 */
export function publishProof(sent: unknown, job: Job, withoutProof = PUBLISH_WITHOUT_PROOF): { ok: true; run: CustomRun | null } | { ok: false; error: string } {
  if (withoutProof && sent === undefined) return { ok: true, run: null };
  const proof = parseCustomRun(sent, job);
  if (!proof.ok) return proof;
  return provesLevel(proof.run, job) ? { ok: true, run: proof.run } : { ok: false, error: UNPROVEN };
}

/**
 * Whether a draft's row offers Publish: the draft is a whole level, and a test drive proved it
 * or `withoutProof` lets it go without one.
 */
export const draftPublishable = (spec: unknown, proven: boolean, withoutProof = PUBLISH_WITHOUT_PROOF): boolean => parseCustomSpec(spec).ok && (withoutProof || proven);

/**
 * Whether a run got three stars. The game says how many it showed, and the score has to allow
 * three: the mission complete and the load worth the third star, so a run can't claim them. A
 * game that sent no stars is judged by its score alone, which counts a bonus piece in.
 */
export const threeStars = (run: CustomRun, job: Job): boolean =>
  (run.stars === undefined || run.stars === 3) && run.mission && loadPoints(run.points, run.time ?? 0) >= STAR_SHARES[2] * customRequired(job);
