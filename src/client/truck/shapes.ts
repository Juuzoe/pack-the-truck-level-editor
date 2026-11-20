import { SvgArt, glueArtIcon } from './svg-art';
import { BONUS_POINTS } from '../../shared/levels';
import { drawAnimal } from './animals';
import { drawIllustratedCargo } from './cargo-art';
import { C, M, clamp, meta, partsOf, type Body, type Meta } from './core';
import type { Painter } from './painter';

const ANIMALS = new Set([
  'elephant',
  'giraffe',
  'sheep',
  'crocodile',
  'penguin',
  'rabbit',
  'tortoise',
  'sloth',
  'duck',
  'duckling',
  'gorilla',
  'goose',
  'cat',
]);
const EVERYDAY = new Set(['box', 'suitcase', 'lamp', 'plant', 'oil', 'bonus']);
const FURNITURE = new Set([
  'barrel',
  'longcrate',
  'ladder',
  'bench',
  'bicycle',
  'armchair',
  'wardrobe',
  'basket',
  'rug',
]);
/** Mission pieces: delicate, with their own drawings. */
const KEEPSAKES = new Set(['cake', 'aquarium']);
const FRAGILE = new Set(['lamp', 'plant', 'oil', 'cake', 'aquarium']);
/** A duckling is the duck's own shape at this size. */
const DUCKLING_SIZE = 0.62;

type Builder = {
  parts: Body[];
  R: (dx: number, dy: number, w: number, h: number, angle?: number) => void;
  D: (dx: number, dy: number, r: number) => void;
};

function builder(x: number, y: number, s: number): Builder {
  const parts: Body[] = [];
  return {
    parts,
    R: (dx, dy, w, h, angle = 0) => {
      parts.push(M.Bodies.rectangle(x + dx * s, y + dy * s, w * s, h * s, { angle }));
    },
    D: (dx, dy, r) => {
      parts.push(M.Bodies.circle(x + dx * s, y + dy * s, r * s));
    },
  };
}

/** Records how the drawing maps onto the body, whose centre is now its centre of mass. */
function settle(b: Body, plugin: Meta, x: number, y: number, s: number): Body {
  b.plugin = { ...plugin, visualScale: s, visualOffset: { x: b.position.x - x, y: b.position.y - y } };
  M.Body.setPosition(b, { x, y });
  return b;
}

/** Cartons, luggage and fragile household items. */
function everyday(kind: string, x: number, y: number, s: number): Body {
  const { parts, R, D } = builder(x, y, s);
  let color: string = C.gold;
  if (kind === 'lamp') {
    R(0, 56, 66, 11);
    R(0, 2, 9, 104);
    parts.push(M.Bodies.trapezoid(x, y - 53 * s, 76 * s, 44 * s, 0.55));
  } else if (kind === 'plant') {
    parts.push(M.Bodies.trapezoid(x, y + 30 * s, 56 * s, 45 * s, 0.3));
    R(0, -7, 7, 50);
    D(-15, -30, 23);
    D(13, -42, 22);
    D(24, -18, 21);
    color = '#7cac83';
  } else if (kind === 'suitcase') {
    R(0, 0, 76, 55);
    R(0, -34, 30, 10);
    D(-25, 30, 6);
    D(25, 30, 6);
    color = C.red;
  } else if (kind === 'oil') {
    R(0, 10, 36, 50);
    R(0, -22, 14, 16);
    R(0, -32, 18, 6);
    color = '#d6a740';
  } else if (kind === 'bonus') {
    R(0, 0, 56, 56);
    color = '#e9c45a';
  } else {
    R(0, 0, 63, 63);
    color = '#ba9b73';
  }
  const b = M.Body.create({
    parts,
    friction: 0.82,
    frictionStatic: 1,
    restitution: 0.06,
    density: 0.0018,
  });
  const visualOffset = { x: b.position.x - x, y: b.position.y - y };
  M.Body.setPosition(b, { x, y });
  b.plugin = {
    color,
    cargo: kind,
    fragile: FRAGILE.has(kind),
    health: 100,
    visualScale: s,
    visualOffset,
  } satisfies Meta;
  return b;
}

