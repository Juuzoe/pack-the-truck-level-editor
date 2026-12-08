import type { Painter } from './painter';
import type { Vec } from './core';
import { Brush, drawProp, roadsideItems, type Item } from './scene-things.ts';
import { bandOf, thingOf, type Life, type Prop, type Scene } from './scenes.ts';

/**
 * The near part of a world: the ground behind the road, what stands on it, and the field in
 * front of the road with its small things and animals. Every world has only what belongs
 * there (a farm in the green hills, lamps along the sea wall, cactus in the canyon), each
 * thing stands on the ground, and each comes in at an edge of the picture and passes with the
 * road rather than turning up in the middle of it. Everything moves slowly on its own clock,
 * so the picture is alive while packing as well as on the road. A `clock` of 0 stills it all,
 * for reduced motion.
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
  /** The depot on screen once it is near, and its size: the scenery makes way for it. */
  depot?: { x: number; size: number };
  /** The world this delivery drives through. */
  scene: Scene;
  /** On the home screen the sun stands clear above the hills, so its whole face shows, smile and all. */
  sunClear?: boolean;
};

/** The scenery is drawn at this share of the truck's scale: a little way behind the road. */
const SIZE = 0.8;
/** It passes at this share of the road's speed. */
const DEPTH = 0.36;
/** It stands this many road units above the road, on the ground behind it. */
const FOOT = 44;
/** The far edge of that ground, in road units above the road: where the far picture begins. */
export const EDGE = FOOT + 5;

type Row = { buildings: Item[]; trees: Item[]; backs: Item[]; posts: Item | undefined; between: Item[] };
const rows = new Map<Scene, Row>();

/** Trees standing together, alone, in twos and in threes: `sizes` gives each one's size and place. */
function grove(trees: readonly Item[], sizes: readonly (readonly [number, number])[]): Item {
  let left = 0;
  let right = 0;
  const parts = sizes.flatMap(([size, dx], j) => {
    const tree = trees[j % trees.length];
    if (!tree) return [];
    left = Math.min(left, dx - (tree.w * size) / 2);
    right = Math.max(right, dx + (tree.w * size) / 2);
    return [[tree, size, dx] as const];
  });
  return {
    w: right - left,
    draw: (B, clock, k) => {
      parts.forEach(([tree, size, dx], j) => {
        B.P.save();
        B.P.translate(dx, 0);
        B.P.scale(size);
        tree.draw(B, clock, k * 3 + j);
        B.P.restore();
      });
    },
  };
}

/** What lines the road in a world: its buildings, and what grows between them. */
function rowOf(scene: Scene): Row {
  const known = rows.get(scene);
  if (known) return known;
  const buildings = roadsideItems(scene, scene.buildings);
  const kinds = roadsideItems(scene, scene.trees);
  const from = (j: number): Item[] => (kinds.length ? [kinds[j % kinds.length]].flatMap((t) => t ?? []) : []);
  // A world's own pines come as clumps already; other trees are put together here.
  const trees = scene.trees.includes('pines') || !kinds.length
    ? kinds
    : [
        grove(from(0), [[0.9, 0]]),
        grove([...from(1), ...from(0)], [[0.72, -17], [0.96, 15]]),
        grove(from(2), [[1, 0]]),
        grove([...from(0), ...from(1), ...from(2)], [[0.68, -30], [1, 0], [0.76, 29]]),
        grove([...from(1), ...from(2)], [[0.92, -13], [0.7, 17]]),
      ];
  const row = {
    buildings,
    trees,
    backs: roadsideItems(scene, scene.backs),
    posts: scene.posts ? roadsideItems(scene, [scene.posts.item])[0] : undefined,
    between: roadsideItems(scene, scene.posts?.between ?? []),
  };
  rows.set(scene, row);
  return row;
}

/** The scenery makes way for the depot: how much of a thing at `x` shows as the depot comes near. */
function clearOfDepot(scenery: Scenery, x: number): number {
  if (!scenery.depot) return 1;
  const dx = Math.abs(x - scenery.depot.x);
  return Math.max(0, Math.min(1, (dx - 190 * scenery.depot.size) / (120 * scenery.depot.size)));
}

