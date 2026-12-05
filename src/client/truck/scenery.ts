import type { Painter } from './painter';
import type { Vec } from './core';
import { INK } from './ink-art';
import { FRAMES, type Frame } from './art/world-frames';
import type { Biome, Critter, Landmark } from './biomes';

/**
 * The life in the background: a meadow behind the road with trees and buildings on it, a
 * fence, things and small animals in the field in front, a hot-air balloon and some birds.
 * The trees, the houses, the field and its animals are pictures from the art sheet; the farm,
 * the water tower and the house on moving day are drawn here. Everything moves slowly on its
 * own clock, so the picture is alive while packing as well as on the road. A `clock` of 0
 * stills it all, for reduced motion.
 */

/** Where the roadside scenery goes in this frame's picture. */
export type Scenery = {
  /** The road's height under the truck, on screen. The scenery stands behind it. */
  base: number;
  /** The scale the delivery is built at (`f`), which sets where the buildings stand. */
  scale: number;
  /** How far the camera has pulled back or closed in: the scenery shrinks and grows with the truck. */
  zoom: number;
  /** Bumper to open back while packing: the scenery there stands either side, never behind the load. */
  clear: [number, number];
  /** The top of the packing area while packing: the balloon keeps out of the area below it. */
  top: number;
  /** The free width left and right of the truck on the packing screen, kept for the drive. */
  room: [number, number];
  /** The depot on screen once it is near, and its size: the scenery fades out around it. */
  depot?: { x: number; size: number };
  /** The country this delivery drives through. */
  biome: Biome;
};

const PAPER = '#fff4df';
const CORAL = '#ff7b5c';
const SUN = '#ffcb47';
const GLASS = '#bfe7f3';
const WOOD = '#c48d55';
const SLATE = '#5b5563';
const HAY = '#f1c75b';
const STRAW = '#c99a36';
const CARTON = '#d9a15c';

type Pt = [number, number];

function shape(P: Painter, pts: Pt[], fill: string, width = 1.6, edge: string = INK): void {
  P.poly(
    pts.map(([x, y]) => ({ x, y })),
    fill,
    edge,
    width
  );
}

/** A wall, door or window: a rectangle with an ink edge. */
function box(P: Painter, x: number, y: number, w: number, h: number, fill: string, width = 1.4): void {
  shape(
    P,
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    fill,
    width
  );
}

/** Smoke from a chimney top at (x, y): four puffs rising and thinning, one every 0.7 s. */
function smoke(P: Painter, x: number, y: number, clock: number): void {
  const alpha = P.alpha;
  for (let k = 0; k < 4; k++) {
    const t = (clock / 2800 + k / 4) % 1;
    P.alpha = alpha * 0.85 * (1 - t);
    P.circle(x + t * 12, y - 4 - t * 38, 3.5 + t * 6, '#ffffff');
  }
  P.alpha = alpha;
}

function barn(P: Painter): void {
  // The silo first, so the barn's roof overlaps it.
  box(P, 14, -62, 17, 62, '#dfe8ea', 1.6);
  P.ellipse(22.5, -62, 8.5, 6, '#b8c9cd', INK, 1.4);
  P.line(14, -44, 31, -44, '#b8c9cd', 1.4);
  P.line(14, -24, 31, -24, '#b8c9cd', 1.4);
  box(P, -34, -40, 50, 40, '#e2574c', 1.6);
  shape(P, [
    [-37, -39],
    [-30, -53],
    [-9, -62],
    [12, -53],
    [19, -39],
  ], '#b94a40');
  box(P, -20, -26, 22, 26, PAPER, 1.3);
  P.line(-19, -25, 1, -1, '#e2574c', 2);
  P.line(1, -25, -19, -1, '#e2574c', 2);
  box(P, -13, -51, 8, 7, PAPER, 1.1);
}

