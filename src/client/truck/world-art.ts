import type { Painter } from './painter';
import { meta, partsOf, type Body, type Vec } from './core';
import type { Bed } from './fixtures';
import { INK } from './ink-art';
import type { TruckPaint } from './garage';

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

/** Pure drawing: the road pose and all truck/cargo collision bodies stay untouched. */
export function illustratedTruck(
  P: Painter,
  bed: Bed,
  wheels: { wheelX: number[]; wheelY: number; radius: number },
  travel: number,
  braking: boolean,
  paint: TruckPaint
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
  poly(
    P,
    [
      [18, -57],
      [72, -60],
      [87, -35],
      [90, -18],
      [18, -18],
    ],
    paint.light,
    paint.light,
    0
  );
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
  poly(
    P,
    [
      [39, -43],
      [37, -48],
      [41, -53],
      [52, -54],
      [58, -50],
      [57, -45],
      [46, -46],
      [44, -40],
    ],
    '#6b7d5a',
    INK,
    1.3
  );
  poly(
    P,
    [
      [48, -47],
      [63, -47],
      [65, -44],
      [54, -44],
    ],
    '#6b7d5a',
    INK,
    1.2
  );
  P.line(52, -41, 57, -40, INK, 1.4);
  P.ellipse(55, -38, 1, 1.6, INK);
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
  // The door overlaps the body, so the driver sits inside the cab.
  P.rect(27, -20, 57, 6, paint.body);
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
  P.polyline(
    [
      { x: 18, y: -67 },
      { x: 50, y: -70 },
      { x: 72, y: -68 },
    ],
    2,
    paint.shine
  );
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
export function illustratedSky(
  P: Painter,
  W: number,
  H: number,
  view: View,
  travel: number
): void {
  const { x0, y0, x1, y1 } = view,
    vw = x1 - x0;
  P.rect(x0, y0, vw, y1 - y0, '#b9d6d6');
  P.circle(W * 0.82, 91, 37, '#ecd28d', '#b5ad85', 2);
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    P.line(
      W * 0.82 + Math.cos(a) * 46,
      91 + Math.sin(a) * 46,
      W * 0.82 + Math.cos(a) * 52,
      91 + Math.sin(a) * 52,
      '#d6c293',
      2
    );
  }
  const span = vw + 300;
  for (let i = 0; i < Math.ceil(span / 300); i++) {
    const x = x0 + ((((i * 313 - travel * 0.035) % span) + span) % span) - 120,
      y = 62 + (i % 3) * 43,
      s = 0.8 + (i % 2) * 0.27;
    P.save();
    P.translate(x, y);
    P.scale(s);
    poly(
      P,
      [
        [-45, 12],
        [-51, 6],
        [-48, -4],
        [-39, -9],
        [-27, -6],
        [-26, -20],
        [-15, -29],
        [-2, -27],
        [6, -17],
        [17, -21],
        [31, -19],
        [38, -7],
        [50, -4],
        [54, 6],
        [47, 12],
      ],
      '#f5eddb',
      '#97b8b4',
      1.7
    );
    P.polyline(
      [
        { x: -36, y: 8 },
        { x: 0, y: 9 },
        { x: 32, y: 8 },
      ],
      1,
      '#d6ddcf'
    );
    P.restore();
  }
  for (const [depth, fill, base, amp, period] of [
    [0.045, '#a5bca1', 0.55, 0.1, 650],
    [0.095, '#8eaa8b', 0.65, 0.11, 470],
    [0.18, '#809b74', 0.76, 0.075, 390],
  ] as const) {
    const pts: Vec[] = [];
    for (let x = x0 - 35; x <= x1 + 35; x += 24) {
      const u = x + travel * depth;
      pts.push({
        x,
        y:
          H *
          (base -
            Math.sin((u / period) * Math.PI) * amp -
            Math.sin(u / 117) * amp * 0.14),
      });
    }
    const first = pts[0],
      last = pts.at(-1);
    if (first && last)
      P.poly(
        [...pts, { x: last.x, y: y1 + 10 }, { x: first.x, y: y1 + 10 }],
        fill,
        '#7c967c',
        0.8
      );
  }
  // Distant orchard trees and a loose fence move more slowly than the road.
  const treeSpan = vw + 480;
  for (let i = 0; i < Math.ceil(treeSpan / 420); i++) {
    const x =
        x0 +
        ((((i * 427 + 81 - travel * 0.27) % treeSpan) + treeSpan) % treeSpan) -
        160,
      y = H * 0.77,
      s = 0.68 + (i % 3) * 0.16;
    P.save();
    P.translate(x, y);
    P.scale(s);
    poly(
      P,
      [
        [-7, 0],
        [7, 0],
        [5, -66],
        [-3, -77],
      ],
      '#a18059',
      '#68795c',
      1.6
    );
    P.line(1, -37, -20, -66, '#a18059', 7);
    P.line(2, -43, 22, -74, '#a18059', 6);
    for (const [cx, cy, r, c] of [
      [-20, -78, 28, '#93a567'],
      [15, -95, 33, '#a4b477'],
      [33, -69, 24, '#93a567'],
      [-3, -64, 30, '#9caf72'],
    ] as const)
      P.circle(cx, cy, r, c, '#758b60', 1.5);
    P.polyline(
      [
        { x: -24, y: -85 },
        { x: -16, y: -92 },
        { x: -5, y: -90 },
      ],
      1,
      '#bdc58b'
    );
    P.restore();
  }
  const fenceSpan = vw + 300;
  for (let i = 0; i < Math.ceil(fenceSpan / 120); i++) {
    const x =
        x0 +
        ((((i * 121 - travel * 0.4) % fenceSpan) + fenceSpan) % fenceSpan) -
        140,
      y = H * 0.82 + Math.sin(i * 1.3) * 8;
    P.line(x, y - 20, x + 118, y - 18, '#b09a73', 3);
    P.line(x, y - 9, x + 118, y - 7, '#b09a73', 3);
    P.line(x, y, x - 2, y - 38, '#8f805f', 5);
    P.line(x - 1, y - 35, x + 1, y - 16, '#c9b58b', 1);
  }
}

