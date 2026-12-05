import type { Painter } from './painter';
import { meta, partsOf, type Body, type Vec } from './core';
import type { Bed } from './fixtures';
import { INK } from './ink-art';
import type { TruckPaint } from './garage';
import { drawBalloon, drawBirds, drawFence, drawField, drawMeadow, drawRoadside, drawTreeLine, type Scenery } from './scenery';
import type { Biome } from './biomes';
import type { Frame } from './art/world-frames';

const poly = (
  P: Painter,
  pts: [number, number][],
  fill: string,
  stroke: string | null = INK,
  w = 2.5
) =>
  P.poly(
    pts.map(([x, y]) => ({ x, y })),
    fill,
    stroke,
    w
  );
const box = (
  P: Painter,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  r = 2,
  edge = 2.4
) => {
  P.rect(x - edge / 2, y - edge / 2, w + edge, h + edge, INK, r + edge / 2);
  P.rect(x, y, w, h, fill, r);
};

/**
 * The driver's head from the eyes up, in what they wear: their usual green cap, or an outfit
 * from the garage. The window leaves little room over the head, so the hats are low ones.
 */
function driverOutfit(P: Painter, outfit: string): void {
  const capped = outfit === 'none' || outfit === 'cap' || outfit === 'shades' || outfit === 'flower';
  if (capped) {
    // The cap, green as ever, or red with a white front for the Driver's cap.
    const cap = outfit === 'cap' ? '#d6453d' : '#6b7d5a';
    poly(P, [[39, -43], [37, -48], [41, -53], [52, -54], [58, -50], [57, -45], [46, -46], [44, -40]], cap, INK, 1.3);
    poly(P, [[48, -47], [63, -47], [65, -44], [54, -44]], cap, INK, 1.2);
    if (outfit === 'cap') poly(P, [[47, -53], [52, -54], [57, -50], [56, -47], [48, -47]], '#ffffff', null);
  } else {
    // Hair, with the hat on top of it.
    poly(P, [[39, -43], [38, -48], [42, -52], [51, -53], [57, -49], [56, -45], [47, -45], [44, -40]], '#5a3d2b', INK, 1.3);
  }
  if (outfit === 'flower') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      P.circle(42 + Math.cos(a) * 2.6, -49 + Math.sin(a) * 2.6, 1.9, '#f4a3b5', INK, 0.7);
    }
    P.circle(42, -49, 1.5, '#ffcb47', INK, 0.7);
  } else if (outfit === 'party') {
    poly(P, [[42, -51], [47, -65], [53, -52]], '#ff7b5c', INK, 1.2);
    P.line(44, -56, 51, -56, '#ffcb47', 1.6);
    P.circle(47, -65.5, 1.8, '#ffcb47', INK, 0.8);
  } else if (outfit === 'crown') {
    poly(P, [[41, -51], [41, -59], [44, -55], [47.5, -61], [51, -55], [54, -59], [54, -51]], '#ffcb47', INK, 1.2);
    P.circle(47.5, -53.5, 1.1, '#ee8c7a');
  }
  // The eye, with its brow; sunglasses over it for the Sunglasses outfit.
  P.line(52, -41, 57, -40, INK, 1.4);
  if (outfit === 'shades') {
    P.rect(50.5, -41.5, 8.5, 5.5, INK, 2);
    P.line(51, -40, 44, -42, INK, 1.2);
    P.line(52.5, -40, 55.5, -40, '#8ebbd2', 1);
  } else P.ellipse(55, -38, 1, 1.6, INK);
}

