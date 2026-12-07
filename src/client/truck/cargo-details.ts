/**
 * The small things that make a piece look like what it is: the tape and label on a carton,
 * the straps and stickers on a suitcase, the buttons on an armchair, the bolts on a
 * wheelbarrow. All of it lies inside the piece's outline, so the shapes and the physics are
 * unchanged. Drawn after the piece itself, in the piece's own units.
 */
import type { Painter } from './painter';

type Pen = Painter;
type Pt = readonly [number, number];

const BROWN = '#433027';
const CREAM = '#fff4df';
const PAPER = '#fffaf0';
const GOLD = '#e0c06a';
const STEEL = '#cdd9df';
const DARK = '#3b3a3d';
const GRASS = '#8fbf5a';

const v = (pts: readonly Pt[]): { x: number; y: number }[] => pts.map(([x, y]) => ({ x, y }));
/** A small part with the brown line round it. */
const bit = (P: Pen, pts: readonly Pt[], fill: string, width = 1.4) => P.poly(v(pts), fill, BROWN, width);
const tile = (P: Pen, x: number, y: number, w: number, h: number, fill: string, width = 1.4): void =>
  bit(P, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, width);
const rivet = (P: Pen, x: number, y: number, r = 1.8, fill = STEEL) => P.circle(x, y, r, fill, BROWN, 1);
const dashes = (P: Pen, x0: number, y0: number, x1: number, y1: number, col: string, n: number, width = 1.2): void => {
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 0.5) / n;
    P.line(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, col, width);
  }
};

