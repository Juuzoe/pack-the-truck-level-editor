import { meta, type Body } from './core';
import type { Painter } from './painter';
import { INK } from './ink-art';

const KINDS = new Set(['box', 'suitcase', 'lamp', 'plant', 'oil', 'bonus', 'barrel', 'longcrate', 'ladder', 'bench', 'bicycle', 'armchair', 'wardrobe', 'basket', 'rug', 'cake', 'aquarium', 'ice', 'glass', 'statue', 'gravityorb', 'bomb']);

/** Orthographic cutout skins in body coordinates; open frames stay open. */
export function drawIllustratedCargo(P: Painter, b: Body, tick: number): boolean {
  const m = meta(b), k = m.shape ?? m.cargo ?? m.kind ?? '';
  if (!KINDS.has(k)) return false;
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(b.angle);
  P.translate(-(m.visualOffset?.x ?? 0), -(m.visualOffset?.y ?? 0));
  P.scale(m.visualScale ?? 1);
  const poly = (pts: [number, number][], fill: string, edge: string | null = INK, width = 2.7) =>
    P.poly(pts.map(([x, y]) => ({ x, y })), fill, edge, width);
  const line = (x: number, y: number, X: number, Y: number, color = INK, width = 1.6) =>
    P.line(x, y, X, Y, color, width);
  const box = (x: number, y: number, w: number, h: number, fill: string, radius = 0, width = 2.7) => {
    P.rect(x - width / 2, y - width / 2, w + width, h + width, INK, radius + width / 2);
    P.rect(x, y, w, h, fill, radius);
  };
  const cream = '#f4e4c9', sage = '#9da66b', wood = '#d6a154', rust = '#bb6651';
  switch (k) {
    case 'box':
      box(-31, -31, 62, 62, wood);
      line(-30, -21, 30, -21, '#885c38');
      poly([[-6, -30], [6, -30], [6, -8], [2, -11], [-2, -8], [-6, -11]], cream);
      break;
    case 'suitcase':
      for (const x of [-25, 25]) P.circle(x, 30, 5, '#635044', INK, 2);
      box(-15, -39, 30, 15, cream, 5);
      box(-10, -34, 20, 10, '#b69570', 2, 1.5);
      box(-38, -27, 76, 55, rust, 7);
      box(-25, -9, 35, 24, sage, 2, 2);
      line(23, -29, 23, -15, INK, 1.5);
      poly([[19, -16], [26, -16], [29, -11], [29, 8], [17, 8], [17, -11]], cream, INK, 1.5);
      break;
    case 'barrel':
      // Many small contour turns suggest a cylinder, without an isometric top face.
      poly([[-17, -42], [17, -42], [21, -32], [24, -18], [25, 0], [24, 18], [21, 32], [17, 42], [-17, 42], [-21, 32], [-24, 18], [-25, 0], [-24, -18], [-21, -32]], '#b98a50');
      for (const x of [-12, 0, 12]) P.polyline([{ x, y: -38 }, { x: x * 1.3, y: 0 }, { x, y: 38 }], 1.4, '#795736');
      for (const y of [-25, 23]) box(-23, y - 4, 46, 8, '#70665c', 1, 2);
      break;
    case 'longcrate':
      box(-60, -17, 120, 34, wood);
      line(-58, -5, 58, -5, '#91613b', 1.3);
      line(-58, 6, 58, 6, '#91613b', 1.3);
      for (const x of [-51, 41]) box(x, -16, 10, 32, cream, 0, 1.5);
      break;
    case 'ladder':
      for (const y of [-55, -33, -11, 11, 33, 55]) box(-17, y - 3, 34, 6, '#dcb578', 0, 2);
      for (const x of [-18, 18]) box(x - 4, -73, 8, 146, '#c39357', 0, 2.5);
      break;
    case 'bench':
      for (const x of [-40, 40]) box(x - 6, -11, 12, 50, '#ab7a45');
      box(-56, -24, 112, 13, wood);
      break;
    case 'bicycle': {
      for (const x of [-44, 44]) {
        P.circle(x, 18, 26, '#5b5145', INK, 2.5);
        P.circle(x, 18, 21, cream);
        line(x - 20, 18, x + 20, 18, '#8b8971', 1);
        line(x, -2, x, 38, '#8b8971', 1);
      }
      const rail = (x: number, y: number, X: number, Y: number) => {
        line(x, y, X, Y, INK, 7);
        line(x, y, X, Y, sage, 4);
      };
      rail(-44, 18, -16, -22); rail(-16, -22, 8, 18); rail(8, 18, -44, 18);
      rail(-16, -22, 31, -22); rail(31, -22, 8, 18); rail(31, -22, 44, 18); rail(31, -22, 25, -43);
      box(-32, -32, 27, 7, '#ab7950', 3, 2);
      P.polyline([{ x: 19, y: -44 }, { x: 36, y: -44 }, { x: 40, y: -38 }], 4, INK);
      for (const x of [-44, 44, 8]) P.circle(x, 18, 3, '#83795b', INK, 1.3);
      line(8, 18, 17, 26, INK, 2);
      line(13, 26, 22, 26, INK, 3);
      // The parcel fits above the existing rear-wheel frame.
      line(-66, -13, -26, -13, INK, 3);
      box(-60, -33, 28, 18, cream, 0, 1.8);
      line(-46, -32, -46, -16, '#b7a17a', 2);
      break;
    }
    case 'armchair':
      for (const x of [-25, 25]) box(x - 5, 25, 10, 24, '#89603e', 0, 2);
      poly([[-40, -72], [-24, -72], [-22, -64], [-22, -2], [26, -2], [26, -29], [36, -29], [40, -22], [40, 24], [-40, 24]], '#d4a044');
      box(-21, 1, 46, 15, sage, 3, 2);
      poly([[-37, -70], [-27, -70], [-25, -64], [-25, -37], [-29, -39], [-32, -36], [-37, -38]], cream, INK, 1.6);
      break;
    case 'wardrobe':
      for (const x of [-23, 23]) box(x - 6, 67, 12, 16, '#997041', 0, 2);
      box(-35, -70, 70, 140, wood);
      line(0, -68, 0, 68, '#805630', 2);
      box(-37, -73, 74, 7, '#dfb574', 0, 2);
      for (const x of [-7, 4]) box(x, -5, 3, 17, cream, 0, 1.2);
      break;
    case 'basket':
      // Never fill the collision opening with a painted front wall.
      poly([[-39, -33], [-29, -33], [-29, 22], [29, 22], [29, -33], [39, -33], [39, 33], [-39, 33]], sage);
      for (const y of [-20, -6, 8]) {
        line(-38, y, -30, y, '#747b4d', 2);
        line(30, y, 38, y, '#747b4d', 2);
      }
      for (const x of [-20, 0, 20]) line(x, 24, x, 31, '#747b4d', 2);
      break;
    case 'rug':
      box(-55, -13, 110, 26, rust, 7, 2.5);
      for (const x of [-29, 18]) P.rect(x, -12, 12, 24, sage);
      P.circle(54, 0, 13, cream, INK, 2.5);
      P.polyline([{ x: 55, y: 9 }, { x: 47, y: 5 }, { x: 47, y: -5 }, { x: 54, y: -8 }, { x: 61, y: -3 }, { x: 59, y: 4 }, { x: 53, y: 4 }, { x: 52, y: -1 }], 2, rust);
      break;
    case 'lamp':
      box(-33, 51, 66, 11, '#9c7951', 0, 2.5);
      box(-4, -50, 8, 101, '#8b7051', 0, 2);
      poly([[-18, -75], [18, -75], [38, -31], [-38, -31]], cream);
      line(22, -30, 22, -10, INK, 1.5);
      P.circle(22, -8, 3, cream, INK, 1.5);
      break;
    case 'plant':
      for (const [x, y, dx, dy] of [[0, 12, -37, -35], [0, 6, -20, -58], [0, 4, 0, -72], [0, 6, 27, -59], [0, 12, 43, -27]] as const)
        poly([[x, y], [x + dx * 0.25 - dy * 0.17, y + dy * 0.25 + dx * 0.17], [x + dx, y + dy], [x + dx * 0.5 + dy * 0.17, y + dy * 0.5 - dx * 0.17]], '#92a565', INK, 2);
      poly([[-28, 7], [28, 7], [20, 51], [-19, 51]], '#ba7956');
      box(-30, 6, 60, 9, cream, 0, 2);
      poly([[-25, 47], [26, 47], [22, 54], [-21, 54]], cream, INK, 2);
      break;
    case 'oil':
      oil(P);
      break;
    case 'ice':
      ice(P);
      break;
    case 'glass':
      glass(P);
      break;
    case 'statue':
      statue(P);
      break;
    case 'gravityorb':
      orb(P, tick);
      break;
    case 'bomb':
      bomb(P, (m.fuse ?? 0) > 0, tick);
      break;
    case 'cake':
      cake(P);
      break;
    case 'aquarium':
      aquarium(P, m.slosh ?? 0, tick);
      break;
    case 'bonus':
      bonus(P);
      break;
  }
  P.restore();
  return true;
}

