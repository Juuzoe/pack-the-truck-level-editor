import type * as Phaser from 'phaser';

/** Matter.js types, taken from the modules Phaser exposes on `scene.matter`. */
type MatterPlugin = Phaser.Physics.Matter.MatterPhysics;
export type Body = ReturnType<MatterPlugin['bodies']['rectangle']>;
export type BodyOptions = NonNullable<Parameters<MatterPlugin['bodies']['rectangle']>[4]>;
export type Vec = { x: number; y: number };

/** The parts of a Matter collision pair this game reads or tunes at runtime. */
export type Pair = {
  bodyA: Body;
  bodyB: Body;
  isActive: boolean;
  isSensor: boolean;
  collision: { normal: Vec; depth: number; supports?: (Vec | null)[]; supportCount?: number };
  friction: number;
  frictionStatic: number;
  restitution: number;
};

export type Brain = {
  state: string;
  until: number;
  started: number;
  cycle: number;
  dir: number;
  startled: number;
  actionCount: number;
  look: number;
  target?: Vec;
  lastBlocker?: Body;
  contactUntil?: number;
  calm?: boolean;
  grounded?: boolean;
  edge?: boolean;
  pressure?: number;
  progress?: number;
  label?: string;
  jumped?: boolean;
  /** 0 calm to 1 terrified: near the open back, hanging over it, or falling. */
  fear?: number;
  /** Last gait phase, to find the moment a heavy foot comes down. */
  gait?: number;
  /**
   * What it will do when this state ends and which way, worked out each step the same way the
   * change itself is, so the picture can show it coming. Drawing only.
   */
  next?: { state: string; dir: number };
  /** The piece a grumpy sloth is about to throw. */
  victim?: Body | null;
  /** When a woken sloth calms down and goes back to sleep. */
  awakeUntil?: number;
  thrown?: boolean;
  /** State for the five preventable passenger reactions. */
  reaction?: {
    readyAt: number;
    hit?: { body: Body; point: Vec; speed: number; age: number };
    fired?: boolean;
    tickle?: number;
    scaleY?: number;
    /** Where the crocodile bit the piece, in the piece's own frame. */
    gripPoint?: Vec;
    /** The same spot, and the piece's centre, in the crocodile's drawing, held there by the bite. */
    bitePoint?: Vec;
    holdPoint?: Vec;
  };
};

/** A piece that left the truck, moving along the road outside the physics world. */
export type Runner = {
  /** Road-frame position and velocity: u along the route, v down. */
  u: number;
  v: number;
  vu: number;
  vv: number;
  /** Angle in the road frame. */
  a: number;
  /** Centre to the bottom of the piece. */
  foot: number;
  landed: boolean;
  /** Spin while it tumbles, in radians per step. */
  va?: number;
  /** Whether it has touched the road yet (it may bounce before it lands). */
  touched?: boolean;
};

/** Springs that make an animal's body react to the ride. */
export type Lively = {
  vx: number;
  vy: number;
  /** Upright angle the animal is easing towards, before the wobble. */
  base: number;
  tilt: number;
  tiltV: number;
  /** Positive is squashed flat, negative is stretched tall. */
  squash: number;
  squashV: number;
  /** Which way it rocks on a vertical jolt: 1 or -1. */
  side: number;
};

/** Game data stored on `body.plugin`, as in the original prototype. */
export type Meta = {
  color: string;
  kind?: string;
  shape?: string;
  name?: string;
  tuning?: import('../../shared/items').ItemSettings;
  basePoints?: number;
  redeemed?: boolean;
  gripCoated?: boolean;
  cargo?: string;
  fragile?: boolean;
  ordinaryCargo?: boolean;
  animal?: boolean;
  bomb?: boolean;
  fuse?: number;
  visualScale?: number;
  visualOffset?: Vec;
  packScale?: number;
  animalGroup?: number;
  planningFrozen?: boolean;
  /** While packing: steps it has been still, and whether it is held still because of that. */
  stillFor?: number;
  resting?: boolean;
  brain?: Brain | null;
  animalTime?: number;
  dead?: boolean;
  lost?: boolean;
  hitFlashUntil?: number;
  /** When the last hit flash started, to keep flashes under three a second. */
  hitFlashAt?: number;
  idle?: boolean;
  offset?: Vec;
  packingOrder?: number;
  trunk?: boolean;
  justSpawned?: boolean;
  trunkDraw?: Vec[];
  surface?: string;
  /** Animal size from 0 (rabbit) to 1 (elephant), on a log scale of mass. */
  heft?: number;
  lively?: Lively;
  /** performance.now() when this animal starts its delivery dance. */
  dancing?: number;
  /** Splashed by a broken oil bottle: slippery against everything. */
  oily?: boolean;
  /** Set once the piece has left the truck and is on (or above) the road. */
  runner?: Runner;
  /** Replay only: the recorded fear and mood, since there is no brain. */
  fear?: number;
  mood?: number;
  /** Physical silhouette compression, also used by the matching animal drawing. */
  reactionScaleY?: number;
  /** The aquarium's water surface tilt and its rate of change. */
  slosh?: number;
  sloshV?: number;
  /** What happened to this piece on the drive, for reviews and the close-call stat. */
  trip?: Trip;
  /** A bit of a broken piece: physical for a moment, never counted as cargo. */
  debris?: boolean;
  /**
   * Unloaded at a stop on the way: the step it was taken and where from. It leaves the physics
   * and counts as delivered; `lost` is set too, so nothing else moves it, but it was not lost.
   */
  dropped?: { at: number; x: number; y: number };
  /** A piece for a stop that was out of reach there: it rides on and scores nothing. */
  missed?: boolean;
};