function windmill(P: Painter, clock: number): void {
  shape(P, [
    [-13, 0],
    [13, 0],
    [7.5, -60],
    [-7.5, -60],
  ], PAPER);
  box(P, -4, -13, 8, 13, WOOD, 1.1);
  P.circle(0, -38, 3.2, GLASS, INK, 1.1);
  shape(P, [
    [-10, -58],
    [10, -58],
    [6, -67],
    [0, -71],
    [-6, -67],
  ], CORAL);
  // The sails turn once every eight seconds.
  const hub = { x: 0, y: -63 };
  for (let b = 0; b < 4; b++) {
    const a = clock * 0.00079 + (b * Math.PI) / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const at = (r: number, side: number): Pt => [hub.x + dx * r - dy * side, hub.y + dy * r + dx * side];
    P.line(hub.x, hub.y, hub.x + dx * 42, hub.y + dy * 42, INK, 1.4);
    shape(P, [at(8, 1.5), at(42, 1.5), at(42, 10), at(8, 10)], '#fffaf1', 1.1);
    const [mx, my] = at(25, 1.5);
    const [nx, ny] = at(25, 10);
    P.line(mx, my, nx, ny, '#d8c4a0', 0.9);
  }
  P.circle(hub.x, hub.y, 3.4, SUN, INK, 1.2);
}

function waterTower(P: Painter): void {
  P.line(-15, 0, -11, -58, INK, 2.2);
  P.line(15, 0, 11, -58, INK, 2.2);
  P.line(-13, -18, 13, -38, INK, 1.2);
  P.line(13, -18, -13, -38, INK, 1.2);
  P.rect(-21, -88, 42, 31, INK, 7);
  P.rect(-19.5, -86.5, 39, 28, PAPER, 6);
  P.rect(-19.5, -78, 39, 8, CORAL);
  shape(P, [
    [-23, -87],
    [0, -101],
    [23, -87],
  ], SLATE);
}

/** A house on moving day: cartons are stacked by the door. */
function movingDay(P: Painter): void {
  box(P, -30, -64, 44, 64, '#ffe2a8', 1.6);
  shape(P, [
    [-34, -63],
    [-8, -84],
    [18, -63],
  ], SLATE);
  box(P, -13, -22, 11, 22, CORAL, 1.2);
  box(P, -25, -54, 10, 10, GLASS, 1.1);
  box(P, -1, -54, 10, 10, GLASS, 1.1);
  box(P, -25, -31, 9, 10, GLASS, 1.1);
  box(P, 15, -15, 16, 15, CARTON, 1.2);
  box(P, 19, -27, 12, 12, CARTON, 1.2);
  box(P, 30, -11, 11, 11, CARTON, 1.2);
  P.line(23, -15, 23, -9, PAPER, 2);
  P.line(25, -27, 25, -22, PAPER, 2);
}

/** Two hay bales and a scarecrow. */
function hayField(P: Painter): void {
  P.rect(-34, -21, 27, 21, INK, 5);
  P.rect(-32.5, -19.5, 24, 18, HAY, 4);
  P.line(-25, -19, -25, -2, STRAW, 1.2);
  P.line(-16, -19, -16, -2, STRAW, 1.2);
  P.circle(4, -13, 13, HAY, INK, 1.5);
  P.circle(4, -13, 7.5, null, STRAW, 1.2);
  P.circle(4, -13, 2.4, STRAW);
  P.line(29, 0, 29, -46, INK, 3.4);
  P.line(17, -33, 41, -33, INK, 3.4);
  shape(P, [
    [22, -36],
    [36, -36],
    [38, -17],
    [20, -17],
  ], CORAL, 1.3);
  P.circle(29, -42, 5.5, PAPER, INK, 1.3);
  shape(P, [
    [20, -45],
    [38, -45],
    [33.5, -47],
    [32, -55],
    [26, -55],
    [24.5, -47],
  ], WOOD, 1.2);
}