const brushOf = (P: Painter, scene: Scene): Brush => new Brush(P, scene.shade, scene.line);

/**
 * Small trees along the far edge of the roadside, in clumps, their feet behind its crest:
 * drawn before the ground. None stand behind the truck on the packing screen, so nothing sits
 * behind the load; that gap passes with the rest once the truck drives off.
 */
export function drawTreeLine(P: Painter, x0: number, x1: number, scenery: Scenery, travel: number, clock: number, seed: number): void {
  const { backs } = rowOf(scenery.scene);
  if (!backs.length) return;
  const B = brushOf(P, scenery.scene);
  const u = scenery.scale * scenery.zoom;
  const cell = 30 * scenery.scale;
  const y = scenery.base - (FOOT + 1) * u;
  const shift = travel * DEPTH;
  const margin = 24 * scenery.scale;
  const alpha = P.alpha;
  for (let c = Math.floor((x0 - 80 + shift) / cell); c * cell - shift < x1 + 80; c++) {
    const mix = Math.imul(c + seed * 53 + 11, 2654435761) >>> 0;
    // Clumps of a few trees with open ground between them.
    const clump = Math.imul(Math.floor(c / 6) + seed + 3, 40503) >>> 4;
    if (clump % 4 === 0 || mix % 6 === 0) continue;
    const at = c * cell + ((mix >>> 5) % 14) * scenery.scale;
    if (at > scenery.clear[0] - margin && at < scenery.clear[1] + margin) continue;
    const x = at - shift;
    const fade = clearOfDepot(scenery, x);
    const tree = backs[(mix >>> 10) % backs.length];
    if (fade <= 0 || !tree) continue;
    P.alpha = alpha * fade;
    P.save();
    P.translate(x, y);
    P.scale((0.4 + ((mix >>> 14) % 18) / 100) * u);
    tree.draw(B, clock, c);
    P.restore();
  }
  P.alpha = alpha;
}

/** A camel, walking: `step` is how far through its stride it is. */
function camel(P: Painter, step: number, colour: string): void {
  const swing = Math.sin(step * Math.PI * 2) * 3;
  for (const [x, lead] of [
    [-8, 1],
    [-5, -1],
    [6, -1],
    [9, 1],
  ] as const)
    P.line(x, -14, x + swing * lead, 0, colour, 2.4);
  P.ellipse(0, -17, 12, 6.5, colour);
  P.ellipse(-1, -24, 5.5, 5, colour);
  P.polyline(
    [
      { x: 9, y: -19 },
      { x: 15, y: -30 },
      { x: 19, y: -31 },
    ],
    3.4,
    colour
  );
  P.ellipse(20.5, -31, 3.6, 2.4, colour);
  P.line(-11, -18, -14, -10, colour, 1.2);
}

/**
 * A caravan of camels along the far edge of the sand, walking the way the truck drives, so it
 * falls behind slowly. It comes round again about every two minutes.
 */
function caravan(P: Painter, x0: number, x1: number, scenery: Scenery, travel: number, clock: number, seed: number): void {
  const u = scenery.scale * scenery.zoom;
  // Its place is on the ground, so a camera that moves or zooms leaves it where it is.
  const span = 4000 * scenery.scale;
  const from = x0 - 300 * scenery.scale;
  const at = seed * 331 + (clock / 1000) * 5 * scenery.scale - travel * DEPTH;
  const x = from + ((((at - from) % span) + span) % span);
  const y = scenery.base - (FOOT + 2) * u;
  for (let j = 0; j < 4; j++) {
    const cx = x - j * 30 * u;
    if (cx < x0 - 40 * u || cx > x1 + 40 * u) continue;
    P.save();
    P.translate(cx, y);
    P.scale(0.62 * u);
    // Nobody rides the last one: it carries the bundles.
    camel(P, clock ? clock / 900 + j * 0.3 : 0, '#a8845c');
    if (j === 3) P.rect(-7, -31, 12, 7, '#c8553d', 2);
    P.restore();
  }
}

