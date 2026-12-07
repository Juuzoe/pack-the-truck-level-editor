import { CROCODILE_JAW_LENGTH, CROCODILE_MOUTH, ELEPHANT_NOSTRIL, SHEEP_WOOL_ZONE, TORTOISE_HEAD_ZONE, TORTOISE_SHELL_PIECES } from './animal-art.ts';
import { M, clamp, meta, type Body, type Brain, type Pair, type Vec } from './core.ts';
import { WOOL_BOUNCE } from '../../shared/items.ts';

export const REACTIVE_ANIMALS = new Set(['sheep', 'tortoise', 'sloth', 'crocodile', 'elephant']);

/** Drawing coordinates to physics coordinates, including compound centre-of-mass offset. */
export function reactionPoint(b: Body, x: number, y: number): Vec {
  const m = meta(b);
  const s = m.visualScale ?? 1;
  const o = m.visualOffset ?? { x: 0, y: 0 };
  const p = M.Vector.rotate({ x: x * s - o.x, y: y * s * (m.reactionScaleY ?? 1) - o.y }, b.angle);
  return { x: b.position.x + p.x, y: b.position.y + p.y };
}

function drawingPoint(b: Body, p: Vec): Vec {
  const m = meta(b);
  const v = M.Vector.rotate(M.Vector.sub(p, b.position), -b.angle);
  const s = m.visualScale ?? 1;
  return { x: (v.x + (m.visualOffset?.x ?? 0)) / s, y: (v.y + (m.visualOffset?.y ?? 0)) / (s * (m.reactionScaleY ?? 1)) };
}

/** Called at collision start, before Matter resolves away the incoming velocity. */
export function recordAnimalImpact(pair: Pair, age: number): void {
  if (pair.isSensor) return;
  for (const [b, other] of [[pair.bodyA.parent, pair.bodyB.parent], [pair.bodyB.parent, pair.bodyA.parent]] as const) {
    const m = meta(b);
    const q = m.brain;
    if (!q?.reaction || !REACTIVE_ANIMALS.has(m.shape ?? '') || m.dead || m.lost ||
        other.isStatic || meta(other).trunk || meta(other).debris || meta(other).dead || meta(other).lost ||
        age < q.reaction.readyAt) continue;
    const f = m.packScale ?? 1;
    const relative = M.Vector.sub(other.velocity, b.velocity);
    const speed = Math.abs(relative.x * pair.collision.normal.x + relative.y * pair.collision.normal.y) / f;
    const point = pair.collision.supports?.[0] ?? { x: (b.position.x + other.position.x) / 2, y: (b.position.y + other.position.y) / 2 };
    const local = drawingPoint(b, point);
    const shape = m.shape;
    const topHit = (shape === 'sheep' || shape === 'sloth') &&
      other.position.y < b.position.y && relative.y > 0.7 * f && local.y < 12 &&
      speed > 1.5 && (shape !== 'sheep' || (local.x > SHEEP_WOOL_ZONE.left && local.x < SHEEP_WOOL_ZONE.right));
    const headHit = shape === 'tortoise' && local.x > TORTOISE_HEAD_ZONE.left && local.y > TORTOISE_HEAD_ZONE.top &&
      local.y < TORTOISE_HEAD_ZONE.bottom && speed > 0.65;
    if (!(topHit || headHit)) continue;
    if (!q.reaction.hit || q.reaction.hit.speed < speed) q.reaction.hit = { body: other, point: { ...point }, speed, age };
  }
}

function enter(q: Brain, state: string, age: number, ticks: number): void {
  q.state = state;
  q.started = age;
  q.until = age + ticks;
  q.actionCount++;
  if (q.reaction) q.reaction.fired = false;
}

/** Physically squash the silhouette around its feet, so supported cargo really moves. */
function compress(b: Body, amount: number): void {
  const m = meta(b);
  const previous = m.reactionScaleY ?? 1;
  if (Math.abs(previous - amount) < 0.0001) return;
  const mass = b.mass;
  const inertia = b.inertia;
  const ratio = amount / previous;
  M.Body.scale(b, 1, ratio, { x: b.position.x, y: b.bounds.max.y });
  M.Body.setMass(b, mass);
  if (inertia === Infinity) M.Body.setInertia(b, Infinity);
  if (m.visualOffset) m.visualOffset.y *= ratio;
  m.reactionScaleY = amount;
}