/** Something standing by the road, with its width in its own units. `k` is its place in the row. */
type Item = { w: number; draw: (P: Painter, clock: number, k: number) => void };

/** A picture's width as it stands by the road, in the road's units. */
const wide = (name: Frame, size = 1) => FRAMES[name][2] * FRAMES[name][4] * size;

/** Where the smoke leaves the chimney of the two wide houses, from the middle of the doorstep. */
const CHIMNEY: Partial<Record<Frame, readonly [number, number]>> = {
  house_red_wide: [25.5, -57],
  house_teal_wide: [19.5, -56],
};

function house(name: Frame): Item {
  const chimney = CHIMNEY[name];
  return {
    w: wide(name),
    draw: (P, clock) => {
      P.image(name, 0, 0);
      if (chimney) smoke(P, chimney[0], chimney[1], clock);
    },
  };
}

/**
 * Trees from the sheet standing together, each leaning a degree or so in the wind in its own
 * time, with a low plant at the foot of the first. `sizes` gives each tree's size and how far
 * it stands from the middle.
 */
function grove(trees: readonly Frame[], sizes: readonly (readonly [number, number])[], shrub?: Frame): Item {
  let left = 0;
  let right = 0;
  sizes.forEach(([size, dx], j) => {
    const half = wide(trees[j % trees.length] ?? 'tree', size) / 2;
    left = Math.min(left, dx - half);
    right = Math.max(right, dx + half);
  });
  return {
    w: right - left,
    draw: (P, clock, k) => {
      sizes.forEach(([size, dx], j) => {
        const name = trees[j % trees.length] ?? 'tree';
        P.image(name, dx, 0, size, { turn: Math.sin(clock / 1700 + k * 2.1 + j) * 0.022, flip: (k + j) % 2 === 0 });
      });
      if (shrub) P.image(shrub, (sizes[0]?.[1] ?? 0) + (k % 2 ? 9 : -9), 1.5);
    },
  };
}

/** The buildings drawn here rather than taken from the sheet, with their widths. */
const DRAWN: Record<Landmark, Item> = {
  barn: { w: 70, draw: barn },
  windmill: { w: 84, draw: windmill },
  'moving-day': { w: 76, draw: movingDay },
  'hay-field': { w: 78, draw: hayField },
};

type Row = { buildings: Item[]; trees: Item[] };
const rows = new Map<Biome, Row>();

/**
 * What lines the road in a country: its houses, with the farm and the house on moving day
 * where they belong, and its trees alone, in twos and in threes.
 */
function rowOf(biome: Biome): Row {
  const known = rows.get(biome);
  if (known) return known;
  const houses = biome.houses.map(house);
  const buildings: Item[] = [];
  const drawn = biome.landmarks.map((name) => DRAWN[name]);
  // A house, then something drawn, turn about, as far as both last.
  for (let i = 0; i < Math.max(houses.length, drawn.length); i++) {
    const a = houses[i];
    const b = drawn[i];
    if (a) buildings.push(a);
    if (b) buildings.push(b);
  }
  // The narrowest stands last, next to the first in the ring, for the longest trucks.
  buildings.push({ w: 46, draw: waterTower });
  const t = biome.trees;
  const from = (j: number): Frame => t[j % t.length] ?? 'tree';
  const shrub = (j: number): Frame | undefined => biome.shrubs[j % Math.max(1, biome.shrubs.length)];
  const trees: Item[] = [
    grove([from(0)], [[0.82, 0]], shrub(0)),
    grove([from(1), from(0)], [[0.66, -15], [0.9, 13]]),
    grove([from(2)], [[0.92, 0]], shrub(1)),
    grove([from(0), from(1), from(3)], [[0.62, -27], [0.94, 0], [0.7, 26]], shrub(0)),
    grove([from(3), from(2)], [[0.86, -12], [0.6, 15]]),
  ];
  const row = { buildings, trees };
  rows.set(biome, row);
  return row;
}

