
/** Route length and landmarks, in prototype units (multiply by the layout scale `f`). */
export const ROUTE = 3000;
/** Each hill has a sustained uphill ramp, optional summit and downhill ramp.
 * Tuples: start, end, height, fraction spent climbing (and descending).
 * Ripples: start, end, height, count. Positive height means above the baseline. */
type Hill = readonly [number, number, number, number];
type Ripples = readonly [number, number, number, number];
type RouteProfile = { name: string; description: string; hills: readonly Hill[]; ripples: readonly Ripples[]; slow: readonly number[] };
export const ROUTES: readonly RouteProfile[] = [
  { name: 'Quiet lane', description: 'An almost flat first delivery with one very gentle rise.', hills: [[1200, 2100, 4, 0.5]], ripples: [], slow: [] },
  { name: 'Zoo meadows', description: 'Two low, wide rises leave room to manage the animals.', hills: [[650, 1450, 16, 0.5], [1800, 2650, 22, 0.5]], ripples: [], slow: [2100] },
  { name: 'Country rollers', description: 'A short run of small rolling hills, then a broad rise.', hills: [[1850, 2700, 32, 0.5]], ripples: [[650, 1550, 12, 4]], slow: [] },
  { name: 'Ridge road', description: 'A long climb and a sustained raised section.', hills: [[600, 2600, 64, 0.35]], ripples: [], slow: [] },
  { name: 'River crossing', description: 'A gentle valley followed by a low ridge for this bulky load.', hills: [[650, 1550, -30, 0.5], [1700, 2700, 38, 0.5]], ripples: [], slow: [] },
  { name: 'Heavy haul bypass', description: 'A smoother bypass with long, shallow slopes for the large load.', hills: [[600, 2700, 48, 0.42]], ripples: [], slow: [2200] },
  { name: 'High canopy road', description: 'A broad valley and a gentle climb give the tall, crowded load a calmer route.', hills: [[600, 1700, -38, 0.5], [1750, 2750, 44, 0.5]], ripples: [], slow: [] },
  { name: 'Rolling farmland', description: 'Repeated small hills with a flat recovery section between the two groups.', hills: [], ripples: [[600, 1400, 18, 4], [1850, 2700, 23, 4]], slow: [1650] },
  { name: 'Summit crossing', description: 'Stay uphill for a long climb, cross the summit, then descend.', hills: [[550, 2750, 104, 0.44]], ripples: [], slow: [] },
  { name: 'Twin ridges', description: 'Two long climbs and descents test the tall stack.', hills: [[550, 1500, 78, 0.5], [1700, 2750, 94, 0.5]], ripples: [], slow: [1600] },
  { name: 'Washboard lane', description: 'Many small hills keep rocking the open load.', hills: [], ripples: [[600, 2700, 27, 11]], slow: [1600] },
  { name: 'Quarry road', description: 'A long descent into the quarry, a climb out, then a row of small hills.', hills: [[550, 1800, -106, 0.42]], ripples: [[2000, 2720, 29, 4]], slow: [1900] },
  { name: 'Mountain shelf', description: 'A high, broad summit followed by a rolling descent.', hills: [[550, 2150, 126, 0.38]], ripples: [[2250, 2750, 26, 3]], slow: [2150] },
  { name: 'Wedding detour', description: 'Long smooth slopes avoid sharp bumps for the fragile cake, but the truck still brakes at the light.', hills: [[550, 1550, 66, 0.5], [1750, 2750, 78, 0.5]], ripples: [], slow: [] },
  { name: 'Duckling downs', description: 'Two groups of rolling hills with a broad valley between them.', hills: [[1350, 2050, -58, 0.5]], ripples: [[550, 1250, 28, 4], [2150, 2750, 32, 4]], slow: [1950] },
  { name: 'Aquarium pass', description: 'A long mountain climb and descent test the heavy glass without sharp bumps.', hills: [[500, 2750, 142, 0.47]], ripples: [], slow: [2400] },
  { name: 'Frozen ridge', description: 'A long exposed ridge followed by repeated bumps.', hills: [[500, 1850, 136, 0.46]], ripples: [[2050, 2750, 35, 4]], slow: [1950] },
  { name: 'Glassworks bypass', description: 'A deep smooth valley followed by a high climb. There are no sharp bumps, but the first impact still breaks glass.', hills: [[500, 1600, -102, 0.5], [1650, 2800, 148, 0.5]], ripples: [], slow: [1600] },
  { name: 'Museum switchbacks', description: 'Three substantial hills keep testing everything around the heavy statue.', hills: [[500, 1200, 100, 0.5], [1300, 2000, 118, 0.5], [2100, 2800, 138, 0.5]], ripples: [], slow: [2000] },
  { name: 'Gravity gauntlet', description: 'A high ridge, a deep valley and a final train of small hills combine the earlier challenges.', hills: [[500, 1400, 154, 0.5], [1450, 2100, -88, 0.5]], ripples: [[2200, 2800, 38, 4]], slow: [2100] },
  { name: 'Jungle track', description: 'A muddy climb, then a long run of bumps through the trees.', hills: [[600, 1500, 60, 0.45]], ripples: [[1700, 2700, 26, 5]], slow: [1600] },
  { name: 'Riverside lane', description: 'A gentle dip down to the river and a few ripples on the way out.', hills: [[700, 2300, -40, 0.5]], ripples: [[2400, 2850, 18, 3]], slow: [] },
  { name: 'Alley shortcut', description: 'Cobbles almost all the way: two long stretches of small bumps.', hills: [], ripples: [[550, 1500, 20, 6], [1900, 2800, 24, 6]], slow: [1700] },
];
export const routeAt = (level: number): RouteProfile => ROUTES[((level % ROUTES.length) + ROUTES.length) % ROUTES.length]!;

