import type { Painter } from './painter';
import { meta, partsOf, type Body, type Vec } from './core';
import type { Bed } from './fixtures';
import { INK } from './ink-art';
import type { DriverLook, TruckPaint, WheelLook } from './garage';
import { drawBackdrop } from './backdrop';
import { drawFence, drawField, drawGround, drawRoadside, drawTreeLine, type Scenery } from './scenery';
import type { Scene } from './scenes';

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
function driverOutfit(P: Painter, outfit: string, d: DriverLook): void {
  const capped = outfit === 'none' || outfit === 'cap' || outfit === 'shades' || outfit === 'flower';
  // The hair that shows at the back of the head, under whatever is on top of it.
  if (d.style === 'bob') {
    poly(P, [[39, -44], [45.5, -42.5], [47.5, -36.5], [46, -30], [41, -29.5], [38.5, -35]], d.hair, INK, 1.1);
    poly(P, [[50.5, -45.5], [57, -45.5], [56.5, -42.5], [51.5, -43.5]], d.hair, null);
  } else if (d.style === 'curls') {
    for (const [x, y] of [[41, -42], [39.8, -38], [42.8, -38.8], [41.4, -34.8]] as const) P.circle(x, y, 2.3, d.hair, INK, 0.9);
  } else if (d.style === 'sides') {
    poly(P, [[39.5, -43.5], [44.8, -42], [44.2, -37], [40.6, -36]], d.hair, INK, 1);
  }
  if (capped) {
    // The cap, green as ever, or red with a white front for the Driver's cap.
    const cap = outfit === 'cap' ? '#d6453d' : '#6b7d5a';
    poly(P, [[39, -43], [37, -48], [41, -53], [52, -54], [58, -50], [57, -45], [46, -46], [44, -40]], cap, INK, 1.3);
    poly(P, [[48, -47], [63, -47], [65, -44], [54, -44]], cap, INK, 1.2);
    if (outfit === 'cap') poly(P, [[47, -53], [52, -54], [57, -50], [56, -47], [48, -47]], '#ffffff', null);
  } else {
    // Hair, with the hat on top of it.
    poly(P, [[39, -43], [38, -48], [42, -52], [51, -53], [57, -49], [56, -45], [47, -45], [44, -40]], d.hair, INK, 1.3);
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
  } else if (outfit === 'beanie') {
    // A knitted hat pulled down over the hair, with a turned-up band and a bobble.
    poly(P, [[39.5, -45], [39, -49.5], [42.5, -54], [48, -56], [54, -54.5], [57.5, -50.5], [57.5, -47]], '#5b8fd1', INK, 1.2);
    poly(P, [[38.8, -48.5], [58.2, -50], [58, -46], [39.4, -44.5]], '#3f6fae', INK, 1);
    P.circle(48.5, -57.5, 2.3, '#ffffff', INK, 0.8);
  } else if (outfit === 'headphones') {
    // A band over the top of the head and a cup over the ear.
    P.polyline(
      [
        { x: 42.5, y: -41 },
        { x: 41.5, y: -48 },
        { x: 45, y: -53.5 },
        { x: 51, y: -55 },
        { x: 55.5, y: -52.5 },
      ],
      2.4,
      INK
    );
    P.ellipse(43.5, -39.5, 3.2, 4.4, '#d6453d', INK, 1.1);
    P.ellipse(43, -40.5, 1, 1.8, '#f08a80');
  }
  // The eye, with its brow; sunglasses over it for the Sunglasses outfit.
  P.line(52, -41, 57, -40, INK, 1.4);
  if (outfit === 'shades') {
    P.rect(50.5, -41.5, 8.5, 5.5, INK, 2);
    P.line(51, -40, 44, -42, INK, 1.2);
    P.line(52.5, -40, 55.5, -40, '#8ebbd2', 1);
  } else {
    P.ellipse(55, -38, 1, 1.6, INK);
    if (d.glasses) {
      P.circle(55, -38, 3.3, 'rgba(255,255,255,0.3)', INK, 1);
      P.line(51.7, -38.5, 45, -39.5, INK, 1);
    }
  }
  if (d.freckles) for (const [x, y] of [[51.5, -34.5], [53.5, -33.6], [55.5, -34.2]] as const) P.circle(x, y, 0.55, '#c98a64');
}

