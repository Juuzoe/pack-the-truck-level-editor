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
const lerp = (a: CargoPoint, b: CargoPoint, t: number): CargoPoint => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
/** The point `d` from `a` towards `b`: a cap there of radius `d` ends where the rod ends. */
const toward = (a: CargoPoint, b: CargoPoint, d: number): CargoPoint => lerp(a, b, d / Math.hypot(b[0]-a[0], b[1]-a[1]));
/** A frame `w` wide round a convex opening, one piece per side, mitred at the corners like a window's. */
const frame = (opening: CargoPolygon, w: number): CargoPolygon[] => {
  const n = opening.length;
  const cx = opening.reduce((sum, p) => sum + p[0], 0) / n, cy = opening.reduce((sum, p) => sum + p[1], 0) / n;
  const sides = opening.map((a, i) => {
    const b = opening[(i+1)%n]!, length = Math.hypot(b[0]-a[0], b[1]-a[1]);
    let nx = -(b[1]-a[1]) / length, ny = (b[0]-a[0]) / length;
    if (nx * ((a[0]+b[0])/2 - cx) + ny * ((a[1]+b[1])/2 - cy) < 0) { nx = -nx; ny = -ny; }
    return { a: [a[0]+nx*w, a[1]+ny*w] as CargoPoint, d: [b[0]-a[0], b[1]-a[1]] as CargoPoint };
  });
  const corner = (i: number): CargoPoint => {
    const p = sides[(i+n-1)%n]!, q = sides[i]!;
    const t = ((q.a[0]-p.a[0])*q.d[1] - (q.a[1]-p.a[1])*q.d[0]) / (p.d[0]*q.d[1] - p.d[1]*q.d[0]);
    return [p.a[0] + p.d[0]*t, p.a[1] + p.d[1]*t];
  };
  return opening.map((a, i) => [a, opening[(i+1)%n]!, corner((i+1)%n), corner(i)]);
};
/** A sawn end seen from the side: an oval across a rod `width` wide that ends where the rod ends. */
const sawnEnd = (end: CargoPoint, from: CargoPoint, width: number, depth = width * 0.34): CargoPolygon => {
  const length = Math.hypot(end[0]-from[0], end[1]-from[1]);
  const ux = (end[0]-from[0]) / length, uy = (end[1]-from[1]) / length;
  const cx = end[0] - ux*depth, cy = end[1] - uy*depth, across = width/2 - 0.2;
  return Array.from({ length: 16 }, (_, i) => {
    const a = i * Math.PI / 8, along = Math.cos(a) * depth, side = Math.sin(a) * across;
    return [cx + ux*along - uy*side, cy + uy*along + ux*side] as const;
  });
};
const part = (fill: string, z: number, ...polygons: (CargoPolygon | CargoPolygon[])[]): CargoPart =>
  ({ fill, z, polygons: polygons.flatMap((p) => (Array.isArray(p[0]?.[0]) ? (p as CargoPolygon[]) : [p as CargoPolygon])) });
const dot = (x: number, y: number, r = 2.2, fill = bolt, edge?: number): CargoMark => ({ x, y, r, fill, ...(edge ? { edge } : {}) });
const cap = (at: CargoPoint, r: number, fill = cream, edge = 1.4): CargoMark => dot(at[0], at[1], r, fill, edge);
const mark = (points: CargoPolygon, fill: string, edge = 1.6): CargoMark => ({ points, fill, edge });
const line = (points: CargoPolygon, color = grain, width = 1.6): CargoMark => ({ points, color, width });
const piece = (id: string, name: string, single: string, mass: number, scale: number, material: ExtraCargo['material'], fill: string, parts: CargoPart[], marks: CargoMark[] = []): ExtraCargo =>
  ({ id, name, single, mass, scale, material, fill, polygons: parts.flatMap((p) => p.polygons), parts, marks });

