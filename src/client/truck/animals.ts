import { CROCODILE_MOUTH, cutoutInk, drawApprovedAnimal } from './animal-art';
import { REACTIVE_ANIMALS, updateAnimalReaction } from './animal-reactions';
import { INK } from './ink-art';
import { animalLook, drawOutfit, drawShades } from './garage';
import { REST, flourish } from './animal-feedback';
import {
  C,
  M,
  clamp,
  lerp,
  meta,
  partsOf,
  type Body,
  type Pair,
  type Vec,
} from './core';
import type { Painter } from './painter';

/** Size on a log scale of mass: a tortoise about 0.2, a sheep about 0.4, a big crocodile about 0.65. */
export const heftOf = (mass: number) =>
  clamp((Math.log10(mass) + 1.5) / 3.1, 0, 1);

type Deck = { left: number; right: number; airborne: boolean };

/**
 * Each animal's fear of the open back, and its reaction to what lands on it (animal-reactions.ts).
 * Returns sloths that just woke up.
 */
export function updateCargoBrains(bodies: Body[], features: Body[], deck: Deck, age: number, driving: boolean, pairs: Pair[]): Body[] {
  const woken: Body[] = [];
  for (const b of bodies) {
    const m = meta(b);
    if (!m.animal || m.dead || m.lost) continue;
    const f = m.packScale ?? 1;
    const k = m.shape ?? '';
    const brain = m.brain ?? (m.brain = { state: 'look', until: age + 50, started: age, cycle: 0, dir: 1, startled: 0, actionCount: 0, look: 0 });
    // Standing on a grip mat settles an animal: the reviews count the calm part of the ride.
    brain.calm = features.some(
      (p) =>
        meta(p).surface === 'grip' &&
        b.position.x > p.bounds.min.x &&
        b.position.x < p.bounds.max.x &&
        Math.abs(b.bounds.max.y - p.bounds.min.y) < 9 * f
    );
    const grounded =
      !deck.airborne &&
      pairs.some((pair) => {
        if (!pair.isActive || Math.abs(pair.collision.normal.y) < 0.5) return false;
        const a = pair.bodyA.parent;
        const c = pair.bodyB.parent;
        const other = a === b ? c : c === b ? a : null;
        return !!other && other.position.y > b.position.y + 3 * f;
      });
    // Fear of the open back: it grows close to the gate, peaks when hanging over it, and
    // stays high while the animal is in the air near the back. It fades slowly.
    const near = clamp(1 - (b.bounds.min.x - deck.left) / (18 * f), 0, 1);
    const falling = !grounded && b.velocity.y > 1.5 * f && b.bounds.min.x < deck.left + 30 * f;
    const scare = Math.max(near, falling ? 1 : 0);
    brain.fear = lerp(brain.fear ?? 0, scare, scare > (brain.fear ?? 0) ? 0.3 : 0.04);
    if (driving && REACTIVE_ANIMALS.has(k) && updateAnimalReaction(b, brain, bodies, age, pairs)) woken.push(b);
  }
  return woken;
}

function actCargoAnimal(b: Body): boolean {
  const m = meta(b);
  if (!m.brain) return false;
  // Their only active motion comes from a visible, preventable reaction (animal-reactions.ts).
  b.frictionAir = m.tuning?.airDrag ?? 0.02;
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
  const cycle = age % 390;
  const dir = Math.floor(age / 390) % 2 ? 1 : -1;
  if (cycle > 220 && cycle < 239 && Math.abs(b.velocity.y) < 0.4 * f) {
    animalForce(b, { x: b.mass * 0.00095 * f * dir, y: 0 });
  }
  b.frictionAir = m.tuning?.airDrag ?? 0.04;
}

/**
 * What an animal is about to do, shown ahead in a bubble over it: a woken sloth about to throw,
 * or, while packing, a warning that the held piece is about to set its trick off.
 */
type Intent = { kind: 'cross' | 'warn'; dir: number; strength: number };

/** Less motion asked for: no flourish after a trick, and no twitch while packing. */
const calmMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** The bubble's paper and its coral for a temper, from the game's palette. */
const BUBBLE_PAPER = '#fff4df';
const BUBBLE_CORAL = '#ff7b5c';

/** What the animal will do next, read from its brain. Drawing only. */
export function intentOf(b: Body): Intent | null {
  const m = meta(b);
  const q = m.brain;
  if (!q || m.planningFrozen || m.dead || m.lost || m.dancing !== undefined || m.runner || m.animalTime === undefined) return null;
  if (m.shape === 'sloth' && q.state === 'grumpy') return { kind: 'cross', dir: -1, strength: 1 };
  return null;
}