export type Trip = {
  /** Steps on the road, and of those, steps spent scared or calm on the mat. */
  ticks: number;
  scared: number;
  calm: number;
  /** Ever stood in oil or water, or got splashed. */
  slid: boolean;
  /** Times a sloth was woken up. */
  woke: number;
  /** The nearest it came to the open back, in bed units (50 per metre). */
  closest: number;
  /** Whether it was asleep when it fell out (the sloth). */
  asleep?: boolean;
};

export const meta = (b: Body): Meta => b.plugin;

export const C = {
  bg: '#192527',
  ink: '#17132b',
  text: '#edf1e8',
  muted: '#9db0ae',
  gold: '#ffcb47',
  mint: '#a7d9bc',
  red: '#ee8c7a',
  blue: '#8ebbd2',
  purple: '#baa2d0',
} as const;

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** The collision parts of a body: its children for compounds, itself otherwise. */
export const partsOf = (b: Body): Body[] => (b.parts.length > 1 ? b.parts.slice(1) : [b]);

/** Matter.js 0.20 modules, as bundled inside Phaser. Bound once per scene. */
type MatterModules = Pick<MatterPlugin, 'body' | 'bodies' | 'query' | 'vector' | 'bounds' | 'collision' | 'pairs' | 'constraint'>;

export let M: {
  Body: MatterModules['body'];
  Bodies: MatterModules['bodies'];
  Query: MatterModules['query'];
  Vector: MatterModules['vector'];
  Bounds: MatterModules['bounds'];
  Collision: MatterModules['collision'];
  Pairs: MatterModules['pairs'];
  Constraint: MatterModules['constraint'];
};

export function bindMatter(scene: Phaser.Scene): void {
  const m = scene.matter;
  M = {
    Body: m.body,
    Bodies: m.bodies,
    Query: m.query,
    Vector: m.vector,
    Bounds: m.bounds,
    Collision: m.collision,
    Pairs: m.pairs,
    Constraint: m.constraint,
  };
  hookContacts(m.pair);
}

/**
 * Special contacts (the grip mat, glue, ice, an animal's slippery back) set a pair's friction
 * themselves. Matter works a pair's friction out from its two bodies each step, just before
 * it solves the step, and no event comes in between: the collisionActive event arrives after
 * the step is solved, too late to change anything. So the rule runs inside Matter's own pair
 * update, once per touching pair per step.
 */
/** A touching pair whose friction and bounce can be set for this step. */
export type Tunable = { friction: number; frictionStatic: number; restitution: number; isSensor?: boolean };
type ContactRule = (pair: Tunable, a: Body, b: Body, collision: Pair['collision']) => void;
let contactRule: ContactRule | null = null;
/** Sets the rule for the current delivery. `a` and `b` are the two whole bodies. */
export function setContactRule(rule: ContactRule): void {
  contactRule = rule;
}
/** Removes a delivery's rule, unless a newer delivery has set its own already. */
export function clearContactRule(rule: ContactRule): void {
  if (contactRule === rule) contactRule = null;
}
/** Phaser types the collision's bodies loosely; at run time they are full Matter bodies. */
const isBody = (x: unknown): x is Body => typeof x === 'object' && x !== null && 'parts' in x && 'plugin' in x;
let hooked = false;
function hookContacts(pairs: MatterPlugin['pair']): void {
  if (hooked) return;
  hooked = true;
  const update = pairs.update.bind(pairs);
  pairs.update = (pair, collision, timestamp) => {
    update(pair, collision, timestamp);
    if (contactRule && isBody(collision.parentA) && isBody(collision.parentB)) contactRule(pair, collision.parentA, collision.parentB, collision);
  };
}

export function setSensor(b: Body, on: boolean): void {
  b.isSensor = on;
  for (const p of b.parts) p.isSensor = on;
}

/** True when any part of `b` overlaps any part of `others` by more than 2px. */
export function hits(b: Body, others: Body[]): boolean {
  return hitsParts(b, others.flatMap(partsOf));
}

/**
 * `hits` against parts already listed. Auto-pack tries a piece at every few pixels of a row
 * against the same walls and load, so it lists their parts once per row rather than per spot.
 */
export function hitsParts(b: Body, otherParts: Body[]): boolean {
  const parts = partsOf(b);
  const box = b.bounds;
  for (const q of otherParts) {
    // A part clear of the whole piece is clear of each of its parts.
    if (!M.Bounds.overlaps(box, q.bounds)) continue;
    for (const p of parts) {
      if (p !== q && M.Bounds.overlaps(p.bounds, q.bounds) && (M.Collision.collides(p, q, null)?.depth || 0) > 2) return true;
    }
  }
  return false;
}

/** The body under the pointer, with a forgiving margin for small pieces. */
export function bodyAt(p: Vec, list: Body[]): Body | undefined {
  const exact = M.Query.point(list, p).reverse()[0];
  if (exact) return exact;
  return list
    .filter(
      (b) =>
        b.bounds.max.x - b.bounds.min.x < 65 &&
        b.bounds.max.y - b.bounds.min.y < 65 &&
        p.x > b.bounds.min.x - 14 &&
        p.x < b.bounds.max.x + 14 &&
        p.y > b.bounds.min.y - 14 &&
        p.y < b.bounds.max.y + 14
    )
    .sort((a, c) => dist(a.position, p) - dist(c.position, p))[0];
}