/**
 * The ground behind the road for the trees and the buildings to stand on, so they don't float
 * in front of the hills. It runs down behind the road to `bottom`. Open country has a rolling
 * far edge; a pavement or a sea wall a straight one.
 */
export function drawGround(P: Painter, x0: number, x1: number, bottom: number, scenery: Scenery, travel: number, clock: number, seed: number): void {
  const { scene } = scenery;
  if (scene.life.includes('caravan')) caravan(P, x0, x1, scenery, travel, clock, seed);
  const u = scenery.scale * scenery.zoom;
  const top = scenery.base - EDGE * u;
  const edge: Vec[] = [];
  for (let x = x0 - 40; x <= x1 + 40; x += 40) {
    const w = x + travel * DEPTH;
    edge.push({ x, y: scene.straight ? top : top + (Math.sin(w / 190) * 2 + Math.sin(w / 71)) * u });
  }
  P.strip(
    edge,
    edge.map((p) => ({ x: p.x, y: bottom + 10 })),
    scene.ground
  );
  groundMarks(P, x0, x1, top, scenery, travel, seed);
  if (scene.name === 'seaside') seaWall(P, x0, x1, top, scenery, travel, seed);
  else if (scene.name === 'town') {
    // The pavement: a paler step along its far edge, under the houses, and the joints of its
    // slabs, which pass with the houses.
    const slab = 46 * scenery.scale;
    const shift = travel * DEPTH;
    for (let c = Math.floor((x0 - slab + shift) / slab); c * slab - shift < x1 + slab; c++) P.line(c * slab - shift, top, c * slab - shift, bottom, '#cbc4b5', 1);
    P.line(x0 - 40, top + 26 * u, x1 + 40, top + 26 * u, '#cbc4b5', 1);
    P.rect(x0 - 40, top, x1 - x0 + 80, 4 * u, '#e9e4d9');
    P.line(x0 - 40, top + 4 * u, x1 + 40, top + 4 * u, scene.groundEdge, 1.2);
  } else P.polyline(edge, scene.name === 'meadow' ? 2.6 * u : 1.2, scene.groundEdge);
}

/**
 * Small marks on the ground behind the road, which pass with what stands on it: tufts of
 * grass, ripples in the sand, stones. They lie in two rows, the nearer one a little larger.
 */
function groundMarks(P: Painter, x0: number, x1: number, top: number, scenery: Scenery, travel: number, seed: number): void {
  const marks = scenery.scene.marks;
  if (!marks) return;
  const u = scenery.scale * scenery.zoom;
  const cell = 43 * scenery.scale;
  const shift = travel * DEPTH;
  for (let c = Math.floor((x0 - cell + shift) / cell); c * cell - shift < x1 + cell; c++) {
    const mix = Math.imul(c + seed * 29 + 3, 2654435761) >>> 0;
    if (mix % 5 === 0) continue;
    const row = (mix >>> 3) & 1;
    const x = c * cell + ((mix >>> 5) % 30) * scenery.scale - shift;
    const y = top + (13 + row * 17 + ((mix >>> 10) % 6)) * u;
    const k = (0.62 + row * 0.26) * u;
    if (marks.kind === 'grass') {
      P.polyline(
        [
          { x: x - 4 * k, y },
          { x: x - 1.5 * k, y: y - 6 * k },
          { x, y: y - 0.5 * k },
          { x: x + 2 * k, y: y - 7 * k },
          { x: x + 4.5 * k, y },
        ],
        1.3 * k,
        marks.colour
      );
    } else if (marks.kind === 'sand') {
      P.polyline(
        [
          { x: x - 9 * k, y },
          { x: x - 4 * k, y: y - 1.8 * k },
          { x: x + 2 * k, y },
          { x: x + 8 * k, y: y - 1.6 * k },
        ],
        1.1 * k,
        marks.colour
      );
    } else {
      P.ellipse(x, y, 3.4 * k, 1.9 * k, marks.colour);
      if (mix & 64) P.ellipse(x + 6.5 * k, y + 1.2 * k, 1.8 * k, 1.1 * k, marks.colour);
    }
  }
}