/** A point in the open jaws or at the nostril must actually enter a cargo collision shape. */
function atPoint(bodies: Body[], owner: Body, point: Vec): Body | undefined {
  return bodies.find((b) => b !== owner && !b.isStatic && !meta(b).animal && !meta(b).dead &&
    !meta(b).lost && !meta(b).trunk && !meta(b).debris && M.Query.point([b], point).length > 0);
}

/**
 * A piece on the crocodile's mouth: touching it anywhere on its jaws (the snout, either jaw,
 * or between them), or reaching into the open mouth. Returns the piece and the spot where it
 * touches.
 */
function onMouth(owner: Body, bodies: Body[], pairs: readonly Pair[]): { body: Body; point: Vec } | undefined {
  const reach = CROCODILE_JAW_LENGTH;
  for (const pair of pairs) {
    if (!pair.isActive || pair.isSensor) continue;
    const a = pair.bodyA.parent, c = pair.bodyB.parent;
    const other = a === owner ? c : c === owner ? a : null;
    if (!other || !bodies.includes(other) || other.isStatic || meta(other).animal || meta(other).dead ||
        meta(other).lost || meta(other).trunk || meta(other).debris) continue;
    // Matter keeps a fixed pair of support slots: only the first supportCount hold a point.
    const supports = pair.collision.supports ?? [];
    for (const point of supports.slice(0, pair.collision.supportCount ?? supports.length)) {
      if (!point) continue;
      const local = drawingPoint(owner, point);
      if (Math.hypot(local.x - CROCODILE_MOUTH.x, local.y - CROCODILE_MOUTH.y) <= reach) return { body: other, point: { x: point.x, y: point.y } };
    }
  }
  const mouth = reactionPoint(owner, CROCODILE_MOUTH.x, CROCODILE_MOUTH.y);
  const inside = atPoint(bodies, owner, mouth);
  return inside ? { body: inside, point: mouth } : undefined;
}

/**
 * The sheep's trick: a piece that lands on its back is bounced straight back up at once, as
 * hard as its Wool bounce strength (Item settings), less for a piece much heavier than it.
 */
function bounceOffWool(sheep: Body, piece: Body): void {
  const m = meta(sheep);
  const f = m.packScale ?? 1;
  if (piece.isStatic || meta(piece).animal || piece.position.y >= sheep.position.y ||
      Math.abs(piece.position.x - sheep.position.x) >= 85 * (m.visualScale ?? f)) return;
  const strength = Math.min(1, Math.sqrt(sheep.mass / piece.mass)) * (m.tuning?.woolBounce ?? WOOL_BOUNCE);
  if (strength <= 0) return;
  M.Body.setVelocity(piece, { x: piece.velocity.x, y: Math.min(piece.velocity.y, -strength * f) });
}

/**
 * These passengers never wander, push for room, or react to road jolts.
 * Returns true only when the sloth wakes, for its existing trip review.
 */
