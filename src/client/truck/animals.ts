import { C, M, clamp, dist, lerp, meta, partsOf, type Body, type Pair, type Vec } from './core';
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
};
const REST_STATE: Record<string, string> = {
  rabbit: 'sniff',
  penguin: 'look',
  tortoise: 'look',
  sheep: 'nuzzle',
  elephant: 'reach',
  giraffe: 'look',
  crocodile: 'look',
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
};
const PUSH_POWER: Record<string, number> = {
  rabbit: 0.0036,
  penguin: 0.0028,
  tortoise: 0.003,
  sheep: 0.0026,
  crocodile: 0.0024,
  elephant: 0.0022,
  giraffe: 0.0022,
};

type Deck = { left: number; right: number; airborne: boolean };

/** Animal decisions use nearby objects and the truck's actual movement. */
export function updateCargoBrains(
  bodies: Body[],
  features: Body[],
  deck: Deck,
  age: number,
  driving: boolean,
  jolt: number,
  pairs: Pair[]
): void {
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
    // A mat settles an animal, but pressure from a close barricade still builds.
    brain.pressure = Math.max(0, (brain.pressure ?? 0) + (crowded ? (mat ? 0.35 : 1) : -0.7));
    if (driving && crowded && brain.pressure > 65 && brain.state !== 'push') {
      const front = blockers.find((o) => o.position.x > b.position.x) ?? (crowded.position.x > b.position.x ? crowded : null);
      brain.dir = front ? 1 : -1;
      if (b.bounds.min.x < deck.left + 18 * f) brain.dir = 1;
      if (b.bounds.max.x > deck.right - 18 * f) brain.dir = -1;
      brain.state = 'push';
      brain.started = age;
      brain.until = age + 110;
      brain.pressure = 0;
      brain.actionCount++;
    }
    if (driving && brain.state !== 'push' && Math.abs(jolt) > 0.16 * f && age - brain.startled > 100) {
      brain.state = 'brace';
      brain.started = age;
      brain.until = age + 48;
      brain.startled = age;
      brain.actionCount++;
    }
    if (age >= brain.until) {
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
        (move ? (k === 'elephant' ? 85 : k === 'rabbit' ? 48 : 72) : 80) +
        ((brain.cycle * 23) % 55) +
        (brain.calm ? 90 : 0);
    }
    brain.progress = clamp((age - brain.started) / Math.max(1, brain.until - brain.started), 0, 1);
    brain.label =
      brain.state === 'push'
        ? brain.progress < 0.2
          ? 'leaning in'
          : 'pushing for room'
        : brain.calm
          ? 'settled'
          : (LABELS[brain.state] ?? '');
  }
}

function actCargoAnimal(b: Body): boolean {
  const m = meta(b);
  const q = m.brain;
  if (!q) return false;
  const f = m.packScale ?? 1;
  const k = m.shape ?? '';
  const p = q.progress ?? 0;
  const gait = Math.sin(p * Math.PI * 4);
  const moving = ['step', 'waddle', 'crawl', 'nuzzle'].includes(q.state);
  if (q.state === 'hop' && p > 0.12 && !q.jumped && q.grounded) {
    M.Body.setVelocity(b, { x: q.dir * 0.8 * f, y: -2.7 * f });
    q.jumped = true;
  }
  if (q.state !== 'hop' || p < 0.05) q.jumped = false;
  if (moving && q.grounded) {
    const speed = (k === 'tortoise' ? 0.16 : k === 'elephant' ? 0.34 : 0.4) * f * Math.sin(p * Math.PI);
    const push = q.dir * 0.00046 * f + (q.dir * speed - b.velocity.x) * 0.0011;
    M.Body.applyForce(b, b.position, { x: b.mass * push, y: 0 });
  }
  if (q.state === 'push' && q.grounded && p > 0.18) {
    const effort = Math.sin(((p - 0.18) / 0.82) * Math.PI);
    const power = PUSH_POWER[k] ?? 0.0024;
    const target = q.dir * (k === 'elephant' ? 0.7 : 0.85) * f * effort;
    // Drive through contact using mass and traction; never teleport or delete cargo.
    const traction = Math.max(0, power * f * effort - Math.max(0, q.dir * b.velocity.x - Math.abs(target)) * 0.004);
    M.Body.applyForce(b, b.position, { x: b.mass * (q.dir * traction + (target - b.velocity.x) * 0.0018), y: 0 });
  }
  const targetAngle =
    q.state === 'push'
      ? q.dir * 0.035 * Math.sin(p * Math.PI)
      : q.state === 'waddle'
        ? gait * 0.065
        : q.state === 'brace'
          ? q.dir * 0.018
          : q.state === 'step'
            ? gait * 0.012
            : 0;
  if (b.inertia === Infinity) M.Body.setAngle(b, lerp(b.angle, targetAngle, 0.15));
  b.frictionAir = q.state === 'hop' ? 0.012 : 0.025;
  return true;
}

