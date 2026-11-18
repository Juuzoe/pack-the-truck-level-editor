import { BONUS_POINTS, JOBS, piecesOf, type CargoDef } from './levels.ts';

export const ANIMALS = new Set(['rabbit', 'penguin', 'tortoise', 'sheep', 'crocodile', 'elephant', 'giraffe', 'sloth', 'duck', 'duckling']);
/** Nominal bounding footprints at scale 1. A standard small carton is worth 100. */
const FOOTPRINT: Record<string, number> = {
  oil: 36 * 76, bonus: 56 * 56, cake: 100 * 105, aquarium: 115 * 80, sloth: 100 * 100, duck: 85 * 85, duckling: 53 * 53,
  box: 63 * 63, suitcase: 76 * 75, lamp: 76 * 137, plant: 83 * 117,
  barrel: 48 * 84, longcrate: 120 * 34, ladder: 45 * 146, bench: 112 * 64,
  bicycle: 142 * 92, armchair: 80 * 121, wardrobe: 70 * 154, basket: 78 * 66,
  rug: 139 * 27, rabbit: 82 * 120, penguin: 66 * 99, tortoise: 91 * 80,
  sheep: 117 * 101, crocodile: 183 * 71, elephant: 191 * 157, giraffe: 127 * 187, bomb: 56 * 66,
};
export const ITEM_CATALOG = new Map<string, CargoDef>();
for (const job of JOBS) {
  for (const d of piecesOf(job)) {
    if (!ITEM_CATALOG.has(d.id)) ITEM_CATALOG.set(d.id, d);
  }
}
export type ItemSettings = {
  weight: number; score: number; size: number; maxHealth: number; resistance: number;
  safeImpact: number; impactDamage: number; friction: number; staticFriction: number;
  bounce: number; airDrag: number; moveStrength: number; pushStrength: number;
  explosionRadius: number; explosionDamage: number; explosionPush: number;
  fragile: boolean; invulnerable: boolean; explosive: boolean;
};
export function defaultItemSettings(id: string): ItemSettings {
  const d = ITEM_CATALOG.get(id);
  if (!d) throw new Error(`Unknown item: ${id}`);
  const fragile = ['lamp', 'plant', 'oil', 'cake', 'aquarium'].includes(d.shape);
  return {
    weight: d.mass, score: d.bonus ? BONUS_POINTS : Math.max(50, Math.round((FOOTPRINT[d.shape] ?? 3969) * d.scale ** 2 / 31.5 ** 2 * 10) * 10),
    size: 1, maxHealth: 100, resistance: id === 'medium' ? 1.8 : id === 'suitcase' ? 1.6 : id === 'cake' ? 0.675 : id === 'aquarium' ? 0.9 : 1.2,
    safeImpact: 3, impactDamage: 9, friction: 0.55, staticFriction: 0.8, bounce: 0.06,
    airDrag: ANIMALS.has(d.shape) ? 0.04 : 0.002, moveStrength: 1, pushStrength: 1,
    explosionRadius: 130, explosionDamage: 45, explosionPush: 0.006,
    fragile, invulnerable: ANIMALS.has(d.shape), explosive: d.shape === 'bomb',
  };
}
/** Value grows with the footprint of this level's item, including custom size. */
export function itemBasePoints(d: CargoDef, settings = defaultItemSettings(d.id)): number {
  const standard = ITEM_CATALOG.get(d.id);
  return Math.round(settings.score * (d.scale / (standard?.scale ?? d.scale)) ** 2 * settings.size ** 2);
}