/** Pure drawing: the road pose and all truck/cargo collision bodies stay untouched. */
export function illustratedTruck(
  P: Painter,
  bed: Bed,
  wheels: { wheelX: number[]; wheelY: number; radius: number },
  travel: number,
  braking: boolean,
  paint: TruckPaint,
  /** The driver's outfit from the garage (shared/garage.ts). */
  outfit = 'none'
): void {
  const { right, oy, ox, cw, f } = bed;
  P.save();
  P.translate(right, oy);
  P.scale(f);
  box(P, -cw / f - 14, 18, cw / f + 126, 22, '#626d68', 4);
  P.rect(-cw / f - 9, 21, cw / f + 117, 5, '#84918a', 2);
  for (let x = -cw / f + 8; x < 7; x += 42) {
    P.circle(x, 30, 2, '#b8c1af');
    P.circle(x, 30, 0.8, INK);
  }
  box(P, -cw / f - 18, 19, 7, 12, paint.tail, 1, 1.8);
  poly(
    P,
    [
      [15, -65],
      [70, -69],
      [87, -61],
      [102, -31],
      [108, -22],
      [109, 24],
      [13, 24],
    ],
    paint.body,
    INK,
    3
  );
  // The lit upper half of the cab, an even margin inside the outline, down to the window sill.
  poly(
    P,
    [
      [18.5, -61.7],
      [69.4, -65.4],
      [84.4, -58.4],
      [99, -29.3],
      [104.5, -21],
      [18.5, -21],
    ],
    paint.light,
    null
  );
  // A highlight down the cab's back pillar, inside the lit panel.
  P.line(21.8, -57, 21.8, -26, paint.shine, 1.6);
  box(P, 27, -59, 57, 38, '#b9d9ce', 5, 2.7);
  // Seat and lower torso anchor the driver behind the door, below the sill.
  poly(
    P,
    [
      [30, -21],
      [30, -39],
      [36, -41],
      [40, -36],
      [40, -21],
    ],
    '#756c55',
    INK,
    1.2
  );
  P.save();
  P.translate(0, 5);
  poly(
    P,
    [
      [34, -18],
      [36, -30],
      [47, -33],
      [56, -27],
      [61, -18],
    ],
    '#87936b',
    null
  );
  poly(
    P,
    [
      [39, -42],
      [42, -49],
      [52, -50],
      [58, -44],
      [58, -38],
      [63, -35],
      [60, -32],
      [56, -32],
      [53, -26],
      [44, -28],
      [40, -34],
    ],
    '#e3b58a',
    INK,
    1.3
  );
  driverOutfit(P, outfit);
  P.line(55, -31, 58, -31, INK, 0.9);
  P.restore();
  P.ellipse(72, -27, 7, 5, null, INK, 2);
  P.polyline(
    [
      { x: 49, y: -22 },
      { x: 59, y: -22 },
      { x: 68, y: -27 },
    ],
    4,
    '#e3b58a'
  );
  // The door overlaps the body, so the driver sits inside the cab; it covers his jacket to below the sill.
  P.rect(27, -20, 57, 8, paint.body);
  P.line(28, -21, 83, -21, INK, 2);
  P.line(32, -54, 32, -38, '#f5f4d6', 3);
  P.line(35, -55, 39, -55, '#f5f4d6', 2);
  P.polyline(
    [
      { x: 23, y: -15 },
      { x: 23, y: 14 },
      { x: 81, y: 14 },
      { x: 88, y: 6 },
      { x: 88, y: -13 },
    ],
    1.2,
    paint.dark
  );
  box(P, 30, -9, 19, 4, '#74624c', 2, 1.2);
  P.circle(50, -6, 1, '#f5cb8a');
  if (paint.star) {
    // The top paint carries a star on the door.
    const star: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 ? 3.6 : 8.5;
      star.push([67 + Math.cos(a) * r, 1 + Math.sin(a) * r]);
    }
    poly(P, star, '#fff3c4', INK, 1.2);
  }
  for (const x of [95, 99, 103]) P.line(x, -13, x, -4, paint.dark, 1.4);
  box(P, 101, -2, 10, 17, braking ? '#e99a61' : '#efce80', 2, 1.8);
  P.line(103, 1, 108, 1, '#fff0c5', 1);
  box(P, 99, 20, 17, 7, '#9eaa98', 2, 1.8);
  P.line(101, 22, 113, 22, '#d9dcc3', 1);
  box(P, 86, -51, 10, 14, '#788e85', 2, 1.5);
  P.line(88, -49, 90, -42, '#cfe3d3', 1.3);
  P.restore();
  for (const dx of wheels.wheelX) {
    const x = ox + dx,
      y = oy + wheels.wheelY,
      r = wheels.radius,
      a = travel / r;
    P.circle(x, y, r, '#484a43', INK, 2.8 * f);
    P.circle(x, y, r - 5 * f, null, '#6c7165', 1.8 * f);
    for (let j = 0; j < 10; j++) {
      const t = a + (j * Math.PI) / 5;
      P.line(
        x + Math.cos(t) * (r - 4 * f),
        y + Math.sin(t) * (r - 4 * f),
        x + Math.cos(t + 0.06) * (r - 1 * f),
        y + Math.sin(t + 0.06) * (r - 1 * f),
        '#858879',
        1.5 * f
      );
    }
    P.circle(x, y, 14 * f, '#b3b5a0', INK, 2 * f);
    P.circle(x, y, 10 * f, '#d9d5b6', '#818d7d', f);
    for (let j = 0; j < 4; j++) {
      const t = a + (j * Math.PI) / 2;
      P.circle(x + Math.cos(t) * 6 * f, y + Math.sin(t) * 6 * f, 1.2 * f, INK);
    }
    P.circle(x, y, 3.5 * f, '#7b897b', INK, f);
  }
}