/** A thought bubble over the animal with what it is about to do, fading in as the moment comes. */
function drawIntent(P: Painter, b: Body, intent: Intent, f: number): void {
  const r = Math.max(10, 12 * f);
  const x = b.position.x + intent.dir * Math.min(14 * f, (b.bounds.max.x - b.bounds.min.x) * 0.2);
  const y = b.bounds.min.y - r - 8 * f;
  const alpha = P.alpha;
  P.alpha = alpha * clamp(intent.strength * 1.6, 0, 1);
  P.circle(x - intent.dir * r * 0.55, y + r * 1.15, r * 0.22, BUBBLE_PAPER, INK, 1.6);
  P.circle(x, y, r, BUBBLE_PAPER, INK, 2);
  const u = r / 12;
  if (intent.kind === 'warn') {
    // An exclamation mark in coral: put it down here and the trick goes off.
    P.polyline([{ x, y: y - 6.5 * u }, { x, y: y + 1.5 * u }], 3.2 * u, BUBBLE_CORAL);
    P.circle(x, y + 5.5 * u, 1.9 * u, BUBBLE_CORAL);
  } else {
    // Cross: the little popping-vein mark of a cartoon temper, in coral.
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
      P.polyline([{ x: x + sx * 1.5 * u, y: y + sy * 6 * u }, { x: x + sx * 1.5 * u, y: y + sy * 1.5 * u }, { x: x + sx * 6 * u, y: y + sy * 1.5 * u }], 2.4 * u, BUBBLE_CORAL);
  }
  P.alpha = alpha;
}

/**
 * The bubble over an animal: a warning while packing that the piece in hand will set its trick
 * off, or a temper on the road. Drawn after the whole load, so no piece ever hides it.
 */
