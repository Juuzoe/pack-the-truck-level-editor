import { EXTRA_CARGO_BY_ID, convexCargoParts, polygonArea2, type ExtraCargo } from '../../shared/extra-cargo';
import { M, meta, type Body } from './core';
import { INK } from './ink-art';
import type { Painter } from './painter';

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

function drawPiece(P: Painter, def: ExtraCargo): void {
  // Ink first and all fills second join compound parts without black seams across the body. The
  // ink is the game's own pieces' ink, as wide outside the fill as theirs (cargo-art.ts).
  const polygons = def.polygons.map(poly => poly.map(([x,y]) => ({ x,y })));
  for (const points of polygons) P.poly(points, null, INK, 5.4);
  for (const points of polygons) P.poly(points, def.fill);
  for (const mark of def.marks) {
    if ('r' in mark) P.circle(mark.x,mark.y,mark.r,mark.fill);
    else if ('color' in mark) P.polyline(mark.points.map(([x,y]) => ({ x,y })),mark.width,mark.color);
    else P.poly(mark.points.map(([x,y]) => ({ x,y })),mark.fill);
  }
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
