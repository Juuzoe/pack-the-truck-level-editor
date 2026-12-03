import type { Painter } from './painter';
import { INK } from './ink-art';

/**
 * The life in the background: landmarks on the far hills, a hot-air balloon and a few birds.
 * Everything here moves slowly and on its own clock, so the picture is alive while packing as
 * well as on the road. A `clock` of 0 stills it all, for reduced motion.
 */

/** Distant things take on the sky's colour: pale fills and a soft teal edge, never ink. */
const FAR_EDGE = '#5a8f8f';
const FAR_WALL = '#f4ead6';
const FAR_ROOF = '#ec9d84';
const FAR_RED = '#e48a74';
const FAR_TRIM = '#fff7ea';
const FAR_GLASS = '#9fc7d6';

type Pt = [number, number];

function shape(
  P: Painter,
  pts: Pt[],
  fill: string,
  edge = FAR_EDGE,
  width = 1.2
): void {
  P.poly(
    pts.map(([x, y]) => ({ x, y })),
    fill,
    edge,
    width
  );
}

function block(
  P: Painter,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string
): void {
  shape(
    P,
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    fill
  );
}

/** A door, window or chimney: a plain fill, as fine outlines vanish at this distance. */
function pane(P: Painter, x: number, y: number, w: number, h: number, fill: string): void {
  P.rect(x, y, w, h, fill);
}

/** Smoke from a chimney at (x, y): four puffs rising and thinning, one every 0.6 s. */
function smoke(P: Painter, x: number, y: number, clock: number): void {
  const alpha = P.alpha;
  for (let k = 0; k < 4; k++) {
    const t = (clock / 2400 + k / 4) % 1;
    P.alpha = alpha * 0.75 * (1 - t);
    P.circle(x + t * 9, y - 3 - t * 26, 2.4 + t * 4.5, '#ffffff');
  }
  P.alpha = alpha;
}

function windmill(P: Painter, clock: number): void {
  shape(
    P,
    [
      [-10, 0],
      [10, 0],
      [5.5, -46],
      [-5.5, -46],
    ],
    FAR_WALL
  );
  pane(P, -2.5, -10, 5, 10, '#d8b48a');
  pane(P, -2, -30, 4, 5, FAR_GLASS);
  shape(
    P,
    [
      [-8, -45],
      [8, -45],
      [0, -56],
    ],
    FAR_ROOF
  );
  // The sails turn once every seven seconds.
  const hub = { x: 0, y: -48 };
  for (let b = 0; b < 4; b++) {
    const a = clock * 0.0009 + (b * Math.PI) / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const nx = -dy;
    const ny = dx;
    const at = (r: number, side: number): Pt => [
      hub.x + dx * r + nx * side,
      hub.y + dy * r + ny * side,
    ];
    P.line(hub.x, hub.y, hub.x + dx * 31, hub.y + dy * 31, FAR_EDGE, 1.3);
    shape(P, [at(6, 1), at(31, 1), at(31, 7), at(6, 7)], FAR_TRIM, FAR_EDGE, 1);
  }
  P.circle(hub.x, hub.y, 2.4, FAR_ROOF, FAR_EDGE, 1);
}

function farm(P: Painter): void {
  // The silo first, so the barn's roof overlaps it.
  block(P, 18, -50, 15, 50, '#d3e0e2');
  P.ellipse(25.5, -50, 7.5, 5.5, '#b9cdd1', FAR_EDGE, 1.2);
  P.line(18, -34, 33, -34, '#a9bfc4', 1);
  P.line(18, -18, 33, -18, '#a9bfc4', 1);
  block(P, -24, -26, 44, 26, FAR_RED);
  shape(
    P,
    [
      [-27, -26],
      [-19, -38],
      [-2, -45],
      [15, -38],
      [23, -26],
    ],
    '#cf6f5c'
  );
  pane(P, -9, -17, 14, 17, FAR_TRIM);
  P.line(-9, -17, 5, 0, FAR_RED, 1.4);
  P.line(5, -17, -9, 0, FAR_RED, 1.4);
  pane(P, -5, -35, 6, 5, FAR_TRIM);
}