/** The scenery is drawn at this share of the truck's scale: a little way behind the fence. */
const SIZE = 0.8;
/** It passes at this share of the road's speed. */
const DEPTH = 0.36;
/** It stands this many bed units above the road, on the meadow. */
const FOOT = 44;

/** The scenery makes way for the depot: how much of a thing at `x` shows, fading as the depot comes near. */
function clearOfDepot(scenery: Scenery, x: number): number {
  if (!scenery.depot) return 1;
  const dx = Math.abs(x - scenery.depot.x);
  return Math.max(0, Math.min(1, (dx - 190 * scenery.depot.size) / (120 * scenery.depot.size)));
}

/**
 * Small trees along the far edge of the meadow, in clumps, their feet behind its crest: drawn
 * before the meadow. None stand behind the truck on the packing screen, so nothing sits behind
 * the load; that gap passes with the rest once the truck drives off.
 */
export function drawTreeLine(P: Painter, x0: number, x1: number, scenery: Scenery, travel: number, clock: number, seed: number): void {
  const trees = scenery.biome.trees;
  if (!trees.length) return;
  const u = scenery.scale * scenery.zoom;
  const cell = 30 * scenery.scale;
  const y = scenery.base - (FOOT + 1) * u;
  const shift = travel * DEPTH;
  const margin = 24 * scenery.scale;
  const alpha = P.alpha;
  for (let c = Math.floor((x0 - 80 + shift) / cell); c * cell - shift < x1 + 80; c++) {
    const mix = Math.imul(c + seed * 53 + 11, 2654435761) >>> 0;
    // Clumps of a few trees with open meadow between them.
    const clump = Math.imul(Math.floor(c / 6) + seed + 3, 40503) >>> 4;
    if (clump % 4 === 0 || mix % 6 === 0) continue;
    const at = c * cell + ((mix >>> 5) % 14) * scenery.scale;
    if (at > scenery.clear[0] - margin && at < scenery.clear[1] + margin) continue;
    const x = at - shift;
    const fade = clearOfDepot(scenery, x);
    if (fade <= 0) continue;
    P.alpha = alpha * fade;
    P.image(trees[(mix >>> 10) % trees.length] ?? 'tree', x, y, (0.4 + ((mix >>> 14) % 18) / 100) * u, {
      flip: (mix & 1) === 0,
      turn: Math.sin(clock / 1900 + c * 1.7) * 0.018,
    });
  }
  P.alpha = alpha;
}

/**
 * A meadow behind the road for the trees, the buildings and the fence to stand on, so they
 * don't float in front of the hills. It runs down behind the road to `bottom`.
 */
export function drawMeadow(P: Painter, x0: number, x1: number, bottom: number, scenery: Scenery, travel: number): void {
  const u = scenery.scale * scenery.zoom;
  const top = scenery.base - (FOOT + 5) * u;
  const edge: Vec[] = [];
  for (let x = x0 - 40; x <= x1 + 40; x += 40) {
    const w = x + travel * DEPTH;
    edge.push({ x, y: top + (Math.sin(w / 190) * 2 + Math.sin(w / 71)) * u });
  }
  P.strip(
    edge,
    edge.map((p) => ({ x: p.x, y: bottom + 10 })),
    scenery.biome.meadow
  );
  P.polyline(edge, 1.2, scenery.biome.meadowEdge);
}

/**
 * Buildings and trees along the road, standing on the meadow behind the fence. While packing,
 * a building stands just behind the open back and another just past the cab, so nothing sits
 * behind the load; the drive brings the rest, a tree between every two buildings. `seed`
 * picks which, so neighbouring deliveries differ.
 */