export function illustratedGround(
  P: Painter,
  top: Vec[],
  bottom: number,
  zoom: number,
  travel: number
): void {
  const first = top[0],
    last = top.at(-1);
  if (!first || !last) return;
  // Earth down to the bottom of the view, then the grass verge along the top.
  P.strip(top, top.map((p) => ({ x: p.x, y: bottom + 10 })), '#9b805b');
  P.strip(top, top.map((p) => ({ x: p.x, y: p.y + 18 * zoom })), '#91a56e');
  P.polyline(
    top.map((p) => ({ x: p.x, y: p.y + 5 * zoom })),
    10 * zoom,
    INK
  );
  P.polyline(
    top.map((p) => ({ x: p.x, y: p.y + 5 * zoom })),
    6.8 * zoom,
    '#e4d6ad'
  );
  const span = last.x - first.x;
  for (let i = 0; i < Math.ceil(span / 57); i++) {
    const x = first.x + ((((i * 59 - travel * zoom) % span) + span) % span);
    const index = Math.min(
      top.length - 1,
      Math.max(0, Math.round(((x - first.x) / span) * (top.length - 1)))
    );
    const p = top[index];
    if (!p) continue;
    const y = p.y + 27 * zoom + (i % 3) * 18 * zoom;
    P.line(x, y, x + 7 * zoom, y - zoom, '#b6a07a', 1.4 * zoom);
    P.ellipse(x + 19 * zoom, y + 15 * zoom, 3 * zoom, 1.7 * zoom, '#7e6d51');
    if (i % 4 === 1)
      P.polyline(
        [
          { x: x - 3 * zoom, y: p.y + 16 * zoom },
          { x, y: p.y + 10 * zoom },
          { x: x + 3 * zoom, y: p.y + 15 * zoom },
        ],
        zoom,
        '#6d8a54'
      );
  }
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
  box(P, -92, -205, 184, 205, '#c5a577', 3, 3);
  for (let yy = -192; yy < 0; yy += 20) {
    P.line(-88, yy, 87, yy, '#aa895f', 1.2);
    P.line(-83, yy + 4, -49, yy + 4, '#debf8e', 1);
  }
  poly(
    P,
    [
      [-106, -205],
      [0, -255],
      [106, -205],
    ],
    '#b86d52',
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
    '#df9f75'
  );
  for (let xx = -65; xx < 70; xx += 27)
    P.line(xx, -210, xx + 11, -227, '#975e4c', 1);
  box(P, -43, -139, 86, 139, '#6f8078', 3, 2.5);
  for (let yy = -130; yy < 0; yy += 18) P.line(-39, yy, 39, yy, '#a8b09a', 1.2);
  box(P, -83, -197, 166, 31, '#ead29b', 2, 2.4);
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
      i % 2 ? '#f0ddae' : '#c77c5c',
      INK,
      1.3
    );
    P.ellipse(-80 + i * 24, -133, 12, 4, i % 2 ? '#f0ddae' : '#c77c5c', INK, 1);
  }
  box(P, 52, -119, 28, 47, '#adcac0', 2, 2);
  P.line(66, -117, 66, -74, '#688b80', 1.5);
  P.line(54, -96, 78, -96, '#688b80', 1.5);
  P.line(57, -111, 61, -103, '#eaf0d3', 2);
  box(P, -79, -52, 26, 46, '#b58c57', 1, 2);
  P.line(-76, -49, -56, -11, '#dfbd83', 3);
  P.line(-76, -10, -56, -49, '#dfbd83', 3);
  P.line(-130, 0, -130, -239, '#7f785c', 5);
  box(P, -163, -245, 67, 30, '#f4e7bf', 3, 2.4);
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