/**
 * The sea wall: a coping along its top, a few bricks showing here and there, a darker foot,
 * and now and then the pack's cat sitting on it, looking out to sea.
 */
function seaWall(P: Painter, x0: number, x1: number, top: number, scenery: Scenery, travel: number, seed: number): void {
  const { scene } = scenery;
  const u = scenery.scale * scenery.zoom;
  const shift = travel * DEPTH;
  P.rect(x0 - 40, top, x1 - x0 + 80, 5 * u, '#767676');
  P.line(x0 - 40, top + 5 * u, x1 + 40, top + 5 * u, scene.groundEdge, 1.1);
  P.rect(x0 - 40, scenery.base - 9 * u, x1 - x0 + 80, 30 * u, '#4a4a4a');
  // A patch of bricks every 330 road units, each a little different.
  const cell = 330 * scenery.scale;
  for (let c = Math.floor((x0 - cell + shift) / cell); c * cell - shift < x1 + cell; c++) {
    const mix = Math.imul(c + seed * 17 + 5, 2654435761) >>> 0;
    const x = c * cell + ((mix >>> 4) % 120) * scenery.scale - shift;
    const y = top + (15 + ((mix >>> 12) % 6)) * u;
    for (let row = 0; row < 3; row++) {
      const lead = (row % 2 ? 9 : 0) * u;
      P.line(x + lead - 4 * u, y + row * 7 * u, x + lead + (38 - row * 5) * u, y + row * 7 * u, '#7c7c7c', 0.9 * u);
      for (let j = 0; j < 3 - (row === 2 ? 1 : 0); j++) P.line(x + lead + j * 14 * u, y + row * 7 * u, x + lead + j * 14 * u, y + (row + 1) * 7 * u, '#7c7c7c', 0.9 * u);
    }
    // The cat sits on about one stretch of wall in four, and never behind the load while packing.
    const cat = thingOf(scene.name, 'cat');
    const at = c * cell + 170 * scenery.scale;
    if (!cat || mix % 4 !== 0 || (at > scenery.clear[0] - 30 * scenery.scale && at < scenery.clear[1] + 30 * scenery.scale)) continue;
    const k = cat.unit * u;
    P.picture(scene.name, 'cat', at - shift, top + 1.5 * u, 0.5, 1 - cat.foot / cat.box[3], k, k, { flip: (mix & 16) === 0 });
  }
}

/**
 * Buildings and trees along the road, standing on the ground behind it. While packing, a
 * building stands just behind the open back and another just past the cab, so nothing sits
 * behind the load; the drive brings the rest, trees between every two buildings. `seed` picks
 * which, so neighbouring deliveries differ.
 */