export function drawRoadside(
  P: Painter,
  x0: number,
  x1: number,
  scenery: Scenery,
  travel: number,
  clock: number,
  seed: number
): void {
  const mix = Math.imul(seed + 1, 2654435761) >>> 0;
  const at = scenery.scale * SIZE;
  const { buildings: BUILDINGS, trees: TREES } = rowOf(scenery.biome);
  const from = (list: Item[], j: number): Item => list[((j % list.length) + list.length) % list.length] ?? { w: 46, draw: waterTower };
  // The row starts on the first pair of buildings that fits the room beside the truck, give or
  // take a sliver, so the edge of the packing screen doesn't cut one in half.
  const over = (it: Item, room: number) => Math.max(0, it.w * at * 0.92 + 22 - room);
  let turn = 0;
  let least = Infinity;
  for (let d = 0; d < BUILDINGS.length; d++) {
    const cut = over(from(BUILDINGS, mix + d - 1), scenery.room[0]) + over(from(BUILDINGS, mix + d), scenery.room[1]);
    if (cut < least) {
      least = cut;
      turn = d;
    }
  }
  const item = (k: number): Item => {
    const building = (k >= 0 ? k : -k - 1) % 2 === 0;
    const j = Math.floor(k / 2);
    return building ? from(BUILDINGS, j + mix + turn) : from(TREES, j + (mix >>> 5));
  };
  /** Space between two neighbours, in screen units, different from slot to slot. */
  const gap = (k: number) => (34 + ((Math.imul(k + mix, 40503) >>> 7) % 120)) * (scenery.scale / 2);
  const shift = travel * DEPTH;
  const y = scenery.base - FOOT * scenery.scale * scenery.zoom;
  const size = scenery.scale * scenery.zoom * SIZE;
  const draw = (k: number, centre: number) => {
    const x = centre - shift;
    const it = item(k);
    const half = (it.w / 2) * size;
    if (x + half < x0 - 20 || x - half > x1 + 20) return;
    const fade = clearOfDepot(scenery, x);
    if (fade <= 0) return;
    const alpha = P.alpha;
    P.alpha = alpha * fade;
    P.save();
    P.translate(x, y);
    P.scale(size);
    it.draw(P, clock, k);
    P.restore();
    P.alpha = alpha;
  };
  // Behind the open back, and further back down the road.
  // Each of the two beside the truck stands a little off it where there is room to spare.
  const off = (it: Item, room: number) => Math.max(18, Math.min(56, (room - it.w * at) / 2));
  let left = scenery.clear[0] - off(item(-1), scenery.room[0]) - (item(-1).w / 2) * at;
  for (let k = -1; k >= -6 && left - shift > x0 - 400; k--) {
    draw(k, left);
    left -= ((item(k).w + item(k - 1).w) / 2) * at + gap(k);
  }
  // Past the cab, and on down the road ahead.
  let right = scenery.clear[1] + off(item(0), scenery.room[1]) + (item(0).w / 2) * at;
  for (let k = 0; k < 400 && right - shift < x1 + 400; k++) {
    draw(k, right);
    right += ((item(k).w + item(k + 1).w) / 2) * at + gap(k + 1);
  }
}

function flowers(P: Painter): void {
  for (const [x, h, c] of [
    [-6, 9, CORAL],
    [0, 13, SUN],
    [6, 8, PAPER],
  ] as const) {
    P.line(x * 0.4, 0, x, -h, '#3f8a48', 1.4);
    P.circle(x, -h, 2.6, c, INK, 0.8);
  }
  P.line(-2, 0, -9, -4, '#3f8a48', 1.4);
  P.line(2, 0, 10, -3, '#3f8a48', 1.4);
}

/** How a small animal of the field lives: how far it roams, how long a round takes, and its two pictures. */
const LIFE: Record<Critter, { roam: number; round: number; step: number; frames: readonly [Frame, Frame]; air: number }> = {
  snail: { roam: 13, round: 21000, step: 420, frames: ['snail_a', 'snail_b'], air: 0 },
  ladybug: { roam: 20, round: 13000, step: 260, frames: ['ladybug_a', 'ladybug_b'], air: 0 },
  mouse: { roam: 36, round: 9000, step: 220, frames: ['mouse_a', 'mouse_b'], air: 0 },
  frog: { roam: 0, round: 4600, step: 0, frames: ['frog_sit', 'frog_hop'], air: 0 },
  bee: { roam: 17, round: 6400, step: 170, frames: ['bee_a', 'bee_b'], air: 27 },
  fly: { roam: 22, round: 5200, step: 170, frames: ['fly_a', 'fly_b'], air: 31 },
};