/** Ordinary moving-day objects. The open frames are compound collision shapes. */
function furniture(kind: string, x: number, y: number, s: number): Body {
  const { parts, R, D } = builder(x, y, s);
  const rail = (ax: number, ay: number, bx: number, by: number, w: number) =>
    R((ax + bx) / 2, (ay + by) / 2, Math.hypot(bx - ax, by - ay), w, Math.atan2(by - ay, bx - ax));
  let color = '#c59c70';
  switch (kind) {
    case 'barrel':
      R(0, 0, 48, 42);
      D(0, -18, 24);
      D(0, 18, 24);
      color = '#b58d62';
      break;
    case 'longcrate':
      R(0, 0, 120, 34);
      color = '#b89b75';
      break;
    case 'ladder':
      R(-18, 0, 9, 146);
      R(18, 0, 9, 146);
      for (let yy = -55; yy <= 55; yy += 22) R(0, yy, 33, 7);
      color = '#91adb2';
      break;
    case 'bench':
      R(0, -18, 112, 13);
      R(-40, 12, 13, 54);
      R(40, 12, 13, 54);
      color = '#ac9275';
      break;
    case 'bicycle':
      D(-44, 18, 27);
      D(44, 18, 27);
      rail(-44, 18, -16, -22, 7);
      rail(-16, -22, 8, 18, 7);
      rail(8, 18, -44, 18, 7);
      rail(-16, -22, 31, -22, 7);
      rail(31, -22, 8, 18, 7);
      rail(31, -22, 44, 18, 7);
      R(-19, -29, 27, 7);
      rail(31, -22, 25, -43, 6);
      R(31, -44, 25, 6);
      color = '#87aca5';
      break;
    case 'armchair':
      R(0, 12, 80, 25);
      R(-31, -25, 18, 94);
      R(33, -3, 14, 53);
      R(-25, 36, 11, 25);
      R(25, 36, 11, 25);
      color = '#b88c87';
      break;
    case 'wardrobe':
      R(0, 0, 70, 140);
      R(-23, 76, 12, 15);
      R(23, 76, 12, 15);
      color = '#a88b6e';
      break;
    case 'basket':
      R(0, 27, 78, 11);
      R(-34, -1, 10, 65);
      R(34, -1, 10, 65);
      color = '#a8bda5';
      break;
    case 'rug':
      R(0, 0, 112, 27);
      D(-55, 0, 13.5);
      D(55, 0, 13.5);
      color = '#ac91ae';
      break;
  }
  const b = M.Body.create({ parts, friction: 0.85, frictionStatic: 1, restitution: 0.06, density: 0.0018 });
  return settle(b, { color, shape: kind, kind, ordinaryCargo: true }, x, y, s);
}

/** The wedding cake and the aquarium: mission pieces that must arrive whole. */
function keepsake(kind: string, x: number, y: number, s: number): Body {
  const { parts, R, D } = builder(x, y, s);
  let color: string;
  if (kind === 'cake') {
    R(0, 34, 86, 5);
    R(0, 20, 76, 24);
    R(0, -3, 56, 22);
    R(0, -24, 38, 20);
    D(0, -38, 5);
    color = '#fff1df';
  } else {
    R(0, 0, 90, 60);
    R(0, 34, 96, 8);
    color = '#cfeef7';
  }
  const b = M.Body.create({ parts, friction: 0.82, frictionStatic: 1, restitution: 0.04, density: 0.0018 });
  return settle(b, { color, cargo: kind, fragile: true, health: 100 }, x, y, s);
}

