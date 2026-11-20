import { TEAM_BALANCE } from './team-balance.ts';
/** Shared tuning for the special cargo and the three free grip-gel applications. */
export const ICE_FRICTION = 0.001;
export const GLASS_IMPACT = 0.35;
export const GEL_APPLICATIONS = 3;
export const GEL_FRICTION = 1.8;
export const GEL_STATIC_FRICTION = 5;
/** At 60 Hz this gives the player 0.8 seconds to read an animal's crouch. */
export const PUSH_WINDUP_TICKS = 48;

export type GripSettings = { applications: number; friction: number; staticFriction: number; radius: number };
export const DEFAULT_GRIP: Readonly<GripSettings> = { applications: GEL_APPLICATIONS, friction: GEL_FRICTION, staticFriction: GEL_STATIC_FRICTION, radius: 24, ...TEAM_BALANCE.glue };
export function parseGripSettings(input: unknown): GripSettings {
  const out = { ...DEFAULT_GRIP };
  if (typeof input !== 'object' || input === null) return out;
  const values: Record<string, unknown> = Object.fromEntries(Object.entries(input));
  for (const [key, min, max] of [['applications', 0, 10], ['friction', 0, 3], ['staticFriction', 0, 10], ['radius', 5, 100]] as const) {
    const value = values[key];
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = Math.max(min, Math.min(max, key === 'applications' ? Math.floor(value) : value));
  }
  return out;
}

/** A contained field, with no singularity or attraction beyond its visible radius. */
export function gravityPull(dx: number, dy: number, radius: number, strength: number): { x: number; y: number } {
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || !Number.isFinite(radius) || !Number.isFinite(strength) || distance < 1 || radius <= distance || strength <= 0) return { x: 0, y: 0 };
  const acceleration = Math.min(strength, 0.001) * (1 - distance / radius);
  return { x: dx / distance * acceleration, y: dy / distance * acceleration };
}
