import type * as Phaser from 'phaser';
import type { Leaderboard } from '../../shared/api';
import { JOBS, describeJob, jobAt, passengerOf, totalPieces, type CargoDef } from '../../shared/levels';
import { POINTS_PER_PIECE, piecePoints, type DeliveryResult } from '../../shared/score';
import { animateCargoAnimal, elephantPose, elephantTrunkPoints, updateCargoBrains } from './animals';
import { submitScore } from './api';
import { C, M, clamp, dist, lerp, meta, type Body, type Pair, type Vec } from './core';
import { Editor, ROTATE_STEP, type PartDef } from './editor';
import { addBody, buildTruck, type Bed } from './fixtures';
import * as hud from './hud';
import { openLeaderboard } from './leaderboard';
import { autoPack } from './packer';
import { measure, type Painter } from './painter';
import { ROUTE, SIGNS, createRoad, speedAt } from './road';
import { drawBody, drawCargo, drawHitFlash, makeShape } from './shapes';
import { localBest, recordLocalBest } from './storage';

export type Phase = 'plan' | 'run' | 'result';
export type Placement = { id: string; p: Vec; a: number };

/** What a delivery needs from the scene that runs it. */
export type Env = {
  world: Phaser.Physics.Matter.World;
  W: number;
  H: number;
  level: number;
  bg: Painter;
  truck: Painter;
  fg: Painter;
  truckLayer: Phaser.GameObjects.Container;
  /** `sim` false during the drive means paused. */
  state: { sim: boolean; tick: number; phase: Phase; pointerDown: boolean };
  pairs: () => Pair[];
  restart: (level: number, blueprint?: Placement[]) => void;
};

export type Delivery = {
  before: () => void;
  after: () => void;
  draw: () => void;
  down: (p: Vec) => void;
  move: (p: Vec) => void;
  up: () => void;
  /** Returns true when the key was used. */
  key: (k: string, fine: boolean) => boolean;
  showLeaderboard: () => void;
  /** Stops late network replies from touching the page after a restart. */
  dispose: () => void;
};

