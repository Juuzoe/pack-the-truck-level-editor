/**
 * Obstacles a player can put on the road of a level of their own. The drive stays hands-off:
 * each one changes the shape of the road, the truck's speed, or reaches into the load from
 * above, and the packing is what decides how the load comes through.
 *
 * Distances are road units (the road is about 3000 to 8000 long), measured from where the
 * obstacle starts. Heights are road units too, positive up.
 */

export const OBSTACLE_KINDS = [
  'speedbump',
  'pothole',
  'log',
  'rock',
  'rails',
  'cattle',
  'roots',
  'kerb',
  'steps',
  'ditch',
  'ramp',
  'humpback',
  'stopsign',
  'mud',
  'ice',
  'roadworks',
  'gust',
  'branch',
  'heightbar',
  'lowbridge',
] as const;

export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];

/** A bump (or with a negative height a dip): up from `from` to `peak`, down again by `to`. */
type Lump = readonly [from: number, peak: number, to: number, height: number];
/** A raised stretch with sloped ends, like the hills of the built-in roads. */
type Plateau = readonly [from: number, to: number, height: number, ramp: number];
/** A run of small waves. */
type Ripple = readonly [from: number, to: number, height: number, count: number];

export type ObstacleDef = {
  label: string;
  /** In a sentence: "a speed bump". */
  says: string;
  /** What it does, for the editor. */
  does: string;
  /** Said as the truck reaches it. */
  passing: string;
  /** How much road it takes up. */
  length: number;
  lumps?: readonly Lump[];
  plateaus?: readonly Plateau[];
  ripples?: readonly Ripple[];
  /** A change of the truck's cruising speed, which is 4.8: its middle, its spread and how much. */
  speed?: readonly [centre: number, width: number, change: number];
  /** Something over the road. Its underside is `clearance` bed units above the truck's floor (50 a metre). */
  overhead?: { clearance: number; w: number; h: number };
  /** A gust of wind over the whole length. */
  gust?: true;
};

