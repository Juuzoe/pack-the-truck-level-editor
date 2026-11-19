import { PUSH_WINDUP_TICKS } from '../../shared/specials';
import { C, M, clamp, dist, lerp, meta, partsOf, type Body, type Brain, type Pair, type Vec } from './core';
import type { Painter } from './painter';

type ElephantPose = { reach: number; walk: number; walking: boolean; dir: number; shift: number; ear: number };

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
export const heftOf = (mass: number) => clamp((Math.log10(mass) + 1.5) / 3.1, 0, 1);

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
    (m.mood === 3 ? 'sleep' : m.mood === 4 ? 'grumpy' : m.mood === 5 ? 'windup' : m.mood === 6 ? 'push' : m.mood === 7 ? 'brace' : undefined);
  const asleep = k === 'sloth' && !dancing && !running && !flying && (state === 'sleep' || state === undefined);
  const sulking = running || (k === 'sloth' && !asleep && !dancing);
  // Small animals breathe quickly, big ones slowly.
  const breath = Math.sin(t * lerp(3.8, 1.6, heft)) * 1.35;
  const step = dancing ? Math.sin(beat * 2) : running ? Math.sin(t * 14) : Math.sin(t * 2.7);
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
  const fear = dancing || running ? 0 : flying ? 1 : (brain?.fear ?? m.fear ?? 0);
  const stroke = (pts: [number, number][], width = 3, color = '#65706a') =>
    P.polyline(pts.map(([x, y]) => ({ x, y })), width, color);
  // A hard bump makes it hide its face behind its paws. Near the open back fear wins
  // instead: eyes wide and mouth open, watching the drop.
  // (The gorilla drums its chest instead, and the goose flaps.)
  const cover =
    activity === 'brace' && k !== 'gorilla' && k !== 'goose' && fear <= 0.5 && !dancing && !running && !flying && !asleep
      ? brain
        ? Math.min(1, Math.sin((brain.progress ?? 0) * Math.PI) * 2.5)
        : 1
      : 0;
  /** A paw over the eye at (x, y), sliding up from below as `cover` grows. */
  const paw = (x: number, y: number) => {
    const py = y + 1 + (1 - cover) * 9;
    P.ellipse(x, py, 6, 5.2, col, '#182b2b', 1.3);
    for (const dx of [-2.5, 0, 2.5]) P.line(x + dx, py - 4.6, x + dx, py - 2.2, '#182b2b', 1);
  };
  const eye = (x: number, y: number) => {
    if (cover > 0) {
      // Squeezed shut behind the paw.
      P.line(x - 3, y, x + 3, y, '#182b2b', 2);
      paw(x, y);
      return;
    }
    // A cross brow, slanting down towards the nose.
    if (sulking || activity === 'windup') P.line(x - 4.5, y - 7, x + 3.5, y - 4.5, '#182b2b', 1.8);
    if (asleep) {
      P.polyline([{ x: x - 3, y: y - 1 }, { x, y: y + 1.5 }, { x: x + 3, y: y - 1 }], 1.6, '#182b2b');
    } else if (fear > 0.3) {
      // Wide, white-ringed eyes.
      P.circle(x, y, 3.2 + fear * 2, 'white', '#182b2b', 1);
      P.circle(x + 0.5, y, 1.6, '#182b2b');
    } else if (dancing) {
      P.polyline([{ x: x - 3, y: y + 1 }, { x, y: y - 2 }, { x: x + 3, y: y + 1 }], 1.8, '#182b2b');
    } else if (t % 4.6 > 4.35) P.line(x - 3, y, x + 3, y, '#182b2b', 2);
    else {
      P.circle(x, y, 3.2, '#182b2b');
      P.circle(x + 0.8, y - 0.8, 1, 'white');
    }
  };
  /** A mouth that opens wider the more scared the animal is. */
  const mouth = (x: number, y: number, w: number, h: number) => {
    if (fear < 0.08) return;
    P.ellipse(x, y, w * (0.55 + 0.45 * fear), h * fear, '#3b1c24');
    if (fear > 0.5) P.ellipse(x, y + h * fear * 0.45, w * 0.45, h * fear * 0.35, '#d9808c');
  };
  // Where the feet are in drawing units, so squash and dance keep them on the floor.
  const foot = (b.bounds.max.y - b.position.y + o.y) / s;
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(b.angle);
  P.translate(-o.x, -o.y);
  P.scale(s);
  const windup = activity === 'windup' ? Math.sin(progress * Math.PI / 2) : 0;
  if (windup) {
    P.translate(-(brain?.dir ?? 1) * 5 * windup, foot);
    P.scale(1 + windup * 0.09, 1 - windup * 0.12); P.translate(0, -foot);
    for (const side of [-1, 1]) P.polyline([{ x: side * 42, y: foot - 9 }, { x: side * 48, y: foot - 5 }, { x: side * 45, y: foot - 1 }], 2.5, '#e8a94b');
  }
  const squash = dancing ? (1 - Math.abs(Math.sin(beat))) * 0.12 : (m.lively?.squash ?? 0);
  if (running) P.translate(0, -Math.abs(Math.sin(t * 7)) * 6);
  if (dancing || squash) {
    P.translate(0, foot - (dancing ? Math.abs(Math.sin(beat)) * 9 : 0));
    if (dancing) P.rotate(Math.sin(beat) * 0.14);
    P.scale(1 + squash * 0.5, 1 - squash);
    P.translate(0, -foot);
  }
  if (k === 'elephant') {
    const p = elephantPose(m.animalTime ?? 0);
    if (brain) {
      p.walking = activity === 'step' || activity === 'push';
      p.walk = progress;
      p.dir = brain.dir;
      p.reach = activity === 'reach' ? active : 0;
      p.ear += activity === 'brace' || activity === 'push' || activity === 'windup' ? 0.18 : Math.sin(t * 2.7) * 0.07;
    }
    if (dancing) {
      // Trunk up, ears flapping, feet stepping in place.
      p.reach = 0.55 + 0.45 * Math.sin(beat);
      p.ear += Math.sin(beat * 2) * 0.25;
      p.walking = true;
      p.walk = (dt * 1.1) % 1;
    }
    if (fear > 0.3) p.ear += fear * 0.2;
    const gait = p.walking ? Math.sin(p.walk * Math.PI * 4) : 0;
    stroke([[-46, 0], [-62, 14], [-64 + Math.sin(t * 0.8) * 3, 27]], 4, '#80818c');
    for (const [x, offset] of [[-40, 0], [21, Math.PI]] as const) {
      const lift = p.walking ? Math.max(0, Math.sin(p.walk * Math.PI * 4 + offset)) * 7 : 0;
      P.rect(x - 6, 23, 13, 41 - lift, '#7f8490', 3);
    }
    P.rect(-51, -29 - breath * 0.5, 102, 60 + breath * 0.5, col, 18);
    for (const [x, phase] of [[-35, 1], [27, -1]] as const) {
      const lift = Math.max(0, gait * phase) * 6;
      const dx = p.walking ? gait * phase * 4 * p.dir : 0;
      P.rect(x - 8 + dx, 23, 16, 43 - lift, col, 4);
      P.line(x - 5 + dx, 64 - lift, x + 5 + dx, 64 - lift, '#d2ced0', 2);
    }
    P.circle(46, -10 + p.shift, 27, col);
    P.polyline([{ x: 65, y: 0 }, ...((dancing ? null : m.trunkDraw) ?? elephantTrunkPoints(p))], 14, col);
    eye(54, -18 + p.shift);
    mouth(50, 11 + p.shift, 9, 11);
    P.save();
    P.translate(21, -11);
    P.rotate(p.ear);
    P.ellipse(0, 5, 20 + breath * 0.5, 27, '#9193a1', '#7c8091', 2);
    P.restore();
  } else if (k === 'giraffe') {
    P.rect(-57, -8 - breath, 96, 45 + breath, col, 12);
    for (const [x, d] of [[-40, 1], [18, -1]] as const) P.rect(x - 6, 34, 12, 49 - Math.max(0, step * d) * 3, col, 2);
    stroke([[-55, 3], [-69, 15], [-72 + step * 4, 32]], 3, '#a3834b');
    P.save();
    P.translate(29, 10);
    P.rotate(Math.sin(t * 1.7) * 0.035 + look * 0.045 + active * 0.04 + (dancing ? Math.sin(beat) * 0.16 : 0));
    P.rect(-10, -103, 20, 106, col, 5);
    P.rect(-1, -113 + breath * 2, 48, 25, col, 9);
    P.line(3, -111, 0, -124, col, 5);
    P.line(20, -111, 22, -124, col, 5);
    eye(28, -103 + breath * 2);
    mouth(40, -94 + breath * 2, 7, 7);
    for (const yy of [-80, -54, -28]) P.rect(-6, yy, 9, 11, '#a07844', 3);
    P.restore();
    for (const [x, y] of [[-37, 4], [-11, 19], [13, 3]] as const) P.rect(x, y, 13, 11, '#a07844', 3);
  } else if (k === 'sheep') {
    for (const [x, d] of [[-25, 1], [22, -1]] as const) P.rect(x - 5, 18, 10, 30 - Math.max(0, step * d) * 3, '#736e63', 2);
    for (const [x, y, r] of [[-23, -6, 28], [8, -12, 32], [30, 0, 23]] as const) P.circle(x, y + breath, r, '#e7dfc7');
    P.circle(48 + look * 4, 3 + step * 3 + active * 8, 18, '#736e63');
    eye(54 + look * 4, step * 3 + active * 8);
    mouth(56 + look * 4, 12 + step * 3 + active * 8, 6, 7);
    P.line(-52, -3, -61 + step * 4, -13, '#e7dfc7', 8);
  } else if (k === 'penguin') {
    P.ellipse(0, 0, 31, 35 + breath, col);
    P.circle(look * 4, -34 + breath, 22, col);
    P.circle(0, 5, 21, '#ece5ce');
    for (const d of [-1, 1]) {
      // Flippers go up to dance, and flap when scared.
      const raise = dancing ? 26 + d * step * 8 : fear > 0.3 ? fear * (14 + Math.sin(t * 25) * 6) : 0;
      P.line(d * 22, -5, d * (37 + step * 4), 22 - raise, col, 10);
      P.rect(d * 17 - 16, 31, 32, 12, C.gold, 4);
    }
    P.poly([{ x: 8, y: -35 + breath }, { x: 28, y: -28 + breath }, { x: 7, y: -23 + breath }], C.gold);
    eye(9, -39 + breath);
    mouth(16, -28 + breath, 5, 7);
  } else if (k === 'crocodile') {
    P.poly(
      [{ x: -53, y: -13 }, { x: -97 + step * 7 + active * 10, y: 5 + step * 4 + active * 9 }, { x: -49, y: 11 }],
      col
    );
    P.rect(-60, -15, 106, 31, col, 12);
    for (const x of [-32, 26]) P.rect(x - 9, 9, 18, 28 - Math.max(0, step) * 2, col, 5);
    P.rect(31, -12 + breath, 55, 21, col, 6);
    P.line(45, 4 + breath, 81, 4 + breath, '#496d48', 2);
    if (fear > 0.08) {
      // The jaw drops open, teeth showing.
      const j = 4 + breath;
      P.poly([{ x: 47, y: j }, { x: 86, y: j - fear * 4 }, { x: 86, y: j + fear * 12 }], '#3b1c24');
      P.poly([{ x: 47, y: j }, { x: 86, y: j + fear * 12 }, { x: 86, y: j + 5 + fear * 12 }, { x: 47, y: j + 5 }], col);
      for (let x = 54; x < 82; x += 8) P.poly([{ x, y: j - 1 }, { x: x + 3, y: j + 3 + fear * 2 }, { x: x + 6, y: j - 1 }], '#f3eedc');
    }
    eye(47, -11 + breath);
    for (let x = -45; x < 35; x += 16) P.poly([{ x, y: -14 }, { x: x + 6, y: -24 }, { x: x + 12, y: -14 }], '#668b5d');
  } else if (k === 'rabbit') {
    P.circle(-24, 18, 13, '#e7d7df');
    P.circle(0, 9 + breath, 27, col);
    P.rect(-2, 31, 40, 13, col, 5);
    P.save();
    P.translate(19 + look * 4, -18 + step * 2 + (activity === 'sniff' ? active * 8 : 0));
    P.circle(0, 0, 22, col);
    for (const [x, d] of [[-5, 1], [13, -1]] as const) {
      P.save();
      P.translate(x, -11);
      P.rotate(
        Math.sin(t * 1.4 + d) * 0.12 +
          look * 0.15 +
          (activity === 'brace' ? d * 0.25 : 0) +
          (dancing ? Math.sin(beat * 2 + d) * 0.3 : 0) -
          fear * 0.35
      );
      P.rect(-6, -40, 12, 47, col, 6);
      P.rect(-3, -35, 6, 32, '#e4c3cf', 3);
      P.restore();
    }
    eye(6, -2);
    P.circle(18, -1, 2.5, '#8c6b83');
    mouth(15, 9, 5, 7);
    for (const d of [-1, 1]) P.line(14, 2 + d * 2, 26 + Math.sin(t * 12) * 2, 3 + d * 5, '#94798b', 0.8);
    P.restore();
  } else if (k === 'duck' || k === 'duckling') {
    const baby = k === 'duckling';
    const flap = dancing ? Math.sin(beat * 2) * 0.6 : fear > 0.3 ? Math.sin(t * 22) * 0.5 * fear : 0;
    for (const [x, d] of [[-7, 1], [9, -1]] as const) {
      P.rect(x - 6 + step * d * 3, 24 - Math.max(0, step * d) * 3, 12, 8, '#ff9d2e', 3);
    }
    P.poly([{ x: -20, y: -2 }, { x: -34, y: -14 + Math.sin(t * 3) * 2 }, { x: -24, y: 8 }], col);
    P.ellipse(0, 4 + breath, 26, 22, col);
    P.save();
    P.translate(-2, 2);
    P.rotate(-flap);
    P.ellipse(-4, 2, 14, 9, baby ? '#f5c13a' : '#e8e1cd');
    P.restore();
    P.save();
    P.translate(22 + look * 3, -18 + breath + active * 3);
    P.circle(0, 0, 13, col);
    if (baby) P.line(-2, -12, 1, -18, col, 3);
    const open = fear * 6;
    P.poly([{ x: 9, y: -3 }, { x: 22, y: 0 - open * 0.3 }, { x: 9, y: 3 }], '#ff9d2e');
    if (open > 0.5) {
      P.poly([{ x: 9, y: 3 }, { x: 20, y: 4 + open }, { x: 9, y: 6 }], '#e07d1a');
      P.poly([{ x: 10, y: 3 }, { x: 19, y: 3.5 + open * 0.7 }, { x: 10, y: 5 }], '#3b1c24');
    }
    eye(4, -4);
    P.restore();
  } else if (k === 'sloth') {
    const climbing = state === 'climb' || state === 'throw';
    P.ellipse(0, 4 + breath * 1.5, 31, 27, col);
    for (const x of [-14, 12]) P.rect(x - 7, 26, 14, 10 - Math.max(0, step) * 3, '#7d6347', 4);
    // Long arms with pale claws, in front of the body: hugging itself when asleep,
    // reaching up when it climbs or throws, swinging when it runs.
    for (const [x, d] of [[-14, 1], [10, -1]] as const) {
      const hand = climbing
        ? { x: x + d * 4, y: -24 - step * d * 8 }
        : running
          ? { x: x + d * 8 + step * d * 6, y: 24 }
          : { x: x + d * 16, y: 16 + breath };
      P.line(x, -2, hand.x, hand.y, '#7d6347', 9);
      for (const c of [-3, 0, 3]) P.line(hand.x + c, hand.y, hand.x + c + d * 3, hand.y + 5, '#efe2c4', 1.6);
    }
    P.save();
    P.translate(29 + look * 3, -11 + breath);
    P.rotate(asleep ? 0.18 : 0);
    P.circle(0, 0, 18, col);
    P.ellipse(3, 1, 13, 10, '#e2cfae');
    P.ellipse(-2, -1, 5, 3.4, '#4a3a2c');
    P.ellipse(9, -1, 5, 3.4, '#4a3a2c');
    eye(-2, -1);
    eye(9, -1);
    P.circle(4, 5, 2.4, '#3a2a1e');
    if (asleep) P.line(1, 10, 6, 10, '#3a2a1e', 1.4);
    mouth(4, 10, 5, 6);
    P.restore();
    if (asleep) {
      // Three z's drift up and out to the side of the sleeping head, clear of its label.
      for (let i = 0; i < 3; i++) {
        const z = (t * 0.5 + i / 3) % 1;
        P.text('z', 50 + z * 26, -14 - z * 16, 12 + z * 8, C.muted, 'center');
      }
    }
  } else if (k === 'gorilla') {
    // Drumming on a hard bump (in a replay the bump shows as bracing).
    const drumming = activity === 'drum' || activity === 'brace';
    for (const [x, d] of [[-27, 1], [-9, -1]] as const) P.rect(x - 9, 24, 18, 20 - Math.max(0, step * d) * 3, col, 6);
    P.line(-30, -6, -36 + step * 3, 38, '#3a3541', 14);
    P.circle(-8, 2 + breath, 34, col);
    P.ellipse(4, 8 + breath, 17, 19, '#7d726e');
    if (drumming) {
      // Fists beat the chest in turn.
      const left = Math.sin(t * 30) > 0;
      for (const [x, up] of [[-3, left], [12, !left]] as const) {
        const y = up ? -2 : 8;
        P.line(x - 16, -10, x, y, col, 13);
        P.circle(x, y, 7, '#3a3541');
      }
    } else {
      // Down on its knuckles.
      P.line(24, -8, 33 + step * 3, 36, col, 15);
      P.ellipse(34 + step * 3, 40, 9, 5, '#3a3541');
    }
    P.save();
    P.translate(22 + look * 3, -30 + breath + active * 2);
    P.circle(-3, -12, 12, col);
    P.circle(0, 0, 19, col);
    P.ellipse(6, 3, 12, 11, '#8b7f7a');
    P.line(-3, -6, 15, -6, '#2c2830', 4);
    eye(3, -1);
    eye(11, -1);
    P.ellipse(8, 6, 4, 2.4, '#2c2830');
    mouth(8, 12, 6, 6);
    P.restore();
  } else if (k === 'goose') {
    const flap = dancing ? Math.sin(beat * 2) * 0.6 : activity === 'brace' || fear > 0.5 ? Math.sin(t * 24) * 0.9 : 0;
    for (const [x, d] of [[0, 1], [12, -1]] as const) {
      P.rect(x - 6 + step * d * 3, 31 - Math.max(0, step * d) * 3, 14, 6, '#ff9a2e', 3);
    }
    P.poly([{ x: -24, y: 2 }, { x: -38, y: -8 + Math.sin(t * 3) * 2 }, { x: -26, y: 14 }], col);
    P.ellipse(2, 11 + breath, 30, 20, col);
    P.save();
    P.translate(-2, 4);
    P.rotate(-flap);
    P.ellipse(-4, 2, 18, 10, '#d9d6cc');
    P.restore();
    // The long neck dips when it pecks.
    const dip = activity === 'peck' ? active * 8 : 0;
    P.line(21, 6, 25 + look * 2 + dip * 0.6, -30 + dip, col, 9);
    P.save();
    P.translate(27 + look * 3 + dip * 0.6, -34 + breath + dip);
    P.circle(0, 0, 10, col);
    const open = fear * 6;
    P.poly([{ x: 7, y: -3 }, { x: 19, y: 0 - open * 0.3 }, { x: 7, y: 3 }], '#ff9a2e');
    if (open > 0.5) {
      P.poly([{ x: 7, y: 3 }, { x: 17, y: 4 + open }, { x: 7, y: 6 }], '#e07d1a');
      P.poly([{ x: 8, y: 3 }, { x: 16, y: 3.5 + open * 0.7 }, { x: 8, y: 5 }], '#3b1c24');
    }
    eye(3, -3);
    P.restore();
  } else if (k === 'cat') {
    // Scared, the back arches and the tail puffs up.
    const arch = Math.max(fear, activity === 'brace' ? 0.6 : 0);
    const sway = Math.sin(t * 1.5) * 4;
    P.polyline([{ x: -23, y: 4 }, { x: -36, y: -8 + Math.sin(t * 2) * 3 }, { x: -32 + sway, y: -30 - arch * 10 }], 6 + arch * 5, col);
    for (const [x, d] of [[-15, 1], [-5, -1], [9, 1], [19, -1]] as const) {
      P.rect(x - 3, 17 - arch * 4, 6, 11 + arch * 4 - Math.max(0, step * d) * 2, col, 3);
    }
    P.ellipse(-1, 7 - arch * 6 + breath * 0.5, 25, 11 + arch * 4, col);
    for (const x of [-12, -2, 8]) P.line(x, -2 - arch * 8, x + 2, 6 - arch * 6, '#c47a35', 2);
    P.save();
    P.translate(26 + look * 3, -6 + breath * 0.5 + (activity === 'groom' ? active * 4 : 0));
    P.circle(0, 0, 13, col);
    P.poly([{ x: -10, y: -6 }, { x: -7, y: -19 }, { x: -1, y: -10 }], col);
    P.poly([{ x: 3, y: -10 }, { x: 9, y: -19 }, { x: 11, y: -5 }], col);
    eye(0, -2);
    eye(7, -2);
    P.circle(10, 3, 1.8, '#c4566c');
    mouth(9, 7, 4, 5);
    for (const d of [-1, 1]) P.line(10, 3 + d, 22, 1 + d * 4, '#7a5b3f', 0.8);
    P.restore();
  } else if (k === 'tortoise') {
    for (const x of [-22, 23]) P.rect(x - 9, 21, 18, 24 - Math.max(0, step) * 3, col, 5);
    P.circle(43 + step * 4 + active * 7, 12, 14, col);
    eye(48 + step * 4 + active * 7, 8);
    mouth(52 + step * 4 + active * 7, 17, 5, 5);
    P.ellipse(0, 0, 36, 30, '#758e53');
    P.circle(0, 0, 22, null, '#536b3f');
    P.line(-29, 2, 29, 2, '#536b3f', 3);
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
      const x = b.position.x + (i ? 1 : -1) * (half + 6 * f) + Math.sin(phase * 6) * 4 * f;
      const y = b.bounds.min.y + (b.bounds.max.y - b.bounds.min.y) * 0.35 - phase * 30 * f;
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
