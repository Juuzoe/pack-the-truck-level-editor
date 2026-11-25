import { REACTIVE_ANIMALS, reactionPoint, updateAnimalReaction } from './animal-reactions';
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
    if (REACTIVE_ANIMALS.has(k)) {
      if (driving && updateAnimalReaction(b, brain, bodies, age)) woken.push(b);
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
  // Their only active motion comes from a visible, preventable reaction.
  if (REACTIVE_ANIMALS.has(k)) {
    b.frictionAir = m.tuning?.airDrag ?? 0.02;
    return true;
  }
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
  const replayReaction = (m.mood ?? 0) >= 20 ? Math.floor(((m.mood ?? 0) - 20) / 10) : -1;
  const state =
    brain?.state ??
    ['compress', 'rebound', 'hide', 'emerge', 'inhale', 'sneeze', 'clamp', 'throw', 'grumpy'][replayReaction] ??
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
    (k === 'sloth' || k === 'crocodile') &&
    !dancing &&
    !running &&
    !flying &&
    (state === 'sleep' || state === 'clamp' || state === undefined);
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
  const progress = brain?.progress ?? (replayReaction >= 0 ? (((m.mood ?? 0) - 20) % 10) / 9 : m.mood === 5 ? 0.6 : 0);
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
    } else if (fear > 0.3 || activity === 'compress') {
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
      if (!['elephant', 'crocodile', 'sloth', 'sheep', 'tortoise'].includes(k ?? ''))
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
  if (m.reactionScaleY) P.scale(1, m.reactionScaleY);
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
    // Broad fleece tufts remain one contour when the reaction squashes the body.
    for (const [x, shift] of [[-14, gait], [30, -gait]] as const)
      cut([[x - 5, 20], [x + 5, 20], [x + 4 + shift, 44], [x - 5 + shift, 44]], '#786453');
    for (const [x, shift] of [[-28, -gait], [19, gait]] as const)
      cut([[x - 7, 20], [x + 7, 20], [x + 6 + shift, 46], [x - 6 + shift, 46]], '#635247');
    cut([[-50, 15], [-54, 3], [-48, -9], [-45, -18], [-34, -21], [-28, -32], [-14, -31], [-5, -38], [10, -35], [19, -28], [31, -28], [42, -16], [41, 8], [34, 20], [21, 28], [7, 25], [-4, 31], [-19, 27], [-29, 30], [-40, 22]], cream);
    cut([[-45, 9], [-33, 20], [-17, 19], [-4, 25], [10, 20], [24, 23], [33, 17], [24, 28], [7, 25], [-4, 31], [-19, 27], [-29, 30], [-40, 22]], '#e4d0a5', null);
    cut([[28, -13], [45, -18], [60, -8], [65, 3], [63, 16], [54, 23], [40, 19], [32, 7]], '#806a56');
    cut([[29, -16], [19, -17], [16, -6], [22, 0], [32, -9]], '#947a60');
    eye(52 + look, 0);
    cut([[60, 8], [65, 9], [61, 12]], INK, null);
    if (activity === 'compress' || activity === 'rebound') P.ellipse(59, 17, 3, 4, '#514338');
  } else if (k === 'elephant') {
    const tickle = activity === 'inhale' ? Math.sin(t * 22) * 2.5 : 0;
    // The nostril stays at (75,45), the mechanic's contact and sneeze origin.
    cut([[-50, -10], [-64, 1], [-65, 26], [-60, 30], [-58, 7], [-47, 1]], '#909ba6');
    for (const [x, shift] of [[-16, gait], [43, -gait]] as const)
      cut([[x - 6, 22], [x + 7, 22], [x + 7 + shift, 63], [x - 6 + shift, 63]], '#77818e');
    cut([[-53, -18], [-40, -29], [5, -33], [30, -40], [55, -38], [72, -26], [76, -6],
      [88 + tickle, 17], [88 + tickle, 34], [82 + tickle, 48], [70 + tickle, 49],
      [68 + tickle, 42], [75 + tickle, 35], [75 + tickle, 24], [64, 12], [60, 1],
      [49, 6], [45, 33], [43 + gait, 65], [27 + gait, 65], [24, 30], [-24, 30],
      [-27 - gait, 65], [-43 - gait, 65], [-45, 27], [-54, 13]], '#98a2af');
    cut([[-47, 7], [-28, 16], [20, 16], [24, 30], [-24, 30], [-28, 42], [-42, 42]], '#87929f', null);
    cut([[31, -32], [13, -34], [2, -20], [4, 4], [20, 24], [34, 14], [40, -10]], '#a8aeb6');
    cut([[28, -26], [15, -27], [9, -17], [11, 1], [21, 14], [29, 7], [33, -10]], '#d8c7b5', null);
    cut([[61, 2], [72, 7], [79, 5], [74, 13], [67, 14]], cream, INK, 1.5);
    P.ellipse(75 + tickle, 45, 3, 2, '#4e535d');
    if (activity === 'inhale') {
      P.line(56, -22, 65, -19, INK, 2.5);
      P.ellipse(51, -4, 7 + progress * 4, 5 + progress * 3, '#bac0c3');
    } else eye(61 + look, -21);
    if (activity === 'sneeze') P.line(57, -21, 64, -19, INK, 2);
    for (const x of [-35 - gait, 35 + gait])
      for (const dx of [-4, 0, 4]) P.ellipse(x + dx, 62, 1.7, 2.3, cream);
  } else if (k === 'crocodile') {
    const held = activity === 'clamp';
    const jaw = held ? 10 : 20;
    // The real jaw slot is kept visible; closing it expresses the gentle grip.
    for (const [x, shift] of [[-18, gait], [38, -gait]] as const)
      cut([[x - 7, 12], [x + 5, 12], [x + 6 + shift, 33], [x - 6 + shift, 33]], '#76874e');
    cut([[-52, -13], [-97, 5], [-51, 15], [-40, 17], [-39 - gait, 36], [-24 - gait, 36],
      [-21, 17], [19, 17], [23 + gait, 36], [40 + gait, 36], [39, 13], [42, -13],
      [31, -21], [20, -15], [9, -23], [-3, -16], [-16, -23], [-28, -15]], '#92a45f');
    cut([[-86, 5], [-46, 9], [-23, 8], [23, 7], [38, 12], [19, 17], [-21, 17], [-51, 15]], '#d4d3a0', null);
    cut([[34, -13], [46, -jaw - 8], [86, -jaw - 5], [89, -jaw + 4], [40, -jaw + 7]], '#92a45f');
    cut([[37, 11], [88, jaw - 5], [88, jaw + 5], [39, jaw + 8]], '#c6cc94');
    for (const x of [54, 68, 81]) {
      cut([[x - 3, -jaw + 5], [x + 3, -jaw + 5], [x, -jaw + 10]], cream, INK, 0.8);
      cut([[x - 3, jaw - 4], [x + 3, jaw - 4], [x, jaw - 9]], cream, INK, 0.8);
    }
    eye(36, -17);
    P.circle(81, -jaw - 1, 1.6, INK);
    for (const x of [-35 - gait, 29 + gait])
      for (const dx of [0, 5]) P.line(x + dx, 31, x + dx + 1, 35, '#5e6c40', 1);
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
    const hidden = activity === 'hide' ? (brain ? clamp(((m.animalTime ?? 0) - brain.started) / 12, 0, 1) : 1) :
      activity === 'emerge' ? 1 - progress : 0;
    // Only anatomy retracts. The shell stays a complete closed silhouette.
    if (hidden < 0.98) {
      P.save();
      P.translate(24 * hidden, 0);
      P.scale(1 - hidden * 0.8, 1);
      for (const [x, shift] of [[-15, gait], [30, -gait]] as const)
        cut([[x - 6, 18], [x + 6, 18], [x + 7 + shift, 40], [x - 6 + shift, 40]], '#8c9b58');
      cut([[-29, 18], [-29 + gait, 43], [-14 + gait, 44], [-10, 23], [15, 24],
        [19 - gait, 44], [33 - gait, 43], [30, 23], [45, 24], [57, 17], [57, 4], [48, -3], [36, 3], [26, 13]], '#b4bc79');
      eye(49, 8);
      P.line(50, 19, 55, 17, INK, 1.2);
      for (const x of [-24 + gait, 23 - gait])
        for (const dx of [0, 4]) P.ellipse(x + dx, 42, 1.5, 2, cream);
      P.restore();
    }
    cut([[-37, 12], [-34, -9], [-22, -24], [-6, -31], [13, -28], [29, -15], [37, 4], [36, 25], [-30, 25]], '#899453');
    cut([[-22, -20], [-6, -26], [9, -24], [11, -11], [-3, -5], [-19, -9]], '#a6ad6a', null);
    cut([[14, -23], [27, -13], [32, -1], [20, 4], [13, -8]], '#a6ad6a', null);
    cut([[-22, -5], [-6, -1], [-9, 15], [-28, 19], [-32, 9]], '#a6ad6a', null);
    cut([[-2, -1], [12, -6], [20, 7], [14, 19], [-6, 17]], '#a6ad6a', null);
    P.line(-30, 23, 33, 23, '#596139', 2);
    if (hidden > 0.8) {
      P.line(22, 17, 27, 14, '#415638', 2);
      P.line(30, 14, 34, 17, '#415638', 2);
    }
  } else if (k === 'sloth') {
    cut([[-24, 14], [-27, 34], [-15, 36], [-9, 24], [14, 23], [17, 35], [30, 35], [25, 12]], '#8d7761');
    cut([[-29, 23], [-33, 3], [-24, -16], [-8, -27], [12, -28], [28, -33], [43, -25],
      [48, -13], [43, -1], [31, 3], [24, 23], [14, 29], [-9, 25], [-15, 35], [-29, 35]], '#ae967b');
    cut([[-27, 4], [-18, -9], [-7, -8], [2, 12], [-9, 23], [-24, 23]], '#948067', null);
    cut([[20, -25], [34, -28], [43, -20], [44, -11], [37, -3], [24, -2], [15, -10]], '#ead7b5', null);
    cut([[17, -15], [25, -20], [29, -15], [25, -10], [20, -8]], '#80694f', null);
    cut([[31, -18], [38, -19], [42, -13], [37, -8], [30, -12]], '#80694f', null);
    eye(24, -13);
    eye(35, -13);
    P.circle(31, -5, 2.2, INK);
    P.line(29, 0, 34, 0, INK, 1.2);
    const armY = state === 'grumpy' ? -22 + Math.sin(t * 12) * 4 :
      state === 'climb' || state === 'throw' ? -25 - active * 15 : 30;
    // Whole outlined arm, including claws, follows the original windup/throw path.
    P.polyline([{ x: -13, y: -4 }, { x: -20, y: 13 }, { x: 2 + gait, y: armY }], 13, INK);
    P.polyline([{ x: -13, y: -4 }, { x: -20, y: 13 }, { x: 2 + gait, y: armY }], 8, '#94785e');
    for (const dx of [-3, 1, 5])
      cut([[dx + gait, armY - 1], [dx + gait + 3, armY + 1], [dx + gait + 2, armY + 6]], cream, INK, 0.9);
  }
  P.restore();
  if (k === 'elephant' && activity === 'sneeze') {
    const tip = reactionPoint(b, 75, 45);
    const f = m.packScale ?? 1;
    P.save();
    P.translate(tip.x, tip.y);
    P.rotate(b.angle);
    for (const i of [0, 1, 2]) {
      const p = brain ? progress : (t * 3) % 1;
      P.ellipse((14 + 75 * p + i * 12) * f, (-6 - i * 6) * f,
        (8 + p * 10) * f, (4 + p * 4) * f, 'rgba(235,243,224,0.6)');
    }
    P.restore();
  }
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