export function animateCargoAnimal(b: Body, age: number): void {
  const m = meta(b);
  if (m.planningFrozen) {
    m.animalTime = 0;
    return;
  }
  m.animalTime = age;
  if (b.isStatic || m.dead || m.lost) return;
  if (m.brain && actCargoAnimal(b)) return;
  const f = m.packScale ?? 1;
  if (m.shape === 'elephant') {
    const p = elephantPose(age);
    if (p.walking && Math.abs(b.velocity.y) < 0.4 * f) {
      const desired = p.dir * 0.36 * f * Math.sin(p.walk * Math.PI);
      M.Body.applyForce(b, b.position, { x: b.mass * (p.dir * 0.00065 * f + (desired - b.velocity.x) * 0.001), y: 0 });
    }
  } else {
    const cycle = age % 390;
    const dir = Math.floor(age / 390) % 2 ? 1 : -1;
    if (cycle > 220 && cycle < 239 && Math.abs(b.velocity.y) < 0.4 * f) {
      M.Body.applyForce(b, b.position, { x: b.mass * 0.00095 * f * dir, y: 0 });
    }
  }
  b.frictionAir = 0.04;
}

/** Idle animation follows the same scale and centre of mass as the collision shape. */
export function drawAnimal(P: Painter, b: Body): void {
  const m = meta(b);
  const brain = m.brain;
  const k = m.shape;
  const t = (m.animalTime ?? 0) / 60;
  const breath = Math.sin(t * 2);
  const step = Math.sin(t * 2.7);
  const s = m.visualScale ?? 1;
  const o = m.visualOffset ?? { x: 0, y: 0 };
  const col = m.color;
  const activity = brain?.state;
  const progress = brain?.progress ?? 0;
  const look = brain?.look ?? 0;
  const active = activity && activity !== 'look' && activity !== 'brace' ? Math.sin(progress * Math.PI) : 0;
  const stroke = (pts: [number, number][], width = 3, color = '#65706a') =>
    P.polyline(pts.map(([x, y]) => ({ x, y })), width, color);
  const eye = (x: number, y: number) => {
    if (t % 4.6 > 4.35) P.line(x - 3, y, x + 3, y, '#182b2b', 2);
    else {
      P.circle(x, y, 3.2, '#182b2b');
      P.circle(x + 0.8, y - 0.8, 1, 'white');
    }
  };
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(b.angle);
  P.translate(-o.x, -o.y);
  P.scale(s);
  if (k === 'elephant') {
    const p = elephantPose(m.animalTime ?? 0);
    if (brain) {
      p.walking = activity === 'step' || activity === 'push';
      p.walk = progress;
      p.dir = brain.dir;
      p.reach = activity === 'reach' ? active : 0;
      p.ear += activity === 'brace' || activity === 'push' ? 0.18 : Math.sin(t * 2.7) * 0.07;
    }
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
    P.polyline([{ x: 65, y: 0 }, ...(m.trunkDraw ?? elephantTrunkPoints(p))], 14, col);
    eye(54, -18 + p.shift);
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
    P.rotate(Math.sin(t * 1.7) * 0.035 + look * 0.045 + active * 0.04);
    P.rect(-10, -103, 20, 106, col, 5);
    P.rect(-1, -113 + breath * 2, 48, 25, col, 9);
    P.line(3, -111, 0, -124, col, 5);
    P.line(20, -111, 22, -124, col, 5);
    eye(28, -103 + breath * 2);
    for (const yy of [-80, -54, -28]) P.rect(-6, yy, 9, 11, '#a07844', 3);
    P.restore();
    for (const [x, y] of [[-37, 4], [-11, 19], [13, 3]] as const) P.rect(x, y, 13, 11, '#a07844', 3);
  } else if (k === 'sheep') {
    for (const [x, d] of [[-25, 1], [22, -1]] as const) P.rect(x - 5, 18, 10, 30 - Math.max(0, step * d) * 3, '#736e63', 2);
    for (const [x, y, r] of [[-23, -6, 28], [8, -12, 32], [30, 0, 23]] as const) P.circle(x, y + breath, r, '#e7dfc7');
    P.circle(48 + look * 4, 3 + step * 3 + active * 8, 18, '#736e63');
    eye(54 + look * 4, step * 3 + active * 8);
    P.line(-52, -3, -61 + step * 4, -13, '#e7dfc7', 8);
  } else if (k === 'penguin') {
    P.ellipse(0, 0, 31, 35 + breath, col);
    P.circle(look * 4, -34 + breath, 22, col);
    P.circle(0, 5, 21, '#ece5ce');
    for (const d of [-1, 1]) {
      P.line(d * 22, -5, d * (37 + step * 4), 22, col, 10);
      P.rect(d * 17 - 16, 31, 32, 12, C.gold, 4);
    }
    P.poly([{ x: 8, y: -35 + breath }, { x: 28, y: -28 + breath }, { x: 7, y: -23 + breath }], C.gold);
    eye(9, -39 + breath);
  } else if (k === 'crocodile') {
    P.poly(
      [{ x: -53, y: -13 }, { x: -97 + step * 7 + active * 10, y: 5 + step * 4 + active * 9 }, { x: -49, y: 11 }],
      col
    );
    P.rect(-60, -15, 106, 31, col, 12);
    for (const x of [-32, 26]) P.rect(x - 9, 9, 18, 28 - Math.max(0, step) * 2, col, 5);
    P.rect(31, -12 + breath, 55, 21, col, 6);
    P.line(45, 4 + breath, 81, 4 + breath, '#496d48', 2);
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
      P.rotate(Math.sin(t * 1.4 + d) * 0.12 + look * 0.15 + (activity === 'brace' ? d * 0.25 : 0));
      P.rect(-6, -40, 12, 47, col, 6);
      P.rect(-3, -35, 6, 32, '#e4c3cf', 3);
      P.restore();
    }
    eye(6, -2);
    P.circle(18, -1, 2.5, '#8c6b83');
    for (const d of [-1, 1]) P.line(14, 2 + d * 2, 26 + Math.sin(t * 12) * 2, 3 + d * 5, '#94798b', 0.8);
    P.restore();
  } else if (k === 'tortoise') {
    for (const x of [-22, 23]) P.rect(x - 9, 21, 18, 24 - Math.max(0, step) * 3, col, 5);
    P.circle(43 + step * 4 + active * 7, 12, 14, col);
    eye(48 + step * 4 + active * 7, 8);
    P.ellipse(0, 0, 36, 30, '#758e53');
    P.circle(0, 0, 22, null, '#536b3f');
    P.line(-29, 2, 29, 2, '#536b3f', 3);
  }
  P.restore();
}