export function routeHeight(level: number, x: number): number {
  const route = routeAt(level);
  let height = 0;
  for (const [start, end, elevation, ramp] of route.hills) {
    if (x <= start || x >= end) continue;
    const t = (x - start) / (end - start);
    const edge = Math.min(1, t / ramp, (1 - t) / ramp);
    height -= elevation * (0.5 - 0.5 * Math.cos(Math.PI * edge));
  }
  for (const [start, end, elevation, count] of route.ripples) {
    if (x <= start || x >= end) continue;
    const t = (x - start) / (end - start);
    height -= elevation * (0.5 - 0.5 * Math.cos(t * count * Math.PI * 2));
  }
  return height;
}

/** Kept for callers that display the introductory route. Runtime uses road.signs. */
export const SIGNS = routeSigns(0);
function routeSigns(level: number) {
  const route = routeAt(level);
  return [...route.hills.filter(h => Math.abs(h[2]) > 10).map(h => ({ at: h[0], label: h[2] > 0 ? 'HILL' : 'DIP' })),
    ...route.ripples.map(r => ({ at: r[0], label: 'BUMPS' })), ...route.slow.map(at => ({ at, label: 'SLOW' }))].sort((a, b) => a.at - b.at);
}
export function speedAt(distance: number, level = 0): number {
  return routeAt(level).slow.reduce((speed, at) => speed - 1.8 * Math.exp(-(((distance - at) / 100) ** 2)), 4.8);
}

export type Pose = { x: number; y: number; angle: number };

type Geometry = { level: number; f: number; ox: number; left: number; right: number; cw: number };

export type Road = ReturnType<typeof createRoad>;

export function createRoad({ level, f, ox, left, right, cw }: Geometry) {
  const profile = routeAt(level);
  const signs = routeSigns(level);
  const wheelX = [left + cw * 0.19 - ox, right - cw * 0.14 - ox, right + 66 * f - ox];
  const wheelY = 49 * f;
  const radius = 29 * f;

  /** The preview and simulation sample the identical smooth, level-specific road. */
  function roadY(x: number): number { return routeHeight(level, x / f) * f; }

  /** Solves a rigid truck pose against the whole road footprint, not just its centre. */
  function roadPose(distance: number, forcedAngle: number | null = null): Pose {
    let a = forcedAngle ?? 0;
    const rear = wheelX[0] ?? 0;
    const cab = wheelX[2] ?? 0;
    if (forcedAngle === null) {
      for (let n = 0; n < 3; n++) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        const xa = distance + c * rear - s * wheelY;
        const xb = distance + c * cab - s * wheelY;
        a = Math.atan2(roadY(xb) - roadY(xa), xb - xa);
      }
    }
    const co = Math.cos(a);
    const si = Math.sin(a);
    let y = Infinity;
    for (const dx of wheelX) {
      const x = distance + co * dx - si * wheelY;
      const dy = si * dx + co * wheelY;
      for (let i = 0; i <= 48; i++) {
        const u = -radius + (2 * radius * i) / 48;
        y = Math.min(y, roadY(x + u) - dy - Math.sqrt(Math.max(0, radius * radius - u * u)) - 0.8 * f);
      }
    }
    for (let i = 0; i <= 90; i++) {
      const dx = (left - 13 * f - ox) + (right - left + 124 * f) * i / 90;
      const dy = 40 * f;
      y = Math.min(y, roadY(distance + co * dx - si * dy) - si * dx - co * dy - 2 * f);
    }
    return { x: distance, y, angle: a };
  }

  return { roadY, roadPose, wheelX, wheelY, radius, signs, profile };
}