/** Passengers and the impact bomb. */
function special(kind: string, x: number, y: number, size: number): Body {
  const s = kind === 'duckling' ? size * DUCKLING_SIZE : size;
  const { parts, R, D } = builder(x, y, s);
  const P = (pts: [number, number][]) => {
    const v = pts.map(([a, b]) => ({ x: x + a * s, y: y + b * s }));
    const cx = v.reduce((n, p) => n + p.x, 0) / v.length;
    const cy = v.reduce((n, p) => n + p.y, 0) / v.length;
    parts.push(M.Bodies.fromVertices(cx, cy, [v], {}, true));
  };
  let color: string;
  switch (kind) {
    case 'elephant':
      R(0, 0, 100, 59);
      D(49, -10, 28);
      D(27, -12, 29);
      R(69, 18, 14, 48);
      R(61, 40, 29, 12);
      R(-35, 42, 16, 45);
      R(27, 42, 16, 45);
      color = '#a4a7b2';
      break;
    case 'giraffe':
      R(-9, 14, 95, 44);
      R(30, -37, 19, 111);
      R(47, -91, 49, 25);
      R(-40, 56, 12, 53);
      R(18, 56, 12, 53);
      color = '#d5b86e';
      break;
    case 'sheep':
      D(-23, -6, 28);
      D(8, -12, 32);
      D(30, 0, 23);
      D(48, 3, 18);
      R(-25, 29, 11, 38);
      R(22, 29, 11, 38);
      color = '#e7dfc7';
      break;
    case 'crocodile':
      R(-9, 0, 105, 31);
      R(58, -2, 55, 21);
      P([[-55, -13], [-97, 5], [-49, 11]]);
      R(-32, 24, 18, 27);
      R(26, 24, 18, 27);
      color = '#88a97d';
      break;
    case 'penguin':
      parts.push(M.Bodies.polygon(x, y, 12, 34 * s));
      D(0, -34, 22);
      R(-17, 37, 32, 12);
      R(17, 37, 32, 12);
      color = '#557786';
      break;
    case 'rabbit':
      D(0, 9, 27);
      D(19, -18, 22);
      R(14, -51, 12, 47, -0.15);
      R(32, -48, 12, 44, 0.2);
      D(-24, 18, 13);
      R(17, 37, 40, 13);
      color = '#ccb4ce';
      break;
    case 'tortoise':
      D(0, 0, 34);
      R(0, 18, 67, 20);
      D(43, 12, 14);
      R(-22, 32, 17, 15);
      R(23, 32, 17, 15);
      color = '#90ad6b';
      break;
    case 'duck':
    case 'duckling':
      D(0, 4, 24);
      D(22, -18, 13);
      R(2, 28, 28, 6);
      color = kind === 'duck' ? '#f6f2e6' : '#ffd84d';
      break;
    case 'sloth':
      D(0, 4, 29);
      D(29, -11, 18);
      R(-1, 30, 44, 10);
      color = '#a68b6c';
      break;
    case 'gorilla':
      // A broad body, the head up front, knuckles on the floor and short hind legs.
      D(-8, 2, 34);
      D(22, -30, 19);
      R(33, 18, 15, 46);
      R(-18, 32, 26, 22);
      color = '#4a4552';
      break;
    case 'goose':
      D(-6, 10, 22);
      D(12, 12, 17);
      R(24, -12, 9, 34);
      D(27, -34, 10);
      R(5, 34, 18, 6);
      color = '#f4f2ea';
      break;
    case 'cat':
      R(-2, 8, 46, 22);
      D(26, -6, 13);
      R(-2, 23, 40, 10);
      color = '#e9a35a';
      break;
    case 'ice':
      R(0, 0, 58, 58); color = '#a5e8fa'; break;
    case 'glass':
      R(0, 0, 16, 126); color = '#b2e2eb'; break;
    case 'statue':
      R(0, 42, 76, 26); R(0, 13, 43, 38); D(0, -25, 25); color = '#959ba4'; break;
    case 'gravityorb':
      D(0, 0, 30); R(0, 27, 54, 10); color = '#513a78'; break;
    case 'bomb':
      D(0, 5, 28);
      R(0, -24, 19, 17);
      color = '#b46160';
      break;
    default:
      R(0, 0, 58, 58);
      color = '#a8aaa3';
  }
  const b = M.Body.create({ parts, friction: 0.85, frictionStatic: 1, restitution: 0.06, density: 0.0018 });
  settle(b, { color, kind, shape: kind }, x, y, s);
  const m = meta(b);
  if (ANIMALS.has(kind)) {
    m.animal = true;
    m.health = 100;
    M.Body.setDensity(b, kind === 'elephant' ? 0.004 : 0.0018);
  }
  if (kind === 'bomb') {
    m.bomb = true;
    m.health = 100;
    m.fuse = 0;
  }
  return b;
}