export function illustratedTruckSurface(P: Painter, b: Body, f: number): void {
  const grip = meta(b).surface === 'grip',
    detail = meta(b).surface;
  for (const p of partsOf(b)) {
    const bb = p.bounds,
      w = bb.max.x - bb.min.x,
      h = bb.max.y - bb.min.y;
    const fill = grip ? '#7c9966' : detail === 'shelf' ? '#aa9167' : '#bb9468';
    if (p.circleRadius) {
      P.circle(p.position.x, p.position.y, p.circleRadius, fill, INK, 2 * f);
      P.circle(
        p.position.x,
        p.position.y,
        p.circleRadius - 3 * f,
        null,
        '#dfbd88',
        f
      );
      continue;
    }
    P.poly(p.vertices ?? [], fill, INK, 2.2 * f);
    if (grip) {
      for (let x = bb.min.x + 4 * f; x < bb.max.x - 2 * f; x += 7 * f)
        P.line(x, bb.min.y + 2 * f, x + 3 * f, bb.max.y - f, '#b4c394', f);
      continue;
    }
    if (w > h) {
      P.line(
        bb.min.x + 3 * f,
        bb.min.y + 2 * f,
        bb.max.x - 3 * f,
        bb.min.y + 2 * f,
        '#e8c995',
        f
      );
      for (let x = bb.min.x + 13 * f; x < bb.max.x - 6 * f; x += 44 * f) {
        P.line(
          x,
          bb.min.y + 4 * f,
          x + 17 * f,
          bb.min.y + 5 * f,
          '#916b48',
          0.7 * f
        );
        P.circle(x, bb.max.y - 2.5 * f, f, INK);
      }
    } else {
      P.line(
        bb.min.x + 2 * f,
        bb.min.y + 4 * f,
        bb.min.x + 2 * f,
        bb.max.y - 4 * f,
        '#ead0a1',
        f
      );
      for (let y = bb.min.y + 13 * f; y < bb.max.y - 4 * f; y += 36 * f) {
        P.line(
          bb.min.x + 4 * f,
          y,
          bb.min.x + 5 * f,
          y + 13 * f,
          '#916b48',
          0.7 * f
        );
        P.circle(bb.max.x - 2 * f, y, f, INK);
      }
    }
  }
}

type View = { x0: number; y0: number; x1: number; y1: number };

/** The road is the same in every country; the sky, the hills and the field are the country's own. */
const ROAD = '#5b5563';
const ROAD_LINE = '#e9dfc4';
const CLOUDS: readonly Frame[] = ['cloud_a', 'cloud_b', 'cloud_c', 'cloud_d', 'cloud_e'];
/** Each ridge: how fast it passes, its height and its swell as shares of the picture, and its wavelength. */
const RIDGES = [
  [0.045, 0.55, 0.1, 650],
  [0.095, 0.65, 0.11, 470],
  [0.18, 0.76, 0.075, 390],
] as const;

