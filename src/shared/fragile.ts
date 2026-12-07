import type { ItemSettings } from './items.ts';

/**
 * Pieces have no health. Only a piece tagged Fragile, or ice, which melts away, can break at
 * all, and nothing marked invulnerable ever does.
 */
export const canBreak = (tuning: ItemSettings, shape?: string): boolean =>
  !tuning.invulnerable && (tuning.fragile || shape === 'ice');

/**
 * A piece that can break breaks on its first substantial hit: one past its break speed
 * (`safeImpact`), worth 1 or more once cushions and mass have had their say.
 */
export const breaksOnHit = (amount: number, tuning: ItemSettings, shape?: string): boolean =>
  canBreak(tuning, shape) && Number.isFinite(amount) && amount >= 1;