export function drawRoadside(P: Painter, x0: number, x1: number, scenery: Scenery, travel: number, clock: number, seed: number): void {
  const mix = Math.imul(seed + 1, 2654435761) >>> 0;
  const at = scenery.scale * SIZE;
  const { buildings, trees, posts, between } = rowOf(scenery.scene);
  const B = brushOf(P, scenery.scene);
  const shift = travel * DEPTH;
  const u = scenery.scale * scenery.zoom;
  const y = scenery.base - FOOT * u;
  const size = u * SIZE;
  const put = (it: Item, k: number, centre: number) => {
    const x = centre - shift;
    const half = (it.w / 2) * size;
    if (x + half < x0 - 20 || x - half > x1 + 20) return;
    const fade = clearOfDepot(scenery, x);
    if (fade <= 0) return;
    const alpha = P.alpha;
    P.alpha = alpha * fade;
    P.save();
    P.translate(x, y + (it.drop ?? 0) * u);
    P.scale(size);
    it.draw(B, clock, k);
    P.restore();
    P.alpha = alpha;
  };
  // A world with only buildings or only trees lines its road with those.
  const first = buildings.length ? buildings : trees;
  const second = trees.length ? trees : buildings;
  if (first.length) {
    const from = (list: Item[], j: number): Item => list[((j % list.length) + list.length) % list.length] ?? { w: 40, draw: () => undefined };
    // The row starts on the first pair of buildings that fits the room beside the truck, give or
    // take a sliver, so the edge of the packing screen doesn't cut one in half.
    const over = (it: Item, room: number) => Math.max(0, it.w * at * 0.92 + 22 - room);
    let turn = 0;
    let least = Infinity;
    for (let d = 0; d < first.length; d++) {
      const cut = over(from(first, mix + d - 1), scenery.room[0]) + over(from(first, mix + d), scenery.room[1]);
      if (cut < least) {
        least = cut;
        turn = d;
      }
    }
    const item = (k: number): Item => {
      const building = (k >= 0 ? k : -k - 1) % 2 === 0;
      const j = Math.floor(k / 2);
      return building ? from(first, j + mix + turn) : from(second, j + (mix >>> 5));
    };
    /** Space between two neighbours, in screen units, different from slot to slot. */
    const gap = (k: number) => (34 + ((Math.imul(k + mix, 40503) >>> 7) % 120)) * (scenery.scale / 2) * (scenery.scene.gap ?? 1);
    // Behind the open back, and further back down the road. Each of the two beside the truck
    // stands a little off it where there is room to spare.
    const off = (it: Item, room: number) => Math.max(18, Math.min(56, (room - it.w * at) / 2));
    let left = scenery.clear[0] - off(item(-1), scenery.room[0]) - (item(-1).w / 2) * at;
    for (let k = -1; k >= -6 && left - shift > x0 - 400; k--) {
      put(item(k), k, left);
      left -= ((item(k).w + item(k - 1).w) / 2) * at + gap(k);
    }
    // Past the cab, and on down the road ahead.
    let right = scenery.clear[1] + off(item(0), scenery.room[1]) + (item(0).w / 2) * at;
    for (let k = 0; k < 400 && right - shift < x1 + 400; k++) {
      put(item(k), k, right);
      right += ((item(k).w + item(k + 1).w) / 2) * at + gap(k + 1);
    }
  }
  // Lamps stand along the kerb at even steps, as lamps do, and halfway from one to the next
  // something of the pavement: a bench, a bus stop. None stands behind the load.
  const every = (scenery.scene.posts?.every ?? 0) * scenery.scale;
  if (posts && every > 0) {
    const clearOf = (centre: number, it: Item) => {
      const margin = (it.w / 2) * at + 8 * scenery.scale;
      return centre < scenery.clear[0] - margin || centre > scenery.clear[1] + margin;
    };
    for (let c = Math.floor((x0 - every + shift) / every) - 1; c * every - shift < x1 + every; c++) {
      const thing = between[(Math.imul(c + mix, 40503) >>> 6) % Math.max(1, between.length)];
      if (thing && clearOf(c * every + every * 0.81, thing)) put(thing, c, c * every + every * 0.81);
      if (clearOf(c * every + every * 0.31, posts)) put(posts, c, c * every + every * 0.31);
    }
  }
}

/** A fence along the far side of the road, from the world's sheet. It passes a little faster than the buildings. */
export function drawFence(P: Painter, x0: number, x1: number, scenery: Scenery, travel: number): void {
  const name = scenery.scene.fence;
  const art = name ? bandOf(scenery.scene.name, name) : undefined;
  if (!name || !art) return;
  const u = scenery.scale * scenery.zoom;
  const k = art.unit * 0.62 * u;
  const w = art.box[2] * k;
  const y = scenery.base - 36 * u;
  const shift = travel * 0.4;
  for (let i = Math.floor((x0 + shift) / w); i * w - shift < x1; i++) P.picture(scenery.scene.name, name, i * w - shift, y, 0, 1, (w + 0.75) / art.box[2], k);
}

type FieldLife = Extract<Life, 'butterflies' | 'fireflies' | 'crab' | 'beetle'>;
const FIELD_LIFE: readonly Life[] = ['butterflies', 'fireflies', 'crab', 'beetle'];

/**
 * A small animal at its spot in the field. A butterfly flutters about a flower, its wings
 * beating under three times a second; fireflies drift and glow; a crab walks sideways and a
 * beetle to and fro. With the clock at 0 they all keep still.
 */