export function illustratedSky(
  P: Painter,
  W: number,
  H: number,
  view: View,
  travel: number,
  clock: number,
  seed: number,
  scenery: Scenery
): void {
  const { x0, y0, x1, y1 } = view,
    vw = x1 - x0;
  const biome = scenery.biome;
  // The day: deep sky at the top of the picture, paling to the horizon.
  const horizon = Math.max(y0 + 1, H * 0.62);
  P.gradient(x0, y0, vw, horizon - y0, biome.sky[0], biome.sky[1]);
  if (y1 > horizon) P.rect(x0, horizon, vw, y1 - horizon, biome.sky[1]);
  // The sun is the home screen's sticker: an ink-ringed disc with a pale halo that slowly
  // breathes.
  P.circle(W * 0.82, 91, 48 + Math.sin(clock / 1900) * 2.5, 'rgba(255,255,255,0.35)');
  P.circle(W * 0.82, 91, 37, '#ffd45c', INK, 2.5);
  // Clouds drift on the wind as well as passing with the road. A tall phone picture reaches
  // above the play area, and gets higher, smaller rows there.
  const span = vw + 300;
  for (let row = 0; row === 0 || 62 - row * 125 > y0 - 30; row++) {
    for (let i = 0; i < Math.ceil(span / 300); i++) {
      const x = x0 + ((((i * 313 + row * 157 - (travel * 0.035 + clock * 0.006) * (1 - row * 0.2)) % span) + span) % span) - 120,
        y = 62 - row * 125 + (row ? (i % 2) * 34 : (i % 3) * 43),
        s = row ? 0.68 + (i % 2) * 0.16 : 0.8 + (i % 2) * 0.27;
      P.image(CLOUDS[(i + row * 2) % CLOUDS.length] ?? 'cloud_a', x, y + 24 * s, s * 0.86, { flip: (i + row) % 3 === 0 });
    }
  }
  // The balloon hangs in the sky across from the sun, swaying a little, and now and then a
  // few birds cross high up.
  // It keeps clear of the piece count in the top left corner, and where it would hang level
  // with the packing area it moves out left of the open back.
  const balloonY = Math.max(y0 + 95, H * 0.12);
  let balloonX = x0 + Math.max(vw * 0.1, 130);
  if (balloonY + 50 > scenery.top && balloonX + 40 > scenery.clear[0])
    balloonX = Math.max(x0 + 35, Math.min(balloonX, scenery.clear[0] - 45));
  drawBalloon(P, balloonX + Math.sin(clock / 7000) * 14 - travel * 0.003, balloonY, clock);
  const birdSpan = vw + 1600;
  drawBirds(
    P,
    x0 - 300 + ((((seed * 211 + W * 0.45 + clock * 0.028 - travel * 0.06) % birdSpan) + birdSpan) % birdSpan),
    Math.max(y0 + 30, H * 0.07),
    clock
  );
  RIDGES.forEach(([depth, base, amp, period], r) => {
    const ridge = (x: number) => {
      const u = x + travel * depth;
      return H * (base - Math.sin((u / period) * Math.PI) * amp - Math.sin(u / 117) * amp * 0.14);
    };
    // Trees stand along the two nearer ridges as plain shapes a shade darker than the ridge,
    // behind its crest, so the hills read as wooded and far away.
    const shade = biome.ridgeTreeFill[r - 1];
    if (shade) {
      const cell = 44 + r * 14;
      const size = ((0.2 + r * 0.09) * H) / 680;
      for (let c = Math.floor((x0 - 60 + travel * depth) / cell); c * cell - travel * depth < x1 + 60; c++) {
        const mix = Math.imul(c + r * 977 + seed * 31, 2654435761) >>> 0;
        if (mix % 7 < 2) continue;
        const x = c * cell + ((mix >>> 4) % cell) * 0.7 - travel * depth;
        P.image(
          biome.ridgeTrees[(mix >>> 12) % biome.ridgeTrees.length] ?? 'tree',
          x,
          ridge(x) + 4,
          size * (0.7 + ((mix >>> 16) % 60) / 100),
          { fill: shade, flip: (mix & 1) === 0 }
        );
      }
    }
    const pts: Vec[] = [];
    for (let x = x0 - 35; x <= x1 + 35; x += 24) pts.push({ x, y: ridge(x) });
    const first = pts[0],
      last = pts.at(-1);
    if (first && last)
      P.poly(
        [...pts, { x: last.x, y: y1 + 10 }, { x: first.x, y: y1 + 10 }],
        biome.ridges[r] ?? biome.ridges[2],
        biome.ridgeEdge,
        0.8
      );
  });
  // A meadow behind the road, the trees and buildings on it, and a loose fence in front of
  // them, all at the truck's scale and standing where the road is on screen.
  drawTreeLine(P, x0, x1, scenery, travel, clock, seed);
  drawMeadow(P, x0, x1, y1, scenery, travel);
  drawRoadside(P, x0, x1, scenery, travel, clock, seed);
  drawFence(P, x0, x1, scenery, travel, seed);
}

