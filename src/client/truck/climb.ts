import { profileHeight, type RouteProfile } from './road.ts';

/**
 * Below this speed, in route units a step, the engine strains up a hill and shakes the load
 * towards the open back. Cruising is 4.8 and Slower eases down to about 2.2.
 */
export const SLOW_CLIMB_SPEED = 3.4;
/** How steep a hill must be to count as a climb: its rise over its run. */
export const CLIMB_GRADE = 0.12;
/** The truck shudders once for this many steps spent straining. */
export const SHUDDER_EVERY = 20;
/** The speed a shudder gives a loose piece, in route units a step: back, and up off its grip. */
const SHUDDER_BACK = 1.2;
const SHUDDER_UP = 1.4;

/**
 * How steeply a road's hills rise at `x`, as rise over run: positive uphill. Only the hills
 * count. The ripples are crests to take slowly, and obstacles are bumps of their own.
 */
export function climbGrade(route: RouteProfile, x: number): number {
  const hills: RouteProfile = { ...route, ripples: [], obstacles: [] };
  return (profileHeight(hills, x - 60) - profileHeight(hills, x + 60)) / 120;
}

export const climbing = (route: RouteProfile, x: number): boolean => climbGrade(route, x) > CLIMB_GRADE;

/**
 * The strain of slow climbs over one drive. Call it every step with where the truck is and its
 * speed, in route units: true on the steps where the truck shudders. The count carries over from
 * one slow moment to the next, so feathering a pedal around the threshold gains nothing.
 */
export function createClimbStrain(route: RouteProfile): (x: number, speed: number) => boolean {
  let strained = 0;
  return (x, speed) => {
    if (speed >= SLOW_CLIMB_SPEED || !climbing(route, x)) return false;
    strained++;
    return strained % SHUDDER_EVERY === 0;
  };
}

/** A loose piece's velocity after a shudder, in the bed's own frame: the open back is at -x. */
export const shudderVelocity = (velocity: { x: number; y: number }, f: number): { x: number; y: number } => ({
  x: velocity.x - SHUDDER_BACK * f,
  y: velocity.y - SHUDDER_UP * f,
});