export function drawAnimalBubble(P: Painter, b: Body): void {
  const m = meta(b);
  if (m.dead || m.lost || (m.dancing !== undefined && performance.now() >= m.dancing)) return;
  if (m.animalTime === undefined && !m.brain && m.mood === undefined) return;
  const alert = m.planningFrozen ? (m.alert ?? 0) : 0;
  const intent: Intent | null = alert > 0.45 ? { kind: 'warn', dir: 1, strength: alert } : intentOf(b);
  if (intent) drawIntent(P, b, intent, m.packScale ?? 1);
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
  // A list's picture of an animal has never been on the bed: it is drawn as it was painted.
  const still = m.animalTime === undefined && !brain && m.mood === undefined;
  // While packing, a piece held over the spot that sets off its trick: it watches, warily.
  const alert = m.planningFrozen && !still ? (m.alert ?? 0) : 0;
  const warned = alert > 0.5;
  const asleep =
    (k === 'sloth' || k === 'crocodile') &&
    !still &&
    !dancing &&
    !running &&
    !flying &&
    // The sleepers open an eye when a piece hangs over them.
    !warned &&
    // A crocodile wakes to bite: eyes open while it holds on.
    (state === 'sleep' || state === undefined);
  const sulking = running || (k === 'sloth' && (state === 'grumpy' || state === 'throw' || warned) && !dancing);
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
  const fear =
    dancing || running ? 0 : flying ? 1 : (brain?.fear ?? m.fear ?? 0);
  // A hard bump makes it hide its face behind its paws. Near the open back fear wins
  // instead: eyes wide and mouth open, watching the drop.
  const cover =
    activity === 'brace' &&
    fear <= 0.5 &&
    !dancing &&
    !running &&
    !flying &&
    !asleep
      ? brain
        ? Math.min(1, Math.sin((brain.progress ?? 0) * Math.PI) * 2.5)
        : 1
      : 0;
  // The animals from the picture have its eyes and its ink. The game draws over them only when
  // an eye is not simply open.
  const traced = cutoutInk(k ?? '');
  const pen = traced ?? '#182b2b';
  const wide = fear > 0.3 || activity === 'compress' || (k === 'tortoise' && warned);
  const blinking = !still && t % 4.6 > 4.35;
  const eyesOpen = cover <= 0 && !asleep && !wide && !dancing && !blinking;
  /** A paw over the eye at (x, y), sliding up from below as `cover` grows. */
  const paw = (x: number, y: number) => {
    const py = y + 1 + (1 - cover) * 9;
    P.ellipse(x, py, 6, 5.2, col, pen, 1.3);
  };
  // This delivery's look for the animal goes on with the first eye: a hat or ears once, a lens
  // for each eye (garage.ts picks it at random).
  const outfit = animalLook(k ?? '');
  let dressed = false;
  const eye = (x: number, y: number) => {
    if (!dressed && outfit !== 'none' && outfit !== 'shades') drawOutfit(P, outfit, k ?? '', x, y);
    dressed = true;
    bareEye(x, y);
    if (outfit === 'shades' && cover <= 0) drawShades(P, x, y);
  };
  const bareEye = (x: number, y: number) => {
    if (cover > 0) {
      P.line(x - 3, y, x + 3, y, traced ?? INK, 2);
      paw(x, y);
      return;
    }

    // A cross brow, slanting down towards the nose.
    if (sulking || activity === 'windup')
      P.line(x - 4.5, y - 7, x + 3.5, y - 4.5, pen, 1.8);
    if (asleep) {
      P.polyline(
        [
          { x: x - 3, y: y - 1 },
          { x, y: y + 1.5 },
          { x: x + 3, y: y - 1 },
        ],
        1.6,
        pen
      );
    } else if (wide) {
      // Wide, white-ringed eyes.
      P.circle(x, y, 4.6 + fear * 2, '#fff8e5', traced ?? INK, 1.4);
      P.circle(x + 0.7, y + 0.3, 2.1, traced ?? INK);
      P.circle(x + 1.3, y - 0.8, 0.7, 'white');
      // The five animals from the picture open their own mouths (animal-art.ts).
      if (fear > 0.5 && !traced) P.ellipse(x + 3, y + 10, 3, 4 * fear, '#49352f');
    } else if (dancing) {
      P.polyline(
        [
          { x: x - 3, y: y + 1 },
          { x, y: y - 2 },
          { x: x + 3, y: y + 1 },
        ],
        1.8,
        pen
      );
    } else if (blinking) P.line(x - 3, y, x + 3, y, pen, 2);
    else if (!traced) {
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
  // A sheep with a piece over it crouches into its wool, ready to bounce it.
  if (k === 'sheep' && alert > 0) {
    P.translate(0, foot);
    P.scale(1 + 0.04 * alert, 1 - 0.07 * alert);
    P.translate(0, -foot);
  }
  // Just after a trick: a jump, a shake or a wobble about its feet, back at rest when it ends.
  const trick = m.trick && !calmMotion?.matches ? flourish(m.trick.kind, ((m.animalTime ?? 0) - m.trick.at) / 60) : REST;
  if (trick !== REST) {
    P.translate(0, foot - trick.lift);
    P.rotate(trick.rotate);
    P.scale(trick.sx, trick.sy);
    P.translate(0, -foot);
  }
  // Standing about, it shifts its weight now and then.
  const idle = !still && !dancing && !running && !flying && !asleep && activity === 'look';
  const lean = idle ? Math.sin(t * 0.9 + b.id) * 0.025 : 0;
  if (lean) {
    P.translate(0, foot);
    P.rotate(lean);
    P.translate(0, -foot);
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
  const moving = running || dancing;
  const gait = moving ? step * 3 : 0;
  // Gentle breathing rather than layered torso pieces; feet remain on the baseline.
  P.translate(0, foot);
  P.scale(1 - breath * 0.003, 1 + breath * 0.009);
  P.translate(0, -foot);
  const hidden = Math.max(
    activity === 'hide' ? (brain ? clamp(((m.animalTime ?? 0) - brain.started) / 12, 0, 1) : 1) : activity === 'emerge' ? 1 - progress : 0,
    // A tortoise with a piece over its head draws it back a little, ready to duck.
    k === 'tortoise' ? 0.35 * alert : 0
  );
  // What a crocodile holds in its jaws, as its top and bottom at the mouth: the jaws shut on it.
  let bite: { top: number; bottom: number } | undefined;
  if (k === 'crocodile' && activity === 'clamp' && brain?.victim) {
    const ry = m.reactionScaleY ?? 1;
    const tops: number[] = [];
    for (const part of partsOf(brain.victim))
      for (const v of part.vertices ?? []) {
        const dx = v.x - b.position.x;
        const dy = v.y - b.position.y;
        const lx = (dx * Math.cos(-b.angle) - dy * Math.sin(-b.angle) + o.x) / s;
        if (Math.abs(lx - CROCODILE_MOUTH.x) < 22) tops.push((dx * Math.sin(-b.angle) + dy * Math.cos(-b.angle) + o.y) / (s * ry));
      }
    if (tops.length) bite = { top: Math.min(...tops), bottom: Math.max(...tops) };
  }
  const bitten = k === 'crocodile' && activity === 'clamp' && brain ? Math.max(0, (m.animalTime ?? 0) - brain.started) / 60 : undefined;
  drawApprovedAnimal(P, { kind: k ?? '', activity, t, progress, gait, hidden, asleep, still, eyesOpen, fear, squash: m.reactionScaleY ?? 1, bite, bitten, eye, alert: calmMotion?.matches ? Math.min(alert, 0.5) : alert, wall: calmMotion?.matches ? 0 : now / 1000 });
  P.restore();
  if (asleep && activity !== 'clamp' && m.animalTime !== undefined) {
    // A sleeper breathes out a z or two.
    const size = clamp(15 * s, 9, 20);
    const alpha = P.alpha;
    for (const i of [0, 1]) {
      const phase = (t * 0.35 + i * 0.5) % 1;
      P.alpha = alpha * Math.sin(phase * Math.PI) * 0.85;
      P.text('z', b.bounds.max.x - (b.bounds.max.x - b.bounds.min.x) * (k === 'sloth' ? 0.2 : 0.42) + phase * 7 * s + i * 3 * s, b.bounds.min.y + 4 * s - phase * 13 * s, size * (0.75 + phase * 0.5), traced ?? C.ink, 'center');
    }
    P.alpha = alpha;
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