export function illustratedGround(
  P: Painter,
  top: Vec[],
  bottom: number,
  zoom: number,
  travel: number,
  /** The road's height under the truck and the size of a bed unit, for the things in the field. */
  near: { base: number; unit: number },
  biome: Biome,
  /** The wall clock the field's animals move on, 0 to keep them still. */
  clock: number
): void {
  const first = top[0],
    last = top.at(-1);
  if (!first || !last) return;
  // The home screen's road: asphalt under an ink edge, a dashed centre line, then the field down
  // to the bottom of the view. The wheels sit on the ink edge, where the old road edge was.
  const [GRASS, GRASS_LOW, GRASS_DEEP] = biome.field;
  const road = 22 * zoom;
  const kerb = top.map((p) => ({ x: p.x, y: p.y + road }));
  P.strip(kerb, top.map((p) => ({ x: p.x, y: bottom + 10 })), GRASS);
  P.strip(
    top.map((p) => ({ x: p.x, y: p.y + road + 26 * zoom })),
    top.map((p) => ({ x: p.x, y: bottom + 10 })),
    GRASS_LOW
  );
  // The field darkens towards the bottom of the picture: one rectangle from under the road's
  // lowest dip, starting in the same green so its edge can't be seen.
  let low = first.y;
  for (const p of top) if (p.y > low) low = p.y;
  const field = low + road + 26 * zoom;
  if (bottom + 10 > field) P.gradient(first.x, field, last.x - first.x, bottom + 10 - field, GRASS_LOW, GRASS_DEEP);
  P.strip(top, kerb, ROAD);
  P.polyline(kerb, 2.4 * zoom, INK);
  P.polyline(
    top.map((p) => ({ x: p.x, y: p.y + 1.6 * zoom })),
    3.2 * zoom,
    INK
  );
  const span = last.x - first.x;
  const at = (x: number): Vec | undefined =>
    top[
      Math.min(
        top.length - 1,
        Math.max(0, Math.round(((x - first.x) / span) * (top.length - 1)))
      )
    ];
  // Dashes run with the road, so they read as speed. They wrap round a whole number of gaps, so
  // two never meet where the row starts again.
  const dash = 34 * zoom;
  const gap = 72 * zoom;
  const dashes = Math.ceil(span / gap) + 1;
  const ring = dashes * gap;
  for (let i = 0; i < dashes; i++) {
    const x = first.x + ((((i * gap - travel * zoom) % ring) + ring) % ring);
    const a = at(x),
      b = at(x + dash);
    if (!a || !b || x + dash > last.x) continue;
    P.line(x, a.y + road * 0.55, x + dash, b.y + road * 0.55, ROAD_LINE, 3.4 * zoom);
  }
  // Grass tufts and a few flowers, passing at the road's speed, on a ring of whole steps too.
  const tufts = Math.ceil(span / 59) + 1;
  for (let i = 0; i < tufts; i++) {
    const x = first.x + ((((i * 59 - travel * zoom) % (tufts * 59)) + tufts * 59) % (tufts * 59));
    const p = at(x);
    if (!p || x > last.x) continue;
    const y = p.y + road + 12 * zoom + (i % 3) * 18 * zoom;
    P.polyline(
      [
        { x: x - 4 * zoom, y: y - 1 * zoom },
        { x: x - 1 * zoom, y: y - 7 * zoom },
        { x, y },
        { x: x + 2 * zoom, y: y - 8 * zoom },
        { x: x + 4 * zoom, y: y - 1 * zoom },
      ],
      1.4 * zoom,
      biome.tuft
    );
    if (biome.flowers && i % 5 === 2) {
      P.circle(x + 16 * zoom, y + 9 * zoom, 2.6 * zoom, i % 10 === 2 ? '#fff4df' : '#ffcb47', INK, 0.8 * zoom);
    }
  }
  drawField(P, first.x, last.x, near.base + road, bottom, (x) => (at(x)?.y ?? near.base) + road, travel * zoom, near.unit, biome, clock);
}

