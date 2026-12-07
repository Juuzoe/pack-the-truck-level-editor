import { EXTRA_CARGO_BY_ID, convexCargoParts, polygonArea2, type CargoPoint, type CargoPolygon, type ExtraCargo } from '../../shared/extra-cargo';
import { M, meta, type Body } from './core';
import type { Painter } from './painter';
import { drawSheetDetails } from './cargo-details';

/** Every polygon uses the same coordinates as the drawing, including the open frames. */
export function makeExtraCargo(kind: string, x: number, y: number, scale: number): Body | undefined {
  const def = EXTRA_CARGO_BY_ID.get(kind);
  if (!def) return;
  const parts: Body[] = [];
  for (const outline of def.polygons) for (const polygon of convexCargoParts(outline)) {
    const area = polygonArea2(polygon);
    let cx = 0, cy = 0;
    polygon.forEach((a,i) => {
      const b = polygon[(i+1)%polygon.length]!;
      const cross = a[0]*b[1]-b[0]*a[1];
      cx += (a[0]+b[0])*cross; cy += (a[1]+b[1])*cross;
    });
    parts.push(M.Bodies.fromVertices(x + cx/(3*area)*scale, y + cy/(3*area)*scale,
      [polygon.map(([a,b]) => ({ x: x+a*scale, y: y+b*scale }))], {}, true));
  }
  // Internal triangulation edges must not catch another piece as it slides over a panel.
  for (let i=0; i<parts.length; i++) for (let j=i+1; j<parts.length; j++) {
    const a = parts[i]!, b = parts[j]!;
    const av = a.vertices ?? [], bv = b.vertices ?? [];
    for (let v=0; v<av.length; v++) for (let w=0; w<bv.length; w++) {
      const p=av[v]!, q=av[(v+1)%av.length]!;
      const r=bv[w]!, t=bv[(w+1)%bv.length]!;
      if (Math.hypot(p.x-t.x,p.y-t.y)<0.001 && Math.hypot(q.x-r.x,q.y-r.y)<0.001) {
        Object.assign(p, { isInternal: true }); Object.assign(r, { isInternal: true });
      }
    }
  }
  const body = M.Body.create({ parts, friction: 0.85, frictionStatic: 1, restitution: 0.06, density: 0.0018 });
  body.plugin = { shape: kind, kind, color: def.fill, ordinaryCargo: true,
    visualScale: scale, visualOffset: { x: body.position.x-x, y: body.position.y-y } };
  M.Body.setPosition(body, { x, y });
  return body;
}

/**
 * The look of the ordinary cargo from the reference sheets, in the manner of the special pieces
 * (DESIGN.md): one brown line round it, the sheet's colours made brighter, light along the edges
 * a piece shows upwards and shade along those it shows downwards, and a texture for its
 * material. Worked out once for each kind.
 */

/** The brown line round the special pieces and the animals. */
const BROWN = '#433027';

type Tone = { base: string; light: string; shade: string };

/** The sheet's colours made brighter, with the light and shade used along a piece's edges. */
const TONES: Readonly<Record<string, Tone>> = {
  '#bb6651': { base: '#ef7a5f', light: '#ffb199', shade: '#b9503d' },
  '#8b9da7': { base: '#a7bcc7', light: '#e3eef3', shade: '#6f8794' },
  '#d6a154': { base: '#d9a868', light: '#f3d29b', shade: '#a8773e' },
  '#9da66b': { base: '#9fc27a', light: '#d3eab0', shade: '#6f8f4d' },
};
/** The traffic cone is the one bright orange piece. */
const CONE: Tone = { base: '#ff7b5c', light: '#ffb49f', shade: '#cf5638' };
/** The marks' colours on the brighter pieces; their dark dots take the line's brown. */
const MARKS: Readonly<Record<string, string>> = { '#f6ead6': '#fff4df', '#d6a154': '#d9a868', '#8b9da7': '#cdd9df', '#bb6651': '#ef7a5f', '#604531': BROWN };
/** How wide the light and the shade along the edges are, in the sheet's units. */
const LIGHT = 4;
const SHADE = 6;

type Stroke = { ax: number; ay: number; bx: number; by: number; col: string; width: number };
type Look = { tone: Tone; strokes: Stroke[] };
const looks = new Map<string, Look>();

