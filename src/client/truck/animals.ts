import { INK } from './ink-art';
import { currentOutfit, drawOutfit, drawShades } from './garage';
import { PUSH_WINDUP_TICKS } from '../../shared/specials';
import {
  C,
  M,
  clamp,
  dist,
  lerp,
  meta,
  partsOf,
  type Body,
  type Brain,
  type Pair,
  type Vec,
} from './core';
import type { Painter } from './painter';

type ElephantPose = {
  reach: number;
  walk: number;
  walking: boolean;
  dir: number;
  shift: number;
  ear: number;
};

/** Deliberate bouts of activity separated by long, uneven rests. */
export function elephantPose(age: number): ElephantPose {
  const loop = Math.floor(age / 780);
  const q = age % 780;
  return {
    reach: q > 165 && q < 355 ? Math.sin(((q - 165) / 190) * Math.PI) ** 2 : 0,
    walk: q > 440 && q < 520 ? (q - 440) / 80 : 0,
    walking: q > 440 && q < 520,
    dir: loop % 2 ? -1 : 1,
    shift: Math.sin(age / 133) * 0.7,
    ear: Math.sin(age / 91) * 0.055 + (q > 590 && q < 640 ? Math.sin(((q - 590) / 50) * Math.PI) * 0.23 : 0),
  };
}

export function elephantTrunkPoints(p: ElephantPose): Vec[] {
  const start = { x: 65, y: 0 };
  const control = { x: 94 + p.reach * 17, y: 26 + p.shift };
  const end = { x: 75 + p.reach * 30, y: 45 - p.reach * 28 + p.shift };
  return [0.25, 0.5, 0.75, 1].map((t) => ({
    x: (1 - t) ** 2 * start.x + 2 * (1 - t) * t * control.x + t * t * end.x,
    y: (1 - t) ** 2 * start.y + 2 * (1 - t) * t * control.y + t * t * end.y,
  }));
}

const MOVE_STATE: Record<string, (cycle: number) => string> = {
  rabbit: () => 'hop',
  penguin: () => 'waddle',
  tortoise: () => 'crawl',
  sheep: (c) => (c % 2 ? 'step' : 'nuzzle'),
  elephant: (c) => (c % 2 ? 'step' : 'reach'),
  giraffe: () => 'step',
  crocodile: () => 'crawl',
  duck: () => 'waddle',
  duckling: () => 'waddle',
  gorilla: (c) => (c % 2 ? 'step' : 'look'),
  goose: () => 'waddle',
  // Every third move the cat pounces, often onto the top of a stack.
  cat: (c) => (c % 3 === 0 ? 'pounce' : 'prowl'),
};
const REST_STATE: Record<string, string> = {
  rabbit: 'sniff',
  penguin: 'look',
  tortoise: 'look',
  sheep: 'nuzzle',
  elephant: 'reach',
  giraffe: 'look',
  crocodile: 'look',
  duck: 'look',
  duckling: 'look',
  gorilla: 'look',
  goose: 'peck',
  cat: 'groom',
};
const LABELS: Record<string, string> = {
  look: 'looking around',
  sniff: 'sniffing',
  hop: 'hopping',
  waddle: 'waddling',
  crawl: 'exploring',
  step: 'taking a step',
  nuzzle: 'nuzzling',
  reach: 'curious trunk',
  brace: 'bracing',
  drum: 'drumming its chest',
  peck: 'pecking',
  groom: 'grooming',
  prowl: 'prowling',
  pounce: 'pouncing',
};
const PUSH_POWER: Record<string, number> = {
  rabbit: 0.0036,
  penguin: 0.0028,
  tortoise: 0.003,
  sheep: 0.0026,
  crocodile: 0.0024,
  elephant: 0.0022,
  giraffe: 0.0022,
  gorilla: 0.0034,
  goose: 0.0026,
  cat: 0.003,
};

/** How readily each animal leaps when the truck jolts; scaled down further by size. */
const JUMPY: Record<string, number> = {
  rabbit: 1,
  penguin: 0.6,
  sheep: 0.45,
  duck: 0.4,
  duckling: 0.8,
  goose: 0.6,
  cat: 1.1,
};

/** Size on a log scale of mass: rabbit about 0, sheep about 0.4, elephant 1. */
export const heftOf = (mass: number) =>
  clamp((Math.log10(mass) + 1.5) / 3.1, 0, 1);

/** Heavy animals shake the bed when a foot comes down. Lighter loose pieces hop. */
function stomp(b: Body, others: Body[], heft: number, f: number): void {
  const range = (60 + 120 * heft) * f;
  for (const o of others) {
    if (o.isStatic) continue;
    const d = dist(o.position, b.position);
    if (d > range) continue;
    const k = (1 - d / range) * clamp(1.2 - (o.mass / b.mass) * 2, 0.15, 1);
    M.Body.setVelocity(o, { x: o.velocity.x, y: Math.min(o.velocity.y, -0.9 * f * heft * k) });
  }
}

type Deck = { left: number; right: number; airborne: boolean };

const SLOTH_STATES = new Set(['sleep', 'grumpy', 'climb', 'throw']);
const SLOTH_LABELS: Record<string, string> = {
  sleep: 'asleep',
  grumpy: 'woken up and grumpy',
  climb: 'climbing the stack',
  throw: 'throwing cargo out',
};

/**
 * The sloth sleeps through the ride until something lands on it or the truck shakes hard.
 * Then it is grumpy for a while: it climbs the nearest stack (where it is far more likely
 * to fall) or throws the nearest light piece out the back, and finally dozes off again.
 * Returns true on the step it wakes up.
 */