export function illustratedDepot(
  P: Painter,
  x: number,
  y: number,
  size: number
): void {
  P.save();
  P.translate(x, y);
  P.scale(size);
  box(P, -92, -205, 184, 205, '#e7c48f', 3, 3);
  for (let yy = -192; yy < 0; yy += 20) {
    P.line(-88, yy, 87, yy, '#c99f6a', 1.2);
    P.line(-83, yy + 4, -49, yy + 4, '#f6dcac', 1);
  }
  poly(
    P,
    [
      [-106, -205],
      [0, -255],
      [106, -205],
    ],
    '#e5734f',
    INK,
    3
  );
  P.polyline(
    [
      { x: -88, y: -206 },
      { x: 0, y: -244 },
      { x: 88, y: -206 },
    ],
    2,
    '#f8a684'
  );
  for (let xx = -65; xx < 70; xx += 27)
    P.line(xx, -210, xx + 11, -227, '#b8553b', 1);
  box(P, -43, -139, 86, 139, '#5f7f91', 3, 2.5);
  for (let yy = -130; yy < 0; yy += 18) P.line(-39, yy, 39, yy, '#9db9c6', 1.2);
  box(P, -83, -197, 166, 31, '#fff4df', 2, 2.4);
  P.text('DELIVERY DEPOT', 0, -175, 17, INK, 'center');
  for (let i = 0; i < 8; i++) {
    poly(
      P,
      [
        [-96 + i * 24, -153],
        [-72 + i * 24, -153],
        [-68 + i * 24, -134],
        [-92 + i * 24, -134],
      ],
      i % 2 ? '#fff4df' : '#ff7b5c',
      INK,
      1.3
    );
    P.ellipse(-80 + i * 24, -133, 12, 4, i % 2 ? '#fff4df' : '#ff7b5c', INK, 1);
  }
  box(P, 52, -119, 28, 47, '#bfe7f3', 2, 2);
  P.line(66, -117, 66, -74, '#5f8fa8', 1.5);
  P.line(54, -96, 78, -96, '#5f8fa8', 1.5);
  P.line(57, -111, 61, -103, '#eaf0d3', 2);
  box(P, -79, -52, 26, 46, '#c48d55', 1, 2);
  P.line(-76, -49, -56, -11, '#dfbd83', 3);
  P.line(-76, -10, -56, -49, '#dfbd83', 3);
  P.line(-130, 0, -130, -239, '#a8774c', 5);
  box(P, -163, -245, 67, 30, '#fff4df', 3, 2.4);
  P.text('FINISH', -130, -224, 16, INK, 'center');
  P.line(82, -205, 82, -263, INK, 3);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 2; j++)
      P.rect(
        83 + i * 8,
        -265 + j * 8,
        8,
        8,
        (i + j) % 2 ? '#eee2c1' : '#454b41'
      );
  P.restore();
}
