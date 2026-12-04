import type { Painter } from './painter';
import type { Vec } from './core';
import { INK } from './ink-art';

/**
 * The life in the background: a meadow behind the road with trees and buildings on it, a few
 * things in the field in front, a hot-air balloon and some birds. Everything moves slowly on
 * its own clock, so the picture is alive while packing as well as on the road. A `clock` of 0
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
const MEADOW = '#8ecb74';
const MEADOW_EDGE = '#63a85a';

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

function cottage(P: Painter, clock: number): void {
  box(P, 6, -62, 8, 18, WOOD, 1.2);
  box(P, -30, -34, 52, 34, PAPER, 1.6);
  shape(P, [
    [-35, -33],
    [-4, -58],
    [27, -33],
  ], CORAL);
  box(P, -7, -20, 10, 20, WOOD, 1.2);
  box(P, -24, -25, 10, 9, GLASS, 1.1);
  box(P, 9, -25, 9, 9, GLASS, 1.1);
  smoke(P, 10, -62, clock);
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

/**
 * The orchard tree. Its crown sways a couple of degrees in the wind, each tree in its own time.
 */
function tree(P: Painter, clock: number, k: number): void {
  shape(P, [
    [-7, 0],
    [7, 0],
    [5, -66],
    [-3, -77],
  ], '#a8774c', 1.6, '#4b8a4c');
  P.save();
  P.translate(0, -45);
  P.rotate(Math.sin(clock / 1700 + k * 2.1) * 0.035);
  P.translate(0, 45);
  P.line(1, -37, -20, -66, '#a8774c', 7);
  P.line(2, -43, 22, -74, '#a8774c', 6);
  for (const [cx, cy, r, c] of [
    [-20, -78, 28, '#5fae5a'],
    [15, -95, 33, '#77c265'],
    [33, -69, 24, '#5fae5a'],
    [-3, -64, 30, '#6bb85f'],
  ] as const)
    P.circle(cx, cy, r, c, '#3f8a48', 1.5);
  P.polyline(
    [
      { x: -24, y: -85 },
      { x: -16, y: -92 },
      { x: -5, y: -90 },
    ],
    1,
    '#b4e39a'
  );
  P.restore();
}

/** Something standing by the road, with its width in its own units. `k` is its place in the row. */
type Item = { w: number; draw: (P: Painter, clock: number, k: number) => void };

const BUILDINGS: Item[] = [
  { w: 66, draw: cottage },
  { w: 70, draw: barn },
  { w: 84, draw: windmill },
  { w: 76, draw: movingDay },
  { w: 78, draw: hayField },
  // The two narrowest are neighbours in the ring, for the longest trucks.
  { w: 46, draw: waterTower },
];

const sized = (s: number, dx = 0) => (P: Painter, clock: number, k: number) => {
  P.save();
  P.translate(dx, 0);
  P.scale(s);
  tree(P, clock, k);
  P.restore();
};

const TREES: Item[] = [
  { w: 52, draw: sized(0.6, -4) },
  { w: 62, draw: sized(0.72, -5) },
  {
    w: 96,
    draw: (P, clock, k) => {
      sized(0.52, -26)(P, clock, k);
      sized(0.68, 16)(P, clock, k + 0.5);
    },
  },
];

/** The scenery is drawn at this share of the truck's scale: a little way behind the fence. */
const SIZE = 0.8;
/** It passes at this share of the road's speed. */
const DEPTH = 0.36;
/** It stands this many bed units above the road, on the meadow. */
const FOOT = 44;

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
    MEADOW
  );
  P.polyline(edge, 1.2, MEADOW_EDGE);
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
  const from = (list: Item[], j: number): Item => list[((j % list.length) + list.length) % list.length] ?? { w: 60, draw: cottage };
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
  const gap = (k: number) => (60 + ((Math.imul(k + mix, 40503) >>> 7) % 150)) * (scenery.scale / 2);
  const shift = travel * DEPTH;
  const y = scenery.base - FOOT * scenery.scale * scenery.zoom;
  const size = scenery.scale * scenery.zoom * SIZE;
  const draw = (k: number, centre: number) => {
    const x = centre - shift;
    const it = item(k);
    const half = (it.w / 2) * size;
    if (x + half < x0 - 20 || x - half > x1 + 20) return;
    // The scenery makes way for the depot, fading as it comes near.
    let fade = 1;
    if (scenery.depot) {
      const dx = Math.abs(x - scenery.depot.x);
      fade = Math.max(0, Math.min(1, (dx - 190 * scenery.depot.size) / (120 * scenery.depot.size)));
    }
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

function bush(P: Painter): void {
  P.circle(-11, -8, 9, '#5fae5a', INK, 1.4);
  P.circle(12, -7, 8, '#5fae5a', INK, 1.4);
  P.circle(1, -12, 12, '#77c265', INK, 1.4);
  P.circle(-4, -15, 2.3, PAPER, INK, 0.8);
  P.circle(7, -18, 2.3, SUN, INK, 0.8);
}

function rocks(P: Painter): void {
  P.ellipse(0, -6, 12, 7, '#b9b4c2', INK, 1.4);
  P.ellipse(14, -3.5, 6.5, 4, '#cfcbd6', INK, 1.2);
  P.line(-6, -9, 1, -10.5, '#e4e1ea', 1.4);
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

const NEAR = [bush, rocks, flowers] as const;

/**
 * A few bushes, rocks and flowers in the field in front of the road. They pass faster than the
 * road, which reads as depth. `under` is the road's lower edge below the truck, `edge` gives
 * it at any x (a thing fades out where the road dips towards it), `shift` is how far the road
 * has run on screen, and `u` is the size of a bed unit.
 */
export function drawField(
  P: Painter,
  x0: number,
  x1: number,
  under: number,
  edge: (x: number) => number,
  shift: number,
  u: number
): void {
  const gap = 300 * u;
  // A whole number of rounds of the three kinds, so two of a kind never meet where the row wraps.
  const n = Math.ceil((Math.ceil((x1 - x0 + 120 * u) / gap) + 1) / NEAR.length) * NEAR.length;
  const span = n * gap;
  const alpha = P.alpha;
  for (let i = 0; i < n; i++) {
    const x = x0 - 60 * u + ((((i * gap + (i % 2) * 90 * u - shift * 1.3) % span) + span) % span);
    // Three rows: the further down the field, the nearer and the larger.
    const row = (i * 7) % 3;
    const y = under + (48 + row * 30) * u;
    const size = (1.1 + row * 0.25) * u;
    const fade = Math.max(0, Math.min(1, (y - 26 * size - edge(x)) / (12 * u)));
    const draw = NEAR[i % NEAR.length];
    if (!draw || fade <= 0) continue;
    P.alpha = alpha * fade;
    P.save();
    P.translate(x, y);
    P.scale(size);
    draw(P);
    P.restore();
  }
  P.alpha = alpha;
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