/** `a` mixed with `b`, `t` of the way to `b`. */
function mix(a: string, b: string, t: number): string {
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const x = rgb(a), y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + ((y[i] ?? v) - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

function inside(p: CargoPoint, poly: CargoPolygon): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

/** The stretches of the line from `a` to `b` inside the piece, as strokes. */
function across(def: ExtraCargo, a: CargoPoint, b: CargoPoint, col: string, width: number, out: Stroke[]): void {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const poly of def.polygons) {
    const ts = [0, 1];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!, q = poly[(i + 1) % poly.length]!;
      const ex = q[0] - p[0], ey = q[1] - p[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den;
      const u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort((s, t) => s - t);
    for (let i = 1; i < ts.length; i++) {
      const t0 = ts[i - 1]!, t1 = ts[i]!;
      if (t1 - t0 < 1e-6 || !inside([a[0] + dx * ((t0 + t1) / 2), a[1] + dy * ((t0 + t1) / 2)], poly)) continue;
      out.push({ ax: a[0] + dx * t0, ay: a[1] + dy * t0, bx: a[0] + dx * t1, by: a[1] + dy * t1, col, width });
    }
  }
}

/**
 * A band just inside each outside edge: light where the edge faces up, shade where it faces
 * down, cut short at each corner so it stays inside. Where one part of the piece meets
 * another there is no edge to light.
 */
function rims(def: ExtraCargo, tone: Tone, out: Stroke[]): void {
  for (const poly of def.polygons) {
    const n = poly.length;
    /** The angle inside the piece at corner `i`, over a half turn where the corner points inwards. */
    const corner = (i: number): number => {
      const u = poly[(i + n - 1) % n]!, v = poly[i]!, w = poly[(i + 1) % n]!;
      const a1 = Math.atan2(u[1] - v[1], u[0] - v[0]), a2 = Math.atan2(w[1] - v[1], w[0] - v[0]);
      let a = Math.abs(a1 - a2);
      if (a > Math.PI) a = 2 * Math.PI - a;
      const bx = Math.cos(a1) + Math.cos(a2), by = Math.sin(a1) + Math.sin(a2);
      const len = Math.hypot(bx, by) || 1;
      return inside([v[0] + (bx / len) * 0.5, v[1] + (by / len) * 0.5], poly) ? a : 2 * Math.PI - a;
    };
    for (let i = 0; i < n; i++) {
      const p = poly[i]!, q = poly[(i + 1) % n]!;
      const ex = q[0] - p[0], ey = q[1] - p[1], len = Math.hypot(ex, ey);
      if (len < 4) continue;
      // (nx, ny) points into the piece.
      let nx = -ey / len, ny = ex / len;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      if (!inside([mx + nx * 0.6, my + ny * 0.6], poly)) [nx, ny] = [-nx, -ny];
      if (def.polygons.some((other) => other !== poly && inside([mx - nx * 1.5, my - ny * 1.5], other))) continue;
      // A top edge's normal points down into the piece, a bottom edge's up.
      const up = ny > 0.35, down = ny < -0.35;
      if (!up && !down) continue;
      const w = up ? LIGHT : SHADE;
      const cut = (angle: number) => (angle < Math.PI - 0.01 ? w / Math.tan(angle / 2) : 0);
      const s0 = cut(corner(i)), s1 = cut(corner((i + 1) % n));
      if (s0 + s1 > len - 2) continue;
      const ux = ex / len, uy = ey / len;
      out.push({
        ax: p[0] + ux * s0 + (nx * w) / 2,
        ay: p[1] + uy * s0 + (ny * w) / 2,
        bx: q[0] - ux * s1 + (nx * w) / 2,
        by: q[1] - uy * s1 + (ny * w) / 2,
        col: up ? tone.light : tone.shade,
        width: w,
      });
    }
  }
}

/** Shine across metal and rubber, grain along wood, seams on fabric, cut to the piece. */
function texture(def: ExtraCargo, tone: Tone, out: Stroke[]): void {
  if (def.material === 'metal' || def.material === 'rubber') {
    const shine = mix(tone.base, '#ffffff', 0.55);
    across(def, [-100, 90], [20, -90], shine, 7, out);
    across(def, [-88, 90], [32, -90], shine, 3, out);
  } else if (def.material === 'wood') {
    const grain = mix(tone.base, tone.shade, 0.55);
    for (let y = -72; y <= 72; y += 16) across(def, [-95, y - 4], [95, y + 4], grain, 2, out);
  } else {
    const seam = mix(tone.base, tone.shade, 0.5);
    for (const x of [-64, 0, 64]) across(def, [0, -80], [x, -25], seam, 2, out);
  }
}

function lookOf(def: ExtraCargo): Look {
  const known = looks.get(def.id);
  if (known) return known;
  const tone = def.id === 'trafficcone' ? CONE : (TONES[def.fill] ?? { base: def.fill, light: def.fill, shade: def.fill });
  const strokes: Stroke[] = [];
  rims(def, tone, strokes);
  texture(def, tone, strokes);
  const look = { tone, strokes };
  looks.set(def.id, look);
  return look;
}

function drawPiece(P: Painter, def: ExtraCargo): void {
  const { tone, strokes } = lookOf(def);
  // The line first and all fills second join compound parts without seams across the body.
  const polygons = def.polygons.map((poly) => poly.map(([x, y]) => ({ x, y })));
  for (const points of polygons) P.poly(points, null, BROWN, 5.6);
  for (const points of polygons) P.poly(points, tone.base);
  for (const s of strokes) P.line(s.ax, s.ay, s.bx, s.by, s.col, s.width);
  for (const mark of def.marks) {
    if ('r' in mark) P.circle(mark.x, mark.y, mark.r, MARKS[mark.fill] ?? mark.fill);
    else if ('color' in mark) P.polyline(mark.points.map(([x, y]) => ({ x, y })), mark.width, 'rgba(67,48,39,0.45)');
    else P.poly(mark.points.map(([x, y]) => ({ x, y })), MARKS[mark.fill] ?? mark.fill);
  }
  drawSheetDetails(P, def.id);
}

/** Used by the world, inventory, results and SVG icons, so every view has the same skin. */
export function drawExtraCargo(P: Painter, body: Body): boolean {
  const m = meta(body), def = EXTRA_CARGO_BY_ID.get(m.shape ?? m.cargo ?? m.kind ?? '');
  if (!def) return false;
  P.save(); P.translate(body.position.x,body.position.y); P.rotate(body.angle);
  P.translate(-(m.visualOffset?.x ?? 0),-(m.visualOffset?.y ?? 0)); P.scale(m.visualScale ?? 1);
  drawPiece(P,def); P.restore();
  return true;
}