/** The game's own ordinary pieces (cargo-art.ts), keyed by kind. */
const OWN: Readonly<Record<string, (P: Pen) => void>> = {
  box(P) {
    // A shipping label with its lines, "this way up" arrows and a barcode.
    tile(P, -26, 6, 21, 16, PAPER);
    for (const [y, w] of [[10.5, 14], [14.5, 10], [18.5, 12]] as const) P.line(-23, y, -23 + w, y, '#9b8b7a', 1.3);
    for (const x of [15, 23]) {
      P.polyline(v([[x - 3.5, -2.5], [x, -6], [x + 3.5, -2.5]]), 1.6, BROWN);
      P.line(x, -6, x, 4, BROWN, 1.6);
    }
    for (const [x, w] of [[8, 1], [10, 2], [13, 1], [15, 2], [18, 1], [20, 1.4]] as const) P.line(x, 19, x, 26, BROWN, w);
  },
  suitcase(P) {
    // Brass corner guards, stitching round the lid, and a travel sticker.
    for (const [x, y] of [[-38, -27], [30, -27], [-38, 20], [30, 20]] as const) P.rect(x, y, 8, 8, GOLD, 2.5);
    dashes(P, -32, -21, 32, -21, '#ffd2c4', 12, 1.3);
    P.circle(-29, 17, 5.5, '#7fb7d6', BROWN, 1.3);
    P.circle(-29, 17, 2.2, CREAM);
    for (const x of [-11, 11]) rivet(P, x, -26.5, 1.6, GOLD);
  },
  barrel(P) {
    // Rivets on the hoops and a bung in a stave.
    for (const y of [-25, 23]) for (const x of [-15, 0, 15]) rivet(P, x, y, 1.4, '#9ea3a8');
    P.circle(7, 6, 3.2, '#6b4a2c', BROWN, 1.3);
    P.circle(7, 6, 1.2, '#3d2a19');
  },
  longcrate(P) {
    // Nails along the planks and a stencilled arrow.
    for (const x of [-30, 0, 30]) for (const y of [-11, 0.5, 11.5]) P.circle(x, y, 1.1, BROWN);
    for (const x of [-46, 46]) for (const y of [-11, 11]) rivet(P, x, y, 1.3, '#bfb4a4');
    P.polyline(v([[-16, 0.5], [14, 0.5]]), 2.2, '#7a5230');
    P.polyline(v([[8, -4.5], [14, 0.5], [8, 5.5]]), 2.2, '#7a5230');
  },
  ladder(P) {
    // A bolt at each end of each rung, and a few dabs of old paint.
    for (const y of [-55, -33, -11, 11, 33, 55]) for (const x of [-18, 18]) rivet(P, x, y, 1.4, '#9ea3a8');
    for (const [x, y] of [[-19, -40], [17, 2], [-17, 26], [19, 46]] as const) P.circle(x, y, 1.6, CREAM);
  },
  bench(P) {
    // The seat in two planks, nailed to the legs.
    P.line(-54, -17.5, 54, -17.5, '#a8773e', 1.4);
    for (const x of [-40, 40]) for (const y of [-21, -14]) P.circle(x, y, 1.1, BROWN);
    for (const x of [-40, 40]) P.line(x - 3, 4, x + 3, 4, '#8a5a32', 1.2);
  },
  bicycle(P) {
    // A bell on the handlebar, a chain round the cog, and a red light at the back.
    P.circle(33, -48, 3.2, GOLD, BROWN, 1.2);
    P.circle(8, 18, 7, null, '#6d6a63', 1.6);
    dashes(P, 8, 25, -44, 25, '#6d6a63', 12, 1.6);
    dashes(P, 8, 11, -44, 11, '#6d6a63', 12, 1.6);
    tile(P, -64, -7, 6, 4, '#e2553f', 1);
  },
  armchair(P) {
    // A buttoned back, piping round the cushion and stitching down the arm.
    for (const y of [-60, -46, -32, -18]) P.circle(-31, y, 1.9, '#7a5a2c', BROWN, 1);
    for (const y of [-53, -39, -25]) P.line(-36, y, -26, y, '#b58337', 1.2);
    for (const x of [-10, 12]) P.circle(x, 8.5, 1.6, '#5f8a3c', BROWN, 0.9);
    dashes(P, -19, 13.5, 23, 13.5, '#d3eab0', 10, 1.1);
    dashes(P, 31, -25, 31, 20, '#b58337', 7, 1.1);
  },
  wardrobe(P) {
    // Panels in each door, a keyhole, and a row of little blocks under the top.
    for (const x of [-31, 4]) {
      tile(P, x, -60, 27, 50, '#e2b57a', 1.3);
      tile(P, x, -2, 27, 60, '#e2b57a', 1.3);
    }
    P.circle(0, 16, 1.6, '#3d2a19');
    P.line(0, 16, 0, 20, '#3d2a19', 1.4);
    for (let x = -31; x <= 29; x += 7.5) P.rect(x, -66, 3.5, 3, '#c9934f');
  },
  basket(P) {
    // Woven walls: short slanted strokes, alternating.
    for (const x0 of [-38, 30]) for (let y = -30; y < 31; y += 6) P.line(x0 + 1, y, x0 + 7, y + 3, '#6f8f4d', 1.3);
    for (let x = -27; x < 28; x += 6) P.line(x, 24, x + 3, 31, '#6f8f4d', 1.3);
  },
  rug(P) {
    // A zigzag woven along it, and a fringe at the loose end.
    const z: Pt[] = [];
    for (let x = -50; x <= 34; x += 7) z.push([x, z.length % 2 ? -6 : 6]);
    P.polyline(v(z), 1.6, '#fff4df');
    for (let y = -10; y <= 10; y += 4) P.line(-55, y, -51, y, CREAM, 1.3);
  },
  lamp(P) {
    // Pleats in the shade, joints in the pole, a rim round the base.
    for (const t of [-0.66, -0.33, 0, 0.33, 0.66]) P.line(t * 18, -74, t * 38, -32, '#eadbbd', 1.4);
    for (const y of [-26, 0, 26]) tile(P, -5.5, y, 11, 4, GOLD, 1.1);
    P.line(-30, 53.5, 30, 53.5, '#c4a57c', 1.4);
  },
  plant(P) {
    // A vein down each leaf, a band round the pot and soil on top.
    for (const [x, y, dx, dy] of [[0, 12, -37, -35], [0, 6, -20, -58], [0, 4, 0, -72], [0, 6, 27, -59], [0, 12, 43, -27]] as const) P.line(x + dx * 0.15, y + dy * 0.15, x + dx * 0.85, y + dy * 0.85, '#6f8f4d', 1.2);
    const zig: Pt[] = [];
    for (let x = -23; x <= 23; x += 5) zig.push([x, zig.length % 2 ? 27 : 31]);
    P.polyline(v(zig), 1.6, '#fff4df');
    for (const x of [-18, -8, 4, 15]) P.circle(x, 9.5, 1.3, '#6b4a2c');
  },
};