/**
 * The special pieces are drawn in the manner of the traced animals: flat facets, lit from
 * above, inside one warm brown line. Their outlines keep to the collision shapes in shapes.ts,
 * so a piece still looks as if it touches what it rests on.
 */
const BROWN = '#433027';
/** The line round a part, in the piece's own units. Half of it lies outside the outline. */
const BOLD = 2.6;
const CREAM = '#f6ead6';
const CREAM_SHADE = '#e6d4b8';
const TIMBER = '#d6a154';
const TIMBER_SHADE = '#bd8a41';

type Pt = readonly [number, number];
type Facet = readonly [fill: string, pts: readonly Pt[]];
const ring = (pts: readonly Pt[]) => pts.map(([x, y]) => ({ x, y }));

/** One part of a piece: its outline in a base tone, its facets over that, and the line round it. */
function part(P: Painter, outline: readonly Pt[], base: string, facets: readonly Facet[] = [], width = BOLD): void {
  const edge = ring(outline);
  P.poly(edge, base);
  for (const [fill, pts] of facets) P.poly(ring(pts), fill);
  P.poly(edge, null, BROWN, width);
}

/** A ball cut in ten flat sides, standing on one of them: light above, dark below. */
function ball(P: Painter, cx: number, cy: number, r: number, tones: readonly [light: string, mid: string, dark: string], shine?: string): void {
  const corner = (i: number): Pt => {
    const a = ((72 + i * 36) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const at = (x: number, y: number): Pt => [cx + x * r, cy + y * r];
  const [light, mid, dark] = tones;
  const facets: Facet[] = [
    [light, [corner(3), corner(4), corner(5), corner(6), corner(7), at(0.3, -0.22), at(-0.42, 0.08)]],
    [dark, [corner(9), corner(0), corner(1), corner(2), at(-0.2, 0.52), at(0.42, 0.3)]],
  ];
  if (shine) facets.push([shine, [at(-0.44, -0.5), at(-0.12, -0.64), at(0.02, -0.44), at(-0.3, -0.28)]]);
  part(P, Array.from({ length: 10 }, (_, i) => corner(i)), mid, facets);
}

function ice(P: Painter): void {
  const e = 28.2;
  part(P, [[-e + 7, -e], [e - 4, -e], [e, -e + 4], [e, e - 6], [e - 6, e], [-e + 3, e], [-e, e - 3], [-e, -e + 7]], '#b9d9e6', [
    ['#e9f5f8', [[-e + 7, -e], [e - 4, -e], [e, -e + 4], [18, -17], [-17, -17], [-e, -e + 7]]],
    ['#cfe6ee', [[-e, -e + 7], [-17, -17], [-17, 18], [-e, e - 3]]],
    ['#9fc8d9', [[e, -e + 4], [e, e - 6], [e - 6, e], [18, 18], [18, -17]]],
    ['#8dbacd', [[-e, e - 3], [-17, 18], [18, 18], [e - 6, e], [-e + 3, e]]],
    ['#e9f5f8', [[-9, 10], [4, -11], [10, -11], [-3, 10]]],
    ['#e9f5f8', [[4, 12], [10, 2], [13, 2], [7, 12]]],
  ]);
}

/** A pane of glass on edge, in a wooden clamp at each end. */
function glass(P: Painter): void {
  part(P, [[-6.4, -57], [6.4, -57], [6.4, 57], [-6.4, 57]], '#cfe6ee', [
    ['#e9f5f8', [[-6.4, -57], [6.4, -57], [6.4, -34], [-6.4, -10]]],
    ['#a9cfdd', [[-6.4, 26], [6.4, 2], [6.4, 57], [-6.4, 57]]],
  ]);
  for (const y of [-62.4, 56.6]) part(P, [[-7.2, y], [7.2, y], [7.2, y + 5.8], [-7.2, y + 5.8]], TIMBER, [], 2.4);
}

/** A stone bust on its plinth. */
function statue(P: Painter): void {
  const stone = '#bdb7ab';
  const lit = '#d3cec3';
  const shade = '#a8a195';
  part(P, [[-37, 30], [37, 30], [37, 54], [-37, 54]], '#9d978c', [
    ['#b3ada2', [[-37, 30], [37, 30], [37, 36.5], [-37, 36.5]]],
    ['#8a8479', [[20, 36.5], [37, 36.5], [37, 54], [28, 54]]],
  ]);
  part(P, [[-20.5, 30], [-20.5, 8], [-13, 0], [13, 0], [20.5, 8], [20.5, 30]], stone, [
    [lit, [[-20.5, 8], [-13, 0], [0, 0], [-7, 12]]],
    [shade, [[-20.5, 30], [-20.5, 19], [0, 13], [20.5, 19], [20.5, 30]]],
  ]);
  part(P, [[-9.5, -48.4], [9.5, -48.4], [19.5, -41], [23, -26], [18.5, -10], [8, 1], [-8, 1], [-18.5, -10], [-23, -26], [-19.5, -41]], stone, [
    [lit, [[-9.5, -48.4], [9.5, -48.4], [19.5, -41], [10, -35], [-10, -35], [-19.5, -41]]],
    [shade, [[19.5, -41], [23, -26], [18.5, -10], [8, 1], [6, -12], [10, -35]]],
    [lit, [[-1, -32], [3, -18.5], [-3, -18.5]]],
  ]);
  for (const side of [-1, 1]) P.poly(ring([[side * 11.5, -30.4], [side * 5.4, -31], [side * 5.4, -25.2], [side * 11.5, -24.6]]), BROWN);
  P.line(-5, -11, 5, -11, BROWN, 2);
}

/** A purple ball in a wooden cradle, with a small light going round it. */
function orb(P: Painter, tick: number): void {
  part(P, [[-19.5, 22.6], [19.5, 22.6], [26, 31], [-26, 31]], TIMBER, [[TIMBER_SHADE, [[8, 22.6], [19.5, 22.6], [26, 31], [14, 31]]]]);
  ball(P, 0, 0, 29.2, ['#9a80c4', '#7b5ea7', '#5f4686'], '#d9cdef');
  P.save();
  P.rotate(-0.32);
  P.circle(Math.cos(tick / 90) * 34, Math.sin(tick / 90) * 10, 2.6, CREAM, BROWN, 1.2);
  P.restore();
}

/** An iron ball with a cap and a fuse. The fuse sparks once it is lit. */
function bomb(P: Painter, lit: boolean, tick: number): void {
  P.polyline([{ x: 0, y: -31 }, { x: 4, y: -40 }, { x: 13, y: -43.5 }], 3, BROWN);
  ball(P, 0, 5, 27.6, ['#727583', '#5a5c6b', '#45475a']);
  part(P, [[-8.4, -31.4], [8.4, -31.4], [8.4, -17.6], [-8.4, -17.6]], '#8d8f9a', [['#a9abb5', [[-8.4, -31.4], [8.4, -31.4], [8.4, -26.6], [-8.4, -26.6]]]], 2.6);
  if (!lit) return;
  // The spark swells and shrinks about twice a second.
  const beat = 1 + 0.16 * Math.sin(tick / 5);
  const spark: Pt[] = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = (i % 2 ? 3.4 : 8) * beat;
    return [14 + Math.cos(a) * r, -44.5 + Math.sin(a) * r];
  });
  part(P, spark, '#f2c14e', [], 1.8);
}

