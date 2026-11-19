import { gravityPull, type GripSettings } from '../../shared/specials';
import { M, meta, partsOf, type Body, type Pair } from './core';
import type { Painter } from './painter';

export function applyGravityFields(bodies: Body[], f: number): void {
  for (const orb of bodies) {
    const m = meta(orb);
    if (m.shape !== 'gravityorb' || m.dead || m.lost) continue;
    for (const b of bodies) {
      if (b === orb || b.isStatic || meta(b).dead || meta(b).lost) continue;
      const pull = gravityPull((orb.position.x - b.position.x) / f, (orb.position.y - b.position.y) / f, m.tuning?.pullRadius ?? 145, m.tuning?.pullStrength ?? 0.00003);
      M.Body.applyForce(b, b.position, { x: pull.x * b.mass * f, y: pull.y * b.mass * f });
    }
  }
}

/** Override contact friction, rather than only the body's coefficient: Matter takes the lower one. */
/** Sets the friction of a contact between whole bodies `a` and `b` (see setContactRule in core.ts). */
export function tuneSpecialContact(
  a: Body,
  b: Body,
  pair: Pick<Pair, 'friction' | 'frictionStatic' | 'restitution'>,
  patches: number[],
  floor: Body | undefined,
  f: number,
  gel: GripSettings
): void {
  const item = a === floor || meta(a).surface === 'grip' ? b : b === floor || meta(b).surface === 'grip' ? a : null;
  const onGel = item && patches.some(x => item.bounds.max.x >= x - gel.radius * f && item.bounds.min.x <= x + gel.radius * f);
  if (meta(a).gripCoated || meta(b).gripCoated || onGel) {
    pair.friction = gel.friction;
    pair.frictionStatic = gel.staticFriction;
    pair.restitution = 0;
    return;
  }
  if (meta(a).shape === 'ice' || meta(b).shape === 'ice') {
    const ice = meta(a).shape === 'ice' ? a : b;
    pair.friction = meta(ice).tuning?.friction ?? 0.001;
    pair.frictionStatic = meta(ice).tuning?.staticFriction ?? 0;
    pair.restitution = meta(ice).tuning?.bounce ?? 0;
  }
}

export function drawSpecialEffects(P: Painter, b: Body, tick: number, f: number): void {
  const m = meta(b);
  if (m.dead || m.lost || m.redeemed) return;
  if (m.shape === 'gravityorb') {
    const radius = (m.tuning?.pullRadius ?? 145) * f;
    P.circle(b.position.x, b.position.y, radius, 'rgba(126,86,190,.035)', 'rgba(143,99,204,.25)', 1.2 * f);
    for (let i = 0; i < 6; i++) {
      const phase = ((tick / 170 + i / 6) % 1), angle = i * 2.4;
      const r = radius * (1 - phase);
      P.circle(b.position.x + Math.cos(angle) * r, b.position.y + Math.sin(angle) * r, (1 + phase) * f, '#b98ae4');
    }
  }
  if (m.gripCoated) {
    for (const part of partsOf(b)) {
      if (part.circleRadius) P.circle(part.position.x, part.position.y, part.circleRadius, 'rgba(255,193,55,.2)', '#ffc137', 2.5 * f);
      else P.poly(part.vertices ?? [], 'rgba(255,193,55,.2)', '#ffc137', 2.5 * f);
    }
  }
}
