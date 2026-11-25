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
      poly([[-18, -12], [-7, -21], [-7, -31], [7, -31], [7, -21], [18, -12], [18, 35], [-18, 35]], '#c2994b');
      box(-9, -35, 18, 7, '#75634b', 0, 2);
      box(-13, -1, 26, 23, cream, 1, 1);
      poly([[0, 2], [-6, 12], [-4, 17], [0, 19], [4, 17], [6, 12]], '#695237', null);
      break;
    case 'ice':
      poly([[-24, -29], [24, -29], [29, -24], [29, 24], [24, 29], [-24, 29], [-29, 24], [-29, -24]], '#b8deda');
      line(22, -21, 22, 21, '#79aaa5', 3);
      line(-17, 8, 9, -18, '#fff8df', 5);
      break;
    case 'glass':
      box(-8, -63, 16, 126, '#b7ded6', 0, 2);
      for (const y of [-62, 57]) box(-10, y, 20, 5, '#939f73', 0, 1.8);
      line(-4, -35, 4, -48, '#fff9e6', 3);
      break;
    case 'statue':
      poly([[-22, 30], [-22, 8], [-10, -1], [-10, -16], [-21, -24], [-21, -38], [-11, -48], [6, -50], [19, -41], [18, -29], [25, -21], [19, -18], [19, -9], [8, -7], [8, 4], [22, 13], [22, 30]], '#b3b4a0');
      poly([[-21, -23], [-27, -31], [-21, -43], [-12, -49], [6, -51], [21, -42], [15, -35], [6, -37], [-1, -29], [-9, -31]], '#9b9d89', INK, 2);
      box(-38, 29, 76, 26, '#999b87', 0, 2.7);
      break;
    case 'gravityorb':
      box(-27, 23, 54, 10, '#9e9b84', 0, 2);
      P.circle(0, 0, 29, '#594461', INK, 2.7);
      P.save(); P.rotate(-0.32);
      P.ellipse(0, 0, 35, 10, null, '#ae83b4', 3);
      P.restore();
      P.circle(Math.cos(tick / 90) * 30, Math.sin(tick / 90) * 9, 2, cream);
      break;
    case 'bomb':
      P.circle(0, 5, 28, '#5f5654', INK, 2.7);
      box(-9, -31, 18, 12, '#7d6b53', 0, 2);
      P.polyline([{ x: 0, y: -32 }, { x: 4, y: -41 }, { x: 13, y: -44 }], 3, '#a0855e');
      poly([[-13, 17], [0, -7], [13, 17]], '#d9aa50', INK, 1.5);
      line(0, 0, 0, 8, INK, 2);
      P.circle(0, 12, 1.4, INK);
      if ((m.fuse ?? 0) > 0) P.circle(14, -44, 4 + (tick % 12) / 8, '#e7ad4d', INK, 1.5);
      break;
    case 'cake':
      box(-43, 32, 86, 5, '#968b73', 0, 2);
      for (const [w, y, h] of [[76, 8, 24], [56, -14, 22], [38, -34, 20]] as const) {
        box(-w / 2, y, w, h, cream, 2, 2);
        P.rect(-w / 2 + 1, y + 1, w - 2, 5, '#d18e8a', 1);
        for (let x = -w / 2 + 5; x < w / 2 - 3; x += 11) P.circle(x, y + 6, 3, '#d18e8a');
      }
      P.circle(0, -40, 5, rust, INK, 1.5);
      line(0, -45, 3, -50, '#756447', 1.5);
      break;
    case 'aquarium': {
      box(-45, -30, 90, 60, '#c5e2da', 0, 2.7);
      const tilt = m.slosh ?? 0;
      poly([[-41, -17 - tilt * 30], [41, -17 + tilt * 30], [41, 26], [-41, 26]], '#8ec2bd', null);
      P.rect(-41, 20, 82, 7, '#d5bf88');
      for (const [x, h] of [[-31, 24], [-25, 16], [-19, 20]] as const)
        P.polyline([{ x, y: 20 }, { x: x + Math.sin(tick / 45) * 2, y: 8 }, { x: x + 2, y: 20 - h }], 3, '#82975e');
      for (let i = 0; i < 2; i++) {
        const t = tick / (80 + i * 20) + i * 2, x = Math.sin(t) * 24, y = i * 13 - 5, d = Math.cos(t) > 0 ? 1 : -1;
        poly([[x - d * 6, y], [x - d * 12, y - 4], [x - d * 12, y + 4]], '#dc985a', null);
        P.ellipse(x, y, 8, 4.5, '#e7aa66');
        P.circle(x + d * 4, y - 1, 1, INK);
      }
      for (const y of [-29, 28]) box(-48, y, 96, 6, '#736e58', 0, 1.8);
      break;
    }
    case 'bonus':
      box(-28, -28, 56, 56, wood, 0, 2.7);
      poly([[0, -17], [5, -5], [18, -4], [8, 4], [11, 17], [0, 10], [-11, 17], [-8, 4], [-18, -4], [-5, -5]], cream, INK, 1.8);
      break;
  }
  P.restore();
  return true;
}