/**
 * A small animal at its spot in the field. Snails, ladybirds and mice walk to and fro, a frog
 * sits and hops on the spot now and then, and bees and flies hang in the air, their wings
 * beating under three times a second. With the clock at 0 they all keep still.
 */
function critter(P: Painter, kind: Critter, clock: number, i: number, size: number): void {
  const life = LIFE[kind];
  const [a, b] = life.frames;
  if (kind === 'frog') {
    // A hop takes the first 600 ms of each round.
    const t = clock ? ((clock + i * 1700) % life.round) / 600 : 1;
    const up = t < 1 ? Math.sin(t * Math.PI) : 0;
    P.image(up > 0 ? b : a, 0, -up * 13, size, { flip: i % 2 === 0 });
    return;
  }
  const turn = (clock / life.round) * Math.PI * 2 + i * 1.9;
  const x = clock ? Math.sin(turn) * life.roam : 0;
  // The pictures face left; the animal looks the way it is going.
  const flip = Math.cos(turn) > 0;
  const frame = clock && Math.floor(clock / life.step) % 2 ? b : a;
  const y = life.air ? -life.air - (clock ? Math.sin(clock / 700 + i) * 3.5 : 0) : 0;
  P.image(frame, x, y, size * (life.air ? 0.72 : 0.8), { flip });
}

type FieldKind = Frame | Critter | 'flowers';
const fields = new Map<Biome, FieldKind[]>();

/**
 * What stands in a country's field, place by place: a thing, then an animal or flowers after
 * every other thing, for as many rounds as it takes each animal to have its turn.
 */
function fieldOf(biome: Biome): FieldKind[] {
  let kinds = fields.get(biome);
  if (!kinds) {
    kinds = [];
    const extras: (Critter | 'flowers')[] = biome.flowers ? [...biome.critters, 'flowers'] : [...biome.critters];
    let turn = 0;
    for (let round = 0; round < Math.max(1, extras.length); round++)
      for (const [j, prop] of biome.props.entries()) {
        kinds.push(prop);
        const extra = extras[turn % Math.max(1, extras.length)];
        if (extra && j % 2 === 0) {
          kinds.push(extra);
          turn++;
        }
      }
    fields.set(biome, kinds);
  }
  return kinds;
}

/**
 * Bushes, rocks and small animals in the field in front of the road, each country with its
 * own, in rows from the road down to the bottom of the picture: the further down, the nearer
 * and the larger. They pass faster than the road, which reads as depth. `under` is the road's
 * lower edge below the truck, `edge` gives it at any x (a thing fades out where the road dips
 * towards it), `shift` is how far the road has run on screen, and `u` is the size of a bed unit.
 */