/** Builds a cargo body centred on (x, y). It is not added to the world. */
export function makeShape(kind: string, x: number, y: number, s = 1): Body {
  if (FURNITURE.has(kind)) return furniture(kind, x, y, s);
  if (EVERYDAY.has(kind)) return everyday(kind, x, y, s);
  if (KEEPSAKES.has(kind)) return keepsake(kind, x, y, s);
  return special(kind, x, y, s);
}

const icons = new Map<string, string>();

/** A matching SVG thumbnail rendered with the same detailed object artwork. */
export function shapeIcon(kind: string): string {
  const cached = icons.get(kind);
  if (cached) return cached;
  if (kind === 'glue') {
    const svg = glueArtIcon();
    icons.set(kind, svg);
    return svg;
  }
  const b = makeShape(kind, 0, 0, 1);
  const bb = b.bounds;
  const margin = kind === 'sloth' ? 24 : 9;
  const view = [
    bb.min.x - margin,
    bb.min.y - margin,
    bb.max.x - bb.min.x + margin * 2,
    bb.max.y - bb.min.y + margin * 2,
  ];
  const art = new SvgArt();
  drawCargo(art.pen(), b, 0);
  const svg = art.svg(view);
  icons.set(kind, svg);
  return svg;
}

/**
 * A lost animal's picture for the result card, with the game's own artwork: standing on the
 * road with the cross brow it wears after falling out (animals.ts), under a little rain cloud
 * of its own. A square SVG.
 */
export function lostPortrait(kind: string): string {
  const b = makeShape(kind, 0, 0, 1);
  const m = meta(b);
  // On its feet after the fall, and offended; mid-stride, eyes open.
  m.mood = 2;
  m.animalTime = 0;
  const bb = b.bounds;
  const w = bb.max.x - bb.min.x;
  const h = bb.max.y - bb.min.y;
  const side = Math.max(w, h) * 1.45 + 34;
  const mid = (bb.min.x + bb.max.x) / 2;
  const feet = bb.max.y;
  const bottom = feet + side * 0.15;
  const x0 = mid - side / 2;
  const y0 = bottom - side;
  const art = new SvgArt();
  const P = art.pen();
  // Sky, a strip of road and the grass verge.
  P.rect(x0, y0, side, side, '#bfe7f3');
  P.rect(x0, feet - 2, side, side * 0.07, '#5b5563');
  P.rect(x0, feet - 2 + side * 0.07, side, side, '#79b55a');
  drawCargo(P, b, 0);
  // The rain cloud, over the animal's head end.
  const r = side * 0.075;
  const cx = mid + w * 0.18;
  const cy = Math.max(y0 + r * 1.6, bb.min.y - r * 2.2);
  for (let i = -1; i <= 1; i++) P.line(cx + i * r * 0.8, cy + r * 0.7, cx + i * r * 0.8 - r * 0.25, cy + r * 1.6, '#3d86c6', Math.max(1.5, r * 0.18));
  // Drawn twice, inked then filled, so the puffs merge into one outlined cloud.
  const puffs = (stroke: string | null) => {
    const width = Math.max(1.5, r * 0.16) * 2;
    P.ellipse(cx, cy + r * 0.25, r * 1.7, r * 0.75, '#c9d3da', stroke, width);
    P.circle(cx - r * 0.55, cy - r * 0.05, r * 0.7, '#c9d3da', stroke, width);
    P.circle(cx + r * 0.45, cy - r * 0.25, r * 0.85, '#c9d3da', stroke, width);
  };
  puffs(C.ink);
  puffs(null);
  return art.svg([x0, y0, side, side]);
}

