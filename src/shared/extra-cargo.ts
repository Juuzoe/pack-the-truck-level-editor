/**
 * Ordinary cargo approved in the reference sheets. Geometry is shared by art and physics: the
 * parts' polygons, in order, are the collision shape. Each part is drawn in its own colour with
 * the ink line round it, like the game's own carton, suitcase and barrel, and the marks are the
 * few details on top (a hub, a band, a bolt). Flat colours only: no light or shade.
 */
export type CargoPoint = readonly [number, number];
export type CargoPolygon = readonly CargoPoint[];
/** A detail drawn on top. `edge` is the width of an ink line round it; without one it has none. */
export type CargoMark =
  | { points: CargoPolygon; fill: string; edge?: number }
  | { x: number; y: number; r: number; fill: string; edge?: number }
  | { points: CargoPolygon; color: string; width: number };
/** Polygons drawn in one colour, `z` deep: the lower drawn first, the same colour joined without a seam. */
export type CargoPart = { fill: string; z: number; polygons: CargoPolygon[] };
export type ExtraCargo = {
  id: string; name: string; single: string; mass: number; scale: number;
  material: 'wood' | 'metal' | 'rubber' | 'fabric';
  /** The piece's main colour, for what breaks off it. */
  fill: string;
  /** Every part's polygons in order: the collision shape. */
  polygons: CargoPolygon[];
  parts: CargoPart[];
  marks: CargoMark[];
};
/** The game's own pieces' palette (client/truck/cargo-art.ts), with the darker shade of each for parts and lines. */
const wood = '#d6a154', woodDark = '#ab7a45', bark = '#b98a50', grain = '#885c38';
const rust = '#bb6651', rustDark = '#93503f';
const steel = '#8b9da7', steelDark = '#6f818b', steelLine = '#5c6b74';
const sage = '#9da66b', sageDark = '#747b4d';
const cream = '#f4e4c9', tyre = '#5b5145', grey = '#70665c', bolt = '#4f4038', INK_LINE = '#433027';
const polygon = (...points: CargoPoint[]): CargoPolygon => points;
const rect = (x: number, y: number, w: number, h: number): CargoPolygon => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const disk = (x: number, y: number, r: number, n = 16): CargoPolygon => Array.from({ length: n }, (_, i) => [x + Math.cos(i * Math.PI * 2 / n) * r, y + Math.sin(i * Math.PI * 2 / n) * r] as const);
const ellipse = (x: number, y: number, rx: number, ry: number, n = 16): CargoPolygon => Array.from({ length: n }, (_, i) => [x + Math.cos(i * Math.PI * 2 / n) * rx, y + Math.sin(i * Math.PI * 2 / n) * ry] as const);
/** Points along an ellipse from `from` to `to` degrees, clockwise on screen: 200 to 340 bulges up, 20 to 160 down. */
const curve = (x: number, y: number, rx: number, ry: number, from: number, to: number, n = 8): CargoPolygon =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as const;
  });
/** A box with its corners cut by `c`, which reads as rounded at the size the pieces are drawn. */
const rbox = (x: number, y: number, w: number, h: number, c: number): CargoPolygon =>
  [[x+c,y],[x+w-c,y],[x+w,y+c],[x+w,y+h-c],[x+w-c,y+h],[x+c,y+h],[x,y+h-c],[x,y+c]];
const rail = (a: CargoPoint, b: CargoPoint, width: number): CargoPolygon => {
  const dx = b[0]-a[0], dy = b[1]-a[1], length = Math.hypot(dx,dy);
  const x = -dy / length * width / 2, y = dx / length * width / 2;
  return [[a[0]+x,a[1]+y],[b[0]+x,b[1]+y],[b[0]-x,b[1]-y],[a[0]-x,a[1]-y]];
};
const path = (points: CargoPolygon, width: number): CargoPolygon[] => points.slice(1).map((b, i) => rail(points[i]!, b, width));
const arc = (cx: number, cy: number, outer: number, inner: number, from: number, to: number, n: number): CargoPolygon[] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (to-from)*i/n, b = from + (to-from)*(i+1)/n;
    return [[cx+Math.cos(a)*outer,cy+Math.sin(a)*outer],[cx+Math.cos(b)*outer,cy+Math.sin(b)*outer],[cx+Math.cos(b)*inner,cy+Math.sin(b)*inner],[cx+Math.cos(a)*inner,cy+Math.sin(a)*inner]] as CargoPolygon;
  });