/** Three tiers, each with icing running down from its top edge, and a cherry. */
function cake(P: Painter): void {
  part(P, [[-42, 32.5], [42, 32.5], [42, 35.5], [-42, 35.5]], '#9d978c', [], 2);
  for (const [w, top, h] of [[76, 8, 24], [56, -14, 22], [38, -34, 20]] as const) {
    const x = w / 2 - 0.8;
    const t = top + 0.6;
    const b = top + h;
    // The icing's lower edge, right to left, in drips of two lengths.
    const drips = Math.round((2 * x) / 6.4);
    const edge: Pt[] = [];
    for (let i = drips - 1; i >= 1; i--) edge.push([-x + (i * 2 * x) / drips, t + (i % 2 ? 10.5 : 5.5)]);
    part(P, [[-x, b], [-x, t + 2.4], [-x + 2.4, t], [x - 2.4, t], [x, t + 2.4], [x, b]], CREAM, [
      [CREAM_SHADE, [[x - w * 0.24, t], [x - 2.4, t], [x, t + 2.4], [x, b], [x - w * 0.15, b]]],
      ['#e7a3a8', [[-x, t + 2.4], [-x + 2.4, t], [x - 2.4, t], [x, t + 2.4], [x, t + 6.5], ...edge, [-x, t + 6.5]]],
    ]);
  }
  P.line(0, -42.5, 3, -48.5, BROWN, 2);
  const cherry: Pt[] = Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 4.6, -38.4 + Math.sin((i * Math.PI) / 3) * 4.6]);
  part(P, cherry, '#c9584c', [['#e07b6c', [[-4.6, -38.4], [-2.3, -42.4], [2.3, -42.4], [0, -39]]]], 2);
}

