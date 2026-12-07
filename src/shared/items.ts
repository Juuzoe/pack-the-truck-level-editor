import { EXTRA_CARGO } from './extra-cargo.ts';
import { TEAM_BALANCE } from './team-balance.ts';
import { GLASS_IMPACT, ICE_FRICTION } from './specials.ts';
import { BONUS_POINTS, BONUS_CARGO, PET_NAMES, ORIGINAL_JOBS, piecesOf, type CargoDef } from './levels.ts';
import { materialOf } from './materials.ts';

export const ANIMALS = new Set(['tortoise', 'sheep', 'crocodile', 'sloth']);
/**
 * Animals the game had until 7 December 2026, and the one that takes each one's place in a player
 * level or draft made before then, so the level still loads.
 */
export const RETIRED_ANIMALS: Readonly<Record<string, string>> = {
  rabbit: 'tortoise', penguin: 'tortoise', cat: 'tortoise', duck: 'tortoise', duckling: 'tortoise',
  goose: 'sheep', gorilla: 'sheep', giraffe: 'sloth', elephant: 'crocodile',
};
/** Nominal bounding footprints at scale 1. A standard small carton is worth 100. */
const FOOTPRINT: Record<string, number> = {
  ice: 58 * 58, glass: 16 * 126, statue: 76 * 112, gravityorb: 64 * 64,
  oil: 36 * 76, bonus: 56 * 56, cake: 100 * 105, aquarium: 115 * 80, sloth: 100 * 100,
  box: 63 * 63, suitcase: 76 * 75, lamp: 76 * 137, plant: 83 * 117,
  barrel: 48 * 84, longcrate: 120 * 34, ladder: 45 * 146, bench: 112 * 64,
  bicycle: 142 * 92, armchair: 80 * 121, wardrobe: 70 * 154, basket: 78 * 66,
  rug: 139 * 27, tortoise: 91 * 80, sheep: 117 * 101, crocodile: 183 * 71, bomb: 56 * 66,
};
export const ITEM_CATALOG = new Map<string, CargoDef>();
for (const job of ORIGINAL_JOBS) {
  for (const d of piecesOf(job)) {
    if (ITEM_CATALOG.has(d.id)) continue;
    // A price belongs to the delivery that sets it; the catalogue keeps the size-based value.
    const { worth: _worth, ...plain } = d;
    ITEM_CATALOG.set(d.id, plain);
  }
}
// Keep every automatic bonus available even if a delivery's required cargo changes.
for (const [shape, label, scale, mass] of BONUS_CARGO) {
  const id = 'bonus_' + shape;
  if (!ITEM_CATALOG.has(id)) ITEM_CATALOG.set(id, { id, shape, name: 'Bonus ' + label.toLowerCase(), single: 'bonus ' + label.toLowerCase(), limit: 1, scale, mass, bonus: true, ...(PET_NAMES[shape] ? { pet: PET_NAMES[shape] } : {}) });
}
// Editor-only cargo has no dependency on a built-in delivery containing it.
for (const d of EXTRA_CARGO) {
  ITEM_CATALOG.set(d.id, { id: d.id, shape: d.id, name: d.name, single: d.single, limit: 1, scale: d.scale, mass: d.mass });
  const points = d.polygons.flat();
  FOOTPRINT[d.id] = (Math.max(...points.map(p => p[0]))-Math.min(...points.map(p => p[0]))) *
    (Math.max(...points.map(p => p[1]))-Math.min(...points.map(p => p[1])));
}
/** A gentle bounce: a carton dropped on a sheep hops back up a little way. */
export const WOOL_BOUNCE = 2;
export type ItemSettings = {
  weight: number; score: number; size: number;
  /** Break speed: a piece that can break (fragile, or ice) breaks on its first hit faster than this. */
  safeImpact: number; friction: number; staticFriction: number;
  bounce: number; airDrag: number; moveStrength: number; pushStrength: number;
  /** How hard a sheep's wool bounces a falling piece straight back up, in layout units a step. */
  woolBounce: number;
  pullRadius: number; pullStrength: number;
  explosionRadius: number; explosionPush: number;
  anchored: boolean; shatterOnImpact: boolean;
  fragile: boolean; invulnerable: boolean; explosive: boolean;
};
export function originalItemSettings(id: string): ItemSettings {
  const d = ITEM_CATALOG.get(id);
  if (!d) throw new Error(`Unknown item: ${id}`);
  const fragile = ['lamp', 'plant', 'oil', 'cake', 'aquarium', 'glass', 'bomb'].includes(d.shape);
  // Pieces have no health. Only the Fragile tag (and ice) lets a piece break, on its first
  // hit past its break speed; materials still set grip, bounce and cushioning.
  const animal = ANIMALS.has(d.shape);
  const material = materialOf(id, d.shape);
  return {
    weight: d.shape === 'statue' ? 12 : d.mass, score: ['gravityorb', 'glue'].includes(d.shape) ? 0 : d.bonus ? BONUS_POINTS : Math.max(50, Math.round((FOOTPRINT[d.shape] ?? 3969) * d.scale ** 2 / 31.5 ** 2 * 10) * 10),
    size: 1,
    safeImpact: d.shape === 'glass' ? GLASS_IMPACT : fragile ? 2.8 : 3.5,
    friction: d.shape === 'ice' ? ICE_FRICTION : animal ? 0.55 : material.friction,
    // Paws grip less than a crate's corners: an animal can be shoved or slide on a slope.
    staticFriction: d.shape === 'ice' ? 0 : animal ? 0.45 : material.frictionStatic,
    bounce: d.shape === 'ice' || d.shape === 'glass' ? 0 : animal ? 0.06 : material.restitution,
    // Low air drag lets passengers slide and bounce instead of stopping in midair.
    airDrag: ANIMALS.has(d.shape) ? 0.008 : d.shape === 'ice' ? 0.0002 : 0.002, moveStrength: 1.25, pushStrength: 1, woolBounce: WOOL_BOUNCE,
    pullRadius: 145, pullStrength: 0.00003,
    explosionRadius: 130, explosionPush: 0.006,
    anchored: false, shatterOnImpact: false,
    fragile, invulnerable: ANIMALS.has(d.shape) || d.shape === 'statue', explosive: d.shape === 'bomb',
  };
}
/** Committed values are the common baseline for both gameplay and score validation. */
export function defaultItemSettings(id: string): ItemSettings { return { ...originalItemSettings(id), ...(TEAM_BALANCE.items[id] ?? {}) }; }
/** Value grows with the footprint of this level's item, including custom size. */
export function itemBasePoints(d: CargoDef, settings = defaultItemSettings(d.id)): number {
  if (d.shape === 'glue') return 0;
  if (d.bonus) return Math.round(settings.score * settings.size ** 2);
  // A priced piece (an antique) is worth its price, whatever its size.
  if (d.worth !== undefined) return d.worth;
  const standard = ITEM_CATALOG.get(d.id);
  return Math.round(settings.score * (d.scale / (standard?.scale ?? d.scale)) ** 2 * settings.size ** 2);
}