/** The fifteen pieces from the reference sheets (extra-cargo.ts), keyed by id. */
const SHEET: Readonly<Record<string, (P: Pen) => void>> = {
  wheelbarrow(P) {
    // Bolts along the tray's rim, a treaded tyre, a rubber grip on the handle.
    for (const x of [-58, -30, -2, 24]) rivet(P, x, -40, 2.4);
    for (let a = 0; a < 360; a += 30) {
      const r = (a * Math.PI) / 180;
      P.line(-58 + Math.cos(r) * 15, 25 + Math.sin(r) * 15, -58 + Math.cos(r) * 18, 25 + Math.sin(r) * 18, DARK, 2.4);
    }
    P.line(74, -39, 85, -42.5, DARK, 7);
  },
  trafficcone(P) {
    // A dark rubber base, and the stripes catching the light.
    tile(P, -37, 44, 74, 10, DARK, 1.6);
    for (const y of [-27, 9]) P.line(-10, y, -4, y + 8, '#ffffff', 2.4);
  },
  anchor(P) {
    // A rope wound round the shank, and studs at the ends of the stock.
    for (let y = -30; y < -6; y += 5) P.line(-5, y, 5, y - 3, '#d9b36b', 3);
    for (const x of [-22, 22]) rivet(P, x, -34.5, 2.6);
  },
  wrench(P) {
    // Grip lines on the handle and the knurled screw in the jaw.
    for (let t = 0.25; t < 0.8; t += 0.09) {
      const x = -34 + 66 * t, y = 39 - 66 * t;
      P.line(x - 4, y - 4, x + 4, y + 4, '#6f8794', 1.4);
    }
    for (const dx of [0, 3, 6]) P.line(36 + dx, -40, 40 + dx, -36, '#6f8794', 1.3);
  },
  umbrella(P) {
    // Ribs from the tip to each point of the canopy, a strap with a button.
    for (const x of [-70, -48, -15, 15, 48, 70]) P.line(0, -76, x * 0.96, -27, '#b9503d', 1.3);
    tile(P, -5, -6, 10, 7, '#b9503d', 1.2);
    P.circle(0, -2.5, 1.6, CREAM);
  },
  coatrack(P) {
    // A ball on the end of each hook and a ring round the pole.
    for (const [x, y] of [[-34, -68], [34, -48], [-34, -24]] as const) P.circle(x, y, 4, '#c9934f', BROWN, 1.3);
    for (const y of [-60, 20, 44]) tile(P, -5, y, 10, 3, '#b07a3c', 1.1);
  },
  elbowpipe(P) {
    // A weld round the bend and a rusty patch.
    for (let a = 0; a < 6; a++) P.circle(-22 + a * 1.8, 12 + a * 1.9, 1.5, '#8c99a1');
    P.ellipse(-34, -20, 5, 9, '#c78d62');
    P.ellipse(20, 36, 6, 4, '#c78d62');
  },
  scrappanel(P) {
    // Scratches and a rusty patch on the plate.
    for (const [x0, y0, x1, y1] of [[-40, -56, -20, -48], [30, -62, 52, -54], [-50, 40, -30, 46], [10, 12, 34, 16]] as const) P.line(x0, y0, x1, y1, '#ffc2b0', 1.4);
    P.ellipse(40, -45, 9, 6, '#c4553f');
    P.ellipse(-55, 55, 7, 5, '#c4553f');
  },
  fallenbranch(P) {
    // A few leaves still on the twigs, and bark marks.
    for (const [x, y, a] of [[-78, -33, -0.4], [-17, -54, -1.2], [30, -78, -1.4], [77, -4, 0.2], [17, 48, 1.8]] as const) {
      P.poly(v([[x, y], [x + Math.cos(a - 0.5) * 8, y + Math.sin(a - 0.5) * 8], [x + Math.cos(a) * 14, y + Math.sin(a) * 14], [x + Math.cos(a + 0.5) * 8, y + Math.sin(a + 0.5) * 8]]), GRASS, BROWN, 1.2);
    }
    for (const [x, y] of [[-50, 20], [-12, -2], [20, -28], [45, 12]] as const) P.line(x - 3, y - 2, x + 3, y + 2, '#8a5a32', 1.4);
  },
  crescent(P) {
    // Carved stars along the moon and a loop to hang it by.
    for (const [x, y] of [[-55, -10], [-40, 30], [-5, 48], [-48, -40], [10, -62]] as const) {
      const star: Pt[] = Array.from({ length: 10 }, (_, i): Pt => {
        const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 2 : 4.6;
        return [x + Math.cos(a) * r, y + Math.sin(a) * r];
      });
      P.poly(v(star), CREAM);
    }
    P.circle(60, -74, 3.5, null, GOLD, 2);
  },
  cardoor(P) {
    // A rubber seal round the window, a handle, a dent and rust.
    P.polyline(v([[-58, -60], [16, -44], [6, 1], [-57, 10], [-58, -60]]), 1.6, DARK);
    tile(P, 20, 28, 26, 7, STEEL, 1.4);
    P.ellipse(-40, 50, 8, 5, '#7d9a5a');
    P.ellipse(58, 62, 7, 5, '#c4553f');
  },
  aerial(P) {
    // Little caps on the rods and a clamp at the joint.
    for (const [x, y] of [[66, -78], [26, -79], [-66, 0]] as const) P.circle(x, y, 3, STEEL, BROWN, 1.2);
    tile(P, -12, 7, 9, 9, '#6f8794', 1.2);
  },
  stump(P) {
    // The rings on the sawn top, bark marks, moss and a little mushroom.
    P.ellipse(25, -76, 11, 3.2, '#f3d29b', BROWN, 1.3);
    P.ellipse(25, -76, 5.5, 1.6, null, '#a8773e', 1);
    for (const [x0, y0, x1, y1] of [[-55, 30, -40, 40], [60, 20, 70, 35], [40, 60, 55, 65]] as const) P.line(x0, y0, x1, y1, '#8a5a32', 2);
    P.poly(v([[-62, 28], [-52, 20], [-42, 24], [-46, 32], [-58, 34]]), '#7fb05a', BROWN, 1.2);
    P.poly(v([[62, 6], [68, 0], [74, 6]]), '#d9584c', BROWN, 1.2);
    P.rect(66.6, 6, 2.8, 5, CREAM, 1);
  },
  trestle(P) {
    // Warning stripes on the beam and bolts at the joints.
    for (let x = -40; x < 40; x += 12) P.line(x, -38, x + 5, -49, '#e2553f', 4);
    for (const [x, y] of [[-58, -40], [50, -40], [52, -20]] as const) rivet(P, x, y, 2.2);
  },
  trident(P) {
    // Barbs on the points and a shine down the shaft.
    for (const x of [-27, 0, 27]) P.line(x + 1, x === 0 ? -78 : -66, x + 1, x === 0 ? -70 : -58, '#ffffff', 1.4);
    P.line(1, -10, 1, 60, '#e3eef3', 1.4);
  },
};

/** The details of one of the game's own ordinary pieces, if it has any. */
export function drawOwnDetails(P: Pen, kind: string): void {
  OWN[kind]?.(P);
}

/** The details of a piece from the reference sheets, if it has any. */
export function drawSheetDetails(P: Pen, id: string): void {
  SHEET[id]?.(P);
}