/**
 * Dimensions use the game's existing 50 units per metre. No item has a special effect. They are
 * drawn the way the game's own pieces are: two or three colours of the palette, each part with the
 * ink line round it, cream for tape, caps and labels, and a few darker lines, every detail inside
 * the outline. The outline is the collision shape, so `extra-cargo.test.ts` pins each one: a level
 * built with a piece plays the same until its shape is changed on purpose.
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
    dot(-58,-45.5,2.2), dot(34,-45.5,2.2), mark(rail(toward([84,-40],[30,-22],18),[84,-40],12),cream,2),
    dot(-52,27,12,cream,2), dot(-52,27,4.5,steel,1.6), mark(rect(12,38,12,6),grey,1.6)]),
  piece('trafficcone', 'Traffic cones', 'traffic cone', 0.1, 0.65, 'rubber', rust, [
    part(rust, 1, polygon([-38,55],[38,55],[38,43],[26,43],[10,-57],[-10,-57],[-26,43],[-38,43])),
  ], [mark(rect(-38,43,76,12),grey,1.8), line([[-32,49],[32,49]],'#5d544b',1.6),
    mark(polygon([-14,-32],[14,-32],[16.88,-14],[-16.88,-14]),cream,2), mark(polygon([-19.76,4],[19.76,4],[22.64,22],[-22.64,22]),cream,2)]),
  piece('anchor', 'Ship anchors', 'ship anchor', 1.2, 0.75, 'metal', steel, [
    part(steelDark, 0, arc(0,-62,17,9,0,Math.PI*2,16)),
    part(steel, 1, rect(-5,-48,10,89)),
    part(woodDark, 3, rect(-27,-39,54,9)),
    part(steel, 1, path([[-48,8],[-39,25],[-25,39],[0,49],[25,39],[39,25],[48,8]],11)),
    part(steel, 1, polygon([-57,13],[-47,-9],[-33,12]), polygon([57,13],[47,-9],[33,12])),
  ], [mark(rect(-27,-39,6,9),cream,1.4), mark(rect(21,-39,6,9),cream,1.4), line([[0,-26],[0,36]],steelLine,1.6),
    line([[-44,17],[-39,25],[-25,39],[0,49],[25,39],[39,25],[44,17]],steelLine,1.4), dot(0,47,4,steelDark,1.6)]),
  piece('wrench', 'Large wrenches', 'large wrench', 0.24, 0.75, 'metal', steel, [
    part(steel, 0, rail([-34,39],[32,-27],14)),
    part(steel, 0, arc(-45,50,18,9,0,Math.PI*2,16)),
    part(steel, 0, polygon([18,-28],[18,-49],[31,-62],[48,-65],[35,-43],[43,-31],[57,-31],[65,-45],[69,-25],[61,-9],[45,-4],[29,-10])),
  ], [mark(rail([-30,35],[-6.3,11.3],14),rust,1.6), line([[-26.3,22.9],[-17.9,31.3]],rustDark,1.6), line([[-18.4,15],[-10,23.4]],rustDark,1.6),
    mark(rail([-1,6],[20,-15],5),steelDark,1.4), dot(38,-20,3.5,steelDark,1.4)]),
  piece('umbrella', 'Open umbrellas', 'open umbrella', 0.05, 0.8, 'fabric', rust, [
    part(rust, 1, polygon([-70,-25],[-58,-48],[-35,-68],[0,-78],[35,-68],[58,-48],[70,-25],[48,-31],[35,-23],[15,-30],[0,-23],[-15,-30],[-35,-23],[-48,-31])),
    part(woodDark, 0, rect(-3,-25,6,91)),
    part(woodDark, 0, arc(-12,64,15,9,0,Math.PI,12)),
    part(woodDark, 0, rect(-27,57,6,7)),
    part(steelDark, 0, rect(-3,-84,6,7)),
  ], [mark(polygon([0,-76],[-34,-66],[-47,-31],[-35,-24],[-15,-30]),cream,2), mark(polygon([0,-76],[34,-66],[47,-31],[35,-24],[15,-30]),cream,2),
    line([[0,-75],[0,-25]],INK_LINE,1.4), mark(rect(-3,4,6,7),cream,1.2)]),
  piece('coatrack', 'Coat racks', 'coat rack', 0.12, 0.8, 'wood', wood, [
    part(wood, 2, rect(-9,-74,18,124)),
    part(woodDark, 3, disk(0,-80,12,14)),
    part(woodDark, 0, rail([-6,-56],[-32,-68],13), rail([6,-56],[32,-68],13), rail([-6,-30],[-32,-42],13), rail([6,-30],[32,-42],13)),
    part(cream, 1, disk(-33,-69,7.5,12), disk(33,-69,7.5,12), disk(-33,-43,7.5,12), disk(33,-43,7.5,12)),
    part(woodDark, 3, rbox(-15,44,30,14,3), rbox(-40,56,80,16,6)),
  ], [mark(rect(-10,-12,20,6),woodDark,1.6), mark(rect(-10,18,20,6),woodDark,1.6), line([[0,-68],[0,-16]],grain,1.6), line([[0,28],[0,40]],grain,1.6),
    line([[-32,64],[32,64]],'#7d5530',1.6), dot(0,-80,4,cream,1.4)]),
  piece('elbowpipe', 'Elbow pipes', 'elbow pipe', 0.4, 0.8, 'metal', steel, [
    part(steel, 0, polygon([-45,-65],[-22,-65],[-22,12],[-15,22],[52,22],[52,48],[-13,48],[-34,40],[-45,22])),
    part(steelDark, 1, rect(-56,-70,46,15)), part(steelDark, 1, rect(44,13,16,45)),
  ], [mark(rect(-45,-34,23,12),cream,1.8), line([[-40,-28],[-27,-28]],rust,2.4),
    line([[-39,-50],[-39,-40]],steelLine,1.6), line([[-39,-18],[-39,10]],steelLine,1.6), line([[-4,29],[38,29]],steelLine,1.6),
    dot(-50,-62.5), dot(-33,-62.5), dot(-16,-62.5), dot(52,20), dot(52,35.5), dot(52,51)]),
  piece('scrappanel', 'Scrap metal panels', 'scrap metal panel', 0.5, 0.8, 'metal', rust, [
    part(rust, 0, polygon([-64,-60],[38,-60],[64,-34],[64,60],[-10,60],[-18,48],[-28,58],[-40,46],[-50,58],[-64,52])),
  ], [line([[-46,-54],[-46,48]],rustDark,2.4), line([[-26,-54],[-26,50]],rustDark,2.4), line([[-6,-54],[-6,54]],rustDark,2.4), line([[14,-54],[14,54]],rustDark,2.4), line([[34,-54],[34,54]],rustDark,2.4), line([[54,-30],[54,54]],rustDark,2.4),
    mark(polygon([38,-60],[46,-38],[64,-34]),rustDark,1.6), mark(rbox(-40,-44,32,24,3),cream,1.8), mark(polygon([-24,-40],[-16,-25],[-32,-25]),rust,1.2),
    dot(-56,-53,2.4), dot(-20,-53,2.4), dot(16,-53,2.4), dot(57,-20,2.4), dot(57,20,2.4)]),
  piece('fallenbranch', 'Fallen branches', 'fallen branch', 0.08, 0.85, 'wood', bark, [
    // The outline a published level is built on: only the drawing inside it may change.
    part(bark, 1, path([[-76,61],[-65,32],[-35,6],[1,-10],[34,-43],[60,-63]],9)),
    part(woodDark, 0, path([[-34,7],[-43,-19],[-62,-23],[-78,-33]],7)),
    part(woodDark, 0, path([[-29,3],[-25,-36],[-17,-54]],6)),
    part(woodDark, 0, path([[32,-41],[30,-78]],8)),
    part(woodDark, 0, path([[-1,-10],[25,15],[57,8],[77,-4]],7)),
    part(woodDark, 0, path([[23,14],[25,32],[17,48]],6)),
  ], [mark(rail([-58.8,24],[-46.8,13.6],4.5),sage,1.2), mark(rail([9.5,-21.3],[19.4,-31.2],4.5),sage,1.2),
    line([[-72.2,50.9],[-67.8,39.3]],grain,1.4), line([[-29,5],[-20,1]],grain,1.4), line([[-12.8,-2.2],[-3.8,-6.2]],grain,1.4), line([[39.2,-47],[48.3,-54]],grain,1.4),
    dot(-17,-2,2.4,woodDark,1.2),
    mark(sawnEnd([-76,61],[-65,32],9),cream,1.4), mark(sawnEnd([60,-63],[34,-43],9),cream,1.4), mark(sawnEnd([30,-78],[32,-41],8),cream,1.4),
    mark(sawnEnd([77,-4],[57,8],7),cream,1.4), mark(sawnEnd([-78,-33],[-62,-23],7),cream,1.4),
    cap(toward([-17,-54],[-25,-36],3),3,sage,1.2), cap(toward([17,48],[25,32],3),3,sage,1.2)]),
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
  ], [...frame(polygon([-54,-58],[16,-58],[42,-20],[-54,-20]),5).map((side) => mark(side,steel,1.6)),
    mark(polygon([-60,28],[60,28],[60,62],[-60,62]),sageDark,1.6), mark(rbox(22,2,30,10,3),cream,1.8), dot(58,7,3.5,steelDark,1.6),
    mark(rect(-66,-6,6,12),grey,1.4), mark(rect(-66,40,6,12),grey,1.4), mark(polygon([-44,40],[-32,38],[-30,48],[-42,50]),rust,1.4), mark(polygon([36,54],[48,52],[50,58],[38,59]),rust,1.4)]),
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
  ], [mark(polygon([-58,-62],[-42,-62],[-58,-38],[-66,-38],[-70,-42],[-70,-46]),rust,1.6), mark(polygon([-26,-62],[-10,-62],[-26,-38],[-42,-38]),rust,1.6),
    mark(polygon([6,-62],[22,-62],[6,-38],[-10,-38]),rust,1.6), mark(polygon([38,-62],[54,-62],[38,-38],[22,-38]),rust,1.6),
    mark(rail([52,-11.2],[54.5,0.8],15),cream,1.6), dot(-46,-24,2.4), dot(46,-24,2.4)]),
  piece('trident', 'Tridents', 'trident', 0.16, 0.85, 'metal', steel, [
    part(woodDark, 0, rect(-3,-20,6,108)),
    part(steel, 1, path([[-27,-57],[-27,-28],[-20,-20],[0,-18],[20,-20],[27,-28],[27,-57]],7)),
    part(steel, 1, rect(-3,-68,6,50)),
    part(steel, 1, polygon([-34,-55],[-27,-77],[-20,-55]), polygon([-7,-66],[0,-89],[7,-66]), polygon([20,-55],[27,-77],[34,-55])),
  ], [mark(rbox(-6,-23,12,8,2),steelDark,1.6), mark(rect(-3,48,6,6),cream,1.2), mark(rect(-3,58,6,6),cream,1.2), mark(rect(-3,68,6,6),cream,1.2),
    mark(rect(-3,81,6,7),steelDark,1.4), line([[0,-62],[0,-28]],steelLine,1.2)]),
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