const STEP_MS = 1000 / 60;

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
const ICONS = {
  rotateLeft: svg('M8 3L4 7l4 4M4 7h9a7 7 0 0 1 0 14H9'),
  rotateRight: svg('M16 3l4 4-4 4M20 7h-9a7 7 0 0 0 0 14h4'),
  remove: svg('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
};

function noteFor(d: CargoDef): string {
  if (d.special) return d.shape === 'bomb' ? 'Goes off on a hard hit' : 'Stays upright';
  return d.shape === 'lamp' || d.shape === 'plant' ? 'Fragile' : '';
}

/**
 * One delivery: pack the bed of a side-on truck with an open rear, then drive it down a
 * bumpy road. The physics and tuning are the "Pack the Truck" prototype's, unchanged.
 */
export function createDelivery(env: Env, savedLoad?: Placement[]): Delivery {
  const { world, W, H, state: st, level } = env;
  const job = jobAt(level);
  const gravity = world.localWorld.gravity;
  const f = Math.min(2.2, (W - 70) / (job.w + 125));
  const cw = job.w * f;
  const ch = job.h * f;
  const ox = (W - 110 * f) / 2;
  const oy = H * 0.74;
  const left = ox - cw / 2;
  const right = ox + cw / 2;
  const bed: Bed = { f, cw, ch, ox, oy, left, right };
  gravity.x = 0;
  gravity.y = 1;
  gravity.scale = 0.001 * f;
  // In-world labels are drawn in game units, and the canvas is usually shown at about
  // two thirds of that size, so these land near 12-14 CSS px.
  const labelSize = W < 800 ? 21 : 18;

  let disposed = false;
  let age = 0;
  let travel = 0;
  let zoom = 1;
  let speed = 0;
  let truckVy = 0;
  let airborne = false;
  let delivered = false;
  let previousY: number | null = null;
  let previousDY = 0;
  let previousAngle = 0;
  let previousOmega = 0;
  let lastJolt = 0;
  let broken = 0;
  let lost = 0;
  let blueprint: Placement[] | null = null;
  let board: Leaderboard | null = null;

  const { walls, features, hints } = buildTruck(world, job, level, bed);
  const road = createRoad({ level, f, ox, left, right, cw });
  let pose = road.roadPose(0);

  const passenger = passengerOf(job);
  const total = totalPieces(job);
  const defs: PartDef[] = [...job.cargo, ...(passenger ? [passenger] : [])].map((d) => ({
    id: d.id,
    name: d.name,
    single: d.single,
    shape: d.shape,
    limit: d.limit,
    note: noteFor(d),
    make(x, y) {
      const b = makeShape(d.shape, x, y, d.scale * f);
      const m = meta(b);
      m.shape = d.shape;
      m.health = 100;
      m.packScale = f;
      M.Body.setMass(b, d.mass);
      b.friction = 0.55;
      b.frictionStatic = 0.8;
      b.frictionAir = 0.002;
      if (m.animal) {
        M.Body.setInertia(b, Infinity);
        b.frictionAir = 0.04;
        const group = M.Body.nextGroup(true);
        m.animalGroup = group;
        for (const p of b.parts) p.collisionFilter.group = group;
      }
      return b;
    },
  }));

  hud.reset();
  hud.level(level, JOBS.length, job.name, describeJob(job));
  hud.hint(hints.join(' '));

  const ed = new Editor({
    world,
    definitions: defs,
    bounds: [left + 8 * f, oy - ch + 4 * f, right - 8 * f, oy - 4 * f],
    dropPoint: { x: ox, y: oy - ch * 0.7 },
    obstacles: walls,
    isPlanning: () => st.phase === 'plan',
    pointerDown: () => st.pointerDown,
    pairs: env.pairs,
    onChange: update,
  });
  st.sim = true;

  let controls = new Map<string, HTMLButtonElement>();
  function planControls(): void {
    hud.setPacking(true);
    controls = hud.setControls([
      { key: 'start', label: 'Start delivery', primary: true, onClick: start },
      { key: 'pack', label: 'Auto-pack', onClick: pack },
      { key: 'left', label: 'Rotate left', icon: ICONS.rotateLeft, onClick: () => ed.rotate(-ROTATE_STEP) },
      { key: 'right', label: 'Rotate right', icon: ICONS.rotateRight, onClick: () => ed.rotate(ROTATE_STEP) },
      { key: 'remove', label: 'Remove', icon: ICONS.remove, onClick: () => ed.remove() },
    ]);
  }
  function runControls(): void {
    hud.setPacking(false);
    controls = hud.setControls([
      { key: 'pause', label: 'Pause', pressed: false, onClick: togglePause },
      { key: 'stop', label: 'Stop and repack', onClick: retry },
    ]);
  }

  function update(): void {
    if (disposed) return;
    if (st.phase === 'plan') {
      hud.status(`Loaded ${ed.bodies.length} of ${total}`);
      return;
    }
    const route = Math.min(100, Math.round((travel / (ROUTE * f)) * 100));
    const paused = st.phase === 'run' && !st.sim;
    hud.status(`Route ${route}%`, `Lost ${lost}`, `Broken ${broken}`, ...(paused ? ['Paused'] : []));
  }

  const save = (): Placement[] => ed.bodies.map((b) => ({ id: meta(b).kind ?? '', p: { x: b.position.x, y: b.position.y }, a: b.angle }));

  function pack(): void {
    if (st.phase !== 'plan') return;
    const packed = autoPack({ world, editor: ed, cargo: job.cargo, passenger, walls, bed });
    update();
    hud.say(packed < total ? "Auto-pack couldn't fit everything. Rotate pieces into the gaps." : 'Everything is in. Check the stack, then start the delivery.');
  }

  function start(): void {
    if (st.phase !== 'plan') return;
    const missing = total - ed.bodies.length;
    if (missing > 0) {
      hud.say(missing === 1 ? 'One piece is still to load. Place it or use Auto-pack.' : `${missing} pieces are still to load. Place them or use Auto-pack.`);
      return;
    }
    if (ed.bodies.some((b) => b.bounds.min.y < oy - ch - 3 * f)) {
      hud.say('Something sticks up above the dashed line. Lower it before you drive.');
      return;
    }
    blueprint = save();
    ed.activate();
    for (const b of ed.bodies) {
      const m = meta(b);
      if (!m.animal) continue;
      m.planningFrozen = false;
      m.brain = null;
      M.Body.setStatic(b, false);
    }
    st.phase = 'run';
    age = 0;
    travel = 0;
    zoom = 1;
    speed = 0;
    truckVy = 0;
    airborne = false;
    pose = road.roadPose(0);
    previousY = pose.y;
    previousDY = 0;
    previousAngle = pose.angle;
    previousOmega = 0;
    st.sim = true;
    runControls();
    hud.say('On the road. Watch the bumps.');
    update();
  }

  function togglePause(): void {
    if (st.phase !== 'run') return;
    st.sim = !st.sim;
    const b = controls.get('pause');
    if (b) {
      b.textContent = st.sim ? 'Pause' : 'Resume';
      b.setAttribute('aria-pressed', String(!st.sim));
    }
    hud.say(st.sim ? 'Back on the road.' : 'Paused.');
    update();
  }

  function retry(): void {
    env.restart(level, blueprint ?? save());
  }

  function finish(arrived: Body[]): void {
    st.sim = false;
    st.phase = 'result';
    hud.setControls([]);
    const points = arrived.reduce((s, b) => s + piecePoints(meta(b).animal ? POINTS_PER_PIECE : (meta(b).health ?? POINTS_PER_PIECE)), 0);
    const result: DeliveryResult = { level, delivered: arrived.length, broken, lost, points };
    const previous = localBest(level);
    const improved = recordLocalBest(level, { points, delivered: arrived.length });

    const perfect = arrived.length === total;
    const title = perfect ? `All ${total} pieces arrived` : `${arrived.length} of ${total} pieces arrived`;
    const losses = [lost ? `${lost} fell out the back` : '', broken ? `${broken} broke` : ''].filter(Boolean).join(' and ');
    const detail = losses ? `${losses[0]?.toUpperCase()}${losses.slice(1)}.` : 'Nothing fell out or broke.';
    const tip = perfect
      ? ''
      : passenger && passenger.shape !== 'bomb'
        ? ' Keep stacks low, put heavy pieces by the cab, and keep fragile ones away from the animal.'
        : ' Keep stacks low and put heavy pieces by the cab.';
    hud.say(`${title}. ${detail}`);
    hud.showResult({
      title,
      detail: detail + tip,
      points: `${points} of ${total * POINTS_PER_PIECE}`,
      best: String(Math.max(points, previous?.points ?? 0)),
      rank: 'Saving…',
      note: improved && previous ? 'New personal best.' : '',
      actions: resultActions(false, result),
    });
    void submit(result);
  }

  function resultActions(offerSave: boolean, result: DeliveryResult): hud.Control[] {
    return [
      { key: 'again', label: 'Try again', primary: true, onClick: retry },
      { key: 'next', label: 'Next delivery', onClick: () => env.restart(level + 1) },
      { key: 'board', label: 'Leaderboard', onClick: () => openLeaderboard(level, board) },
      ...(offerSave ? [{ key: 'save', label: 'Save score', onClick: () => void submit(result) }] : []),
    ];
  }

  async function submit(result: DeliveryResult): Promise<void> {
    hud.updateResult({ rank: 'Saving…' });
    const outcome = await submitScore(result);
    if (disposed) return;
    if (outcome.ok) {
      board = outcome.value.leaderboard;
      const you = board.you;
      hud.updateResult({
        rank: you ? `#${you.rank} of ${board.players}` : 'Not ranked',
        best: you ? String(you.points) : String(result.points),
        note: outcome.value.improved ? 'Saved to the leaderboard.' : 'Your leaderboard best is still higher.',
      });
      hud.resultActions(resultActions(false, result));
      return;
    }
    const note =
      outcome.kind === 'unavailable'
        ? 'Leaderboards work in the Reddit post. Your best is kept in this browser.'
        : outcome.kind === 'signed-out'
          ? outcome.message
          : `${outcome.message} Your score was not saved.`;
    hud.updateResult({ rank: 'Not ranked', note });
    if (outcome.kind === 'offline' || outcome.kind === 'failed') hud.resultActions(resultActions(true, result));
  }

  function damage(b: Body, amount: number): void {
    const m = meta(b);
    if (m.dead || m.lost || m.animal) return;
    const strength = m.kind === 'medium' ? 1.8 : m.kind === 'suitcase' ? 1.6 : m.fragile ? 0.8 : 1.2;
    m.health = (m.health ?? 100) - amount / strength;
    m.hitFlashUntil = performance.now() + 200;
    if (m.health <= 0) {
      m.dead = true;
      broken++;
      world.remove(b);
      hud.say(m.bomb ? 'The bomb went off.' : `The ${ed.singleName(b)} broke.`);
    }
  }

  const relativeSpeed = (pair: Pair) => M.Vector.magnitude(M.Vector.sub(pair.bodyA.parent.velocity, pair.bodyB.parent.velocity));

  world.on('beforeupdate', () => {
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost) continue;
      const onMat = features.some(
        (p) =>
          (meta(p).surface === 'grip' || meta(p).surface === 'shelf') &&
          b.position.x > p.bounds.min.x &&
          b.position.x < p.bounds.max.x &&
          Math.abs(b.bounds.max.y - p.bounds.min.y) < 8 * f
      );
      b.friction = onMat ? 1.05 : 0.55;
      b.frictionStatic = onMat ? 2 : 0.8;
    }
  });

  world.on('collisionstart', (ev: { pairs: Pair[] }) => {
    if (st.phase !== 'run') return;
    const touched = new Set<Body>();
    for (const pair of ev.pairs) {
      const a = pair.bodyA.parent;
      const b = pair.bodyB.parent;
      const impact = relativeSpeed(pair) / f;
      if (impact <= 3) continue;
      for (const [part, other] of [[a, b], [b, a]] as const) {
        if (!ed.bodies.includes(part) || meta(part).animal || touched.has(part)) continue;
        const cushion = meta(other).surface === 'grip' ? 0.25 : 1;
        damage(part, cushion * (impact - 3) * 9 * Math.min(2, Math.sqrt(other.mass / part.mass || 1)));
        touched.add(part);
      }
    }
  });

  world.on('collisionactive', (ev: { pairs: Pair[] }) => {
    for (const pair of ev.pairs) {
      if (meta(pair.bodyA.parent).surface === 'grip' || meta(pair.bodyB.parent).surface === 'grip') {
        pair.friction = 0.95;
        pair.frictionStatic = 2;
        pair.restitution = 0.02;
      }
    }
    if (st.phase !== 'run') return;
    for (const pair of ev.pairs) {
      const a = pair.bodyA.parent;
      const b = pair.bodyB.parent;
      const animal = meta(a).animal ? a : meta(b).animal ? b : null;
      const other = animal === a ? b : a;
      // Cargo under an animal's feet takes slow, steady damage.
      if (animal && ed.bodies.includes(other) && other.bounds.max.y > animal.bounds.max.y - 8 * f && other.position.y > animal.position.y + 24 * f) {
        damage(other, 0.25);
      }
    }
  });

  /** The elephant's trunk is a chain of light physical disks that follow its pose. */
  const trunks = new Map<Body, Body[]>();
  function syncTrunks(): void {
    if (st.phase === 'plan') return;
    for (const [owner, parts] of trunks) {
      if (!ed.bodies.includes(owner) || meta(owner).lost || meta(owner).dead) {
        for (const p of parts) world.remove(p);
        trunks.delete(owner);
      }
    }
    for (const b of ed.bodies) {
      const m = meta(b);
      if (m.shape !== 'elephant' || m.lost || m.dead) continue;
      const shape = elephantPose(m.animalTime ?? 0);
      if (m.brain) shape.reach = m.brain.state === 'reach' ? Math.sin((m.brain.progress ?? 0) * Math.PI) : 0;
      const points = elephantTrunkPoints(shape);
      const s = m.visualScale ?? 1;
      const o = m.visualOffset ?? { x: 0, y: 0 };
      let parts = trunks.get(b);
      if (!parts) {
        parts = points.map(() => {
          const q = addBody(world, M.Bodies.circle(b.position.x, b.position.y, 6 * s, { friction: 0.35, frictionAir: 0.22, restitution: 0.12 }), m.color);
          q.collisionFilter.group = m.animalGroup ?? 0;
          M.Body.setMass(q, 0.08);
          meta(q).trunk = true;
          meta(q).justSpawned = true;
          return q;
        });
        trunks.set(b, parts);
      }
      points.forEach((p, i) => {
        const part = parts[i];
        if (!part) return;
        const target = M.Vector.add(b.position, M.Vector.rotate({ x: (p.x - o.x) * s, y: (p.y - o.y) * s }, b.angle));
        const delta = M.Vector.sub(target, part.position);
        if (meta(part).justSpawned || dist(target, part.position) > 110 * f || ed.held === b) {
          M.Body.setPosition(part, target);
          M.Body.setVelocity(part, { x: 0, y: 0 });
        } else {
          M.Body.applyForce(part, part.position, {
            x: delta.x * part.mass * 0.001,
            y: delta.y * part.mass * 0.001 - part.mass * gravity.y * gravity.scale,
          });
        }
        meta(part).justSpawned = false;
        part.isSensor = ed.held === b;
      });
      m.trunkDraw = parts.map((p) => {
        const q = M.Vector.rotate(M.Vector.sub(p.position, b.position), -b.angle);
        return { x: q.x / s + o.x, y: q.y / s + o.y };
      });
    }
  }

  function before(): void {
    for (const b of ed.bodies) {
      const m = meta(b);
      if (!m.animal) continue;
      m.planningFrozen = st.phase === 'plan';
      if (m.planningFrozen) {
        m.animalTime = 0;
        if (ed.held !== b) M.Body.setStatic(b, true);
      }
    }
    if (st.phase === 'run') updateCargoBrains(ed.bodies, features, { left, right, airborne }, st.tick, true, lastJolt, env.pairs());
    for (const b of ed.bodies) if (meta(b).animal) animateCargoAnimal(b, st.tick);
    syncTrunks();
    if (st.phase !== 'run') return;

    // The truck eases off through the slow zones, its pose follows the road, and it can
    // leave the ground over a crest.
    age++;
    const nextSpeed = speedAt(travel / f) * f * Math.min(1, age / 70);
    const ax = nextSpeed - speed;
    speed = nextSpeed;
    travel += speed;
    const desired = road.roadPose(travel);
    const pitch = pose.angle + (airborne ? previousOmega * 0.98 : clamp((desired.angle - pose.angle) * 0.22, -0.012, 0.012));
    const support = road.roadPose(travel, pitch);
    const nextY = pose.y + truckVy + 0.5 * 0.278 * f;
    if (nextY < support.y - 0.15 * f) {
      truckVy += 0.278 * f;
      pose = { ...support, y: nextY };
      airborne = true;
    } else {
      truckVy = support.y - pose.y;
      pose = support;
      airborne = false;
    }
    zoom = lerp(1, 0.64, clamp(age / 90, 0, 1));

    // The bed stays fixed in the world: tilt gravity and add the truck's inertial forces.
    gravity.x = Math.sin(pose.angle);
    gravity.y = Math.cos(pose.angle);
    const dy = previousY === null ? 0 : pose.y - previousY;
    const acc = clamp(dy - previousDY, -1.3 * f, 0.8 * f);
    previousY = pose.y;
    previousDY = dy;
    const omega = pose.angle - previousAngle;
    const alpha = omega - previousOmega;
    previousAngle = pose.angle;
    previousOmega = omega;
    lastJolt = acc;
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost) continue;
      const rx = b.position.x - ox;
      const ry = b.position.y - oy;
      M.Body.applyForce(b, b.position, {
        x: (-b.mass * (ax - alpha * ry - omega * omega * rx)) / STEP_MS ** 2,
        y: (-b.mass * (acc + alpha * rx - omega * omega * ry)) / STEP_MS ** 2,
      });
      if (!m.animal) M.Body.setAngularVelocity(b, clamp(b.angularVelocity - alpha * 0.6, -0.2, 0.2));
    }
  }

  function after(): void {
    if (st.phase === 'plan') {
      const returned: string[] = [];
      for (const b of [...ed.bodies]) {
        const m = meta(b);
        const fell = b.bounds.min.y > oy + 35 * f || b.bounds.max.x < left - 8 * f || b.bounds.min.x > right + 22 * f;
        if (!m.animal && b !== ed.held && fell) {
          const name = ed.singleName(b);
          if (ed.returnItem(b)) returned.push(name);
        }
      }
      if (returned.length === 1) hud.say(`The ${returned[0]} fell off and went back to your cargo.`);
      else if (returned.length > 1) hud.say(`${returned.length} pieces fell off and went back to your cargo.`);
    }
    if (st.phase === 'run') {
      for (const b of ed.bodies) {
        const m = meta(b);
        if (m.dead || m.lost) continue;
        if (b.bounds.max.x < left - 4 * f || b.bounds.min.y > oy + 65 * f) {
          m.lost = true;
          lost++;
          hud.say(`The ${ed.singleName(b)} fell out the back.`);
        }
      }
    }
    if (st.tick % 30 === 0) update();
    if (st.phase === 'run' && travel >= ROUTE * f && !delivered) {
      delivered = true;
      const arrived = ed.bodies.filter((b) => {
        const m = meta(b);
        return !m.dead && !m.lost && b.position.x > left - 3 * f && b.position.x < right + 5 * f && b.bounds.max.y < oy + 15 * f;
      });
      for (const b of ed.bodies) {
        const m = meta(b);
        if (!m.dead && !m.lost && !arrived.includes(b)) {
          m.lost = true;
          lost++;
        }
      }
      finish(arrived);
      update();
    }
  }

  function drawTruck(P: Painter): void {
    P.rect(left - 13 * f, oy + 18 * f, cw + 125 * f, 22 * f, '#30494c', 5 * f);
    P.rect(right + 14 * f, oy - 68 * f, 94 * f, 94 * f, C.red, 10 * f);
    P.rect(right + 29 * f, oy - 58 * f, 58 * f, 37 * f, '#9cc2c6', 5 * f);
    P.rect(right + 98 * f, oy - 5 * f, 12 * f, 18 * f, C.gold);
    for (const x of road.wheelX) {
      P.circle(ox + x, oy + road.wheelY, road.radius, '#203236');
      P.circle(ox + x, oy + road.wheelY, 14 * f, '#a9b2a2');
      P.line(ox + x - 10 * f, oy + road.wheelY, ox + x + 10 * f, oy + road.wheelY, C.muted, 3 * f);
    }
    for (const b of walls) drawBody(P, b);
    for (const p of features) {
      const bb = p.bounds;
      if (meta(p).surface === 'grip') {
        for (let x = bb.min.x + 4 * f; x < bb.max.x; x += 8 * f) P.line(x, bb.min.y - 2 * f, x + 4 * f, bb.min.y - 2 * f, '#c1e0b5', 2 * f);
      } else {
        for (let x = bb.min.x + 3 * f; x < bb.max.x - 4 * f; x += 10 * f) P.line(x, bb.min.y + 2 * f, x + 5 * f, bb.max.y - 2 * f, '#6c6554', 2 * f);
      }
    }
    const now = performance.now();
    for (const b of ed.bodies) {
      const m = meta(b);
      if (!m.dead) {
        P.alpha = b === ed.held ? 0.75 : 1;
        drawCargo(P, b, st.tick);
        P.alpha = 1;
      }
      drawHitFlash(P, b, now);
      if (!m.dead && !m.animal && (m.health ?? 100) < 85) {
        const { x, y } = b.position;
        P.line(x - 5 * f, y - 10 * f, x + 2 * f, y, C.red, 2 * f);
        P.line(x + 2 * f, y, x - 3 * f, y + 9 * f, C.red, 2 * f);
      }
    }
    for (const b of ed.bodies) {
      const m = meta(b);
      const label = m.animal && !m.lost ? m.brain?.label : undefined;
      if (!label) continue;
      const size = 13 * f;
      const x = b.position.x;
      const y = b.bounds.min.y - 14 * f;
      const tw = measure(label, size);
      P.rect(x - tw / 2 - 7 * f, y - size * 1.05, tw + 14 * f, size * 1.6, '#182d2bdc', 5 * f);
      P.text(label, x, y, size, m.brain?.calm ? C.mint : C.gold, 'center');
    }
    const sel = ed.selected;
    if (sel && st.phase === 'plan') {
      const bb = sel.bounds;
      const bad = ed.held === sel && !ed.valid(sel);
      P.strokeRect(bb.min.x - 4, bb.min.y - 4, bb.max.x - bb.min.x + 8, bb.max.y - bb.min.y + 8, bad ? C.red : C.mint, 2, [5, 4]);
    }
  }

  function paintSky(P: Painter): void {
    P.gradient(0, 0, W, H * 0.65, '#203e4b', '#395853');
    P.gradient(0, H * 0.65, W, H * 0.35 + 1, '#395853', '#263a35');
    P.circle(W * 0.8, 90, 39, '#b4b998');
    const span = W + 240;
    for (let i = 0; i < 8; i++) {
      const x = ((((i * 193 - travel * 0.15) % span) + span) % span) - 100;
      P.poly([{ x: x - 140, y: H * 0.72 }, { x: x + 10, y: H * 0.36 + (i % 3) * 45 }, { x: x + 170, y: H * 0.72 }], '#2d4b48');
    }
  }

  /** Marks the open rear and, on open trucks, the height cargo must stay under. */
  function planMarkers(P: Painter): void {
    const gate = left - 4 * f;
    P.line(gate, oy, gate, oy - ch, C.red, 2, [6, 5]);
    P.save();
    P.translate(gate - 6, oy - ch / 2);
    P.rotate(-Math.PI / 2);
    P.text('OPEN BACK', 0, 0, labelSize, C.red, 'center');
    P.restore();
    if (!job.roof) {
      const limit = oy - ch - 12 * f;
      P.line(left, limit, right, limit, C.muted, 1, [6, 6]);
      P.text('LOAD LIMIT', right, limit - 8, labelSize, C.muted, 'right');
    }
  }

  function draw(): void {
    const { bg, truck, fg, truckLayer } = env;
    bg.begin();
    truck.begin();
    fg.begin();
    paintSky(bg);
    if (st.phase === 'plan') {
      truckLayer.setPosition(0, 0).setRotation(0).setScale(1);
      const base = road.roadPose(0).y;
      const ground: Vec[] = [{ x: 0, y: oy + 80 * f }];
      for (let x = 0; x <= W + 5; x += 5) ground.push({ x, y: oy + road.roadY(x - ox) - base });
      ground.push({ x: W, y: H }, { x: 0, y: H });
      bg.poly(ground, '#697e61');
      drawTruck(truck);
      planMarkers(fg);
    } else {
      // The camera follows the truck: screen = (tx, ty) + R(angle) * zoom * (world - (ox, oy)).
      const tx = W * 0.34;
      const ty = H * 0.62;
      const ground: Vec[] = [];
      for (let sx = -10; sx <= W + 10; sx += 3) ground.push({ x: sx, y: ty + (road.roadY(travel + (sx - tx) / zoom) - pose.y) * zoom });
      ground.push({ x: W + 10, y: H }, { x: -10, y: H });
      bg.poly(ground, '#697e61');
      const c = Math.cos(pose.angle) * zoom;
      const s = Math.sin(pose.angle) * zoom;
      truckLayer.setPosition(tx - (c * ox - s * oy), ty - (s * ox + c * oy)).setRotation(pose.angle).setScale(zoom);
      drawTruck(truck);
      for (const sign of SIGNS) {
        const sx = tx + (sign.at * f - travel) * zoom;
        if (sx <= tx || sx >= W - 15) continue;
        const sy = ty + (road.roadY(sign.at * f) - pose.y) * zoom;
        fg.line(sx, sy - 4, sx, sy - 55, C.gold, 2);
        fg.text(sign.label, sx, sy - 63, labelSize, C.gold, 'center');
      }
      if (st.phase === 'run' && !st.sim) {
        fg.rect(0, 0, W, H, 'rgba(17,23,24,.45)');
        fg.text('PAUSED', W / 2, H * 0.4, labelSize * 2.4, C.text, 'center');
      }
    }
    bg.end();
    truck.end();
    fg.end();
  }

  function restore(list: Placement[]): void {
    for (const o of list) {
      const b = ed.add(o.id, o.p, o.a);
      if (b && meta(b).animal) M.Body.setAngle(b, 0);
    }
  }

  planControls();
  if (savedLoad) {
    restore(savedLoad);
    hud.say('Your last load is back. Adjust it or start the delivery again.');
  } else {
    hud.say('Pick a piece, then tap inside the truck to place it.');
  }
  update();

  return {
    before,
    after,
    draw,
    down(p) {
      ed.down(p);
      // Animals always stand upright, whatever angle was used last.
      if (ed.held && meta(ed.held).animal) M.Body.setAngle(ed.held, 0);
    },
    move: (p) => ed.move(p),
    up: () => {
      ed.release();
    },
    key: (k, fine) => (st.phase === 'plan' ? ed.key(k, fine) : false),
    showLeaderboard: () => openLeaderboard(level, board),
    dispose: () => {
      disposed = true;
    },
  };
}
