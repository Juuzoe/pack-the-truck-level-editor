/** Ordinary cargo approved in the reference sheets. Geometry is shared by art and physics. */
export type CargoPoint = readonly [number, number];
export type CargoPolygon = readonly CargoPoint[];
export type CargoMark = { points: CargoPolygon; fill: string } | { x: number; y: number; r: number; fill: string } | { points: CargoPolygon; color: string; width: number };
export type ExtraCargo = {
  id: string; name: string; single: string; mass: number; scale: number;
  material: 'wood' | 'metal' | 'rubber' | 'fabric';
  fill: string; polygons: CargoPolygon[]; marks: CargoMark[];
};
const wood = '#d6a154', rust = '#bb6651', steel = '#8b9da7', cream = '#f6ead6', sage = '#9da66b';
const polygon = (...points: CargoPoint[]): CargoPolygon => points;
const rect = (x: number, y: number, w: number, h: number): CargoPolygon => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const disk = (x: number, y: number, r: number, n = 16): CargoPolygon => Array.from({ length: n }, (_, i) => [x + Math.cos(i * Math.PI * 2 / n) * r, y + Math.sin(i * Math.PI * 2 / n) * r] as const);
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
const dot = (x: number, y: number, r = 2.5, fill = '#604531'): CargoMark => ({ x, y, r, fill });
const mark = (points: CargoPolygon, fill: string): CargoMark => ({ points, fill });
const line = (points: CargoPolygon, color = '#876039', width = 1.8): CargoMark => ({ points, color, width });
const piece = (id: string, name: string, single: string, mass: number, scale: number, material: ExtraCargo['material'], fill: string, polygons: CargoPolygon[], marks: CargoMark[] = []): ExtraCargo =>
  ({ id, name, single, mass, scale, material, fill, polygons, marks });