/** The ponytail hangs out behind the head, so it is drawn before the head. */
function driverPonytail(P: Painter, d: DriverLook): void {
  if (d.style !== 'ponytail') return;
  poly(P, [[41, -44.5], [35.5, -43], [32.5, -37.5], [33.5, -32], [37, -35], [40.5, -39.5]], d.hair, INK, 1.1);
  P.circle(40.2, -42, 1.4, '#e0b23e', INK, 0.7);
}

/** A beard or moustache over the jaw, then the mouth where it still shows. */
function driverBeard(P: Painter, d: DriverLook): void {
  if (d.beard === 'full') {
    poly(P, [[44.5, -34], [48.5, -33], [54, -32.8], [59.5, -33], [58.5, -29.5], [54.5, -25.5], [47.5, -26.5], [43.5, -30]], d.hair, INK, 1);
    P.line(54.5, -30.6, 57.5, -30.6, INK, 0.9);
    return;
  }
  if (d.beard === 'goatee') poly(P, [[53, -29.8], [57, -30.2], [56.2, -26.4], [53.6, -26]], d.hair, INK, 0.9);
  if (d.beard === 'moustache') poly(P, [[53.5, -33.4], [57.5, -33.8], [60.5, -32.6], [59.5, -31.2], [56, -32], [53, -31.4]], d.hair, INK, 0.9);
  P.line(55, -31, 58, -31, INK, 0.9);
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
  outfit: string,
  /** The wheels from the garage. */
  rims: WheelLook,
  /** The extra from the garage: 'plain' for none, or 'pennant', 'beacon' or 'dice'. */
  extra: string,
  /** Who drives, from the garage. */
  driver: DriverLook,
  /** Whether the truck has left the road over a crest: its shadow then stays off. */
  airborne = false
): void {
  const { right, oy, ox, cw, f } = bed;
  // A soft shadow on the road under the wheels, so the truck stands on it. In the air there is
  // no telling where the road is under it, so there is none.
  const first = ox + Math.min(...wheels.wheelX),
    last = ox + Math.max(...wheels.wheelX);
  if (!airborne) {
    P.ellipse(
      (first + last) / 2,
      oy + wheels.wheelY + wheels.radius - f,
      (last - first) / 2 + wheels.radius * 1.15,
      5 * f,
      'rgba(23,19,43,0.16)'
    );
  }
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
  // The tail light on the back board, brighter while the truck brakes.
  if (braking) P.circle(-cw / f - 14.5, 23.5, 6, 'rgba(255,107,74,0.35)');
  P.circle(-cw / f - 14.5, 23.5, 2.3, braking ? '#ff6b4a' : '#c8453b', INK, 0.9);
  // A fuel tank under the cab, between the middle wheels and the front ones, where there is room:
  // it starts clear of the middle wheels' mudguard.
  const tankFrom = Math.max(3, ((wheels.wheelX[1] ?? 0) + ox - right + wheels.radius) / f + 10);
  if (34 - tankFrom >= 18) {
    box(P, tankFrom, 25, 34 - tankFrom, 13, '#c3cbc6', 5, 1.8);
    P.line(tankFrom + 3, 28, 31, 28, '#eef2ef', 1.4);
    for (const x of [tankFrom + 6, 28]) P.line(x, 25, x, 38, '#7d8781', 1.6);
  }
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
  // A shine along the roof and a darker skirt along the bottom give the cab some depth.
  P.line(25, -60.3, 64, -63.2, paint.shine, 1.4);
  P.rect(14.5, 17.5, 93.5, 5, paint.dark);
  // A paint with a stripe has it along the lower body.
  if (paint.stripe) {
    P.rect(14.5, 1, 93.5, 5, paint.stripe);
    P.rect(14.5, 8.5, 93.5, 1.8, paint.stripe);
  }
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
    driver.jacket,
    null
  );
  driverPonytail(P, driver);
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
    driver.skin,
    INK,
    1.3
  );
  driverOutfit(P, outfit, driver);
  driverBeard(P, driver);
  P.restore();
  P.ellipse(72, -27, 7, 5, null, INK, 2);
  P.polyline(
    [
      { x: 49, y: -22 },
      { x: 59, y: -22 },
      { x: 68, y: -27 },
    ],
    4,
    driver.skin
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
  cabExtra(P, extra, travel / f);
  P.restore();
  underFrame(P, ox, oy, f, wheels);
  // Mudguards over the wheels under the bed, and a mud flap behind the last one; the front
  // wheel sits in an arch cut into the cab.
  wheels.wheelX.forEach((dx, i) => {
    const x = ox + dx,
      y = oy + wheels.wheelY,
      r = wheels.radius;
    const cab = i === wheels.wheelX.length - 1;
    const inner = r + (cab ? 1.5 : 2.5) * f,
      outer = r + (cab ? 5 : 7) * f;
    const from = cab ? Math.PI : Math.PI * 1.08,
      to = cab ? Math.PI * 2 : Math.PI * 1.92;
    const band: Vec[] = [];
    for (let k = 0; k <= 16; k++) {
      const t = from + ((to - from) * k) / 16;
      band.push({ x: x + Math.cos(t) * outer, y: y + Math.sin(t) * outer });
    }
    for (let k = 16; k >= 0; k--) {
      const t = from + ((to - from) * k) / 16;
      band.push({ x: x + Math.cos(t) * inner, y: y + Math.sin(t) * inner });
    }
    P.poly(band, cab ? paint.dark : '#4b514e', INK, 1.6 * f);
    if (i === 0) {
      P.rect(x - r - 8 * f, y - 8 * f, 4 * f, 26 * f, '#2b2a30', 1.5 * f);
      P.line(x - r - 7 * f, y - 6 * f, x - r - 7 * f, y + 14 * f, '#4d4b55', f);
    }
  });
  for (const dx of wheels.wheelX) {
    const x = ox + dx,
      y = oy + wheels.wheelY,
      r = wheels.radius,
      a = travel / r;
    P.circle(x, y, r, '#484a43', INK, 2.8 * f);
    P.circle(x, y, r - 5 * f, null, '#6c7165', 1.8 * f);
    if (rims.wall) P.circle(x, y, r - 9 * f, null, rims.wall, 4 * f);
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
    P.circle(x, y, 14 * f, rims.rim, INK, 2 * f);
    if (rims.spokes) {
      // Sport rims: five spokes on a dark wheel.
      P.circle(x, y, 11.5 * f, rims.face, rims.edge, f);
      for (let j = 0; j < 5; j++) {
        const t = a + (j * Math.PI * 2) / 5;
        P.line(x, y, x + Math.cos(t) * 11 * f, y + Math.sin(t) * 11 * f, rims.spokes, 3 * f);
      }
    } else {
      P.circle(x, y, 10 * f, rims.face, rims.edge, f);
      for (let j = 0; j < 4; j++) {
        const t = a + (j * Math.PI) / 2;
        P.circle(x + Math.cos(t) * 6 * f, y + Math.sin(t) * 6 * f, 1.2 * f, INK);
      }
    }
    // A shiny rim catches the light at its top left, whichever way the wheel has turned.
    if (rims.shine) P.line(x - 9.5 * f, y - 6 * f, x - 5 * f, y - 10.5 * f, rims.shine, 1.8 * f);
    P.circle(x, y, 3.5 * f, rims.hub, INK, f);
  }
}