export const OBSTACLES: Readonly<Record<ObstacleKind, ObstacleDef>> = {
  speedbump: { label: 'Speed bump', says: 'a speed bump', does: 'A short, sharp jolt.', passing: 'The truck goes over a speed bump.', length: 60, lumps: [[0, 30, 60, 12]] },
  pothole: { label: 'Pothole', says: 'a pothole', does: 'The wheels drop in and thump out again.', passing: 'The truck drops into a pothole.', length: 60, lumps: [[0, 30, 60, -16]] },
  log: { label: 'Log', says: 'a log', does: 'A round bump that throws light pieces up.', passing: 'The truck rolls over a log.', length: 50, lumps: [[0, 25, 50, 20]] },
  rock: { label: 'Rock', says: 'a rock', does: 'A big bump, steep on the near side.', passing: 'The truck climbs over a rock.', length: 80, lumps: [[0, 30, 80, 28]] },
  rails: { label: 'Railway crossing', says: 'a railway crossing', does: 'Two quick knocks, one for each rail.', passing: 'The truck rattles over the rails.', length: 90, lumps: [[20, 27, 34, 7], [56, 63, 70, 7]] },
  cattle: { label: 'Cattle grid', says: 'a cattle grid', does: 'A short run of fast rattles.', passing: 'The truck rattles over a cattle grid.', length: 140, ripples: [[0, 140, 6, 9]] },
  roots: { label: 'Tree roots', says: 'tree roots', does: 'Three bumps of different sizes.', passing: 'The truck bounces over tree roots.', length: 170, lumps: [[0, 15, 30, 10], [60, 80, 100, 16], [130, 145, 170, 8]] },
  kerb: { label: 'Kerb', says: 'a kerb', does: 'The truck steps up, then down again.', passing: 'The truck mounts the kerb.', length: 200, plateaus: [[0, 200, 14, 0.08]] },
  steps: { label: 'Steps', says: 'some steps', does: 'Three steps up and three steps down.', passing: 'The truck bumps up and down the steps.', length: 320, plateaus: [[0, 320, 10, 0.12], [40, 280, 10, 0.14], [80, 240, 10, 0.2]] },
  ditch: { label: 'Ditch', says: 'a ditch', does: 'A deep dip that throws the load forward, then back.', passing: 'The truck dips through a ditch.', length: 150, lumps: [[0, 75, 150, -34]] },
  ramp: { label: 'Ramp', says: 'a ramp', does: 'A long climb and a sharp drop. The truck takes off.', passing: 'The truck takes off from the ramp.', length: 190, lumps: [[0, 160, 190, 36]] },
  humpback: { label: 'Humpback bridge', says: 'a humpback bridge', does: 'A steep little bridge. The truck nearly leaves the ground at the top.', passing: 'The truck crosses a humpback bridge.', length: 300, lumps: [[0, 150, 300, 56]] },
  stopsign: { label: 'Stop sign', says: 'a stop sign', does: 'The truck brakes almost to a stop, then pulls away.', passing: 'The truck brakes for a stop sign.', length: 40, speed: [20, 90, -4.3] },
  mud: { label: 'Mud', says: 'some mud', does: 'The truck slows down for a while, then speeds up again.', passing: 'The truck slows down in the mud.', length: 260, speed: [130, 140, -2.2] },
  ice: { label: 'Ice', says: 'some ice', does: 'The truck slides faster, then slows down again.', passing: 'The truck slides on the ice.', length: 260, speed: [130, 130, 2.6] },
  roadworks: { label: 'Roadworks', says: 'roadworks', does: 'The truck crawls over rough ground.', passing: 'The truck crawls past the roadworks.', length: 300, speed: [150, 150, -2.8], ripples: [[40, 260, 3, 14]] },
  gust: { label: 'Gust of wind', says: 'a gust of wind', does: 'Pushes anything higher than the cab toward the open back. A roof keeps it off.', passing: 'A gust of wind hits the truck.', length: 400, gust: true },
  branch: { label: 'Low branch', says: 'a low branch', does: 'Hits anything stacked higher than 2.7 metres. A roof keeps it off.', passing: 'A low branch sweeps over the truck.', length: 80, overhead: { clearance: 135, w: 80, h: 16 } },
  heightbar: { label: 'Height bar', says: 'a height bar', does: 'Hits anything stacked higher than 3.2 metres. A roof keeps it off.', passing: 'The truck passes under a height bar.', length: 30, overhead: { clearance: 160, w: 24, h: 14 } },
  lowbridge: { label: 'Low bridge', says: 'a low bridge', does: 'Hits anything stacked higher than 2.2 metres. A roof keeps it off.', passing: 'The truck passes under a low bridge.', length: 90, overhead: { clearance: 110, w: 90, h: 50 } },
};

export const isObstacleKind = (v: unknown): v is ObstacleKind => typeof v === 'string' && Object.hasOwn(OBSTACLES, v);

/** How much an obstacle raises the road (negative: lowers it) `dx` units after its start. */
export function obstacleHeight(kind: ObstacleKind, dx: number): number {
  const def = OBSTACLES[kind];
  if (dx <= 0 || dx >= def.length) return 0;
  let h = 0;
  for (const [from, peak, to, height] of def.lumps ?? []) {
    if (dx <= from || dx >= to) continue;
    const t = dx < peak ? (dx - from) / (peak - from) : (to - dx) / (to - peak);
    h += height * (0.5 - 0.5 * Math.cos(Math.PI * t));
  }
  for (const [from, to, height, ramp] of def.plateaus ?? []) {
    if (dx <= from || dx >= to) continue;
    const t = (dx - from) / (to - from);
    h += height * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / ramp, (1 - t) / ramp)));
  }
  for (const [from, to, height, count] of def.ripples ?? []) {
    if (dx <= from || dx >= to) continue;
    h += height * (0.5 - 0.5 * Math.cos(((dx - from) / (to - from)) * count * Math.PI * 2));
  }
  return h;
}

/** How much an obstacle changes the cruising speed `dx` units after its start. */
export function obstacleSpeed(kind: ObstacleKind, dx: number): number {
  const s = OBSTACLES[kind].speed;
  if (!s) return 0;
  const [centre, width, change] = s;
  const u = (dx - centre) / width;
  return Math.abs(u) > 3 ? 0 : change * Math.exp(-u * u);
}
