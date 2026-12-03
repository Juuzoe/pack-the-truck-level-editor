import type { Painter } from './painter';
import { INK } from './ink-art';

/**
 * The life in the background: buildings along the road, a hot-air balloon and a few birds.
 * Everything moves slowly on its own clock, so the picture is alive while packing as well as
 * on the road. A `clock` of 0 stills it all, for reduced motion.
 */

/** Where the roadside scenery goes in this frame's picture. */
export type Scenery = {
  /** The road's height under the truck, on screen. The scenery stands behind it. */
  base: number;
  /** The scale the delivery is built at (`f`), which sets where the buildings stand. */
  scale: number;
  /** How far the camera has pulled back or closed in: the buildings shrink and grow with the truck. */
  zoom: number;
  /** Bumper to open back while packing: the buildings there stand either side, never behind the load. */
  clear: [number, number];
  /** The top of the packing area while packing: the balloon keeps out of the area below it. */
  top: number;
  /** The depot on screen once it is near, and its size: buildings fade out around it. */
  depot?: { x: number; size: number };
};

const PAPER = '#fff4df';
const CORAL = '#ff7b5c';
const SUN = '#ffcb47';
const GLASS = '#bfe7f3';
const WOOD = '#c48d55';
const SLATE = '#5b5563';

type Pt = [number, number];

function shape(P: Painter, pts: Pt[], fill: string, width = 1.6): void {
  P.poly(
    pts.map(([x, y]) => ({ x, y })),
    fill,
    INK,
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

/** The buildings, each with its width in its own units. */
const BUILDINGS: { w: number; draw: (P: Painter, clock: number) => void }[] = [
  { w: 66, draw: cottage },
  { w: 70, draw: barn },
  { w: 84, draw: windmill },
  { w: 46, draw: waterTower },
];

/** Buildings are drawn at this share of the truck's scale: a little way behind the fence. */
const SIZE = 0.85;
/** They pass at this share of the road's speed. */
const DEPTH = 0.36;

/**
 * Buildings along the road, standing behind the fence. While packing, one stands just behind
 * the open back and one just past the cab, so neither sits behind the load; the drive brings
 * the rest. `seed` picks which, so neighbouring deliveries differ.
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
  const n = BUILDINGS.length;
  const mix = Math.imul(seed + 1, 2654435761) >>> 0;
  const kind = (k: number) => BUILDINGS[(((k + mix) % n) + n) % n] ?? BUILDINGS[0];
  /** Space between two buildings, in screen units, different from slot to slot. */
  const gap = (k: number) => (150 + ((Math.imul(k + mix, 40503) >>> 7) % 190)) * (scenery.scale / 2);
  const at = scenery.scale * SIZE;
  const shift = travel * DEPTH;
  const y = scenery.base - 44 * scenery.scale * scenery.zoom;
  const size = scenery.scale * scenery.zoom * SIZE;
  const draw = (k: number, centre: number) => {
    const x = centre - shift;
    const b = kind(k);
    if (!b) return;
    const half = (b.w / 2) * size;
    if (x + half < x0 - 20 || x - half > x1 + 20) return;
    // Buildings make way for the depot, fading as it comes near.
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
    b.draw(P, clock);
    P.restore();
    P.alpha = alpha;
  };
  // Behind the open back, and further back down the road.
  let left = scenery.clear[0] - 18 - ((kind(-1)?.w ?? 60) / 2) * at;
  for (let k = -1; k >= -4 && left - shift > x0 - 400; k--) {
    draw(k, left);
    left -= (((kind(k)?.w ?? 60) + (kind(k - 1)?.w ?? 60)) / 2) * at + gap(k);
  }
  // Past the cab, and on down the road ahead.
  let right = scenery.clear[1] + 18 + ((kind(0)?.w ?? 60) / 2) * at;
  for (let k = 0; k < 200 && right - shift < x1 + 400; k++) {
    draw(k, right);
    right += (((kind(k)?.w ?? 60) + (kind(k + 1)?.w ?? 60)) / 2) * at + gap(k + 1);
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
