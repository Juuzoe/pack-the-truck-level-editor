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
  if (m.gripCoated) drawGlue(P, b, f);
}

const GLUE = '#ffc137';
const GLUE_SHINE = '#fff1bf';
const INK = '#17132b';

/**
 * A coat of glue: glossy amber bands where the piece rests, on whichever of its sides faces
 * down now, under each part that reaches that side (an animal's feet, a box's whole base).
 * It follows the base rather than the outline: the collision parts don't match the artwork
 * of animals and illustrated pieces, and drawn round them the coat looked like a crooked
 * frame over an elephant.
 */
function drawGlue(P: Painter, b: Body, f: number): void {
  // The piece's own frame, turned a quarter at a time so that "down" is its side nearest the
  // ground: a wardrobe lying on its back is glued along its back.
  const quarter = Math.round(b.angle / (Math.PI / 2));
  const turn = b.angle - quarter * (Math.PI / 2);
  const cos = Math.cos(-turn);
  const sin = Math.sin(-turn);
  type Span = { x0: number; x1: number; y: number };
  const spans: Span[] = [];
  const local = (x: number, y: number) => {
    const dx = x - b.position.x;
    const dy = y - b.position.y;
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
  };
  for (const part of partsOf(b)) {
    if (part.circleRadius) {
      const c = local(part.position.x, part.position.y);
      spans.push({ x0: c.x - part.circleRadius * 0.6, x1: c.x + part.circleRadius * 0.6, y: c.y + part.circleRadius });
      continue;
    }
    const pts = (part.vertices ?? []).map((v) => local(v.x, v.y));
    if (!pts.length) continue;
    spans.push({ x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y: Math.max(...pts.map((p) => p.y)) });
  }
  if (!spans.length) return;
  const base = Math.max(...spans.map((s) => s.y));
  const band = Math.max(3, 3.6 * f);
  const edge = Math.max(1, 0.9 * f);
  P.save();
  P.translate(b.position.x, b.position.y);
  P.rotate(turn);
  for (const s of spans) {
    // Only the parts it stands on.
    if (s.y < base - band * 1.5) continue;
    const inset = Math.min(3 * f, (s.x1 - s.x0) * 0.08);
    const left = s.x0 + inset;
    const width = Math.max(band * 1.4, s.x1 - s.x0 - inset * 2);
    const top = base - band;
    // Ink edge, then the glue: the sticker look of the rest of the game.
    P.rect(left - edge, top - edge, width + edge * 2, band + edge * 2, INK, band / 2 + edge);
    P.rect(left, top, width, band, GLUE, band / 2);
    if (width > band * 4) {
      // A blob squeezed out at each end, and a shine along the top.
      for (const x of [left, left + width]) P.circle(x, base - band * 0.45, band * 0.7, GLUE, INK, edge);
      P.line(left + band, top + band * 0.32, left + Math.min(width * 0.45, width - band), top + band * 0.32, GLUE_SHINE, Math.max(1, 0.9 * f));
    }
  }
  P.restore();
}