/**
 * What hangs under the frame behind the cab: a leaf spring over each wheel under the bed, its
 * ends showing on either side of the wheel, and between those wheels a toolbox and a spare
 * wheel where there is room for them. Only drawn: nothing here touches the road or the cargo.
 */
function underFrame(
  P: Painter,
  ox: number,
  oy: number,
  f: number,
  wheels: { wheelX: number[]; wheelY: number; radius: number }
): void {
  const r = wheels.radius;
  const under = wheels.wheelX.slice(0, -1).map((dx) => ox + dx);
  for (const x of under) {
    // Three leaves, each shorter than the one above, bowed down over the axle.
    for (let k = 0; k < 3; k++) {
      const half = r + (11 - k * 4) * f,
        top = oy + (39 + k * 3) * f;
      P.polyline(
        [
          { x: x - half, y: top },
          { x: x - half * 0.5, y: top + 4 * f },
          { x, y: top + 5 * f },
          { x: x + half * 0.5, y: top + 4 * f },
          { x: x + half, y: top },
        ],
        3 * f,
        k === 0 ? INK : '#2f3331'
      );
    }
    for (const s of [-1, 1]) box(P, x + s * (r + 11 * f) - 2.5 * f, oy + 34 * f, 5 * f, 7 * f, '#4b514e', 1 * f, 1.2 * f);
  }
  const [a, b] = under;
  if (a === undefined || b === undefined) return;
  const from = a + r + 14 * f,
    to = b - r - 14 * f;
  if (to - from < 80 * f) return;
  const mid = (from + to) / 2;
  // The toolbox, bolted under the frame, with its lid line and a latch.
  const tx = mid - 42 * f;
  box(P, tx, oy + 40 * f, 40 * f, 18 * f, '#4d5a66', 2 * f, 1.8 * f);
  P.line(tx + 3 * f, oy + 45 * f, tx + 37 * f, oy + 45 * f, '#8796a3', 1.2 * f);
  box(P, tx + 17 * f, oy + 48 * f, 6 * f, 5 * f, '#e7c76a', 1 * f, 1 * f);
  // The spare wheel in its cradle.
  const sx = mid + 22 * f,
    sy = oy + 53 * f;
  P.line(sx - 9 * f, oy + 40 * f, sx - 9 * f, sy, '#4b514e', 2.4 * f);
  P.line(sx + 9 * f, oy + 40 * f, sx + 9 * f, sy, '#4b514e', 2.4 * f);
  P.circle(sx, sy, 13 * f, '#484a43', INK, 2 * f);
  P.circle(sx, sy, 6 * f, '#efe6c8', INK, 1.4 * f);
  P.circle(sx, sy, 2 * f, '#8b8f86', INK, 0.8 * f);
}