/** A glass tank on a wooden base: water that leans with the truck, sand, weeds and two fish. */
function aquarium(P: Painter, tilt: number, tick: number): void {
  const tank: Pt[] = [[-44, -29], [44, -29], [44, 29.5], [-44, 29.5]];
  P.poly(ring(tank), '#dceef0');
  P.poly(ring([[-42.5, -16 - tilt * 30], [42.5, -16 + tilt * 30], [42.5, 28], [-42.5, 28]]), '#a6d3de');
  P.poly(ring([[-42.5, 4 - tilt * 12], [42.5, -4 + tilt * 12], [42.5, 28], [-42.5, 28]]), '#8cc3d2');
  for (const [x, h, tone] of [[-31, 26, '#7fa05a'], [-24, 17, '#93b56b'], [-17, 21, '#7fa05a'], [27, 15, '#93b56b']] as const) {
    const sway = Math.sin(tick / 45 + x) * 2.5;
    P.poly(ring([[x - 2.6, 22], [x - 1.6 + sway * 0.5, 22 - h * 0.55], [x + sway, 22 - h], [x + 2 + sway * 0.5, 22 - h * 0.5], [x + 2.6, 22]]), tone);
  }
  P.poly(ring([[-42.5, 28], [-42.5, 21.5], [-27, 19.5], [-9, 23], [9, 20], [27, 22.5], [42.5, 20.5], [42.5, 28]]), '#e0c58f');
  P.poly(ring([[-9, 23], [9, 20], [27, 22.5], [42.5, 20.5], [42.5, 28], [-2, 28]]), '#cdb07a');
  for (let i = 0; i < 2; i++) {
    const t = tick / (80 + i * 20) + i * 2;
    const x = Math.sin(t) * 24;
    const y = i * 13 - 6;
    const d = Math.cos(t) > 0 ? 1 : -1;
    P.poly(ring([[x - d * 5, y], [x - d * 12, y - 4.5], [x - d * 12, y + 4.5]]), '#d9854a');
    P.poly(ring([[x + d * 9, y], [x + d * 2, y - 5], [x - d * 7, y], [x + d * 2, y + 5]]), '#eda65c');
    P.poly(ring([[x + d * 9, y], [x + d * 2, y + 5], [x - d * 7, y]]), '#dc8f4b');
    P.circle(x + d * 4.5, y - 1.4, 1.1, BROWN);
  }
  // The pane catches the light.
  const alpha = P.alpha;
  P.alpha = alpha * 0.4;
  P.poly(ring([[-38, -24], [-27, -24], [-37, 14], [-42.5, 14], [-42.5, -6]]), '#ffffff');
  P.alpha = alpha;
  P.poly(ring(tank), null, BROWN, BOLD);
  part(P, [[-44, -29.4], [44, -29.4], [44, -24], [-44, -24]], '#a98a66', [], 2.4);
  part(P, [[-47, 30.6], [47, 30.6], [47, 37], [-47, 37]], '#a98a66', [['#8d7152', [[20, 30.6], [47, 30.6], [47, 37], [26, 37]]]], 2.4);
}

