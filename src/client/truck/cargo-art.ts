import { meta, type Body } from './core';
import type { Painter } from './painter';
import { INK } from './ink-art';

const KINDS = new Set([
  'box',
  'suitcase',
  'lamp',
  'plant',
  'oil',
  'bonus',
  'barrel',
  'longcrate',
  'ladder',
  'bench',
  'bicycle',
  'armchair',
  'wardrobe',
  'basket',
  'rug',
  'cake',
  'aquarium',
  'ice',
  'glass',
  'statue',
  'gravityorb',
  'bomb',
]);

/** Illustrated skins in the original body coordinates. Shapes, mass and contacts stay intact. */
export function drawIllustratedCargo(
  P: Painter,
  b: Body,
  tick: number
): boolean {
  const m = meta(b),
    k = m.shape ?? m.cargo ?? m.kind ?? '';
  if (!KINDS.has(k)) return false;
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(b.angle);
  P.translate(-(m.visualOffset?.x ?? 0), -(m.visualOffset?.y ?? 0));
  P.scale(m.visualScale ?? 1);
  const poly = (
    pts: [number, number][],
    fill: string,
    stroke = INK,
    width = 2.7
  ) =>
    P.poly(
      pts.map(([x, y]) => ({ x, y })),
      fill,
      stroke,
      width
    );
  const line = (
    x: number,
    y: number,
    X: number,
    Y: number,
    color = INK,
    width = 1.6
  ) => P.line(x, y, X, Y, color, width);
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    r = 2,
    width = 2.7
  ) => {
    P.rect(
      x - width / 2,
      y - width / 2,
      w + width,
      h + width,
      INK,
      r + width / 2
    );
    P.rect(x, y, w, h, fill, r);
  };
  const dot = (x: number, y: number, r: number, fill = INK) =>
    P.circle(x, y, r, fill);
  const grain = (x: number, y: number, w: number, color = '#9d704b') => {
    P.polyline(
      [
        { x, y },
        { x: x + w * 0.35, y: y - 1 },
        { x: x + w * 0.7, y: y + 1 },
        { x: x + w, y },
      ],
      1,
      color
    );
  };
  const leaf = (x: number, y: number, dx: number, dy: number, fill: string) => {
    poly(
      [
        [x, y],
        [x + dx * 0.25 - dy * 0.2, y + dy * 0.25 + dx * 0.2],
        [x + dx, y + dy],
        [x + dx * 0.5 + dy * 0.18, y + dy * 0.5 - dx * 0.18],
      ],
      fill,
      '#3d5941',
      1.8
    );
    line(x, y, x + dx * 0.8, y + dy * 0.8, '#aac17c', 1);
  };
  switch (k) {
    case 'box': {
      const colors = ['#d4a96c', '#dfba82', '#cda06e'];
      poly(
        [
          [-31, -31],
          [30, -32],
          [32, 30],
          [-30, 32],
        ],
        colors[b.id % 3] ?? '#d4a96c'
      );
      poly(
        [
          [-30, 22],
          [31, 20],
          [32, 30],
          [-30, 32],
        ],
        '#bb8a55',
        '#bb8a55',
        0
      );
      poly(
        [
          [-6, -31],
          [5, -32],
          [6, -15],
          [2, -17],
          [-1, -14],
          [-5, -17],
        ],
        '#f3d793',
        '#b99158',
        1
      );
      line(-30, -25, -5, -24, '#f0ce97');
      line(6, -24, 28, -25, '#a9794a');
      box(-23, 0, 23, 15, '#f6e6bc', 0, 1.2);
      line(-19, 5, -5, 5, '#937d5e', 1);
      line(-19, 8, -9, 8, '#937d5e', 1);
      for (const x of [13, 22]) {
        line(x, 15, x, 0, INK, 1.7);
        line(x, 0, x - 3, 4);
        line(x, 0, x + 3, 4);
      }
      line(10, 19, 25, 19);
      grain(-23, 25, 10);
      line(23, -14, 27, -17, '#aa7c51', 1);
      break;
    }
    case 'suitcase':
      box(-15, -39, 30, 11, '#65584c', 3);
      box(-10, -36, 20, 7, '#edcf9d', 1, 1.3);
      for (const x of [-25, 25]) P.circle(x, 30, 6, '#3c3c3b', INK, 2);
      box(-38, -27, 76, 55, '#cc6d54', 7);
      box(-32, -21, 64, 43, '#d98265', 5, 1.3);
      for (const x of [-24, 21]) {
        P.rect(x, -26, 7, 53, '#966044');
        box(x - 1, -2, 9, 8, '#edc579', 1, 1.2);
      }
      for (const x of [-35, 29])
        for (const y of [-24, 17]) box(x, y, 7, 8, '#8d604b', 2, 1);
      poly(
        [
          [-10, -10],
          [8, -13],
          [10, -1],
          [-8, 1],
        ],
        '#f5e6b9',
        INK,
        1.1
      );
      poly(
        [
          [-8, -2],
          [-3, -8],
          [1, -5],
          [5, -9],
          [8, -2],
        ],
        '#82a98c',
        '#82a98c',
        0
      );
      P.circle(11, 13, 6, '#e6bf6d', '#a76b46', 1.2);
      dot(11, 13, 2, '#b27c54');
      for (const y of [-14, 8]) line(-29, y, -27, y + 7, '#edac89', 1);
      break;
    case 'barrel':
      poly(
        [
          [-17, -42],
          [17, -42],
          [24, -24],
          [24, 23],
          [17, 42],
          [-17, 42],
          [-24, 22],
          [-24, -24],
        ],
        '#b48754'
      );
      for (const x of [-13, 0, 13]) {
        line(x, -37, x * 1.5, -15, '#805c3d', 1.3);
        line(x * 1.5, -15, x * 1.5, 18, '#805c3d', 1.3);
        line(x * 1.5, 18, x, 37, '#805c3d', 1.3);
      }
      P.ellipse(0, -37, 18, 6, '#cfaa72', INK, 2);
      P.ellipse(0, -37, 11, 3, null, '#966e47', 1);
      for (const y of [-25, 22]) {
        box(-23, y - 4, 46, 9, '#78847b', 2, 1.8);
        line(-20, y - 2, 20, y - 2, '#b8beb0', 1);
        for (const x of [-17, 0, 17]) dot(x, y + 1, 1.5, INK);
      }
      grain(-9, -10, 14);
      grain(-14, 8, 12);
      P.ellipse(11, 12, 3, 5, null, '#87613f', 1);
      break;
    case 'longcrate':
      box(-60, -17, 120, 34, '#c19a68');
      for (const y of [-7, 5]) line(-57, y, 57, y, '#966d47', 1);
      for (const x of [-50, 40]) {
        box(x, -16, 10, 32, '#e2bf87', 1, 1.5);
        for (const y of [-10, 10]) dot(x + 5, y, 1.4);
      }
      for (const y of [-11, 2, 11]) grain(-27, y, 50);
      box(-20, -9, 25, 17, '#f4e3b5', 0, 1);
      line(-15, -4, -1, -4, '#9a8665', 1);
      break;
    case 'ladder':
      for (const x of [-18, 18]) {
        box(x - 4, -73, 8, 146, '#cf9b62', 2, 2.2);
        line(x - 1, -66, x - 1, 65, '#e4bd85', 1);
      }
      for (let y = -55; y <= 55; y += 22) {
        box(-17, y - 3, 34, 6, '#e1b97d', 1, 1.8);
        for (const x of [-16, 16]) dot(x, y, 1.2);
      }
      for (const x of [-18, 18]) box(x - 5, 66, 10, 7, '#706d61', 1, 1.3);
      break;
    case 'bench':
      for (const x of [-40, 40]) {
        box(x - 6, -13, 12, 52, '#997347', 2);
        grain(x - 3, 5, 5);
      }
      box(-56, -24, 112, 13, '#d2a56c', 2);
      line(-52, -20, 52, -20, '#f0ca90');
      grain(-44, -15, 32);
      grain(6, -15, 36);
      for (const x of [-40, 40]) dot(x, -18, 2);
      break;
    case 'bicycle': {
      for (const x of [-44, 44]) {
        P.circle(x, 18, 26, '#494a43', INK, 3);
        P.circle(x, 18, 20, '#e6d4ab', INK, 1.5);
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 4)
          line(
            x,
            18,
            x + Math.cos(a) * 19,
            18 + Math.sin(a) * 19,
            '#8b9386',
            1
          );
        dot(x, 18, 4, '#7c8f83');
      }
      const rail = (x: number, y: number, X: number, Y: number) => {
        P.polyline(
          [
            { x, y },
            { x: X, y: Y },
          ],
          8,
          INK
        );
        P.polyline(
          [
            { x, y },
            { x: X, y: Y },
          ],
          4.5,
          '#73a39b'
        );
      };
      rail(-44, 18, -16, -22);
      rail(-16, -22, 8, 18);
      rail(8, 18, -44, 18);
      rail(-16, -22, 31, -22);
      rail(31, -22, 8, 18);
      rail(31, -22, 44, 18);
      rail(31, -22, 25, -43);
      box(-32, -32, 27, 7, '#8f624c', 3, 1.5);
      P.polyline(
        [
          { x: 20, y: -44 },
          { x: 39, y: -44 },
          { x: 44, y: -38 },
        ],
        4,
        INK
      );
      P.circle(8, 18, 6, '#d7c595', INK, 1.5);
      line(8, 18, 17, 27, INK, 2.5);
      line(13, 27, 22, 27, INK, 3);
      break;
    }
    case 'armchair':
      for (const x of [-25, 25]) box(x - 5, 25, 10, 24, '#7a5941', 1);
      box(-40, -72, 18, 95, '#a75f59', 5);
      box(-36, -64, 11, 74, '#c58171', 5, 1.3);
      box(-34, 0, 68, 25, '#b87064', 5);
      box(-24, -4, 49, 16, '#d39680', 5, 1.7);
      box(26, -29, 14, 53, '#be7a69', 6);
      for (let y = -51; y < 1; y += 17) {
        dot(-30, y, 1.3, '#f1bb95');
        line(-34, y + 6, -28, y + 6, '#a96b60', 0.8);
      }
      line(-18, 17, 18, 17, '#e7ad8d');
      box(-12, -21, 31, 19, '#ecc89c', 3, 1.8);
      line(-9, -17, 16, -17, '#b98d6d', 1);
      break;
    case 'wardrobe':
      for (const x of [-23, 23]) box(x - 6, 67, 12, 16, '#79563e', 1, 2);
      box(-35, -70, 70, 140, '#ad7b52', 3);
      box(-30, -62, 28, 121, '#c59b6a', 2, 1.6);
      box(2, -62, 28, 121, '#c59b6a', 2, 1.6);
      for (const x of [-25, 7]) {
        box(x, -55, 18, 42, '#bc8e5e', 1, 1);
        box(x, -3, 18, 54, '#bc8e5e', 1, 1);
        grain(x + 2, 17, 13);
      }
      box(-38, -73, 76, 7, '#ddb27b', 1, 1.7);
      for (const x of [-5, 5]) {
        dot(x, 6, 2.5, '#f1ce80');
        line(x, 7, x, 15, '#7d5b3d', 1.5);
      }
      break;
    case 'basket':
      // Open centre remains open, matching the U-shaped collision body.
      box(-39, -33, 10, 65, '#c39860', 2, 2);
      box(29, -33, 10, 65, '#c39860', 2, 2);
      box(-39, 22, 78, 11, '#c39860', 2, 2);
      for (let y = -26; y < 26; y += 8) {
        line(-38, y, -30, y + 3, '#795f3e', 1);
        line(30, y, 38, y + 3, '#795f3e', 1);
      }
      for (let x = -30; x < 37; x += 8) line(x, 23, x + 3, 31, '#8f6b44', 1);
      line(-34, -28, -34, 19, '#e8c28b');
      line(33, -28, 33, 19, '#e8c28b');
      break;
    case 'rug':
      box(-55, -13, 110, 26, '#bc725e', 4, 2.2);
      for (const x of [-35, -10, 15]) {
        poly(
          [
            [x, -12],
            [x + 10, 0],
            [x, 12],
            [x - 10, 0],
          ],
          '#e9bc74',
          '#e9bc74',
          0
        );
        dot(x, 0, 2, '#777d64');
      }
      P.ellipse(54, 0, 13, 13, '#e2b180', INK, 2.6);
      P.ellipse(54, 0, 9, 9, null, '#945f51', 2);
      P.ellipse(55, 0, 4.5, 5.5, null, '#945f51', 1.7);
      for (const y of [-9, -3, 3, 9]) line(-60, y, -68, y + 1, '#e5c995', 1.8);
      break;
    case 'lamp':
      box(-33, 51, 66, 11, '#6b7167', 5);
      box(-5, -50, 10, 104, '#9b8a61', 1, 2);
      line(-1, -44, -1, 49, '#dfcda0', 1.5);
      poly(
        [
          [-18, -75],
          [18, -75],
          [38, -31],
          [-38, -31],
        ],
        '#efd6a0'
      );
      for (const x of [-12, 0, 12]) line(x, -70, x * 2, -35, '#c2a374', 1);
      line(-32, -34, 32, -34, '#fff0c8', 2);
      line(22, -30, 22, -10, '#71654b', 1);
      dot(22, -8, 2.5, '#d0a766');
      break;
    case 'plant':
      box(-3, -34, 6, 66, '#68864d', 1, 1.3);
      for (const [x, y, dx, dy, c] of [
        [0, -12, -33, -20, '#6c9c61'],
        [0, -26, 28, -24, '#87ac67'],
        [0, -36, -17, -28, '#a5bd72'],
        [0, 0, 40, -22, '#759d60'],
        [1, -14, 24, -33, '#95b76e'],
      ] as const)
        leaf(x, y, dx, dy, c);
      poly(
        [
          [-28, 7],
          [28, 7],
          [20, 53],
          [-19, 53],
        ],
        '#bf795b'
      );
      box(-30, 6, 60, 10, '#df9c75', 2, 2);
      line(-20, 20, -15, 42, '#e7ae83', 2);
      line(-19, 47, 18, 47, '#9a5e48', 1);
      break;
    case 'oil':
      box(-18, -15, 36, 50, '#bda65e', 5);
      box(-7, -30, 14, 17, '#d4bc77', 2);
      box(-9, -35, 18, 7, '#6d6c55', 1, 1.6);
      box(-15, 1, 30, 22, '#f5df9f', 1, 1.4);
      poly(
        [
          [0, 3],
          [-5, 11],
          [-4, 16],
          [0, 18],
          [4, 16],
          [5, 11],
        ],
        '#75653f',
        '#75653f',
        0
      );
      line(-12, -8, -12, -1, '#f4e2aa', 2);
      for (const x of [-6, 0, 6]) line(x, -34, x, -30, '#a8a17c', 1);
      break;
    case 'ice':
      poly(
        [
          [-29, -28],
          [27, -29],
          [29, 26],
          [-27, 29],
        ],
        '#8bd3df'
      );
      poly(
        [
          [-27, -26],
          [25, -27],
          [16, -17],
          [-18, -16],
        ],
        '#c6edf0',
        '#649fae',
        1.3
      );
      poly(
        [
          [18, -16],
          [27, -26],
          [27, 24],
          [18, 17],
        ],
        '#67b7ca',
        '#67b7ca',
        0
      );
      P.polyline(
        [
          { x: -18, y: -9 },
          { x: -18, y: 10 },
          { x: -12, y: 16 },
        ],
        3.5,
        '#ecfcf7'
      );
      line(-9, 18, 15, -9, '#d6f4ee', 2);
      line(-5, -7, 4, -14, '#e7fbf3', 2);
      P.polyline(
        [
          { x: 0, y: 27 },
          { x: 3, y: 16 },
          { x: 0, y: 11 },
          { x: 5, y: 7 },
        ],
        1.1,
        '#4b95ad'
      );
      break;
    case 'glass':
      poly(
        [
          [-8, -63],
          [8, -63],
          [8, 63],
          [-8, 63],
        ],
        '#a8d8ce'
      );
      P.rect(-5, -59, 10, 118, '#d2eee2');
      for (const y of [-62, 57]) box(-10, y, 20, 5, '#7e9b8c', 1, 1.5);
      line(-4, -48, 4, -32, '#fff8df', 2.4);
      line(-4, -34, 4, -18, '#fff8df', 1);
      line(-3, 17, 4, 31, '#fff8df', 2);
      line(5, -55, 5, 49, '#69aca9', 1);
      break;
    case 'statue':
      box(-38, 29, 76, 26, '#999c91', 2);
      box(-34, 31, 68, 6, '#c4c4ae', 1, 1.3);
      box(-22, -6, 44, 37, '#aeb0a1', 3);
      poly(
        [
          [-20, 6],
          [-13, -7],
          [-9, -10],
          [10, -10],
          [18, -3],
          [22, 10],
        ],
        '#b9baab'
      );
      P.ellipse(0, -25, 23, 25, '#c6c7b5', INK, 2.7);
      for (const [x, y, r] of [
        [-18, -37, 8],
        [-10, -47, 8],
        [0, -49, 9],
        [12, -45, 8],
        [20, -36, 7],
      ] as const)
        P.circle(x, y, r, '#999d91', INK, 1.7);
      line(-13, -29, -5, -30, '#6c746d', 1.5);
      line(5, -30, 13, -29, '#6c746d', 1.5);
      P.polyline(
        [
          { x: 1, y: -28 },
          { x: -2, y: -17 },
          { x: 3, y: -16 },
        ],
        1.5,
        '#858a7b'
      );
      line(-6, -10, 6, -10, '#777e73', 1.5);
      line(-13, 5, -9, 24, '#838b7d');
      line(5, 3, 15, 24, '#d7d6bc');
      poly(
        [
          [-7, 39],
          [8, 39],
          [8, 46],
          [-7, 46],
        ],
        '#c7ae71',
        INK,
        1
      );
      P.polyline(
        [
          { x: 28, y: 49 },
          { x: 23, y: 45 },
          { x: 26, y: 41 },
        ],
        1,
        '#777e73'
      );
      break;
    case 'gravityorb': {
      box(-27, 23, 54, 10, '#77776b', 3, 2.5);
      box(-20, 17, 40, 8, '#aaa78a', 2, 1.5);
      P.circle(0, 0, 29, '#4b3e64', INK, 3);
      P.circle(0, 0, 23, '#7f629e', '#baa0d2', 2);
      P.circle(0, 0, 14, '#30263f', '#d4b9e5', 2);
      const a = tick / 90;
      P.ellipse(0, 0, 30, 10, null, '#dcc6e5', 2.5);
      for (let i = 0; i < 3; i++) {
        const t = a + (i * Math.PI * 2) / 3;
        P.circle(Math.cos(t) * 27, Math.sin(t) * 9, 2.6, '#f5ddf3');
      }
      P.polyline(
        [
          { x: -8, y: -17 },
          { x: -15, y: -10 },
          { x: -16, y: -4 },
        ],
        3,
        '#dbc2e4'
      );
      for (const x of [-19, 19]) dot(x, 28, 1.7, '#d4c5a0');
      break;
    }
    case 'bomb':
      P.circle(0, 5, 28, '#575b56', INK, 3);
      P.ellipse(-9, -3, 9, 13, '#7f8678');
      box(-9, -31, 18, 15, '#8b815e', 2, 2);
      P.polyline(
        [
          { x: 0, y: -32 },
          { x: 4, y: -40 },
          { x: 14, y: -43 },
        ],
        3,
        '#cbb68a'
      );
      poly(
        [
          [-13, 3],
          [0, -3],
          [13, 3],
          [10, 20],
          [-10, 20],
        ],
        '#d2b268',
        INK,
        1.5
      );
      line(-8, 8, 8, 14, INK, 2);
      line(-8, 14, 8, 8, INK, 2);
      P.circle(0, 5, 24, null, '#333c37', 1);
      if ((m.fuse ?? 0) > 0) {
        const r = 4 + (tick % 12) / 8;
        P.circle(15, -44, r, '#edba61', INK, 1.5);
        for (const [x, y] of [
          [21, -49],
          [23, -42],
          [14, -52],
        ] as const)
          line(15, -44, x, y, '#e4ac59', 1.6);
      }
      break;
    case 'cake':
      box(-43, 31, 86, 6, '#8f9c8c', 2, 2);
      for (const [w, y, h] of [
        [76, 8, 24],
        [56, -14, 22],
        [38, -34, 20],
      ] as const) {
        box(-w / 2, y, w, h, '#f2dcb3', 3, 2);
        P.rect(-w / 2 + 2, y + 2, w - 4, 5, '#e5a194', 2);
        for (let x = -w / 2 + 6; x < w / 2 - 2; x += 10)
          P.circle(x, y + 7, 3, '#e5a194');
        line(-w / 2 + 4, y + h - 4, w / 2 - 4, y + h - 4, '#c39b74', 1);
      }
      for (const [x, y] of [
        [-24, 23],
        [-8, 23],
        [8, 23],
        [24, 23],
        [-14, 0],
        [3, 0],
        [17, 0],
        [-8, -21],
        [8, -21],
      ] as const) {
        P.circle(x, y, 2, '#b77875');
        dot(x + 2, y - 2, 1, '#fff0cd');
      }
      P.circle(0, -40, 5, '#bb5b52', INK, 1.8);
      P.polyline(
        [
          { x: 0, y: -45 },
          { x: 2, y: -49 },
          { x: 6, y: -50 },
        ],
        1.5,
        '#657949'
      );
      break;
    case 'aquarium': {
      box(-45, -30, 90, 60, '#b8dfd9', 2, 2.7);
      const tilt = m.slosh ?? 0;
      poly(
        [
          [-41, -17 - tilt * 30],
          [41, -17 + tilt * 30],
          [41, 26],
          [-41, 26],
        ],
        '#7ebcc2',
        '#7ebcc2',
        0
      );
      P.rect(-40, 20, 80, 7, '#c0ad7d');
      for (let x = -35; x < 38; x += 9) P.ellipse(x, 23, 3.5, 2, '#958c68');
      for (const [x, h] of [
        [-31, 21],
        [-25, 15],
        [28, 22],
      ] as const)
        P.polyline(
          [
            { x, y: 20 },
            { x: x + Math.sin(tick / 45) * 2, y: 10 },
            { x: x + 3, y: 20 - h },
          ],
          2.5,
          '#537c55'
        );
      for (let i = 0; i < 2; i++) {
        const t = tick / (80 + i * 20) + i * 2,
          x = Math.sin(t) * 24,
          y = i * 13 - 5,
          d = Math.cos(t) > 0 ? 1 : -1;
        poly(
          [
            [x - d * 6, y],
            [x - d * 13, y - 5],
            [x - d * 13, y + 5],
          ],
          '#d89562',
          INK,
          1
        );
        P.ellipse(x, y, 8, 5, '#e9ad6f', INK, 1.4);
        dot(x + d * 4, y - 1, 1.2);
      }
      for (const y of [-29, 28]) box(-48, y, 96, 6, '#7c8e81', 2, 1.7);
      line(-37, -20, -32, 10, '#edf7e6', 2.5);
      P.circle(15, 17 - ((tick / 3) % 34), 2, null, '#eaf6e3', 1);
      break;
    }
    case 'bonus':
      box(-28, -28, 56, 56, '#d3ad66', 3);
      box(-22, -22, 44, 44, '#ecd08c', 1, 1.5);
      poly(
        [
          [0, -15],
          [5, -4],
          [17, -3],
          [8, 5],
          [10, 17],
          [0, 10],
          [-10, 17],
          [-8, 5],
          [-17, -3],
          [-5, -4],
        ],
        '#fff0be',
        '#9c7646',
        1.8
      );
      break;
  }
  P.restore();
  return true;
}