function slothBrain(b: Body, brain: Brain, nearby: Body[], pairs: Pair[], jolt: number, age: number, f: number, driving: boolean): boolean {
  if (!SLOTH_STATES.has(brain.state)) {
    brain.state = 'sleep';
    brain.started = age;
    brain.until = Infinity;
    // The load settles as the truck sets off; that alone doesn't wake it.
    brain.awakeUntil = age + 120;
  }
  let woke = false;
  if (brain.state === 'sleep') {
    brain.fear = 0;
    const landedOn = pairs.some((pair) => {
      if (!pair.isActive) return false;
      const a = pair.bodyA.parent;
      const c = pair.bodyB.parent;
      const other = a === b ? c : c === b ? a : null;
      if (!other || other.isStatic || meta(other).trunk) return false;
      return other.position.y < b.position.y - 8 * f && M.Vector.magnitude(M.Vector.sub(other.velocity, b.velocity)) > 2 * f;
    });
    // awakeUntil doubles as "asleep at least until" while it sleeps.
    const drowsy = age < (brain.awakeUntil ?? 0);
    // Only the hardest jolts wake it, and none at all while it naps on the soft grip mat.
    const shaken = Math.abs(jolt) > 0.75 * f && !brain.calm;
    if (driving && !drowsy && (landedOn || shaken)) {
      brain.state = 'grumpy';
      brain.started = age;
      brain.until = age + 50;
      brain.awakeUntil = age + 420;
      brain.actionCount++;
      woke = true;
    }
  } else if (age >= brain.until) {
    brain.started = age;
    if (age >= (brain.awakeUntil ?? 0)) {
      brain.state = 'sleep';
      brain.until = Infinity;
      brain.victim = null;
      // A short, deep sleep before anything can wake it again.
      brain.awakeUntil = age + 90;
    } else {
      brain.cycle++;
      const byDistance = (a: Body, c: Body) => dist(a.position, b.position) - dist(c.position, b.position);
      const throwable = nearby
        .filter((o) => !meta(o).animal && dist(o.position, b.position) < 80 * f && o.mass < b.mass * 1.5)
        .sort(byDistance)[0];
      const stack = nearby
        .filter((o) => o.bounds.min.y < b.position.y && Math.abs(o.position.x - b.position.x) < 90 * f)
        .sort(byDistance)[0];
      if (brain.cycle % 2 && throwable) {
        brain.state = 'throw';
        brain.victim = throwable;
        brain.thrown = false;
        brain.until = age + 70;
      } else {
        brain.state = 'climb';
        brain.victim = stack ?? null;
        if (stack) brain.dir = stack.position.x > b.position.x ? 1 : -1;
        brain.until = age + 110;
      }
    }
  }
  brain.progress = clamp((age - brain.started) / Math.max(1, Math.min(1e6, brain.until - brain.started)), 0, 1);
  brain.label = (brain.fear ?? 0) > 0.5 ? 'scared of the edge' : (SLOTH_LABELS[brain.state] ?? '');
  return woke;
}

/** Animal decisions use nearby objects and the truck's actual movement. Returns sloths that just woke up. */
export function updateCargoBrains(
  bodies: Body[],
  features: Body[],
  deck: Deck,
  age: number,
  driving: boolean,
  jolt: number,
  pairs: Pair[]
): Body[] {
  const woken: Body[] = [];
  for (const b of bodies) {
    const m = meta(b);
    if (!m.animal || m.dead || m.lost) continue;
    const f = m.packScale ?? 1;
    const k = m.shape ?? '';
    const brain = m.brain ?? (m.brain = { state: 'look', until: age + 50, started: age, cycle: 0, dir: 1, startled: 0, actionCount: 0, look: 0 });
    const nearby = bodies.filter((o) => o !== b && !meta(o).dead && !meta(o).lost);
    const food = nearby.filter((o) => meta(o).shape === 'plant');
    const nearest = (food.length && ['rabbit', 'sheep', 'tortoise'].includes(k) ? food : nearby).sort(
      (a, c) => dist(a.position, b.position) - dist(c.position, b.position)
    )[0];
    const gap = (o: Body) => Math.max(0, o.bounds.min.x - b.bounds.max.x, b.bounds.min.x - o.bounds.max.x);
    brain.target = nearest ? { ...nearest.position } : { x: b.position.x + 50 * f, y: b.position.y };
    brain.look = clamp((brain.target.x - b.position.x) / (60 * f), -1, 1);
    const touching = (o: Body) =>
      pairs.some(
        (pair) =>
          pair.isActive &&
          ((pair.bodyA.parent === b && pair.bodyB.parent === o) || (pair.bodyB.parent === b && pair.bodyA.parent === o))
      );
    const overlapping = (o: Body) =>
      partsOf(b).some((p) =>
        partsOf(o).some(
          (q) => M.Bounds.overlaps(p.bounds, q.bounds) && (M.Collision.collides(p, q, null)?.depth || 0) > 0.001
        )
      );
    const blockers = nearby.filter(
      (o) =>
        gap(o) < 9 * f &&
        o.bounds.max.y > b.bounds.min.y + 8 * f &&
        o.bounds.min.y < b.bounds.max.y - 3 * f &&
        (touching(o) || overlapping(o))
    );
    const contact = blockers[0];
    const mat = features.find(
      (p) =>
        meta(p).surface === 'grip' &&
        b.position.x > p.bounds.min.x &&
        b.position.x < p.bounds.max.x &&
        Math.abs(b.bounds.max.y - p.bounds.min.y) < 9 * f
    );
    if (contact) {
      brain.lastBlocker = contact;
      brain.contactUntil = age + 120;
    }
    const recent = brain.lastBlocker;
    const crowded =
      contact ?? ((brain.contactUntil ?? 0) > age && recent && gap(recent) < 12 * f ? recent : undefined);
    brain.calm = !!mat;
    brain.grounded =
      !deck.airborne &&
      pairs.some((pair) => {
        if (!pair.isActive || Math.abs(pair.collision.normal.y) < 0.5) return false;
        const a = pair.bodyA.parent;
        const c = pair.bodyB.parent;
        const other = a === b ? c : c === b ? a : null;
        return !!other && other.position.y > b.position.y + 3 * f;
      });
    brain.edge = b.bounds.min.x < deck.left + 9 * f || b.bounds.max.x > deck.right - 9 * f;
    // Fear of the open back: it grows close to the gate, peaks when hanging over it, and
    // stays high while the animal is in the air near the back. It fades slowly.
    const near = clamp(1 - (b.bounds.min.x - deck.left) / (18 * f), 0, 1);
    const falling = !brain.grounded && b.velocity.y > 1.5 * f && b.bounds.min.x < deck.left + 30 * f;
    const scare = Math.max(near, falling ? 1 : 0);
    brain.fear = lerp(brain.fear ?? 0, scare, scare > (brain.fear ?? 0) ? 0.3 : 0.04);
    if (k === 'sloth') {
      if (slothBrain(b, brain, nearby, pairs, jolt, age, f, driving)) woken.push(b);
      continue;
    }
    // A mat settles an animal, but pressure from a close barricade still builds.
    brain.pressure = Math.max(0, (brain.pressure ?? 0) + (crowded ? (mat ? 0.35 : 1) : -0.7));
    if (driving && crowded && brain.pressure > 65 && brain.state !== 'push' && brain.state !== 'windup') {
      const front = blockers.find((o) => o.position.x > b.position.x) ?? (crowded.position.x > b.position.x ? crowded : null);
      brain.dir = front ? 1 : -1;
      if (b.bounds.min.x < deck.left + 18 * f) brain.dir = 1;
      if (b.bounds.max.x > deck.right - 18 * f) brain.dir = -1;
      brain.state = 'windup';
      brain.started = age;
      brain.until = age + PUSH_WINDUP_TICKS;
      brain.pressure = 0;
      brain.actionCount++;
    }
    if (driving && brain.state !== 'push' && brain.state !== 'windup' && Math.abs(jolt) > 0.16 * f && age - brain.startled > 100) {
      // A gorilla answers a hard bump by drumming its chest, which shakes the cargo around it.
      brain.state = k === 'gorilla' ? 'drum' : 'brace';
      if (k === 'gorilla') stomp(b, nearby, 0.7, f);
      brain.started = age;
      brain.until = age + 48;
      brain.startled = age;
      brain.actionCount++;
      // Small, jumpy animals leap in surprise; big ones just plant their feet.
      const leap = (JUMPY[k] ?? 0) * (1 - (m.heft ?? 1));
      if (leap > 0.05 && brain.grounded) M.Body.setVelocity(b, { x: b.velocity.x, y: -2.2 * f * leap * (m.tuning?.moveStrength ?? 1) });
    }
    if (brain.state === 'windup' && age >= brain.until) {
      brain.state = 'push'; brain.started = age; brain.until = age + 110;
    } else if (age >= brain.until) {
      brain.cycle++;
      brain.actionCount++;
      brain.started = age;
      brain.dir = crowded ? (b.position.x < crowded.position.x ? -1 : 1) : brain.look < 0 ? -1 : 1;
      if (b.bounds.min.x < deck.left + 20 * f) brain.dir = 1;
      if (b.bounds.max.x > deck.right - 20 * f) brain.dir = -1;
      const move = brain.cycle % 3 !== 1 && !brain.calm;
      brain.state = move ? (MOVE_STATE[k]?.(brain.cycle) ?? 'step') : (REST_STATE[k] ?? 'look');
      brain.until =
        age +
        (move ? (k === 'elephant' ? 78 : k === 'rabbit' ? 44 : 64) : 60) +
        ((brain.cycle * 23) % 55) +
        (brain.calm ? 90 : 0);
    }
    // Ducklings keep close to their mother: when she gets away, they waddle after her.
    let family = '';
    if (k === 'duckling') {
      const mother = bodies.find((o) => meta(o).shape === 'duck' && !meta(o).lost && !meta(o).dead);
      const dx = mother ? mother.position.x - b.position.x : 0;
      if (mother && Math.abs(dx) > 30 * f && brain.state !== 'push' && brain.state !== 'windup' && brain.state !== 'brace') {
        brain.dir = dx > 0 ? 1 : -1;
        if (brain.state !== 'waddle') {
          brain.state = 'waddle';
          brain.started = age;
          brain.until = age + 50;
        }
        family = 'following Daisy';
      }
    } else if (k === 'duck' && bodies.some((o) => meta(o).shape === 'duckling' && meta(o).lost)) {
      // A duckling is missing: she calls for it, beak wide open.
      brain.fear = Math.max(brain.fear ?? 0, 0.6);
      family = 'calling her ducklings';
    }
    brain.progress = clamp((age - brain.started) / Math.max(1, brain.until - brain.started), 0, 1);
    const heft = m.heft ?? 0;
    if (heft > 0.55 && ['step', 'crawl', 'push'].includes(brain.state) && brain.grounded) {
      const g = Math.sin(brain.progress * Math.PI * 4);
      if ((brain.gait ?? 0) > 0 && g <= 0) stomp(b, nearby, heft, f);
      brain.gait = g;
    } else {
      brain.gait = 0;
    }
    brain.label = family
      ? family
      : (brain.fear ?? 0) > 0.5
        ? 'scared of the edge'
        : brain.state === 'push'
          ? brain.progress < 0.2
            ? 'leaning in'
            : 'pushing for room'
          : brain.calm
            ? 'settled'
            : (LABELS[brain.state] ?? '');
  }
  return woken;
}