/** An amber bottle with a drop on its label. */
function oil(P: Painter): void {
  part(P, [[-17, 34], [-17, -10], [-7, -18.5], [-7, -28.5], [7, -28.5], [7, -18.5], [17, -10], [17, 34]], '#c99a3f', [
    ['#e0b95c', [[-17, 34], [-17, -10], [-7, -18.5], [-7, -28.5], [-1.5, -28.5], [-1.5, -16], [-9.5, -8], [-9.5, 34]]],
    ['#a67a2c', [[10.5, 34], [10.5, -4.5], [17, -10], [17, 34]]],
  ]);
  part(P, [[-8.2, -34.2], [8.2, -34.2], [8.2, -28], [-8.2, -28]], '#6b5a48', [], 2.4);
  part(P, [[-11.5, 0], [11.5, 0], [11.5, 23], [-11.5, 23]], CREAM, [[CREAM_SHADE, [[4, 0], [11.5, 0], [11.5, 23], [7, 23]]]], 1.6);
  P.poly(ring([[0, 3.5], [5.6, 13], [3.6, 18], [0, 19.6], [-3.6, 18], [-5.6, 13]]), '#5b4632');
  P.poly(ring([[0, 3.5], [0, 19.6], [-3.6, 18], [-5.6, 13]]), '#77603f');
}

/** A wooden crate with a star cut in facets on its front. */
function bonus(P: Painter): void {
  const e = 27.2;
  part(P, [[-e, -e], [e, -e], [e, e], [-e, e]], TIMBER, [
    ['#e6bd74', [[-e, -e], [e, -e], [e - 7, -e + 7], [-e + 7, -e + 7], [-e + 7, e - 7], [-e, e]]],
    [TIMBER_SHADE, [[e, -e], [e, e], [-e, e], [-e + 7, e - 7], [e - 7, e - 7], [e - 7, -e + 7]]],
  ]);
  const point = (i: number): Pt => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? 6.6 : 16;
    return [Math.cos(a) * r, 1 + Math.sin(a) * r];
  };
  const star = Array.from({ length: 10 }, (_, i) => point(i));
  part(P, star, CREAM, Array.from({ length: 5 }, (_, i): Facet => [CREAM_SHADE, [[0, 1], point(i * 2), point(i * 2 + 1)]]), 2);
}
