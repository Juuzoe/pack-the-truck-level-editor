import type { Body, Pair, Vec } from './core.ts';

/** Velocity of the actual surface, including a rotating corner. Static truck parts stay still. */
function surfaceVelocity(b: Body, point: Vec): Vec {
  if (b.isStatic) return { x: 0, y: 0 };
  return {
    x: b.velocity.x - b.angularVelocity * (point.y - b.position.y),
    y: b.velocity.y + b.angularVelocity * (point.x - b.position.x),
  };
}

/** Matter's normal points from B to A. Only approaching motion into it is an impact. */
export function impactSpeed(a: Body, b: Body, collision: Pair['collision'], scale = 1): number {
  const points = collision.supports?.filter((p) => p != null) ?? [];
  if (!points.length) points.push({ x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 });
  let speed = 0;
  for (const point of points) {
    const av = surfaceVelocity(a, point);
    const bv = surfaceVelocity(b, point);
    speed = Math.max(speed, -((av.x - bv.x) * collision.normal.x + (av.y - bv.y) * collision.normal.y) / scale);
  }
  return speed;
}

/** A wall is a full stop. A light parcel cannot hit a heavy object like another wall. */
export function impactMassFactor(ownMass: number, otherMass: number, otherStatic: boolean): number {
  return otherStatic ? 1 : 2 * otherMass / (ownMass + otherMass);
}

/**
 * Merge compound child contacts before damage. A continuous contact pays only for increases
 * in its peak damage, until the surfaces settle or separate. This prevents solver chatter
 * from charging the same landing repeatedly, without hiding a later, harder blow.
 * Discrete mode emits one substantial hit per contact until it settles or separates.
 */
export function createImpactTracker<T>() {
  const pending = new Map<string, { a: T; b: T; speed: number; aDamage: number; bDamage: number }>();
  const history = new Map<string, { at: number; aDamage: number; bDamage: number }>();
  return {
    record(key: string, a: T, b: T, speed: number, aDamage: number, bDamage: number) {
      const previous = pending.get(key);
      pending.set(key, { a, b, speed: Math.max(speed, previous?.speed ?? 0),
        aDamage: Math.max(aDamage, previous?.aDamage ?? 0), bDamage: Math.max(bDamage, previous?.bDamage ?? 0) });
    },
    flush(at: number, discrete = false): Map<T, number> {
      const hits = new Map<T, number>();
      for (const [key, hit] of pending) {
        const old = history.get(key);
        const continuous = old && old.at === at - 1;
        const aPeak = continuous ? old.aDamage : 0;
        const bPeak = continuous ? old.bDamage : 0;
        hits.set(hit.a, Math.max(hits.get(hit.a) ?? 0, discrete ? (aPeak >= 1 ? 0 : hit.aDamage) : hit.aDamage - aPeak));
        hits.set(hit.b, Math.max(hits.get(hit.b) ?? 0, discrete ? (bPeak >= 1 ? 0 : hit.bDamage) : hit.bDamage - bPeak));
        history.set(key, { at, aDamage: hit.speed < 0.75 ? 0 : Math.max(aPeak, hit.aDamage),
          bDamage: hit.speed < 0.75 ? 0 : Math.max(bPeak, hit.bDamage) });
      }
      for (const [key, old] of history) if (old.at !== at) history.delete(key);
      pending.clear();
      return hits;
    },
  };
}