function actCargoAnimal(b: Body): boolean {
  const m = meta(b);
  const q = m.brain;
  if (!q) return false;
  const f = m.packScale ?? 1;
  const k = m.shape ?? '';
  const p = q.progress ?? 0;
  const gait = Math.sin(p * Math.PI * 4);
  const moving = ['step', 'waddle', 'crawl', 'nuzzle', 'prowl'].includes(q.state);
  const victim = q.victim && !meta(q.victim).dead && !meta(q.victim).lost ? q.victim : null;
  if (q.state === 'climb' && victim && p > 0.1) {
    // Hauls itself up the side of the stack, then shuffles onto the top.
    const side = victim.position.x > b.position.x ? 1 : -1;
    const below = b.bounds.max.y > victim.bounds.min.y + 2 * f;
    const lift = below && Math.abs(victim.position.x - b.position.x) < (victim.bounds.max.x - victim.bounds.min.x) / 2 + 40 * f;
    animalForce(b, {
      x: b.mass * side * (lift ? 0.0004 : 0.0005) * f,
      y: lift && b.velocity.y > -1.2 * f ? -b.mass * 0.00135 * f : 0,
    });
  }
  if (q.state === 'throw' && victim && p > 0.35 && !q.thrown) {
    M.Body.setVelocity(victim, { x: -3 * f, y: -2.4 * f });
    M.Body.setAngularVelocity(victim, -0.08);
    q.thrown = true;
  }
  if (q.state === 'hop' && p > 0.12 && !q.jumped && q.grounded) {
    M.Body.setVelocity(b, { x: q.dir * 0.8 * f * (m.tuning?.moveStrength ?? 1), y: -2.7 * f * (m.tuning?.moveStrength ?? 1) });
    q.jumped = true;
  }
  // The cat springs up and forward, high enough to land on a carton or two.
  if (q.state === 'pounce' && p > 0.2 && !q.jumped && q.grounded) {
    M.Body.setVelocity(b, { x: q.dir * 1.3 * f * (m.tuning?.moveStrength ?? 1), y: -3.6 * f * (m.tuning?.moveStrength ?? 1) });
    q.jumped = true;
  }
  if ((q.state !== 'hop' && q.state !== 'pounce') || p < 0.05) q.jumped = false;
  if (moving && q.grounded) {
    const speed = (k === 'tortoise' ? 0.16 : k === 'elephant' || k === 'gorilla' ? 0.34 : k === 'cat' ? 0.5 : 0.4) * f * Math.sin(p * Math.PI);
    const push = q.dir * 0.00046 * f + (q.dir * speed - b.velocity.x) * 0.0011;
    animalForce(b, { x: b.mass * push, y: 0 });
  }
  if (q.state === 'push' && q.grounded && p > 0.18) {
    const effort = Math.sin(((p - 0.18) / 0.82) * Math.PI);
    const power = (PUSH_POWER[k] ?? 0.0024) * (m.tuning?.pushStrength ?? 1);
    const target = q.dir * (k === 'elephant' ? 0.7 : 0.85) * f * effort;
    // Drive through contact using mass and traction; never teleport or delete cargo.
    const traction = Math.max(0, power * f * effort - Math.max(0, q.dir * b.velocity.x - Math.abs(target)) * 0.004);
    animalForce(b, { x: b.mass * (q.dir * traction + (target - b.velocity.x) * 0.0018), y: 0 });
  }
  // A scared animal scrambles away from the open back and leans away from it. Only a little:
  // with a strong scramble no animal ever fell out, whatever the road did.
  const fear = q.fear ?? 0;
  if (fear > 0.85 && q.grounded && q.state !== 'push') {
    animalForce(b, { x: b.mass * 0.00035 * f * fear * (1 - (m.heft ?? 0) * 0.5), y: 0 });
  }
  // A frightened goose flaps: it half lifts off, which is exactly how geese leave trucks.
  if (k === 'goose' && (q.state === 'brace' || fear > 0.5)) {
    // Gravity's scale is 0.001 per unit of the layout scale (see delivery.ts).
    M.Body.applyForce(b, b.position, { x: 0, y: -b.mass * 0.001 * f * 0.55 });
  }
  const targetAngle =
    (q.state === 'windup' ? -q.dir * 0.09 * Math.sin(p * Math.PI / 2) : 0) +
    fear * 0.08 +
    (q.state === 'push'
      ? q.dir * 0.035 * Math.sin(p * Math.PI)
      : q.state === 'waddle'
        ? gait * 0.065
        : q.state === 'brace'
          ? q.dir * 0.018
          : q.state === 'step'
            ? gait * 0.012
            : 0);
  if (b.inertia === Infinity) {
    const l = m.lively;
    if (l) {
      l.base = lerp(l.base, targetAngle, 0.15);
      M.Body.setAngle(b, l.base + l.tilt);
    } else {
      M.Body.setAngle(b, lerp(b.angle, targetAngle, 0.15));
    }
  }
  b.frictionAir = m.tuning?.airDrag ?? 0.025;
  return true;
}

