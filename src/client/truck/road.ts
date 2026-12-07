import { HOUSE_LEVELS } from '../../shared/house-levels.ts';
import { CUSTOM_LEVEL } from '../../shared/levels.ts';
import { OBSTACLES, obstacleHeight, obstacleSpeed, type ObstacleKind } from '../../shared/obstacles.ts';

/** The classic route length, in prototype units (multiply by the layout scale `f`). */
export const ROUTE = 3000;
/** Each hill has a sustained uphill ramp, optional summit and downhill ramp.
 * Tuples: start, end, height, fraction spent climbing (and descending).
 * Ripples: start, end, height, count. Positive height means above the baseline.
 * `length` is where the depot is, for a road longer than the classic `ROUTE`. */
type Hill = readonly [number, number, number, number];
type Ripples = readonly [number, number, number, number];
export type RouteProfile = {
  name: string;
  description: string;
  hills: readonly Hill[];
  ripples: readonly Ripples[];
  slow: readonly number[];
  length?: number;
  /** Obstacles on a player's road (see shared/obstacles.ts): the kind and where it starts. */
  obstacles?: readonly (readonly [ObstacleKind, number])[];
};
export const ROUTES: readonly RouteProfile[] = [
  { name: 'Quiet lane', description: 'An almost flat first delivery with one very gentle rise.', hills: [[1200, 2100, 4, 0.5]], ripples: [], slow: [] },
  { name: 'Zoo meadows', description: 'Two low, wide rises leave room to manage the animals.', hills: [[650, 1450, 16, 0.5], [1800, 2650, 22, 0.5]], ripples: [], slow: [2100] },
  { name: 'Country rollers', description: 'A short run of small rolling hills, then a broad rise.', hills: [[1850, 2700, 32, 0.5]], ripples: [[650, 1550, 12, 4]], slow: [] },
  { name: 'Ridge road', description: 'A long climb and a sustained raised section.', hills: [[600, 2600, 64, 0.35]], ripples: [], slow: [] },
  { name: 'River crossing', description: 'A gentle valley, then a low ridge for this bulky load.', hills: [[650, 1550, -30, 0.5], [1700, 2700, 38, 0.5]], ripples: [], slow: [] },
  { name: 'Heavy haul bypass', description: 'A smoother bypass with long, shallow slopes for the large load.', hills: [[600, 2700, 48, 0.42]], ripples: [], slow: [2200] },
  { name: 'High canopy road', description: 'A broad valley and a gentle climb give the tall, crowded load a calmer route.', hills: [[600, 1700, -38, 0.5], [1750, 2750, 44, 0.5]], ripples: [], slow: [] },
  { name: 'Rolling farmland', description: 'Small hills, a flat stretch to recover, then more small hills.', hills: [], ripples: [[600, 1400, 18, 4], [1850, 2700, 23, 4]], slow: [1650] },
  { name: 'Summit crossing', description: 'Stay uphill for a long climb, cross the summit, then descend.', hills: [[550, 2750, 104, 0.44]], ripples: [], slow: [] },
  { name: 'Twin ridges', description: 'Two long climbs and descents rock the tall stack.', hills: [[550, 1500, 78, 0.5], [1700, 2750, 94, 0.5]], ripples: [], slow: [1600] },
  { name: 'Washboard lane', description: 'Many small hills keep rocking the open load.', hills: [], ripples: [[600, 2700, 27, 11]], slow: [1600] },
  { name: 'Quarry road', description: 'A long descent into the quarry, a climb out, then a row of small hills.', hills: [[550, 1800, -106, 0.42]], ripples: [[2000, 2720, 29, 4]], slow: [1900] },
  { name: 'Mountain shelf', description: 'A high, broad summit, then a rolling descent.', hills: [[550, 2150, 126, 0.38]], ripples: [[2250, 2750, 26, 3]], slow: [2150] },
  { name: 'Wedding detour', description: 'Long smooth slopes avoid sharp bumps for the fragile cake, but the truck still brakes at the light.', hills: [[550, 1550, 66, 0.5], [1750, 2750, 78, 0.5]], ripples: [], slow: [] },
  { name: 'Duckling downs', description: 'Two groups of rolling hills with a broad valley between them.', hills: [[1350, 2050, -58, 0.5]], ripples: [[550, 1250, 28, 4], [2150, 2750, 32, 4]], slow: [1950] },
  { name: 'Aquarium pass', description: 'A long mountain climb and descent, with no sharp bumps for the heavy glass.', hills: [[500, 2750, 142, 0.47]], ripples: [], slow: [2400] },
  { name: 'Frozen ridge', description: 'A long exposed ridge, then bump after bump.', hills: [[500, 1850, 136, 0.46]], ripples: [[2050, 2750, 35, 4]], slow: [1950] },
  { name: 'Glassworks bypass', description: 'A deep, smooth valley, then a high climb. There are no sharp bumps, but the first impact still breaks glass.', hills: [[500, 1600, -102, 0.5], [1650, 2800, 148, 0.5]], ripples: [], slow: [1600] },
  { name: 'Museum switchbacks', description: 'Three big hills in a row keep shifting everything around the heavy statue.', hills: [[500, 1200, 100, 0.5], [1300, 2000, 118, 0.5], [2100, 2800, 138, 0.5]], ripples: [], slow: [2000] },
  { name: 'Gravity gauntlet', description: 'A high ridge, a deep valley and a row of small hills put the earlier routes on one road.', hills: [[500, 1400, 154, 0.5], [1450, 2100, -88, 0.5]], ripples: [[2200, 2800, 38, 4]], slow: [2100] },
  { name: 'Jungle track', description: 'A muddy climb, then a long run of bumps through the trees.', hills: [[600, 1500, 60, 0.45]], ripples: [[1700, 2700, 26, 5]], slow: [1600] },
  { name: 'Riverside lane', description: 'A gentle dip down to the river and a few ripples on the way out.', hills: [[700, 2300, -40, 0.5]], ripples: [[2400, 2850, 18, 3]], slow: [] },
  { name: 'Alley shortcut', description: 'Cobbles almost all the way, in two long stretches of small bumps.', hills: [], ripples: [[550, 1500, 20, 6], [1900, 2800, 24, 6]], slow: [1700] },
  // The new levels' roads are longer. Each stop sits on a flat stretch.
  { name: 'Post road', description: 'A hill and a few bumps to the post office, then a long climb and cobbles to the depot.', length: 4300, hills: [[600, 1500, 40, 0.5], [2700, 3500, 70, 0.45]], ripples: [[1650, 2000, 16, 4], [3600, 4050, 22, 4]], slow: [] },
  { name: 'Old town', description: 'Cobbles through the old town, a dip under the bridge, then more cobbles by the fair.', length: 4200, hills: [[1900, 3000, -60, 0.5]], ripples: [[500, 1700, 18, 7], [3200, 4000, 22, 6]], slow: [1800, 3100] },
  { name: 'Farm lane', description: 'A low hill to the light, a few bumps to the vet, then a long climb to the farm.', length: 4600, hills: [[500, 1350, 36, 0.5], [3000, 4300, 90, 0.42]], ripples: [[1800, 2250, 14, 4]], slow: [] },
  { name: 'Desert highway', description: 'Long hot climbs and a deep valley: plenty of chances for ice to slide and smash.', length: 4800, hills: [[500, 1800, 110, 0.45], [2000, 3200, -80, 0.5], [3300, 4500, 120, 0.45]], ripples: [], slow: [3250] },
  { name: 'Range track', description: 'Bumps all the way to the range, then a rough track and a hill to the depot.', length: 4400, hills: [[1600, 2150, 30, 0.5], [3400, 4200, 80, 0.45]], ripples: [[600, 1500, 20, 6], [2800, 3300, 26, 5]], slow: [] },
  { name: 'River path', description: 'Down to the river, bumps to the pond, then another dip and a few bumps home.', length: 4300, hills: [[500, 1300, -50, 0.5], [2700, 3600, -70, 0.5]], ripples: [[1450, 2050, 20, 5], [3700, 4100, 20, 3]], slow: [] },
  { name: 'Night town', description: 'A big hill to the red light, cobbles through the old town, a deep valley, then more cobbles up to the museum.', length: 5000, hills: [[500, 1350, 90, 0.5], [2800, 3700, -90, 0.5]], ripples: [[1750, 2650, 24, 7], [3850, 4750, 28, 7]], slow: [2750] },
  { name: 'Fairground road', description: 'Fairground bumps, a high hill, more bumps and a deep valley.', length: 5200, hills: [[1800, 2900, 100, 0.45], [3800, 4900, -90, 0.5]], ripples: [[500, 1400, 22, 6], [3000, 3700, 28, 5]], slow: [3000] },
  { name: 'Gravel lane', description: 'Washboard gravel from one end to the other.', length: 4600, hills: [], ripples: [[500, 4300, 20, 24]], slow: [1600, 3000] },
  { name: 'Grand tour', description: 'Every kind of road: a hill, a red light, bumps, a valley, the post office and a mountain.', length: 6000, hills: [[500, 1400, 70, 0.5], [2350, 2950, -60, 0.5], [4400, 5800, 150, 0.45]], ripples: [[1750, 2300, 20, 5], [3750, 4300, 28, 6]], slow: [3800] },
  // Normal levels. Three doorsteps: each of its three stops has a flat stretch of its own.
  { name: 'High street', description: 'Cobbles to the bakery, a long hill to the school, bumps to the museum, then a dip before the depot.', length: 5300, hills: [[1650, 2400, 60, 0.45], [4450, 5050, -50, 0.5]], ripples: [[520, 1000, 9, 3], [3050, 3800, 24, 5]], slow: [] },
  // Maksym's levels. Each road is built against its load.
  { name: 'Morning round', description: 'A hill to the bakery, cobbles to the school, a steep crest to the florist and cobbles to the museum.', length: 6200, hills: [[450, 1050, 46, 0.5], [3050, 3850, 60, 0.3], [5750, 6100, 28, 0.5]], ripples: [[1650, 2450, 14, 5], [4450, 5150, 16, 5]], slow: [] },
  { name: 'Glazier pass', description: 'Long tilting climbs and dips that keep the glass leaning.', length: 5000, hills: [[500, 1600, 100, 0.42], [1800, 2500, -55, 0.5], [2700, 3500, 80, 0.42], [3700, 4700, -34, 0.5]], ripples: [], slow: [] },
  { name: 'Range washboard', description: 'Washboard all the way to the range, then a hill to the depot.', length: 5200, hills: [[4100, 4900, 70, 0.4]], ripples: [[600, 3350, 19, 20]], slow: [] },
  { name: 'Zoo bypass', description: 'Bumps to a red light, a high hill, more bumps and a dip.', length: 5000, hills: [[1800, 2800, 90, 0.4], [4100, 4800, -60, 0.5]], ripples: [[500, 1400, 20, 5], [3000, 4000, 26, 8]], slow: [] },
  { name: 'Auction pass', description: 'Two long mountain climbs with a valley between them.', length: 5300, hills: [[500, 2200, 125, 0.42], [2400, 3200, -50, 0.5], [3300, 4700, 105, 0.42]], ripples: [], slow: [] },
  { name: 'Switchback sprint', description: 'Long straights to take fast, then a climb and a run of sharp crests to take slowly, three times over.', length: 8200, hills: [[700, 1500, 105, 0.45], [3300, 4100, 105, 0.42], [5900, 6700, 100, 0.42]], ripples: [[1600, 2500, 38, 4], [4200, 5100, 38, 4], [6800, 7700, 36, 4]], slow: [] },
  // The levels kept from the level editor.
  ...HOUSE_LEVELS.map((level) => level.route),
];
/** The road of the player level being played (see shared/custom.ts), set before it opens. */
let customRoute: RouteProfile | null = null;
export function setCustomRoute(route: RouteProfile | null): void {
  customRoute = route;
}
export const routeAt = (level: number): RouteProfile =>
  level === CUSTOM_LEVEL && customRoute ? customRoute : ROUTES[((level % ROUTES.length) + ROUTES.length) % ROUTES.length]!;
