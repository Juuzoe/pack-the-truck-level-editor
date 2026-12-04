import type { ItemSettings } from './items.ts';

/** Only tagged pieces lose condition. One substantial impact spends one hit, even at extreme speed. */
export function healthAfterFragileHit(health: number, amount: number, tuning: ItemSettings): number {
  if (!tuning.fragile || tuning.invulnerable || !Number.isFinite(amount) || amount < 1 || health <= 0) return health;
  const hits = Math.max(2, Math.ceil(tuning.hitsToBreak));
  const remaining = Math.ceil(health / tuning.maxHealth * hits - 1e-9);
  return tuning.maxHealth * Math.max(0, remaining - 1) / hits;
}