/** What the ride does to the animals this step, in bed coordinates. */
export type Ride = { ax: number; jolt: number };

/**
 * Wobble and squash springs. Light animals rock on every bump and squash when they land;
 * heavy ones barely sway. The tilt turns the collision shape too, so it is physical.
 */
function lively(b: Body, ride: Ride): void {
  const m = meta(b);
  const f = m.packScale ?? 1;
  const loose = 1 - (m.heft ?? 0.5);
  // Each animal rocks its own way on a vertical jolt, so a row of them doesn't sway in step.
  // The side comes from where it was loaded (not the body id), so a replayed load matches.
  const l =
    m.lively ??
    (m.lively = {
      vx: b.velocity.x,
      vy: b.velocity.y,
      base: b.angle,
      tilt: 0,
      tiltV: 0,
      squash: 0,
      squashV: 0,
      side: Math.round(b.position.x / f / 7) % 2 ? 1 : -1,
    });
  const dvx = (b.velocity.x - l.vx) / f;
  const landing = Math.max(0, l.vy - b.velocity.y) / f;
  l.vx = b.velocity.x;
  l.vy = b.velocity.y;
  const kick = (-dvx * 0.05 - (ride.ax / f) * 0.6 + (ride.jolt / f) * 0.06 * l.side) * loose;
  l.tiltV += kick - l.tilt * lerp(0.22, 0.05, loose) - l.tiltV * 0.1;
  const most = 0.05 + 0.4 * loose;
  l.tilt = clamp(l.tilt + l.tiltV, -most, most);
  if (Math.abs(l.tilt) >= most) l.tiltV *= -0.3;
  l.squashV += (landing > 0.4 ? landing * 0.045 * (0.25 + loose) : 0) - l.squash * 0.22 - l.squashV * 0.18;
  l.squash = clamp(l.squash + l.squashV, -0.3, 0.35);
}

export function animateCargoAnimal(b: Body, age: number, ride: Ride = { ax: 0, jolt: 0 }): void {
  const m = meta(b);
  if (m.planningFrozen) {
    m.animalTime = age;
    return;
  }
  m.animalTime = age;
  if (b.isStatic || m.dead || m.lost) return;
  if (m.brain) lively(b, ride);
  if (m.brain && actCargoAnimal(b)) return;
  const f = m.packScale ?? 1;
  if (m.shape === 'elephant') {
    const p = elephantPose(age);
    if (p.walking && Math.abs(b.velocity.y) < 0.4 * f) {
      const desired = p.dir * 0.36 * f * Math.sin(p.walk * Math.PI);
      animalForce(b, { x: b.mass * (p.dir * 0.00065 * f + (desired - b.velocity.x) * 0.001), y: 0 });
    }
  } else {
    const cycle = age % 390;
    const dir = Math.floor(age / 390) % 2 ? 1 : -1;
    if (cycle > 220 && cycle < 239 && Math.abs(b.velocity.y) < 0.4 * f) {
      animalForce(b, { x: b.mass * 0.00095 * f * dir, y: 0 });
    }
  }
  b.frictionAir = m.tuning?.airDrag ?? 0.04;
}