export function drawField(
  P: Painter,
  x0: number,
  x1: number,
  under: number,
  bottom: number,
  edge: (x: number) => number,
  shift: number,
  u: number,
  biome: Biome,
  clock: number
): void {
  const kinds = fieldOf(biome);
  if (!kinds.length) return;
  /** Where row `r` stands below the road: the rows spread out as they come nearer. */
  const depth = (r: number) => (46 + r * 30 + r * r * 5) * u;
  // A wide screen has room for three rows; a tall phone screen for up to six.
  let rows = 3;
  while (rows < 6 && under + depth(rows) < bottom - 16 * u) rows++;
  // Each row has something every 450 units, and the rows are out of step with each other.
  const gap = (450 / rows) * u;
  // A whole number of rounds of the kinds, so two of a kind never meet where the row wraps.
  const n = Math.ceil((Math.ceil((x1 - x0 + 160 * u) / gap) + 1) / kinds.length) * kinds.length;
  const span = n * gap;
  const alpha = P.alpha;
  for (let i = 0; i < n; i++) {
    const row = (i * 7) % rows;
    const reach = 1 + row * 0.28;
    const x = x0 - 80 * u + ((((i * gap + (i % 2) * 60 * u - shift * (1.2 + row * 0.12)) % span) + span) % span);
    const y = under + depth(row);
    const size = (0.82 + reach * 0.28) * u;
    const fade = Math.max(0, Math.min(1, (y - 26 * size - edge(x)) / (12 * u)));
    const kind = kinds[i % kinds.length];
    if (!kind || fade <= 0 || x > x1 + 60 * size) continue;
    P.alpha = alpha * fade;
    P.save();
    P.translate(x, y);
    P.scale(size);
    if (kind === 'flowers') flowers(P);
    else if (kind in LIFE) critter(P, kind as Critter, clock, i, 1.15);
    else P.image(kind as Frame, 0, 0, 1.3, { flip: i % 3 === 0 });
    P.restore();
  }
  P.alpha = alpha;
}

/**
 * A wooden fence along the far side of the road, in runs of a few panels with gaps between
 * them and a broken panel here and there. It passes a little faster than the buildings.
 */
export function drawFence(P: Painter, x0: number, x1: number, scenery: Scenery, travel: number, seed: number): void {
  const u = scenery.scale * scenery.zoom;
  const size = 0.6 * u;
  const step = wide('fence') * size;
  const y = scenery.base - 37 * u;
  const shift = travel * 0.4;
  const RUN = 8;
  for (let i = Math.floor((x0 + shift) / step) - 1; i * step - shift < x1 + step; i++) {
    const run = Math.floor(i / RUN);
    const mix = Math.imul(run + seed + 7, 2654435761) >>> 0;
    const place = i - run * RUN;
    // Three to six panels of every eight stand.
    if (place >= 3 + (mix % 4)) continue;
    P.image(place === (mix >>> 9) % 11 ? 'fence_broken' : 'fence', i * step - shift + step / 2, y, size);
  }
}

/** A hot-air balloon in the home screen's colours, bobbing as it drifts. */
export function drawBalloon(P: Painter, x: number, y: number, clock: number): void {
  const bob = Math.sin(clock / 2600) * 6;
  P.save();
  P.translate(x, y + bob);
  P.line(-9, 20, -5, 34, INK, 1.2);
  P.line(9, 20, 5, 34, INK, 1.2);
  P.rect(-7, 33, 14, 10, INK, 2.5);
  P.rect(-5.6, 34.4, 11.2, 7.2, WOOD, 1.8);
  // Nested ellipses read as the envelope's stripes.
  P.ellipse(0, 0, 22, 25, CORAL);
  P.ellipse(0, 0, 13, 25, SUN);
  P.ellipse(0, 0, 5, 25, PAPER);
  P.ellipse(0, 0, 22, 25, null, INK, 1.8);
  P.rect(-9, 19, 18, 4, CORAL, 1.5);
  P.restore();
}

/** A few birds in a loose V, flapping about once a second. */
export function drawBirds(P: Painter, x: number, y: number, clock: number): void {
  for (let j = 0; j < 3; j++) {
    const bx = x - j * 15;
    const by = y + (j === 2 ? 7 : 0) + j * 3;
    const k = clock ? 2.6 + 2.4 * Math.sin((clock / 1100) * Math.PI * 2 + j * 0.9) : 3;
    P.polyline(
      [
        { x: bx - 7, y: by - k },
        { x: bx - 2.5, y: by },
        { x: bx, y: by + 1.2 },
        { x: bx + 2.5, y: by },
        { x: bx + 7, y: by - k },
      ],
      1.6,
      INK
    );
  }
}