export function updateAnimalReaction(b: Body, q: Brain, bodies: Body[], age: number, pairs: readonly Pair[] = []): boolean {
  const m = meta(b);
  const k = m.shape;
  const f = m.packScale ?? 1;
  if (!q.reaction) {
    q.reaction = { readyAt: age + 60 };
    q.state = k === 'sloth' || k === 'crocodile' ? 'sleep' : 'look';
    q.started = age;
    q.until = Infinity;
  }
  const r = q.reaction;
  let woke = false;
  // Stale hits and departed targets never trigger a delayed retaliation.
  const hit = r.hit && age - r.hit.age <= 3 && bodies.includes(r.hit.body) &&
    !meta(r.hit.body).dead && !meta(r.hit.body).lost ? r.hit : undefined;
  delete r.hit;
  // The sheep's wool answers every landing at once, even while it is still bouncing the last one.
  if (hit && age >= r.readyAt && (q.state === 'sleep' || q.state === 'look' || k === 'sheep')) {
    q.victim = hit.body;
    q.target = hit.point;
    q.look = clamp((hit.body.position.x - b.position.x) / (60 * f), -1, 1);
    if (k === 'sloth') {
      enter(q, 'grumpy', age, 65);
      woke = true;
    } else if (k === 'sheep') {
      // A quick squash and spring back for the look; the push itself comes straight away.
      enter(q, 'compress', age, 6);
      bounceOffWool(b, hit.body);
    } else if (k === 'tortoise') {
      enter(q, 'hide', age, 150);
    }
    r.readyAt = age + (k === 'sheep' ? 8 : 210);
  }
  const victim = q.victim && bodies.includes(q.victim) && !meta(q.victim).dead &&
    !meta(q.victim).lost && !q.victim.isStatic ? q.victim : null;

  if (k === 'sloth') {
    if (q.state === 'grumpy' && age >= q.until) enter(q, 'throw', age, 65);
    if (q.state === 'throw' && age - q.started >= 28 && !r.fired) {
      r.fired = true;
      if (victim && !meta(victim).animal && Math.hypot(victim.position.x - b.position.x, victim.position.y - b.position.y) < 100 * f) {
        const strength = (m.tuning?.moveStrength ?? 1) * Math.min(1, Math.sqrt(b.mass / victim.mass));
        M.Body.setVelocity(victim, { x: victim.velocity.x - 2.3 * f * strength, y: Math.min(victim.velocity.y, -2.6 * f * strength) });
        M.Body.setAngularVelocity(victim, -0.045 * strength);
      }
    }
    if (q.state === 'throw' && age >= q.until) {
      enter(q, 'sleep', age, Infinity);
      q.victim = null;
      r.readyAt = age + 90;
    }
    q.label = q.state === 'sleep' ? 'asleep' : q.state === 'grumpy' ? 'rubbing the bump and glaring' : 'throwing the culprit away';
    q.fear = 0;
  } else if (k === 'sheep') {
    if (q.state === 'compress' && age >= q.until) enter(q, 'rebound', age, 12);
    const p = clamp((age - q.started) / Math.max(1, q.until - q.started), 0, 1);
    const amount = q.state === 'compress' ? 1 - 0.18 * Math.sin(p * Math.PI / 2) :
      q.state === 'rebound' ? 0.82 + 0.18 * Math.sin(p * Math.PI / 2) : 1;
    compress(b, amount);
    if (q.state === 'rebound' && age >= q.until) {
      enter(q, 'look', age, Infinity);
      q.victim = null;
      compress(b, 1);
    }
    q.label = q.state === 'compress' ? 'wool squashing under the impact' : q.state === 'rebound' ? 'bouncing the cargo back' : 'resting';
  } else if (k === 'tortoise') {
    if (q.state === 'hide' && age >= q.until) enter(q, 'emerge', age, 90);
    const p = clamp((age - q.started) / Math.max(1, q.until - q.started), 0, 1);
    const amount = q.state === 'hide' ? 1 - 0.24 * Math.min(1, (age - q.started) / 12) :
      q.state === 'emerge' ? 0.76 + 0.24 * p : 1;
    compress(b, amount);
    // The shell remains solid while the head and feet withdraw inside it.
    for (const part of b.parts.slice(1 + TORTOISE_SHELL_PIECES)) part.isSensor = amount < 0.99;
    if (q.state === 'emerge' && age >= q.until) {
      enter(q, 'look', age, Infinity);
      q.victim = null;
      r.readyAt = age + 60;
      compress(b, 1);
    }
    q.label = q.state === 'hide' ? 'hiding after a bump on the head' : q.state === 'emerge' ? 'peeking out again' : 'head out and relaxed';
  } else if (k === 'elephant') {
    const tip = reactionPoint(b, ELEPHANT_NOSTRIL.x, ELEPHANT_NOSTRIL.y);
    const obstruction = atPoint(bodies, b, tip);
    if (q.state === 'look') {
      r.tickle = obstruction && age >= r.readyAt ? (r.tickle ?? 0) + 1 : 0;
      q.victim = obstruction ?? null;
      if (r.tickle >= 18) enter(q, 'inhale', age, 65);
    }
    if (q.state === 'inhale' && age >= q.until) enter(q, 'sneeze', age, 22);
    if (q.state === 'sneeze' && !r.fired) {
      r.fired = true;
      const direction = M.Vector.rotate({ x: 1, y: -0.25 }, b.angle);
      for (const other of bodies) {
        if (other === b || other.isStatic || meta(other).dead || meta(other).lost || meta(other).animal) continue;
        const delta = M.Vector.sub(other.position, tip);
        const along = delta.x * direction.x + delta.y * direction.y;
        const across = Math.abs(delta.x * direction.y - delta.y * direction.x);
        if (along < -12 * f || along > 140 * f || across > 20 * f + Math.max(0, along) * 0.4) continue;
        const strength = clamp(1 - Math.max(0, along) / (160 * f), 0, 1) *
          Math.min(1, Math.sqrt(b.mass / other.mass)) * (m.tuning?.pushStrength ?? 1);
        M.Body.setVelocity(other, { x: other.velocity.x + direction.x * 3.2 * f * strength, y: other.velocity.y + direction.y * 3.2 * f * strength });
      }
    }
    if (q.state === 'sneeze' && age >= q.until) {
      enter(q, 'look', age, Infinity);
      r.readyAt = age + 180;
      r.tickle = 0;
      q.victim = null;
    }
    q.label = q.state === 'inhale' ? 'a tickle in the trunk. Taking a deep breath' :
      q.state === 'sneeze' ? 'sneezing' : (r.tickle ?? 0) > 0 ? 'something is tickling the nostril' : 'trunk clear and relaxed';
  } else if (k === 'crocodile') {
    if (q.state === 'clamp' && !victim) {
      enter(q, 'sleep', age, Infinity);
      q.victim = null;
      r.readyAt = age + 30;
    }
    // Whatever lands on its mouth gets bitten: the jaws snap shut on it and hold it down
    // where it touched for the rest of the ride.
    if (q.state === 'sleep' && age >= r.readyAt) {
      const bitten = onMouth(b, bodies, pairs);
      if (bitten) {
        const cargo = bitten.body;
        q.victim = cargo;
        r.gripPoint = M.Vector.rotate(M.Vector.sub(bitten.point, cargo.position), -cargo.angle);
        r.bitePoint = drawingPoint(b, bitten.point);
        r.holdPoint = drawingPoint(b, cargo.position);
        enter(q, 'clamp', age, Infinity);
      }
    }
    q.label = q.state === 'clamp' ? 'biting down on cargo and holding it' : 'asleep with its mouth open';
    q.fear = 0;
  }
  q.progress = Number.isFinite(q.until) ? clamp((age - q.started) / Math.max(1, q.until - q.started), 0, 1) : 0;
  return woke;
}