export function drawBody(P: Painter, b: Body): void {
  const col = meta(b).color;
  const width = 2.2 * (meta(b).packScale ?? 1);
  for (const p of partsOf(b)) {
    if (p.circleRadius) P.circle(p.position.x, p.position.y, p.circleRadius, col, C.ink, width);
    else P.poly(p.vertices ?? [], col, C.ink, width);
  }
}

function drawFurnitureDetail(P: Painter, b: Body, k: string): void {
  const m = meta(b);
  const s = m.visualScale ?? 1;
  const o = m.visualOffset ?? { x: 0, y: 0 };
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(b.angle);
  P.translate(-o.x, -o.y);
  P.scale(s);
  switch (k) {
    case 'barrel':
      for (const yy of [-25, 25]) P.rect(-23, yy - 4, 46, 8, '#536e70', 2);
      P.line(0, -45, 0, 45, '#886a50', 2);
      break;
    case 'longcrate':
      for (const xx of [-36, 36]) P.rect(xx - 5, -17, 10, 34, '#ddd0a6');
      P.line(-55, 0, 55, 0, '#927653', 1.5);
      break;
    case 'bicycle':
      for (const xx of [-44, 44]) {
        P.circle(xx, 18, 22, '#33484a');
        P.circle(xx, 18, 18, null, '#b9cbc3');
        for (let a = 0; a < Math.PI; a += Math.PI / 3) {
          P.line(xx + Math.cos(a) * 18, 18 + Math.sin(a) * 18, xx - Math.cos(a) * 18, 18 - Math.sin(a) * 18, '#b9cbc3', 1);
        }
      }
      P.circle(8, 18, 7, '#b9cbc3');
      break;
    case 'bench':
      P.line(-51, -19, 51, -19, '#d4c09a', 2);
      P.line(-40, -8, -40, 37, '#887158', 2);
      P.line(40, -8, 40, 37, '#887158', 2);
      break;
    case 'armchair':
      P.rect(-18, -10, 42, 19, '#d1a69d', 5);
      P.line(-17, 19, 23, 19, '#936d70', 2);
      break;
    case 'wardrobe':
      P.line(0, -64, 0, 67, '#7c6453', 2);
      P.rect(-5, -4, 3, 18, '#e5c690', 1);
      P.rect(3, -4, 3, 18, '#e5c690', 1);
      break;
    case 'basket':
      for (let yy = -24; yy < 25; yy += 12) {
        P.line(-38, yy, -30, yy, '#78927f', 2);
        P.line(30, yy, 38, yy, '#78927f', 2);
      }
      P.line(-34, 25, 34, 25, '#d1dac3', 2);
      break;
    case 'rug':
      for (let xx = -35; xx <= 35; xx += 23) P.rect(xx - 3, -13, 6, 26, '#d0b7cc');
      P.circle(54, 0, 9, null, '#735f7e');
      P.circle(54, 0, 4, null, '#735f7e');
      break;
  }
  P.restore();
}