/** Where the depot is on a level's road, in prototype units. */
export const routeLength = (level: number): number => routeAt(level).length ?? ROUTE;

export function routeHeight(level: number, x: number): number {
  return profileHeight(routeAt(level), x);
}

/** The height of a road at `x`, negative upward like the screen. */
export function profileHeight(route: RouteProfile, x: number): number {
  let height = 0;
  for (const [kind, at] of route.obstacles ?? []) height -= obstacleHeight(kind, x - at);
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

function routeSigns(level: number) {
  const route = routeAt(level);
  return [...route.hills.filter(h => Math.abs(h[2]) > 10).map(h => ({ at: h[0], label: h[2] > 0 ? 'HILL' : 'DIP' })),
    ...route.ripples.map(r => ({ at: r[0], label: 'BUMPS' })), ...route.slow.map(at => ({ at, label: 'SLOW' }))].sort((a, b) => a.at - b.at);
}
export const speedAt = (distance: number, level = 0): number => profileSpeed(routeAt(level), distance);

/** The road's own cruising speed at a distance along it. */
export function profileSpeed(route: RouteProfile, distance: number): number {
  const speed = route.slow.reduce((speed, at) => speed - 1.8 * Math.exp(-(((distance - at) / 100) ** 2)), 4.8);
  if (!route.obstacles?.length) return speed;
  // A stop sign brakes almost to a stop, never quite: the truck always gets going again.
  return Math.min(9, Math.max(0.5, route.obstacles.reduce((s, [kind, at]) => s + obstacleSpeed(kind, distance - at), speed)));
}

/** Obstacles that reach into the load from above, with where their underside is. */
export function overheadsOf(route: RouteProfile): { kind: ObstacleKind; at: number; clearance: number; w: number; h: number }[] {
  return (route.obstacles ?? []).flatMap(([kind, at]) => {
    const o = OBSTACLES[kind].overhead;
    return o ? [{ kind, at: at + OBSTACLES[kind].length / 2, ...o }] : [];
  });
}

/** Which way the driver holds the speed control: slower, nothing, or faster. */
export type Throttle = -1 | 0 | 1;
/** The speed a held control eases towards, as a multiple of the road's cruising speed. */
export const PACE = { slower: 0.45, cruise: 1, faster: 1.6 } as const;
/** How far the multiple moves in one step: about a second and a half from end to end. */
export const PACE_STEP = 0.014;
/** Moves the speed multiple one step towards what the control asks for. It never reaches zero. */
export function nextPace(pace: number, input: Throttle): number {
  const target = input > 0 ? PACE.faster : input < 0 ? PACE.slower : PACE.cruise;
  return Math.abs(target - pace) <= PACE_STEP ? target : pace + Math.sign(target - pace) * PACE_STEP;
}
/** The keys that hold each pedal: D and the right or up arrow for Faster, A and the left or down arrow for Slower. */
const FASTER_KEYS = new Set(['d', 'D', 'ArrowRight', 'ArrowUp']);
const SLOWER_KEYS = new Set(['a', 'A', 'ArrowLeft', 'ArrowDown']);
/** The side of the speed control a key holds, or null for any other key. */
export const throttleSide = (key: string): 'slower' | 'faster' | null =>
  FASTER_KEYS.has(key) ? 'faster' : SLOWER_KEYS.has(key) ? 'slower' : null;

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