/**
 * The extra from the garage, in the cab's own units: a pennant on an aerial on the cab's roof,
 * a roof light that flashes once a second while the truck is on the road, or fuzzy dice hanging
 * in the window. `travel` is how far the truck has gone, in the same units.
 */
function cabExtra(P: Painter, extra: string, travel: number): void {
  if (extra === 'pennant') {
    // The pennant flutters as the truck goes. The aerial stands far enough forward that the
    // bed's front wall, drawn over the truck, leaves the flag clear.
    const wave = Math.sin(travel * 0.09) * 1.8;
    P.line(28, -65.5, 28, -98, INK, 1.4);
    poly(P, [[28, -98], [12, -93.5 + wave], [28, -88]], '#ffcb47', INK, 1.2);
    poly(P, [[28, -95.5], [20, -93.3 + wave / 2], [28, -91]], '#ff7b5c', null);
    P.circle(28, -99, 1.4, INK);
  } else if (extra === 'beacon') {
    // By the clock, once a second: never faster than three flashes a second (AGENTS.md), and
    // still flashing while the truck waits at a red light.
    const lit = travel > 0 && Math.floor(performance.now() / 500) % 2 === 0;
    if (lit) P.circle(43, -71.5, 9, 'rgba(255,179,71,0.35)');
    P.circle(43, -71.5, 4.8, lit ? '#ffc061' : '#f08a2c', INK, 1.2);
    P.circle(41.5, -73.2, 1.3, '#fff3c4');
    box(P, 36.5, -70.5, 13, 3.5, '#6b7078', 1, 1.2);
  } else if (extra === 'dice') {
    // Two fuzzy dice on a string from the top of the window, swinging with the road.
    P.save();
    P.translate(67, -57.5);
    P.rotate(Math.sin(travel * 0.05) * 0.18);
    P.line(0, 0, 0, 7, INK, 0.8);
    P.line(0, 7, -2.5, 8.5, INK, 0.8);
    P.line(0, 7, 2.6, 10, INK, 0.8);
    box(P, -6, 8, 5, 5, '#f4f1e8', 1.2, 1);
    box(P, 0.6, 10, 5, 5, '#d6453d', 1.2, 1);
    P.circle(-4.6, 9.4, 0.55, INK);
    P.circle(-2.4, 11.6, 0.55, INK);
    P.circle(3.1, 12.5, 0.6, '#ffffff');
    P.restore();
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
    // The wall at the cab end of the bed is a steel guard: crossbars inside a frame, all within
    // the wall's own body, so cargo stops where the guard is drawn.
    if (!detail && h > w) {
      P.poly(p.vertices ?? [], '#7d8a91', INK, 2.2 * f);
      P.line(bb.min.x + 2.5 * f, bb.min.y + 3 * f, bb.min.x + 2.5 * f, bb.max.y - 3 * f, '#b9c6cc', 1.2 * f);
      for (let y = bb.min.y + 12 * f; y < bb.max.y - 6 * f; y += 16 * f) {
        P.line(bb.min.x + f, y, bb.max.x - f, y, '#4f5a60', 2.4 * f);
        P.line(bb.min.x + 2 * f, y - 1.8 * f, bb.max.x - 2 * f, y - 1.8 * f, '#b9c6cc', 0.8 * f);
      }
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
      // The bed's own side carries stakes at even steps, like a farm truck's. The floor is the
      // deep board (fixtures.ts); a covered truck's roof is a thin one and has none.
      if (!detail && h > 14 * f) {
        for (let x = bb.min.x + 30 * f; x < bb.max.x - 10 * f; x += 64 * f) {
          box(P, x, bb.min.y + 1.5 * f, 5 * f, h - 3 * f, '#7a5d3e', 0.5 * f, 1 * f);
          P.circle(x + 2.5 * f, bb.max.y - 5 * f, 0.9 * f, '#d9c3a0');
        }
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

/**
 * Everything behind the road: the world's far picture, then the ground behind the road with
 * what stands on it, all at the truck's scale and standing where the road is on screen.
 */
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
  const { x0, x1, y1 } = view;
  drawBackdrop(P, W, H, view, travel, clock, seed, scenery);
  drawTreeLine(P, x0, x1, scenery, travel, clock, seed);
  drawGround(P, x0, x1, y1, scenery, travel, clock, seed);
  drawRoadside(P, x0, x1, scenery, travel, clock, seed);
  drawFence(P, x0, x1, scenery, travel);
}

export function illustratedGround(
  P: Painter,
  top: Vec[],
  bottom: number,
  zoom: number,
  travel: number,
  /** The road's height under the truck and the size of a bed unit, for the things in the field. */
  near: { base: number; unit: number },
  scene: Scene,
  /** The wall clock the field's animals move on, 0 to keep them still. */
  clock: number
): void {
  const first = top[0],
    last = top.at(-1);
  if (!first || !last) return;
  // The road is as wide as the truck needs: it starts a little way behind the wheels and comes
  // well forward of them, so the truck stands on it and the dashes pass under it. Its far edge
  // is ink and follows the line the wheels run on. It has the world's own surface, a lighter
  // band along that far edge, dashes or ruts, and a verge of gravel or kerb stones along the
  // near one. Then the field, down to the bottom of the view.
  const [GRASS, GRASS_LOW, GRASS_DEEP] = scene.field;
  const { surface, lip, marks, verge, stones, kerb: kerbStones, track } = scene.road;
  const u = near.unit;
  const far = -7 * u;
  const road = 30 * u;
  const shoulder = 8 * u;
  const down = (by: number): Vec[] => top.map((p) => ({ x: p.x, y: p.y + by }));
  const floor = top.map((p) => ({ x: p.x, y: bottom + 10 }));
  const back = down(far);
  const kerb = down(road);
  const under = road + shoulder;
  P.strip(down(under), floor, GRASS);
  P.strip(down(under + 26 * zoom), floor, GRASS_LOW);
  // The field darkens towards the bottom of the picture: one rectangle from under the road's
  // lowest dip, starting in the same green so its edge can't be seen.
  let low = first.y;
  for (const p of top) if (p.y > low) low = p.y;
  const field = low + under + 26 * zoom;
  if (bottom + 10 > field) P.gradient(first.x, field, last.x - first.x, bottom + 10 - field, GRASS_LOW, GRASS_DEEP);
  P.strip(kerb, down(under), verge);
  P.strip(back, kerb, surface);
  P.strip(back, down(far + 4.5 * u), lip);
  // A painted line along the near edge of a made road.
  if (!track) P.polyline(down(road - 4.5 * u), 1.3 * u, marks);
  P.polyline(kerb, 2.4 * zoom, track ? scene.line : INK);
  P.polyline(down(far + 1.6 * zoom), 3.2 * zoom, INK);
  const span = last.x - first.x;
  const at = (x: number): Vec | undefined =>
    top[
      Math.min(
        top.length - 1,
        Math.max(0, Math.round(((x - first.x) / span) * (top.length - 1)))
      )
    ];
  /** Things `step` apart that run with the road, on a ring of whole steps, so two never meet where the row starts again. */
  const run = (step: number, draw: (x: number, i: number) => void): void => {
    const n = Math.ceil(span / step) + 1;
    for (let i = 0; i < n; i++) {
      const x = first.x + ((((i * step - travel * zoom) % (n * step)) + n * step) % (n * step));
      if (x <= last.x) draw(x, i);
    }
  };
  // Flecks in the surface, and stones in the verge or the joints of its kerb stones.
  run(31 * u, (x, i) => {
    const p = at(x);
    if (!p) return;
    const mix = Math.imul(i + 7, 2654435761) >>> 0;
    const y = p.y + ((mix & 1 ? 1.5 : 18) + ((mix >>> 3) % 4)) * u;
    P.line(x, y, x + (3 + ((mix >>> 5) % 4)) * u, y, lip, 1.2 * u);
    if (kerbStones) P.line(x, p.y + road + 1.2 * zoom, x, p.y + under, stones, 1.1 * zoom);
    else if (mix % 3) P.circle(x + 11 * u, p.y + road + (2.6 + ((mix >>> 8) % 4)) * u, (0.9 + ((mix >>> 11) % 3) * 0.35) * u, stones);
  });
  // Dashes run with the road, so they read as speed. A track has two rows of ruts for them.
  const dash = 32 * u;
  run(78 * u, (x, i) => {
    const a = at(x),
      b = at(x + dash);
    if (!a || !b || x + dash > last.x) return;
    if (!track) {
      P.line(x, a.y + 11.5 * u, x + dash, b.y + 11.5 * u, marks, 3.4 * u);
      return;
    }
    const lead = (i % 2 ? 9 : 0) * u;
    P.line(x + lead, a.y + 4.5 * u, x + dash, b.y + 4.5 * u, marks, 2.2 * u);
    P.line(x, a.y + 20 * u, x + dash - lead, b.y + 20 * u, marks, 2.2 * u);
  });
  // Grass tufts in the field, passing at the road's speed.
  run(59 * zoom, (x, i) => {
    const p = at(x);
    if (!p) return;
    const y = p.y + under + 12 * zoom + (i % 3) * 18 * zoom;
    P.polyline(
      [
        { x: x - 4 * zoom, y: y - 1 * zoom },
        { x: x - 1 * zoom, y: y - 7 * zoom },
        { x, y },
        { x: x + 2 * zoom, y: y - 8 * zoom },
        { x: x + 4 * zoom, y: y - 1 * zoom },
      ],
      1.4 * zoom,
      scene.tuft
    );
  });
  drawField(P, first.x, last.x, near.base + under, bottom, (x) => (at(x)?.y ?? near.base) + under, travel * zoom, near.unit, scene, clock);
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