function village(P: Painter, clock: number): void {
  // A cottage with a smoking chimney, a taller house and the church.
  block(P, -40, -18, 20, 18, FAR_WALL);
  pane(P, -26, -30, 4, 9, '#d8b48a');
  shape(
    P,
    [
      [-43, -18],
      [-30, -29],
      [-17, -18],
    ],
    FAR_ROOF
  );
  pane(P, -34, -12, 5, 5, FAR_GLASS);
  smoke(P, -24, -30, clock);
  block(P, -15, -28, 19, 28, '#f6dcc0');
  shape(
    P,
    [
      [-17, -28],
      [-5.5, -38],
      [6, -28],
    ],
    '#d98a7a'
  );
  pane(P, -11, -22, 4, 5, FAR_GLASS);
  pane(P, -3, -22, 4, 5, FAR_GLASS);
  block(P, 9, -22, 22, 22, FAR_WALL);
  block(P, 15, -42, 10, 20, FAR_WALL);
  shape(
    P,
    [
      [13.5, -42],
      [26.5, -42],
      [20, -60],
    ],
    '#d98a7a'
  );
  P.circle(20, -34, 2.6, FAR_GLASS);
  pane(P, 17.5, -10, 5, 10, '#d8b48a');
}

const LANDMARKS = [windmill, farm, village] as const;

/** How far apart the landmarks stand on their hills. */
const LANDMARK_GAP = 560;

/**
 * Landmarks standing on a range of hills that drifts at `depth` of the road's speed. `ridge`
 * gives the hills' height at a screen x. `seed` picks the order, so deliveries differ.
 */
export function drawLandmarks(
  P: Painter,
  x0: number,
  x1: number,
  ridge: (x: number) => number,
  travel: number,
  depth: number,
  clock: number,
  seed: number
): void {
  const n = Math.ceil((x1 - x0 + 400) / LANDMARK_GAP) + 1;
  const span = n * LANDMARK_GAP;
  // Neighbouring deliveries get unrelated spacing and order.
  const mix = Math.imul(seed + 1, 2654435761) >>> 0;
  const shift = mix % LANDMARK_GAP;
  const first = (mix >>> 9) % LANDMARKS.length;
  for (let i = 0; i < n; i++) {
    const x =
      x0 -
      200 +
      ((((i * LANDMARK_GAP + shift - travel * depth) % span) + span) % span);
    if (x < x0 - 80 || x > x1 + 80) continue;
    const draw = LANDMARKS[(i + first) % LANDMARKS.length];
    if (!draw) continue;
    P.save();
    P.translate(x, ridge(x) + 5);
    P.scale(0.9);
    draw(P, clock);
    P.restore();
  }
}

/** A hot-air balloon in the home screen's colours, bobbing as it drifts. */
export function drawBalloon(
  P: Painter,
  x: number,
  y: number,
  clock: number
): void {
  const bob = Math.sin(clock / 2600) * 6;
  P.save();
  P.translate(x, y + bob);
  P.line(-9, 20, -5, 34, INK, 1.2);
  P.line(9, 20, 5, 34, INK, 1.2);
  P.rect(-7, 33, 14, 10, INK, 2.5);
  P.rect(-5.6, 34.4, 11.2, 7.2, '#c48d55', 1.8);
  // Nested ellipses read as the envelope's stripes.
  P.ellipse(0, 0, 22, 25, '#ff7b5c');
  P.ellipse(0, 0, 13, 25, '#ffcb47');
  P.ellipse(0, 0, 5, 25, '#fff4df');
  P.ellipse(0, 0, 22, 25, null, INK, 1.8);
  P.rect(-9, 19, 18, 4, '#ff7b5c', 1.5);
  P.restore();
}

/** A few birds in a loose V, flapping about once a second. */
export function drawBirds(
  P: Painter,
  x: number,
  y: number,
  clock: number
): void {
  for (let j = 0; j < 3; j++) {
    const bx = x - j * 15;
    const by = y + (j % 2 ? 7 : -1) * (j ? 1 : 0) + j * 3;
    const k = clock
      ? 2.6 + 2.4 * Math.sin((clock / 1100) * Math.PI * 2 + j * 0.9)
      : 3;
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