/** Draws a cargo body with its details: animals, furniture trim, the bomb's fuse. */
export function drawCargo(P: Painter, b: Body, tick: number): void {
  const m = meta(b);
  if (m.animal && m.visualScale) {
    drawAnimal(P, b);
    return;
  }
  if (drawIllustratedCargo(P, b, tick)) return;
  drawBody(P, b);
  const k = m.shape ?? m.cargo ?? m.kind ?? '';
  if (FURNITURE.has(k)) {
    drawFurnitureDetail(P, b, k);
    return;
  }
  if (KEEPSAKES.has(k)) {
    drawKeepsake(P, b, k, tick);
    return;
  }
  if (['ice', 'glass', 'statue', 'gravityorb'].includes(k)) {
    const scale = m.visualScale ?? 1,
      offset = m.visualOffset ?? { x: 0, y: 0 };
    P.save();
    P.translate(b.position.x, b.position.y);
    P.rotate(b.angle);
    P.translate(-offset.x, -offset.y);
    P.scale(scale);
    if (k === 'ice') {
      P.strokeRect(-24, -24, 48, 48, '#edfcff', 3);
      P.poly(
        [
          { x: -27, y: -27 },
          { x: 27, y: -27 },
          { x: 17, y: -16 },
          { x: -17, y: -16 },
        ],
        '#dbf8ff'
      );
      P.line(-17, 12, 10, -15, '#ffffff', 4);
      P.line(-5, 22, 20, -3, '#dcf6ff', 2);
    } else if (k === 'glass') {
      P.strokeRect(-7, -62, 14, 124, '#e8fcff', 2);
      P.line(-4, -44, 4, -19, '#ffffff', 3);
      P.line(-4, 9, 4, 34, '#ffffff', 2);
      for (const y of [-60, 56]) P.rect(-10, y, 20, 5, '#688f9b', 1);
    } else if (k === 'statue') {
      P.line(-17, -30, -7, -32, '#515965', 3);
      P.line(7, -32, 17, -30, '#515965', 3);
      P.line(0, -29, -3, -13, '#5f6771', 2);
      P.line(-8, -7, 8, -7, '#616772', 2);
      P.rect(-22, 5, 44, 7, '#bbc0c7', 2);
      P.rect(-34, 37, 68, 7, '#c6c9cc', 2);
      P.line(-29, 48, 29, 48, '#747c88', 2);
      P.line(-10, 17, 8, 28, '#747c88', 2);
    } else {
      const phase = tick / 45;
      P.circle(0, 0, 24, '#251536', '#bb8bff', 2);
      P.circle(0, 0, 12, '#100b1c', '#e0c8ff', 2);
      P.ellipse(0, 0, 34, 10, null, '#b99aee', 3);
      for (let i = 0; i < 3; i++) {
        const a = phase + (i * Math.PI * 2) / 3;
        P.circle(Math.cos(a) * 27, Math.sin(a) * 11, 3, '#e3bfff');
      }
    }
    P.restore();
    return;
  }
  if (k === 'oil') {
    // The body's centre of mass sits about 5 units above the middle of the bottle.
    P.save();
    P.translate(b.position.x, b.position.y);
    P.rotate(b.angle);
    P.scale(m.visualScale ?? 1);
    P.rect(-15, -1, 30, 15, '#2c2a1e', 2);
    P.text('OIL', 0, 11, 14, C.gold, 'center');
    P.rect(-14, -16, 4, 13, '#f0d68a', 2);
    P.restore();
    return;
  }
  if (k === 'bonus') {
    P.save();
    P.translate(b.position.x, b.position.y);
    P.rotate(b.angle);
    P.scale(m.visualScale ?? 1);
    P.strokeRect(-24, -24, 48, 48, '#a9832c', 3);
    const star = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 7 : 17;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r - 3 };
    });
    P.poly(star, '#fff2c2', '#a9832c', 1.5);
    P.text(`+${BONUS_POINTS}`, 0, 21, 12, '#5b4314', 'center');
    P.restore();
    return;
  }
  if (m.bomb) {
    const fuse = m.fuse ?? 0;
    P.save();
    P.translate(b.position.x, b.position.y);
    P.rotate(b.angle);
    P.scale(clamp(Math.sqrt(b.area) / 70, 0.5, 1.4));
    P.text(
      fuse > 0 ? String(Math.ceil(fuse / 60)) : '!',
      0,
      14,
      23,
      C.text,
      'center'
    );
    P.line(0, -29, 12, -43, C.gold, 4);
    if (fuse > 0) P.circle(13, -44, 5 + (tick % 8) / 3, C.red);
    P.restore();
  }
}

