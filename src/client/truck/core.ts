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
  collision: { normal: Vec; depth: number };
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
};

/** Game data stored on `body.plugin`, as in the original prototype. */
export type Meta = {
  color: string;
  kind?: string;
  shape?: string;
  name?: string;
  health?: number;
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
  brain?: Brain | null;
  animalTime?: number;
  dead?: boolean;
  lost?: boolean;
  hitFlashUntil?: number;
  idle?: boolean;
  offset?: Vec;
  packingOrder?: number;
  trunk?: boolean;
  justSpawned?: boolean;
  trunkDraw?: Vec[];
  surface?: string;
};

export const meta = (b: Body): Meta => b.plugin;

export const C = {
  bg: '#192527',
  text: '#edf1e8',
  muted: '#9db0ae',
  gold: '#efc881',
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
type MatterModules = Pick<MatterPlugin, 'body' | 'bodies' | 'query' | 'vector' | 'bounds' | 'collision' | 'pairs'>;

export let M: {
  Body: MatterModules['body'];
  Bodies: MatterModules['bodies'];
  Query: MatterModules['query'];
  Vector: MatterModules['vector'];
  Bounds: MatterModules['bounds'];
  Collision: MatterModules['collision'];
  Pairs: MatterModules['pairs'];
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
  };
}

export function setSensor(b: Body, on: boolean): void {
  b.isSensor = on;
  for (const p of b.parts) p.isSensor = on;
}

/** True when any part of `b` overlaps any part of `others` by more than 2px. */
export function hits(b: Body, others: Body[]): boolean {
  const parts = partsOf(b);
  const otherParts = others.flatMap(partsOf);
  return parts.some((p) =>
    otherParts.some(
      (q) =>
        p !== q &&
        M.Bounds.overlaps(p.bounds, q.bounds) &&
        (M.Collision.collides(p, q, null)?.depth || 0) > 2
    )
  );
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
