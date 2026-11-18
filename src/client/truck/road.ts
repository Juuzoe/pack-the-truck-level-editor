import { lerp } from './core';

/** Route length and landmarks, in prototype units (multiply by the layout scale `f`). */
export const ROUTE = 3000;
const BUMPS = [650, 1300, 1950, 2540];
const SLOW_ZONES = [1000, 2150];
const AMPLITUDE = [0.85, 0.85, 0.7, 0.85, 0.9, 1, 0.9, 0.65];

export const SIGNS = [...BUMPS, ...SLOW_ZONES]
  .sort((a, b) => a - b)
  .map((at) => ({ at, label: SLOW_ZONES.includes(at) ? 'SLOW' : 'BUMP' }));

/** Truck speed at a distance along the route: it eases off through both slow zones. */
export function speedAt(distance: number): number {
  return 4.8 - 2.3 * Math.exp(-(((distance - 1000) / 90) ** 2)) - 1.8 * Math.exp(-(((distance - 2150) / 75) ** 2));
}

export type Pose = { x: number; y: number; angle: number };

type Geometry = { level: number; f: number; ox: number; left: number; right: number; cw: number; bumpy?: number };

export type Road = ReturnType<typeof createRoad>;

export function createRoad({ level, f, ox, left, right, cw, bumpy }: Geometry) {
  const amplitude = bumpy ?? AMPLITUDE[level % AMPLITUDE.length] ?? 1;
  const wheelX = [left + cw * 0.19 - ox, right - cw * 0.14 - ox, right + 66 * f - ox];
  const wheelY = 49 * f;
  const radius = 29 * f;

  /** Road height at x (relative to the truck centre at rest): rolling hills plus four dips. */
  function roadY(x: number): number {
    const t = Math.max(0, x - 240 * f);
    const dips = BUMPS.reduce((s, p) => s + 48 * f * Math.exp(-(((x - p * f) / (52 * f)) ** 2)), 0);
    return amplitude * (24 * f * Math.sin(t / (155 * f)) + 11 * f * Math.sin(t / (72 * f)) - dips);
  }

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
      const dx = lerp(left - 13 * f - ox, right + 111 * f - ox, i / 90);
      const dy = 40 * f;
      y = Math.min(y, roadY(distance + co * dx - si * dy) - si * dx - co * dy - 2 * f);
    }
    return { x: distance, y, angle: a };
  }

  return { roadY, roadPose, wheelX, wheelY, radius };
}