const part = (fill: string, z: number, ...polygons: (CargoPolygon | CargoPolygon[])[]): CargoPart =>
  ({ fill, z, polygons: polygons.flatMap((p) => (Array.isArray(p[0]?.[0]) ? (p as CargoPolygon[]) : [p as CargoPolygon])) });
const dot = (x: number, y: number, r = 2.2, fill = bolt, edge?: number): CargoMark => ({ x, y, r, fill, ...(edge ? { edge } : {}) });
const mark = (points: CargoPolygon, fill: string, edge = 1.6): CargoMark => ({ points, fill, edge });
const line = (points: CargoPolygon, color = grain, width = 1.6): CargoMark => ({ points, color, width });
const piece = (id: string, name: string, single: string, mass: number, scale: number, material: ExtraCargo['material'], fill: string, parts: CargoPart[], marks: CargoMark[] = []): ExtraCargo =>
  ({ id, name, single, mass, scale, material, fill, polygons: parts.flatMap((p) => p.polygons), parts, marks });

/**
 * Dimensions use the game's existing 50 units per metre. No item has a special effect. They are
 * drawn the way the game's own pieces are: chunky parts seen from the front, two or three colours
 * of the palette, cream for tape, caps and labels, and a few darker lines.
 */
export const EXTRA_CARGO: readonly ExtraCargo[] = [
  piece('wheelbarrow', 'Wheelbarrows', 'wheelbarrow', 0.3, 0.65, 'metal', rust, [
    part(rust, 3, polygon([-64,-42],[40,-42],[28,2],[-50,2])),
    part(rustDark, 4, rbox(-68,-51,112,11,3)),
    part(woodDark, 2, rail([30,-22],[84,-40],12)),
    part(woodDark, 0, rail([-42,0],[-52,26],11)),
    part(tyre, 1, disk(-52,27,21,20)),
    part(woodDark, 0, rect(12,0,12,44)),
  ], [line([[-44,-28],[28,-28]],rustDark,1.8), line([[-38,-13],[24,-13]],rustDark,1.8),
    dot(-58,-45.5,2.2), dot(34,-45.5,2.2), mark(rail([70,-35.5],[89,-41.8],14),cream,2),
    dot(-52,27,12,cream,2), dot(-52,27,4.5,steel,1.6), mark(rect(10,40,16,6),grey,1.6)]),
  piece('trafficcone', 'Traffic cones', 'traffic cone', 0.1, 0.65, 'rubber', rust, [
    part(grey, 0, rbox(-44,42,88,15,3)),
    part(rust, 1, polygon([-29,42],[29,42],[13,-54],[-13,-54])),
    part(rust, 1, rbox(-15,-64,30,12,4)),
  ], [mark(polygon([-16,-30],[16,-30],[18.7,-14],[-18.7,-14]),cream,2), mark(polygon([-21.7,4],[21.7,4],[24.7,22],[-24.7,22]),cream,2),
    line([[-34,50],[34,50]],'#5d544b',1.6)]),
  piece('anchor', 'Ship anchors', 'ship anchor', 1.2, 0.75, 'metal', steel, [
    part(steelDark, 0, arc(0,-64,21,10,0,Math.PI*2,16)),
    part(steel, 1, rect(-7,-46,14,86)),
    part(woodDark, 3, rbox(-36,-44,72,13,3)),
    part(steel, 1, path([[-50,4],[-43,23],[-27,38],[0,46],[27,38],[43,23],[50,4]],15)),
    part(steel, 1, polygon([-64,12],[-50,-16],[-35,10]), polygon([64,12],[50,-16],[35,10])),
  ], [mark(rect(-40,-44,8,13),cream,1.6), mark(rect(32,-44,8,13),cream,1.6), line([[0,-24],[0,32]],steelLine,1.8),
    line([[-41,21],[-26,33],[0,40],[26,33],[41,21]],steelLine,1.6), dot(0,46,5,steelDark,1.6)]),
  piece('wrench', 'Large wrenches', 'large wrench', 0.24, 0.75, 'metal', steel, [
    part(steel, 0, rail([-36,38],[30,-28],18)),
    part(steel, 0, arc(-45,50,23,10,0,Math.PI*2,18)),
    part(steel, 0, polygon([14,-24],[12,-50],[28,-67],[50,-72],[38,-48],[46,-36],[60,-36],[70,-50],[76,-27],[66,-8],[46,-1],[26,-7])),
  ], [mark(rail([-22,24],[16,-14],7),steelDark,1.6), dot(40,-20,4,steelDark,1.6)]),
  piece('umbrella', 'Open umbrellas', 'open umbrella', 0.05, 0.8, 'fabric', rust, [
    part(rust, 1, polygon([-74,-26],[-64,-50],[-40,-70],[0,-80],[40,-70],[64,-50],[74,-26],[50,-33],[25,-26],[0,-33],[-25,-26],[-50,-33])),
    part(woodDark, 0, rect(-4,-30,8,94)),
    part(woodDark, 0, arc(-14,64,17,8,0,Math.PI,12)),
    part(woodDark, 0, rect(-35,58,13,8)),
    part(woodDark, 0, rbox(-5,-90,10,12,3)),
  ], [mark(polygon([0,-79],[-40,-69],[-50,-33],[-25,-27]),cream,2), mark(polygon([0,-79],[40,-69],[50,-33],[25,-27]),cream,2),
    line([[0,-78],[0,-34]],INK_LINE,1.6), mark(rect(-6,30,12,22),cream,1.8)]),
  piece('coatrack', 'Coat racks', 'coat rack', 0.12, 0.8, 'wood', wood, [
    part(wood, 2, rect(-9,-74,18,124)),
    part(woodDark, 3, disk(0,-80,12,14)),
    part(woodDark, 0, rail([-6,-56],[-32,-68],13), rail([6,-56],[32,-68],13), rail([-6,-30],[-32,-42],13), rail([6,-30],[32,-42],13)),
    part(cream, 1, disk(-33,-69,7.5,12), disk(33,-69,7.5,12), disk(-33,-43,7.5,12), disk(33,-43,7.5,12)),
    part(woodDark, 3, rbox(-15,44,30,14,3), rbox(-40,56,80,16,6)),
  ], [mark(rect(-10,-12,20,6),woodDark,1.6), mark(rect(-10,18,20,6),woodDark,1.6), line([[0,-68],[0,-16]],grain,1.6), line([[0,28],[0,40]],grain,1.6),
    line([[-32,64],[32,64]],'#7d5530',1.6), dot(0,-80,4,cream,1.4)]),
  piece('elbowpipe', 'Elbow pipes', 'elbow pipe', 0.4, 0.8, 'metal', steel, [
    part(steel, 0, polygon([-50,-60],[-16,-60],[-16,6],[-13,11],[-8,14],[48,14],[48,48],[-12,48],[-26.5,45.1],[-38.9,36.9],[-47.1,24.5],[-50,10])),
    part(steelDark, 1, rbox(-60,-72,54,16,3)), part(steelDark, 1, rbox(42,6,16,50,3)),
  ], [mark(rect(-51,-30,36,13),cream,1.8), line([[-44,-23.5],[-22,-23.5]],rust,2.4), line([[-42,-52],[-42,-36]],steelLine,1.6), line([[-42,-16],[-42,12]],steelLine,1.6),
    line([[0,22],[36,22]],steelLine,1.6), dot(-52,-64,2.4), dot(-33,-64,2.4), dot(-14,-64,2.4), dot(50,14,2.4), dot(50,31,2.4), dot(50,48,2.4)]),
  piece('scrappanel', 'Scrap metal panels', 'scrap metal panel', 0.5, 0.8, 'metal', rust, [
    part(rust, 0, polygon([-64,-60],[38,-60],[64,-34],[64,60],[-10,60],[-18,48],[-28,58],[-40,46],[-50,58],[-64,52])),
  ], [line([[-46,-54],[-46,48]],rustDark,2.4), line([[-26,-54],[-26,50]],rustDark,2.4), line([[-6,-54],[-6,54]],rustDark,2.4), line([[14,-54],[14,54]],rustDark,2.4), line([[34,-54],[34,54]],rustDark,2.4), line([[54,-30],[54,54]],rustDark,2.4),
    mark(polygon([38,-60],[46,-38],[64,-34]),rustDark,1.6), mark(rbox(-40,-44,32,24,3),cream,1.8), mark(polygon([-24,-40],[-16,-25],[-32,-25]),rust,1.2),
    dot(-56,-53,2.4), dot(-20,-53,2.4), dot(16,-53,2.4), dot(57,-20,2.4), dot(57,20,2.4)]),
  piece('fallenbranch', 'Fallen branches', 'fallen branch', 0.08, 0.85, 'wood', bark, [
    part(bark, 1, rbox(-66,-12,132,30,6)),
    part(bark, 0, rail([18,-6],[40,-44],16)),
    part(bark, 0, rail([-22,12],[-40,42],14)),
    part(sage, 2, polygon([-14,-11],[-10,-24],[0,-30],[-1,-18]), polygon([-6,-11],[4,-20],[14,-20],[8,-10])),
  ], [mark(ellipse(-66,3,7,15,16),cream,1.8), mark(ellipse(66,3,7,15,16),cream,1.8),
    line([...ellipse(-66,3,3.4,8,12),[-62.6,3]],woodDark,1.3), line([...ellipse(66,3,3.4,8,12),[69.4,3]],woodDark,1.3),
    dot(40,-44,8,cream,1.8), dot(40,-44,3,woodDark), dot(-40,42,7,cream,1.8), dot(-40,42,2.6,woodDark),
    line([[-52,-2],[-12,-4],[28,-1],[52,-3]],grain,1.8), line([[-48,9],[-4,8],[46,10]],grain,1.8), line([[-6,-10],[-2,-22]],sageDark,1.2), line([[2,-12],[10,-17]],sageDark,1.2)]),
  piece('crescent', 'Crescent ornaments', 'crescent ornament', 0.15, 0.85, 'wood', wood, [
    part(wood, 0, polygon([63.3,25.9],[53.3,41.4],[39.6,53.7],[23.1,62.1],[5.1,65.8],[-13.3,64.7],[-30.8,58.8],[-46.2,48.6],[-58.3,34.7],[-66.4,18.1],[-69.9,0],[-68.5,-18.4],[-62.4,-35.8],[-51.9,-51],[-37.8,-62.9],[-21.1,-70.7],[-3,-73.9],[15.4,-72.3],[32.7,-65.9],[17.9,-62.6],[4.8,-55],[-5.5,-43.9],[-12,-30.2],[-14,-15.1],[-11.4,-0.2],[-4.5,13.3],[6.1,24.1],[19.5,31.2],[34.4,34],[49.5,32.1])),
  ], [line([[24,-70],[0,-68],[-22,-60],[-44,-46],[-58,-24],[-62,0],[-58,24],[-44,44],[-22,56],[2,60],[30,56],[52,40]],grain,1.8),
    line(curve(-34,-20,6,5,200,340),grain,2.6), dot(-48,-4,5.5,'#ffb08a'), line(curve(-32,6,8,6,20,160),grain,2.6),
    mark(polygon([-50,-46],[-47,-40],[-41,-38],[-47,-36],[-50,-30],[-53,-36],[-59,-38],[-53,-40]),cream,1.4),
    mark(polygon([-30,44],[-27.6,48.4],[-23,50],[-27.6,51.6],[-30,56],[-32.4,51.6],[-37,50],[-32.4,48.4]),cream,1.4)]),
  piece('cardoor', 'Old car doors', 'old car door', 0.45, 0.8, 'metal', sage, [
    // Four panels meet exactly around the open window.
    part(sage, 0, polygon([-66,-70],[22,-70],[16,-58],[-54,-58]),
      polygon([22,-70],[56,-22],[42,-20],[16,-58]),
      polygon([-66,-70],[-54,-58],[-54,-20],[-66,-14]),
      polygon([-66,-14],[-54,-20],[42,-20],[56,-22],[66,-22],[66,62],[60,68],[-60,68],[-66,62])),
  ], [mark(rail([-54,-20],[42,-20],5),steel,1.6), mark(rail([42,-20],[16,-58],5),steel,1.6), mark(rail([16,-58],[-54,-58],5),steel,1.6), mark(rail([-54,-58],[-54,-20],5),steel,1.6),
    mark(polygon([-60,28],[60,28],[60,62],[-60,62]),sageDark,1.6), mark(rbox(22,2,30,10,3),cream,1.8), dot(58,7,3.5,steelDark,1.6),
    mark(rect(-68,-6,7,12),grey,1.4), mark(rect(-68,40,7,12),grey,1.4), mark(polygon([-44,40],[-32,38],[-30,48],[-42,50]),rust,1.4), mark(polygon([36,54],[48,52],[50,58],[38,59]),rust,1.4)]),
  piece('aerial', 'Bent TV aerials', 'bent TV aerial', 0.05, 0.9, 'metal', steel, [
    part(steel, 1, path([[-30,72],[-24,20],[-10,-14]],12)),
    part(steel, 1, rail([-60,-16],[62,-38],10)),
    part(steel, 0, rail([-46,-46],[-43,10],8), rail([-18,-52],[-15,4],8), rail([10,-56],[13,-2],8), rail([38,-60],[41,-8],8)),
    part(steelDark, 2, disk(-46,-48,5.5,10), disk(-43,12,5.5,10), disk(-18,-54,5.5,10), disk(-15,6,5.5,10), disk(10,-58,5.5,10), disk(13,0,5.5,10), disk(38,-62,5.5,10), disk(41,-6,5.5,10), disk(-10,-24,9,12)),
    part(grey, 2, rbox(-44,62,28,16,4)),
  ], [dot(-10,-24,3.5,cream), line([[-40,70],[-20,70]],'#5d544b',1.6), line([[-25,40],[-22,20]],steelLine,1.4)]),
  piece('stump', 'Tree stumps', 'tree stump', 0.8, 0.85, 'wood', bark, [
    part(bark, 0, polygon([-42,-46],[42,-46],[44,34],[66,56],[66,64],[28,64],[14,56],[-14,56],[-30,64],[-66,64],[-66,56],[-44,34])),
    part(cream, 1, ellipse(0,-46,42,11,20)),
    part(cream, 2, rect(-58,42,8,14)),
    part(rust, 3, polygon([-67,43],[-65,36],[-60,32],[-54,31],[-48,32],[-43,36],[-41,43])),
  ], [dot(0,-46,4,woodDark), line([...ellipse(0,-46,28,7.2,16),[28,-46]],woodDark,1.4), line([...ellipse(0,-46,14,3.6,12),[14,-46]],woodDark,1.2),
    line([[-26,-30],[-28,40]],grain,1.8), line([[0,-32],[0,48]],grain,1.8), line([[26,-30],[28,40]],grain,1.8),
    dot(-60,38,2,cream), dot(-51,35,2.4,cream), dot(-46,40,1.6,cream), dot(14,4,5,woodDark,1.4), dot(14,4,2,bark)]),
  piece('trestle', 'Damaged trestles', 'damaged trestle', 0.35, 0.9, 'metal', steel, [
    part(steel, 0, rail([-46,-40],[-64,62],15)),
    part(steel, 0, path([[46,-40],[56,8],[46,60]],15)),
    part(steel, 1, rect(-52,-28,104,9)),
    part(cream, 2, rbox(-70,-62,140,24,4)),
    part(grey, 1, rbox(-76,56,24,11,3), rbox(34,54,24,11,3)),
  ], [mark(polygon([-58,-62],[-42,-62],[-58,-38],[-70,-38],[-70,-46]),rust,1.6), mark(polygon([-26,-62],[-10,-62],[-26,-38],[-42,-38]),rust,1.6),
    mark(polygon([6,-62],[22,-62],[6,-38],[-10,-38]),rust,1.6), mark(polygon([38,-62],[54,-62],[38,-38],[22,-38]),rust,1.6),
    mark(rail([51,-6],[57,18],17),cream,1.6), dot(-46,-24,2.4), dot(46,-24,2.4)]),
  piece('trident', 'Tridents', 'trident', 0.16, 0.85, 'metal', steel, [
    part(woodDark, 0, rect(-7,-24,14,110)),
    part(steelDark, 1, rbox(-9,82,18,12,3)),
    part(steel, 1, path([[-24,-58],[-24,-30],[-16,-22],[0,-20],[16,-22],[24,-30],[24,-58]],12)),
    part(steel, 1, rect(-6,-72,12,54)),
    part(steel, 1, polygon([-34,-56],[-24,-90],[-14,-56]), polygon([-12,-70],[0,-104],[12,-70]), polygon([14,-56],[24,-90],[34,-56])),
  ], [mark(rbox(-11,-30,22,10,3),steelDark,1.6), mark(rect(-8,40,16,7),cream,1.6), mark(rect(-8,52,16,7),cream,1.6), mark(rect(-8,64,16,7),cream,1.6),
    line([[0,-66],[0,-30]],steelLine,1.6), line([[-24,-52],[-24,-34]],steelLine,1.4), line([[24,-52],[24,-34]],steelLine,1.4)]),
];
export const EXTRA_CARGO_BY_ID = new Map(EXTRA_CARGO.map(d => [d.id, d]));