/** Idle animation follows the same scale and centre of mass as the collision shape. */
export function drawAnimal(P: Painter, b: Body): void {
  const m = meta(b);
  const brain = m.brain;
  const k = m.shape;
  const heft = m.heft ?? 0.5;
  const now = performance.now();
  const dancing = m.dancing !== undefined && now >= m.dancing;
  // The dance runs on the clock, since the simulation stops on the result screen.
  const dt = dancing ? (now - (m.dancing ?? now)) / 1000 : 0;
  const beat = dt * Math.PI * 2.2;
  const t = (m.animalTime ?? 0) / 60;
  // Off the truck and back on its feet: it runs after the truck, offended.
  const running = !!m.runner?.landed || m.mood === 2;
  const flying = (!!m.runner && !m.runner.landed) || m.mood === 1;
  const state =
    brain?.state ??
    (m.mood === 3
      ? 'sleep'
      : m.mood === 4
        ? 'grumpy'
        : m.mood === 5
          ? 'windup'
          : m.mood === 6
            ? 'push'
            : m.mood === 7
              ? 'brace'
              : undefined);
  const asleep =
    k === 'sloth' &&
    !dancing &&
    !running &&
    !flying &&
    (state === 'sleep' || state === undefined);
  const sulking = running || (k === 'sloth' && !asleep && !dancing);
  // Small animals breathe quickly, big ones slowly.
  const breath = Math.sin(t * lerp(3.8, 1.6, heft)) * 1.35;
  const step = dancing
    ? Math.sin(beat * 2)
    : running
      ? Math.sin(t * 14)
      : Math.sin(t * 2.7);
  const s = m.visualScale ?? 1;
  const o = m.visualOffset ?? { x: 0, y: 0 };
  const col = m.color;
  const activity = state;
  const progress = brain?.progress ?? (m.mood === 5 ? 0.6 : 0);
  const look = dancing ? Math.sin(beat) * 0.8 : (brain?.look ?? 0);
  const active = dancing
    ? Math.abs(Math.sin(beat))
    : activity && activity !== 'look' && activity !== 'brace'
      ? Math.sin(progress * Math.PI)
      : 0;
  const fear =
    dancing || running ? 0 : flying ? 1 : (brain?.fear ?? m.fear ?? 0);
  // A hard bump makes it hide its face behind its paws. Near the open back fear wins
  // instead: eyes wide and mouth open, watching the drop.
  // (The gorilla drums its chest instead, and the goose flaps.)
  const cover =
    activity === 'brace' &&
    k !== 'gorilla' &&
    k !== 'goose' &&
    fear <= 0.5 &&
    !dancing &&
    !running &&
    !flying &&
    !asleep
      ? brain
        ? Math.min(1, Math.sin((brain.progress ?? 0) * Math.PI) * 2.5)
        : 1
      : 0;
  /** A paw over the eye at (x, y), sliding up from below as `cover` grows. */
  const paw = (x: number, y: number) => {
    const py = y + 1 + (1 - cover) * 9;
    P.ellipse(x, py, 6, 5.2, col, '#182b2b', 1.3);
  };
  // The outfit from the garage goes on with the first eye: a hat once, a lens for each eye.
  const outfit = currentOutfit();
  let dressed = false;
  const eye = (x: number, y: number) => {
    if (!dressed && outfit !== 'none' && outfit !== 'shades') drawOutfit(P, outfit, k ?? '', x, y);
    dressed = true;
    bareEye(x, y);
    if (outfit === 'shades' && cover <= 0) drawShades(P, x, y);
  };
  const bareEye = (x: number, y: number) => {
    if (cover > 0) {
      P.line(x - 3, y, x + 3, y, INK, 2);
      paw(x, y);
      return;
    }

    // A cross brow, slanting down towards the nose.
    if (sulking || activity === 'windup')
      P.line(x - 4.5, y - 7, x + 3.5, y - 4.5, '#182b2b', 1.8);
    if (asleep) {
      P.polyline(
        [
          { x: x - 3, y: y - 1 },
          { x, y: y + 1.5 },
          { x: x + 3, y: y - 1 },
        ],
        1.6,
        '#182b2b'
      );
    } else if (fear > 0.3) {
      // Wide, white-ringed eyes.
      P.circle(x, y, 4.6 + fear * 2, '#fff8e5', INK, 1.4);
      P.circle(x + 0.7, y + 0.3, 2.1, INK);
      P.circle(x + 1.3, y - 0.8, 0.7, 'white');
      if (fear > 0.5) P.ellipse(x + 3, y + 10, 3, 4 * fear, '#49352f');
    } else if (dancing) {
      P.polyline(
        [
          { x: x - 3, y: y + 1 },
          { x, y: y - 2 },
          { x: x + 3, y: y + 1 },
        ],
        1.8,
        '#182b2b'
      );
    } else if (t % 4.6 > 4.35) P.line(x - 3, y, x + 3, y, '#182b2b', 2);
    else {
      P.ellipse(x, y, 2.5, 3.4, INK);
      P.line(x - 4, y - 7, x + 3, y - 5, INK, 2.2);
    }
  };
  // Where the feet are in drawing units, so squash and dance keep them on the floor.
  const foot = (b.bounds.max.y - b.position.y + o.y) / s;
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(b.angle);
  P.translate(-o.x, -o.y);
  P.scale(s);
  const windup = activity === 'windup' ? Math.sin((progress * Math.PI) / 2) : 0;
  if (windup) {
    P.translate(-(brain?.dir ?? 1) * 5 * windup, foot);
    P.scale(1 + windup * 0.09, 1 - windup * 0.12);
    P.translate(0, -foot);
    for (const side of [-1, 1])
      P.polyline(
        [
          { x: side * 42, y: foot - 9 },
          { x: side * 48, y: foot - 5 },
          { x: side * 45, y: foot - 1 },
        ],
        2.5,
        '#e8a94b'
      );
  }
  const squash = dancing
    ? (1 - Math.abs(Math.sin(beat))) * 0.12
    : (m.lively?.squash ?? 0);
  if (running) P.translate(0, -Math.abs(Math.sin(t * 7)) * 6);
  if (dancing || squash) {
    P.translate(0, foot - (dancing ? Math.abs(Math.sin(beat)) * 9 : 0));
    if (dancing) P.rotate(Math.sin(beat) * 0.14);
    P.scale(1 + squash * 0.5, 1 - squash);
    P.translate(0, -foot);
  }
  // Connected paper-cut silhouettes: a single contour joins head, body and limbs.
  // Colour patches are unoutlined; movement stays inside the original drawing transform.
  const cut = (
    pts: [number, number][],
    fill: string,
    edge: string | null = INK,
    width = 3
  ) =>
    P.poly(
      pts.map(([x, y]) => ({ x, y: k === 'giraffe' && y < 0 ? y * 0.87 : y })),
      fill,
      edge,
      width
    );
  const cream = '#f4e4c9',
    pink = '#df9c86',
    ochre = '#dfa956';
  const moving =
    running ||
    dancing ||
    activity === 'step' ||
    activity === 'hop' ||
    activity === 'waddle' ||
    activity === 'crawl' ||
    activity === 'push' ||
    activity === 'prowl' ||
    activity === 'pounce';
  const gait = moving ? step * 3 : 0;
  // Gentle breathing rather than layered torso pieces; feet remain on the baseline.
  P.translate(0, foot);
  P.scale(1, 1 + breath * 0.002);
  P.translate(0, -foot);
  if (k === 'rabbit') {
    cut(
      [
        [-24, 10],
        [-36, 6],
        [-43, 15],
        [-40, 25],
        [-27, 28],
        [-23, 39],
        [-9, 44],
        [18, 44],
        [22, 40],
        [38, 44],
        [42, 38],
        [34, 31],
        [33, 17],
        [44, 7],
        [43, -9],
        [33, -22],
        [30, -64],
        [20, -71],
        [12, -66],
        [14, -28],
        [-8, -65],
        [-20, -68],
        [-25, -59],
        [-10, -18],
        [-18, -3],
      ],
      cream
    );
    cut(
      [
        [20, -33],
        [20, -61],
        [24, -64],
        [26, -59],
        [27, -31],
      ],
      pink,
      null
    );
    cut(
      [
        [-12, -29],
        [-20, -56],
        [-17, -59],
        [-10, -53],
        [2, -28],
      ],
      pink,
      null
    );
    eye(31 + look, -5 + breath * 0.2);
    cut(
      [
        [40, -2],
        [47, 0],
        [43, 5],
        [39, 3],
      ],
      '#cd8068',
      null
    );
    P.polyline(
      [
        { x: 38, y: 10 },
        { x: 35, y: 12 },
        { x: 32, y: 10 },
      ],
      1.5,
      INK
    );
    P.polyline(
      [
        { x: -8, y: 36 },
        { x: -4, y: 31 },
        { x: 4, y: 32 },
        { x: 9, y: 39 },
      ],
      2,
      INK
    );
  } else if (k === 'penguin') {
    cut(
      [
        [-23, 28],
        [-31, 14],
        [-33, -8],
        [-25, -35],
        [-15, -53],
        [2, -58],
        [19, -51],
        [25, -38],
        [30, -19],
        [33, 12],
        [24, 31],
        [28, 37],
        [25, 43],
        [6, 43],
        [0, 37],
        [-8, 43],
        [-30, 43],
        [-32, 37],
      ],
      '#3d4a4d'
    );
    cut(
      [
        [-7, 29],
        [-14, 13],
        [-14, -9],
        [-7, -31],
        [2, -44],
        [15, -44],
        [21, -35],
        [23, -14],
        [25, 9],
        [18, 29],
      ],
      cream,
      null
    );
    cut(
      [
        [-26, -11],
        [-36, 5 - gait],
        [-33, 18 - gait],
        [-25, 16],
        [-17, 4],
      ],
      '#3d4a4d',
      null
    );
    P.line(-31, 14 - gait, -22, 7, INK, 2);
    cut(
      [
        [-27, 34],
        [-11, 33],
        [-4, 38],
        [-5, 42],
        [-31, 42],
      ],
      ochre,
      null
    );
    cut(
      [
        [8, 34],
        [22, 34],
        [27, 39],
        [24, 42],
        [6, 42],
      ],
      ochre,
      null
    );
    cut(
      [
        [18, -37],
        [35, -31],
        [33, -26],
        [19, -26],
      ],
      '#e7a04f'
    );
    eye(14 + look, -40);
  } else if (k === 'giraffe') {
    cut(
      [
        [-54, 0],
        [-67, 14],
        [-72, 30],
        [-68, 34],
        [-62, 19],
        [-50, 12],
      ],
      '#a77748'
    );
    cut(
      [
        [-53, -2],
        [-31, -10],
        [9, -8],
        [19, -16],
        [20, -85],
        [15, -99],
        [7, -108],
        [10, -116],
        [27, -111],
        [33, -119],
        [51, -115],
        [57, -106],
        [75, -101],
        [80, -90],
        [73, -80],
        [46, -81],
        [39, -58],
        [37, 22],
        [29, 34],
        [31 + gait, 80],
        [19 + gait, 83],
        [14, 38],
        [-22, 38],
        [-29 - gait, 83],
        [-42 - gait, 83],
        [-39, 34],
        [-53, 24],
      ],
      ochre
    );
    // Far legs use quieter colour and are revealed only below the belly.
    cut(
      [
        [-27, 39],
        [-19, 39],
        [-17 - gait, 78],
        [-26 - gait, 78],
      ],
      '#be8848',
      null
    );
    cut(
      [
        [26, 36],
        [34, 30],
        [40 - gait, 78],
        [31 - gait, 78],
      ],
      '#be8848',
      null
    );
    cut(
      [
        [33, -111],
        [30, -128],
        [36, -131],
        [40, -127],
        [39, -113],
      ],
      '#a77748'
    );
    cut(
      [
        [49, -113],
        [51, -129],
        [57, -130],
        [60, -125],
        [55, -111],
      ],
      '#a77748'
    );
    for (const [x, y] of [
      [-37, 4],
      [-12, 21],
      [16, 6],
      [25, -28],
      [26, -57],
      [29, -82],
    ] as const)
      cut(
        [
          [x - 7, y - 6],
          [x + 3, y - 8],
          [x + 8, y],
          [x + 3, y + 8],
          [x - 6, y + 5],
        ],
        '#b87943',
        null
      );
    cut(
      [
        [62, -98],
        [74, -99],
        [78, -91],
        [72, -84],
        [60, -84],
      ],
      '#eac085',
      null
    );
    eye(53 + look, -102 * 0.87);
    P.circle(73, -92 * 0.87, 1.8, INK);
    P.line(-41 - gait, 79, -29 - gait, 79, '#79583f', 5);
    P.line(19 + gait, 79, 30 + gait, 79, '#79583f', 5);
  } else if (k === 'sheep') {
    cut(
      [
        [-35, 22],
        [-30, 46],
        [-20, 46],
        [-17, 23],
        [15, 23],
        [18, 46],
        [29, 46],
        [30, 20],
      ],
      '#665d51'
    );
    cut(
      [
        [-44, 15],
        [-53, 4],
        [-50, -13],
        [-40, -18],
        [-34, -30],
        [-17, -33],
        [-9, -38],
        [8, -35],
        [17, -30],
        [31, -28],
        [42, -15],
        [43, 7],
        [33, 24],
        [16, 29],
        [-5, 25],
        [-22, 28],
        [-36, 22],
      ],
      cream
    );
    cut(
      [
        [26, -8],
        [34, -16],
        [49, -13],
        [63, -3],
        [64, 13],
        [55, 23],
        [40, 20],
        [32, 9],
      ],
      '#6e6659'
    );
    cut(
      [
        [34, -11],
        [21, -18],
        [18, -13],
        [27, -4],
      ],
      '#6e6659'
    );
    eye(52 + look, 1);
    P.circle(61, 11, 2, INK);
    P.line(-30, 45, -20, 45, INK, 4);
    P.line(19, 45, 28, 45, INK, 4);
  } else if (k === 'elephant') {
    const pose = elephantPose(m.animalTime ?? 0);
    const reach = dancing ? 0.7 : activity === 'reach' ? active : pose.reach;
    cut(
      [
        [-50, -10],
        [-65, 2],
        [-64, 28],
        [-59, 30],
        [-58, 8],
        [-47, 1],
      ],
      '#96a9b0'
    );
    cut(
      [
        [-51, -22],
        [-34, -32],
        [21, -32],
        [38, -39],
        [62, -37],
        [74, -25],
        [76, -5],
        [85, 18],
        [91, 20],
        [94, 10],
        [101, 13],
        [101, 30],
        [91, 40],
        [78, 36],
        [65, 14],
        [61, 1],
        [50, 4],
        [46, 32],
        [44 + gait, 65],
        [28 + gait, 65],
        [25, 30],
        [-24, 30],
        [-26 - gait, 65],
        [-42 - gait, 65],
        [-44, 27],
        [-54, 13],
      ],
      '#96a9b0'
    );
    // One broad ear fold, not a ring of nested skin seams.
    cut(
      [
        [28, -25],
        [12, -25],
        [5, -12],
        [9, 10],
        [23, 22],
        [35, 13],
        [39, -8],
      ],
      '#b2bec0'
    );
    if (reach > 0.1)
      P.polyline(
        [
          { x: 88, y: 27 },
          { x: 97 + reach * 6, y: 18 - reach * 15 },
        ],
        7,
        '#96a9b0'
      );
    eye(61 + look, -21);
    cut(
      [
        [63, 3],
        [74, 8],
        [67, 13],
      ],
      cream,
      null
    );
    for (const x of [-34 - gait, 35 + gait])
      P.line(x - 5, 61, x + 5, 61, '#d8d7c4', 3);
  } else if (k === 'crocodile') {
    cut(
      [
        [-52, -10],
        [-94, 7 + gait],
        [-66, 13],
        [-47, 14],
        [-41, 33],
        [-24, 36],
        [-21, 16],
        [21, 16],
        [23, 34],
        [41, 35],
        [39, 13],
        [79, 13],
        [88, 7],
        [87, -8],
        [58, -12],
        [52, -21],
        [42, -22],
        [34, -14],
        [19, -16],
        [12, -23],
        [5, -16],
        [-9, -17],
        [-16, -24],
        [-23, -16],
        [-37, -15],
        [-44, -21],
      ],
      '#87a473'
    );
    cut(
      [
        [-39, 7],
        [73, 7],
        [79, 11],
        [37, 14],
        [-35, 13],
      ],
      '#b9c28a',
      null
    );
    P.line(52, 1, 82, 1, INK, 1.8);
    eye(49 + look, -12);
    P.circle(81, -4, 1.6, INK);
    if (fear > 0.3)
      cut(
        [
          [57, 3],
          [84, 3],
          [84, 5 + fear * 9],
        ],
        '#493b32',
        null
      );
  } else if (k === 'duck' || k === 'duckling') {
    const baby = k === 'duckling',
      fill = baby ? '#efce76' : cream;
    cut(
      [
        [-14, 22],
        [-16 + gait, 31],
        [-3 + gait, 32],
        [0, 23],
        [10, 23],
        [9 - gait, 31],
        [23 - gait, 31],
        [16, 21],
      ],
      '#dc9951'
    );
    cut(
      [
        [-22, -1],
        [-34, -12],
        [-30, 7],
        [-25, 17],
        [-10, 26],
        [12, 23],
        [26, 12],
        [30, -4],
        [36, -14],
        [34, -25],
        [24, -32],
        [13, -29],
        [8, -19],
        [11, -9],
        [-7, -12],
      ],
      fill
    );
    cut(
      [
        [32, -22],
        [47, -17],
        [45, -12],
        [32, -12],
      ],
      '#df9a49'
    );
    P.polyline(
      [
        { x: -17, y: 0 },
        { x: -9, y: 10 },
        { x: 2, y: 11 },
        { x: 9, y: 4 },
      ],
      2,
      baby ? '#bd914e' : '#baaa89'
    );
    eye(27 + look, -23);
  } else if (k === 'gorilla') {
    const drum = activity === 'drum' || activity === 'brace';
    cut(
      [
        [-39, 10],
        [-44, -12],
        [-35, -28],
        [-12, -35],
        [7, -32],
        [11, -46],
        [26, -52],
        [39, -45],
        [43, -30],
        [37, -17],
        [31, -9],
        [39, 8],
        [43, 39],
        [30, 44],
        [22, 34],
        [16, 15],
        [7, 25],
        [1, 43],
        [-15, 44],
        [-20, 25],
        [-27, 28],
        [-29, 44],
        [-45, 44],
      ],
      '#5d565b'
    );
    cut(
      [
        [-16, -15],
        [2, -21],
        [18, -9],
        [15, 15],
        [-3, 20],
        [-18, 8],
      ],
      '#8f8175',
      null
    );
    cut(
      [
        [20, -40],
        [34, -39],
        [39, -29],
        [34, -21],
        [20, -22],
        [14, -30],
      ],
      '#aa9985',
      null
    );
    eye(29 + look, -32);
    P.ellipse(36, -26, 3, 2, INK);
    if (drum)
      for (const side of [-1, 1]) {
        const y = Math.sin(t * 30 + (side * Math.PI) / 2) * 6;
        cut(
          [
            [-24 * side, -13],
            [-30 * side, 0],
            [-10 * side, 12 + y],
            [1 * side, 7 + y],
            [-2 * side, y],
          ],
          '#5d565b'
        );
      }
  } else if (k === 'goose') {
    const dip = activity === 'peck' ? active * 8 : 0;
    cut(
      [
        [-18, 27],
        [-12 + gait, 36],
        [2 + gait, 36],
        [2, 29],
        [12, 27],
        [12 - gait, 36],
        [25 - gait, 36],
        [19, 25],
      ],
      '#dd9c51'
    );
    cut(
      [
        [-25, 3],
        [-38, -7],
        [-33, 14],
        [-18, 28],
        [6, 31],
        [23, 22],
        [29, 5],
        [29, -24 + dip],
        [36, -30 + dip],
        [37, -39 + dip],
        [28, -45 + dip],
        [18, -41 + dip],
        [18, -27 + dip],
        [16, 3],
        [-3, -7],
        [-19, -5],
      ],
      cream
    );
    cut(
      [
        [35, -39 + dip],
        [48, -34 + dip],
        [47, -29 + dip],
        [35, -30 + dip],
      ],
      '#e0a050'
    );
    const flap = dancing
      ? Math.sin(beat * 2) * 0.6
      : activity === 'brace' || fear > 0.5
        ? Math.sin(t * 24) * 0.9
        : 0;
    P.save();
    P.translate(-2, 4);
    P.rotate(-flap);
    cut(
      [
        [-18, -4],
        [-15, 10],
        [-2, 17],
        [14, 12],
        [17, 3],
      ],
      '#e0d5be',
      null
    );
    P.restore();
    eye(29 + look, -37 + dip);
  } else if (k === 'cat') {
    const arch = Math.max(fear, activity === 'brace' ? 0.6 : 0);
    P.polyline(
      [
        { x: -24, y: 6 },
        { x: -37, y: -6 },
        { x: -33 + Math.sin(t * 1.5) * 4, y: -28 - arch * 10 },
      ],
      6 + arch * 3,
      '#d99f63'
    );
    cut(
      [
        [-24, 18],
        [-28, 6],
        [-20, -4 - arch * 6],
        [3, -6 - arch * 6],
        [17, -2],
        [15, -21],
        [24, -13],
        [34, -23],
        [40, -6],
        [39, 5],
        [31, 12],
        [28, 27],
        [18, 28],
        [16, 18],
        [-11, 19],
        [-13, 28],
        [-24, 28],
      ],
      '#e1ae72'
    );
    cut(
      [
        [20, -18],
        [23, -15],
        [20, -12],
      ],
      pink,
      null
    );
    cut(
      [
        [33, -18],
        [36, -9],
        [31, -11],
      ],
      pink,
      null
    );
    for (const x of [-12, 0])
      P.line(x, -2 - arch * 6, x + 2, 5 - arch * 4, '#b77c48', 2);
    eye(30 + look, -4);
    P.circle(39, 3, 2, '#b87669');
    if (activity === 'groom') P.line(18, 16, 30, 7 + active * 3, '#bd8b57', 5);
  } else if (k === 'tortoise') {
    cut(
      [
        [-28, 18],
        [-29 + gait, 43],
        [-14 + gait, 44],
        [-10, 23],
        [15, 24],
        [19 - gait, 44],
        [33 - gait, 43],
        [30, 23],
        [45, 24],
        [57, 17],
        [57, 4],
        [48, -3],
        [36, 3],
        [26, 13],
      ],
      '#97ad73'
    );
    cut(
      [
        [-38, 16],
        [-35, -8],
        [-23, -24],
        [-7, -31],
        [12, -29],
        [28, -17],
        [37, 2],
        [36, 22],
        [-30, 25],
      ],
      '#7e955c'
    );
    cut(
      [
        [-23, 1],
        [-16, -13],
        [0, -18],
        [17, -10],
        [23, 7],
        [8, 14],
        [-10, 12],
      ],
      '#96aa6b',
      null
    );
    P.line(-32, 20, 32, 19, '#596f43', 2);
    eye(49 + look, 8);
  } else if (k === 'sloth') {
    cut(
      [
        [-26, 24],
        [-27, 35],
        [-11, 36],
        [-7, 28],
        [10, 28],
        [12, 36],
        [27, 35],
        [25, 20],
        [31, 3],
        [43, -1],
        [48, -13],
        [43, -25],
        [29, -31],
        [15, -26],
        [0, -28],
        [-20, -18],
        [-31, 1],
      ],
      '#ac9470'
    );
    cut(
      [
        [21, -24],
        [36, -25],
        [43, -17],
        [39, -5],
        [24, -3],
        [15, -10],
      ],
      '#e0cda8',
      null
    );
    cut(
      [
        [19, -16],
        [26, -19],
        [28, -13],
        [23, -9],
      ],
      '#705b45',
      null
    );
    cut(
      [
        [32, -19],
        [39, -15],
        [35, -9],
        [30, -13],
      ],
      '#705b45',
      null
    );
    eye(24, -13);
    eye(34, -13);
    P.circle(31, -5, 2.3, INK);
    const armY =
      state === 'climb' || state === 'throw' ? -25 - active * 15 : 23;
    P.polyline(
      [
        { x: -14, y: -5 },
        { x: -20, y: 13 },
        { x: 2 + gait, y: armY },
      ],
      10,
      '#806a50'
    );
    P.line(0 + gait, armY, 5 + gait, armY + 3, cream, 2);
  }
  P.restore();
  if (dancing) {
    // Two music notes float up beside the dancer.
    const f = m.packScale ?? 1;
    const half = (b.bounds.max.x - b.bounds.min.x) / 2;
    const size = clamp(30 * s, 13, 26);
    const alpha = P.alpha;
    for (const i of [0, 1]) {
      const phase = (dt * 0.8 + i * 0.5) % 1;
      const x =
        b.position.x +
        (i ? 1 : -1) * (half + 6 * f) +
        Math.sin(phase * 6) * 4 * f;
      const y =
        b.bounds.min.y +
        (b.bounds.max.y - b.bounds.min.y) * 0.35 -
        phase * 30 * f;
      P.alpha = alpha * (1 - phase);
      P.text(i ? '♫' : '♪', x, y, size, C.gold, 'center');
    }
    P.alpha = alpha;
  }
}

function animalForce(b: Body, force: Vec): void {
  const m = meta(b);
  const multiplier = m.brain?.state === 'push' ? 1 : (m.tuning?.moveStrength ?? 1);
  M.Body.applyForce(b, b.position, { x: force.x * multiplier, y: force.y * multiplier });
}