/** Dimensions use the game's existing 50 units per metre. No item has a special effect. */
export const EXTRA_CARGO: readonly ExtraCargo[] = [
  piece('wheelbarrow', 'Wheelbarrows', 'wheelbarrow', 0.3, 0.65, 'metal', rust, [
    polygon([-70,-45],[32,-45],[18,1],[-45,1]),
    rail([18,-23],[87,-43],10), rail([-47,-1],[-58,24],9), disk(-58,25,19),
    rail([9,-2],[28,43],9),
  ], [mark(rail([28,-27],[82,-42],6),wood), dot(-58,25,12,cream), dot(-58,25,5,steel), line([[-65,-38],[26,-38]],'#e4ae83',2)]),
  piece('trafficcone', 'Traffic cones', 'traffic cone', 0.1, 0.65, 'rubber', rust, [
    polygon([-38,55],[38,55],[38,43],[26,43],[10,-57],[-10,-57],[-26,43],[-38,43]),
  ], [mark(polygon([-14,-32],[14,-32],[17,-14],[-17,-14]),cream), mark(polygon([-20,4],[20,4],[23,22],[-23,22]),cream)]),
  piece('anchor', 'Ship anchors', 'ship anchor', 1.2, 0.75, 'metal', steel, [
    ...arc(0,-62,17,9,0,Math.PI*2,16), rect(-5,-48,10,89), rect(-27,-39,54,9),
    ...path([[-48,8],[-39,25],[-25,39],[0,49],[25,39],[39,25],[48,8]],11),
    polygon([-57,13],[-47,-9],[-33,12]), polygon([57,13],[47,-9],[33,12]),
  ]),
  piece('wrench', 'Large wrenches', 'large wrench', 0.24, 0.75, 'metal', steel, [
    rail([-34,39],[32,-27],14),
    ...arc(-45,50,18,9,0,Math.PI*2,16),
    polygon([18,-28],[18,-49],[31,-62],[48,-65],[35,-43],[43,-31],[57,-31],[65,-45],[69,-25],[61,-9],[45,-4],[29,-10]),
  ]),
  piece('umbrella', 'Open umbrellas', 'open umbrella', 0.05, 0.8, 'fabric', rust, [
    polygon([-70,-25],[-58,-48],[-35,-68],[0,-78],[35,-68],[58,-48],[70,-25],[48,-31],[35,-23],[15,-30],[0,-23],[-15,-30],[-35,-23],[-48,-31]),
    rect(-3,-25,6,91), ...arc(-12,64,15,9,0,Math.PI,12), rect(-27,57,6,7), rect(-3,-84,6,7),
  ], [mark(polygon([0,-76],[-35,-65],[-47,-31],[-35,-25],[-15,-31]),cream), mark(polygon([0,-76],[35,-65],[47,-31],[35,-25],[15,-31]),cream), mark(rect(-2,-24,4,79),wood)]),
  piece('coatrack', 'Coat racks', 'coat rack', 0.12, 0.8, 'wood', wood, [
    rect(-5,-77,10,137), disk(0,-78,7,8),
    ...path([[-3,-47],[-23,-47],[-34,-57],[-34,-68]],8),
    ...path([[3,-28],[24,-28],[34,-38],[34,-48]],8),
    ...path([[-3,-6],[-25,-6],[-34,-14],[-34,-24]],8),
    rail([0,47],[-37,74],10), rail([0,47],[37,74],10), rect(-5,47,10,31),
  ]),
  piece('elbowpipe', 'Elbow pipes', 'elbow pipe', 0.4, 0.8, 'metal', steel, [
    polygon([-45,-65],[-22,-65],[-22,12],[-15,22],[52,22],[52,48],[-13,48],[-34,40],[-45,22]),
    rect(-56,-70,46,15), rect(44,13,16,45),
  ], [dot(-46,-62),dot(-19,-62),dot(52,23),dot(52,48)]),
  piece('scrappanel', 'Scrap metal panels', 'scrap metal panel', 0.5, 0.8, 'metal', rust, [
    polygon([-63,-74],[70,-74],[70,-29],[22,-29],[22,-2],[54,2],[54,29],[-8,29],[-20,65],[-74,74],[-76,36],[-48,18],[-18,-9],[-67,-32]),
  ], [mark(polygon([-49,-70],[-33,-70],[-63,-46],[-64,-57]),cream),dot(60,-64),dot(-55,-64),dot(-62,58),line([[-69,64],[-25,56],[-12,23],[49,23]],'#8f4b38',2)]),
  piece('fallenbranch', 'Fallen branches', 'fallen branch', 0.08, 0.85, 'wood', wood, [
    ...path([[-76,61],[-65,32],[-35,6],[1,-10],[34,-43],[60,-63]],9),
    ...path([[-34,7],[-43,-19],[-62,-23],[-78,-33]],7),
    ...path([[-29,3],[-25,-36],[-17,-54]],6),
    ...path([[32,-41],[30,-78]],8),
    ...path([[-1,-10],[25,15],[57,8],[77,-4]],7),
    ...path([[23,14],[25,32],[17,48]],6),
  ], [line([[-62,30],[-31,5],[2,-10],[35,-43]],'#92633b',1.5),dot(-75,60,3,cream),dot(30,-77,3,cream),dot(60,-63,3,cream)]),
  piece('crescent', 'Crescent ornaments', 'crescent ornament', 0.15, 0.85, 'wood', wood, [
    polygon([64,-76],[32,-69],[2,-55],[-17,-34],[-24,-8],[-17,16],[2,31],[32,36],[50,36],[50,62],[12,62],[-25,53],[-54,35],[-70,9],[-74,-17],[-65,-43],[-45,-64],[-12,-78],[25,-84]),
  ], [dot(-47,-38),dot(3,49),mark(polygon([35,38],[45,38],[27,59],[17,59]),cream)]),
  piece('cardoor', 'Old car doors', 'old car door', 0.45, 0.8, 'metal', sage, [
    // Four panels meet exactly around the open window.
    polygon([-70,-76],[27,-56],[17,-43],[-60,-61]),
    polygon([-70,-76],[-60,-61],[-57,12],[-73,27]),
    polygon([27,-56],[17,-43],[7,2],[-57,12],[-73,27],[27,18],[42,0]),
    polygon([-73,27],[27,18],[42,0],[55,32],[75,35],[75,72],[10,72],[7,60],[-76,43]),
  ], [mark(rail([-58,13],[8,3],4),steel), mark(rail([8,3],[18,-43],4),steel),mark(rect(20,29,25,6),rust),dot(47,32,4,wood),line([[-68,39],[6,55],[69,55]],'#626c46',2),mark(polygon([-61,29],[-48,31],[-53,36],[-64,33]),cream)]),
  piece('aerial', 'Bent TV aerials', 'bent TV aerial', 0.05, 0.9, 'metal', steel, [
    ...path([[-74,78],[-44,32],[-7,12],[-19,-10],[12,-34],[46,-55],[66,-78]],7),
    rail([12,-34],[26,-79],7), ...path([[-7,12],[-45,3],[-66,0]],6),
  ], [dot(12,-34,4,cream),dot(12,-34,2,steel),mark(rail([-39,28],[-32,24],10),cream)]),
  piece('stump', 'Tree stumps', 'tree stump', 0.8, 0.85, 'wood', wood, [
    polygon([-67,-58],[-43,-64],[-38,-39],[-14,-35],[11,-76],[41,-77],[62,-47],[27,-18],[21,3],[39,12],[69,5],[83,35],[75,68],[41,75],[5,65],[3,40],[-20,27],[-50,50],[-69,26],[-39,4],[-44,-17],[-64,-28]),
  ], [mark(polygon([13,-73],[39,-74],[56,-47],[42,-38]),cream),mark(polygon([66,10],[79,36],[72,64],[59,51]),cream),mark(polygon([-66,-55],[-46,-60],[-44,-52],[-63,-47]),cream),line([[-35,-26],[-13,-8],[0,12],[29,34]],'#956438',2),line([[-43,28],[-22,12],[-5,23]],'#956438',2),line([[7,-49],[-3,-21]],'#956438',2)]),
  piece('trestle', 'Damaged trestles', 'damaged trestle', 0.35, 0.9, 'metal', steel, [
    polygon([-67,-46],[-8,-72],[21,-51],[55,-51],[58,-26],[17,-34],[-25,-29],[-41,60],[-73,60]),
    polygon([17,-34],[58,-26],[70,65],[56,78],[49,72],[53,44],[44,-11]),
  ], [mark(polygon([-39,-56],[-28,-61],[-43,-36],[-54,-34]),cream),mark(polygon([-18,-65],[-9,-68],[-22,-36],[-34,-35]),cream),dot(-58,-26),dot(51,-19),mark(polygon([-71,43],[-55,42],[-57,57],[-71,57]),rust)]),
  piece('trident', 'Tridents', 'trident', 0.16, 0.85, 'metal', steel, [
    rect(-3,-20,6,108), ...path([[-27,-57],[-27,-28],[-20,-20],[0,-18],[20,-20],[27,-28],[27,-57]],7),
    rect(-3,-68,6,50),
    polygon([-34,-55],[-27,-77],[-20,-55]),polygon([-7,-66],[0,-89],[7,-66]),polygon([20,-55],[27,-77],[34,-55]),
  ], [mark(rect(-4,65,8,7),wood),mark(rect(-4,76,8,7),wood)]),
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