/** Signed twice-area: also used to place each convex collision part by its true centroid. */
export const polygonArea2 = (p: CargoPolygon): number => p.reduce((area, a, i) => {
  const b = p[(i+1)%p.length]!;
  return area + a[0]*b[1]-b[0]*a[1];
}, 0);
const turn = (a: CargoPoint, b: CargoPoint, c: CargoPoint) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

/** Ear clipping keeps concavities open; a convex hull would fill the packing gaps. */
export function convexCargoParts(polygon: CargoPolygon): CargoPolygon[] {
  const points = polygonArea2(polygon) < 0 ? [...polygon].reverse() : [...polygon];
  if (points.every((p,i) => turn(points[(i+points.length-1)%points.length]!,p,points[(i+1)%points.length]!) >= -1e-8)) return [points];
  const parts: CargoPolygon[] = [];
  while (points.length > 3) {
    const i = points.findIndex((b,i) => {
      const a = points[(i+points.length-1)%points.length]!, c = points[(i+1)%points.length]!;
      if (turn(a,b,c) <= 1e-8) return false;
      return !points.some((p,j) => j !== i && j !== (i+1)%points.length && j !== (i+points.length-1)%points.length && turn(a,b,p) >= -1e-8 && turn(b,c,p) >= -1e-8 && turn(c,a,p) >= -1e-8);
    });
    if (i < 0) throw new Error('Cargo outline cannot be triangulated.');
    parts.push([points[(i+points.length-1)%points.length]!,points[i]!,points[(i+1)%points.length]!]);
    points.splice(i,1);
  }
  parts.push(points);
  return parts;
}