type JawJoint = ReturnType<typeof M.Constraint.create>;
type ClampWorld = { add: (joint: JawJoint) => unknown; removeConstraint: (joint: JawJoint) => unknown };

/**
 * The bite: two stiff joints, at the spot it bit and at the piece's centre, so the piece is held
 * firmly against the crocodile and can neither slide out nor turn. They are real, reciprocal
 * joints: a heavy piece can still drag the crocodile with it.
 */
export function createJawLinks(world: ClampWorld) {
  const links = new Map<Body, { target: Body; joints: JawJoint[] }>();
  return {
    sync(bodies: Body[]): void {
      for (const [owner, link] of links) {
        const q = meta(owner).brain;
        if (!bodies.includes(owner) || meta(owner).dead || meta(owner).lost ||
            !bodies.includes(link.target) || meta(link.target).dead || meta(link.target).lost ||
            q?.state !== 'clamp' || q.victim !== link.target) {
          for (const joint of link.joints) world.removeConstraint(joint);
          links.delete(owner);
        }
      }
      for (const owner of bodies) {
        const q = meta(owner).brain;
        if (meta(owner).shape !== 'crocodile' || meta(owner).dead || meta(owner).lost ||
            q?.state !== 'clamp' || !q.victim || !q.reaction?.gripPoint || links.has(owner) ||
            !bodies.includes(q.victim) || meta(q.victim).dead || meta(q.victim).lost) continue;
        const victim = q.victim;
        const bite = q.reaction.bitePoint ?? CROCODILE_MOUTH;
        const hold = q.reaction.holdPoint;
        const anchors: [Vec, Vec][] = [[bite, M.Vector.rotate(q.reaction.gripPoint, victim.angle)]];
        if (hold) anchors.push([hold, { x: 0, y: 0 }]);
        const joints = anchors.map(([at, pointB]) => M.Constraint.create({
          bodyA: owner, bodyB: victim, pointA: M.Vector.sub(reactionPoint(owner, at.x, at.y), owner.position), pointB,
          length: 0, stiffness: 0.95, damping: 0.2,
        }));
        for (const joint of joints) world.add(joint);
        links.set(owner, { target: victim, joints });
      }
    },
    clear(): void {
      for (const { joints } of links.values()) for (const joint of joints) world.removeConstraint(joint);
      links.clear();
    },
  };
}

/**
 * The draw order with each biting crocodile moved just after the piece in its jaws, so its
 * teeth are drawn over that piece, sunk into it.
 */
export function drawnOverBitten(list: readonly Body[]): Body[] {
  const out = [...list];
  for (const b of list) {
    const q = meta(b).brain;
    if (meta(b).shape !== 'crocodile' || q?.state !== 'clamp' || !q.victim) continue;
    const at = out.indexOf(b);
    if (out.indexOf(q.victim) < at) continue;
    out.splice(at, 1);
    out.splice(out.indexOf(q.victim) + 1, 0, b);
  }
  return out;
}