function critter(P: Painter, kind: FieldLife, clock: number, i: number): void {
  if (kind === 'butterflies') {
    const t = clock / 1000 + i * 1.7;
    const x = clock ? Math.sin(t * 0.9) * 15 : 0;
    const y = -15 - (clock ? Math.sin(t * 1.6) * 6 : 0);
    const open = clock ? 0.25 + 0.75 * Math.abs(Math.sin(t * Math.PI * 2.4)) : 0.8;
    const colour = ['#ff7b5c', '#ffcb47', '#fff4df', '#8ebbd2'][i % 4] ?? '#ffcb47';
    for (const side of [-1, 1]) {
      P.poly(
        [
          { x, y },
          { x: x + side * 6 * open, y: y - 5 },
          { x: x + side * 6.5 * open, y: y + 3 },
        ],
        colour
      );
    }
    P.line(x, y - 3, x, y + 3, '#4a4038', 1);
    return;
  }
  if (kind === 'fireflies') {
    const alpha = P.alpha;
    for (let j = 0; j < 3; j++) {
      const t = clock / 1000 + i * 2.3 + j * 1.9;
      const x = (clock ? Math.sin(t * 0.5) * 16 : 0) + (j - 1) * 13;
      const y = -12 - j * 9 - (clock ? Math.sin(t * 0.8) * 6 : 0);
      // Each glows and fades over about three seconds.
      const glow = clock ? 0.5 + 0.5 * Math.sin(t * 2.1) : 0.8;
      P.alpha = alpha * 0.28 * glow;
      P.circle(x, y, 5, '#fff3a0');
      P.alpha = alpha * (0.35 + 0.65 * glow);
      P.circle(x, y, 1.5, '#fff8c4');
    }
    P.alpha = alpha;
    return;
  }
  const turn = (clock / (kind === 'crab' ? 9000 : 12000)) * Math.PI * 2 + i * 1.9;
  const x = clock ? Math.sin(turn) * (kind === 'crab' ? 18 : 14) : 0;
  const step = clock ? Math.sin(clock / 130 + i) : 0;
  if (kind === 'crab') {
    for (const side of [-1, 1]) {
      for (let leg = 0; leg < 3; leg++) P.line(x + side * 4, -4 + leg * 1.2, x + side * (9 + step * side * (leg % 2 ? 1 : -1)), -1 + leg * 0.6, '#c96a4a', 1.1);
      P.line(x + side * 4, -6, x + side * 8, -10, '#c96a4a', 1.4);
      P.circle(x + side * 8.5, -11, 2, '#e9895f');
    }
    P.ellipse(x, -4.5, 6.5, 4.2, '#e9895f');
    P.circle(x - 2, -9, 1, '#3a2b26');
    P.circle(x + 2, -9, 1, '#3a2b26');
    return;
  }
  const facing = Math.cos(turn) > 0 ? 1 : -1;
  for (let leg = 0; leg < 3; leg++) {
    const lx = x + (leg - 1) * 3.2;
    P.line(lx, -3, lx - 1.5 + step * (leg % 2 ? 1 : -1), 0, '#2b2a3a', 1);
  }
  P.ellipse(x, -4, 5.5, 3.6, '#3c3a52');
  P.circle(x + facing * 5.5, -3.6, 2.1, '#2b2a3a');
  P.line(x - 4, -5.6, x + 4, -5.6, '#6f6b8f', 0.9);
}

type FieldKind = Prop | FieldLife;
const fields = new Map<Scene, FieldKind[]>();

/**
 * What stands in a world's field, place by place: a thing, then an animal after every other
 * thing, for as many rounds as it takes each animal to have its turn.
 */
function fieldOf(scene: Scene): FieldKind[] {
  let kinds = fields.get(scene);
  if (!kinds) {
    kinds = [];
    const extras = scene.life.filter((l): l is FieldLife => FIELD_LIFE.includes(l));
    let turn = 0;
    for (let round = 0; round < Math.max(1, extras.length); round++)
      for (const [j, prop] of scene.props.entries()) {
        kinds.push(prop);
        const extra = extras[turn % Math.max(1, extras.length)];
        if (extra && j % 2 === 0) {
          kinds.push(extra);
          turn++;
        }
      }
    fields.set(scene, kinds);
  }
  return kinds;
}