/** Frosting and a cherry on the cake; water, gravel, a weed and two fish in the aquarium. */
function drawKeepsake(P: Painter, b: Body, k: string, tick: number): void {
  const m = meta(b);
  const s = m.visualScale ?? 1;
  const o = m.visualOffset ?? { x: 0, y: 0 };
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(b.angle);
  P.translate(-o.x, -o.y);
  P.scale(s);
  if (k === 'cake') {
    // A pink drip of frosting along the top of each tier, then sprinkles and a cherry.
    for (const [w, top] of [[76, 8], [56, -14], [38, -34]] as const) {
      P.rect(-w / 2, top, w, 5, '#f7a8c4', 2);
      for (let x = -w / 2 + 5; x < w / 2 - 2; x += 9) P.circle(x, top + 5, 2.6, '#f7a8c4');
    }
    for (const [x, y, c] of [[-24, 22, '#5cc8ff'], [-6, 26, '#84d977'], [14, 20, '#ffcb47'], [26, 27, '#e86bb0'], [-14, 0, '#5cc8ff'], [10, -2, '#84d977']] as const) {
      P.rect(x, y, 5, 2, c, 1);
    }
    P.circle(0, -40, 5, '#e0414f', C.ink, 1.5);
    P.line(0, -45, 3, -50, '#4d7a3a', 1.5);
  } else {
    // The water leans against the truck's acceleration and settles back.
    const tilt = m.slosh ?? 0;
    const top = -20;
    const left = -41;
    const right = 41;
    P.poly(
      [
        { x: left, y: top - tilt * 40 },
        { x: right, y: top + tilt * 40 },
        { x: right, y: 26 },
        { x: left, y: 26 },
      ],
      'rgba(64,160,214,.55)'
    );
    P.rect(left, 19, right - left, 7, '#d9c08a', 2);
    for (const [x, h] of [[-28, 20], [-22, 14], [26, 18]] as const) P.line(x, 20, x + Math.sin(tick / 30 + x) * 3, 20 - h, '#4d9a5a', 3);
    for (let i = 0; i < 2; i++) {
      const swim = Math.sin(tick / (70 + i * 25) + i * 2);
      const dir = Math.cos(tick / (70 + i * 25) + i * 2) > 0 ? 1 : -1;
      const fx = swim * 26;
      const fy = -4 + i * 12 + Math.sin(tick / 20 + i) * 2;
      P.ellipse(fx, fy, 7, 4.5, i ? '#ff9a3c' : '#ff6b4a');
      P.poly([{ x: fx - dir * 6, y: fy }, { x: fx - dir * 12, y: fy - 4 }, { x: fx - dir * 12, y: fy + 4 }], i ? '#ff9a3c' : '#ff6b4a');
      P.circle(fx + dir * 3.5, fy - 1, 1.1, C.ink);
    }
    const bubble = (tick / 2) % 40;
    P.circle(18, 18 - bubble, 2, null, 'rgba(255,255,255,.8)', 1);
    P.line(-36, -24, -30, 16, 'rgba(255,255,255,.55)', 3);
  }
  P.restore();
}

/** A dark, glossy coat on anything the oil splashed. */
export function drawOily(P: Painter, b: Body): void {
  const m = meta(b);
  if (!m.oily || m.dead) return;
  for (const part of partsOf(b)) {
    if (part.circleRadius) P.circle(part.position.x, part.position.y, part.circleRadius, 'rgba(38,30,12,.38)');
    else P.poly(part.vertices ?? [], 'rgba(38,30,12,.38)');
  }
  const f = m.packScale ?? 1;
  P.circle(b.position.x - 4 * f, b.bounds.min.y + 5 * f, 2.6 * f, '#1d1a10');
  P.circle(b.position.x + 6 * f, b.bounds.min.y + 9 * f, 1.8 * f, '#1d1a10');
}

/**
 * A short highlight makes hits readable on small screens. It is a single flash rather
 * than a strobe, to stay well under three flashes a second (WCAG 2.3.1).
 */
export function drawHitFlash(P: Painter, b: Body, now: number): void {
  const m = meta(b);
  if (!m.hitFlashUntil || now >= m.hitFlashUntil) return;
  for (const part of partsOf(b)) {
    if (part.circleRadius) P.circle(part.position.x, part.position.y, part.circleRadius, 'rgba(255,239,214,.78)', '#ff786b', 2.5);
    else P.poly(part.vertices ?? [], 'rgba(255,239,214,.78)', '#ff786b', 2.5);
  }
}