/**
 * Stones, plants and small animals in the field in front of the road, each world with its own,
 * in rows from the road down to the bottom of the picture: the further down, the nearer and
 * the larger. They pass faster than the road, which reads as depth. `under` is the road's
 * lower edge below the truck, `edge` gives it at any x, `shift` is how far the road has run on
 * screen, and `u` is the size of a road unit. Each thing stands on the ground below the road at
 * its own place, like the grass, so it rises and falls with the road on a hill and stays where
 * it is when the camera follows the truck up or down.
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
  scene: Scene,
  clock: number
): void {
  const kinds = fieldOf(scene);
  if (!kinds.length) return;
  // In a world of plain shapes the field's things are a shade off the field itself.
  const B = new Brush(P, scene.shade ? scene.tuft : undefined, scene.line);
  /** Where row `r` stands below the road: the rows spread out as they come nearer. */
  const depth = (r: number) => (46 + r * 30 + r * r * 5) * u;
  // A wide screen has room for three rows; a tall phone screen for up to six.
  let rows = 3;
  while (rows < 6 && under + depth(rows) < bottom - 16 * u) rows++;
  // Each row has something every 450 units, and the rows are out of step with each other.
  const gap = (450 / rows) * u;
  // A whole number of rounds of the kinds, so two of a kind never meet where the row wraps. The
  // round is far wider than any view and does not follow its width, and each thing's place is
  // on the ground: a camera that moves or zooms leaves the field where it is.
  const n = Math.ceil((Math.ceil(Math.max(6000 * u, x1 - x0 + 160 * u) / gap) + 1) / kinds.length) * kinds.length;
  const span = n * gap;
  const from = x0 - 80 * u;
  for (let i = 0; i < n; i++) {
    const row = (i * 7) % rows;
    const reach = 1 + row * 0.28;
    const at = i * gap + (i % 2) * 60 * u - shift * (1.2 + row * 0.12);
    const x = from + ((((at - from) % span) + span) % span);
    const size = (0.82 + reach * 0.28) * u;
    const kind = kinds[i % kinds.length];
    if (!kind || x > x1 + 60 * size) continue;
    const y = edge(x) + depth(row);
    P.save();
    P.translate(x, y);
    P.scale(size * 1.25);
    if (FIELD_LIFE.includes(kind as Life)) critter(P, kind as FieldLife, clock, i);
    else drawProp(B, kind as Prop);
    P.restore();
  }
  if (scene.life.includes('tumbleweed')) tumbleweed(P, x1, (x) => edge(x) + depth(0) - 8 * u, shift, u, clock);
}

/** A tumbleweed bowling along beside the road on the wind, coming in at one edge and leaving at the other. */
function tumbleweed(P: Painter, x1: number, ground: (x: number) => number, shift: number, u: number, clock: number): void {
  if (!clock) return;
  // On the ground like the rest of the field, so the camera's moves leave it where it is.
  const span = 3000 * u;
  const run = (clock / 1000) * 46 * u;
  const to = x1 + 60 * u;
  const at = -(run + shift * 1.2);
  const x = to - ((((to - at) % span) + span) % span);
  const hop = Math.abs(Math.sin(run / (34 * u))) * 7 * u;
  P.save();
  P.translate(x, ground(x) - 8 * u - hop);
  P.rotate(-run / (9 * u));
  P.scale(u);
  P.circle(0, 0, 8, null, '#8a6f52', 1.4);
  P.circle(1.5, -1, 5, null, '#8a6f52', 1.1);
  for (let j = 0; j < 4; j++) {
    const a = (j * Math.PI) / 4;
    P.line(Math.cos(a) * 8, Math.sin(a) * 8, -Math.cos(a) * 8, -Math.sin(a) * 8, '#8a6f52', 0.9);
  }
  P.restore();
}
