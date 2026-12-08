import { EXTRA_CARGO } from './extra-cargo.ts';

/**
 * What each piece is made of, and how that changes its physics: how much it grips, how
 * much it bounces, how hard it is to break, how much it softens a blow to whatever hits
 * it, how much weight it can carry before it starts to crush, and what flies off when
 * it breaks. Grip, bounce and strength are the defaults in Item settings (see items.ts);
 * the rest is used by the delivery directly.
 */
export type Material = {
  friction: number;
  frictionStatic: number;
  restitution: number;
  /** Divides impact damage: higher is tougher. */
  strength: number;
  /** Multiplies the damage this piece does to whatever it hits: soft things hurt less. */
  cushion: number;
  /** Weight (in Matter mass units) it carries before it starts to crush, or Infinity. */
  carries: number;
  /** Debris when it breaks: how many bits, their colour and shape. */
  debris: { count: number; color: string; round: boolean };
};

const M = (m: Material) => m;

export const MATERIALS = {
  cardboard: M({
    friction: 0.48,
    frictionStatic: 0.553,
    restitution: 0.04,
    strength: 1.2,
    cushion: 0.85,
    carries: 0.3,
    debris: { count: 5, color: '#c9a77b', round: false },
  }),
  sturdyCardboard: M({
    friction: 0.48,
    frictionStatic: 0.553,
    restitution: 0.04,
    strength: 1.8,
    cushion: 0.9,
    carries: 0.7,
    debris: { count: 5, color: '#c9a77b', round: false },
  }),
  leather: M({
    friction: 0.44,
    frictionStatic: 0.52,
    restitution: 0.05,
    strength: 1.6,
    cushion: 0.8,
    carries: Infinity,
    debris: { count: 3, color: '#ff7b5c', round: false },
  }),
  wood: M({
    friction: 0.496,
    frictionStatic: 0.585,
    restitution: 0.08,
    strength: 1.5,
    cushion: 1,
    carries: Infinity,
    debris: { count: 4, color: '#b08f70', round: false },
  }),
  metal: M({
    friction: 0.28,
    frictionStatic: 0.325,
    restitution: 0.2,
    strength: 2.4,
    cushion: 1.15,
    carries: Infinity,
    debris: { count: 3, color: '#8fa3ad', round: false },
  }),
  rubber: M({
    friction: 0.72,
    frictionStatic: 0.715,
    restitution: 0.22,
    strength: 1.8,
    cushion: 0.9,
    carries: Infinity,
    debris: { count: 3, color: '#3d3757', round: true },
  }),
  fabric: M({
    friction: 0.68,
    frictionStatic: 0.78,
    restitution: 0.02,
    strength: 2.2,
    cushion: 0.35,
    carries: Infinity,
    debris: { count: 3, color: '#ac91ae', round: true },
  }),
  wicker: M({
    friction: 0.56,
    frictionStatic: 0.65,
    restitution: 0.05,
    strength: 1.1,
    cushion: 0.6,
    carries: 0.3,
    debris: { count: 4, color: '#a8bda5', round: false },
  }),
  glass: M({
    friction: 0.24,
    frictionStatic: 0.293,
    restitution: 0.1,
    strength: 0.8,
    cushion: 1.2,
    carries: Infinity,
    debris: { count: 7, color: '#bfe7f3', round: false },
  }),
  ceramic: M({
    friction: 0.4,
    frictionStatic: 0.52,
    restitution: 0.05,
    strength: 0.8,
    cushion: 1.1,
    carries: Infinity,
    debris: { count: 5, color: '#8a5a3c', round: true },
  }),
  /** Ice keeps its own near-zero grip from specials.ts; this sets how it hits and breaks. */
  ice: M({
    friction: 0.001,
    frictionStatic: 0,
    restitution: 0,
    strength: 1.2,
    cushion: 1.1,
    carries: Infinity,
    debris: { count: 6, color: '#dff4fb', round: false },
  }),
  stone: M({
    friction: 0.48,
    frictionStatic: 0.585,
    restitution: 0.02,
    strength: 3,
    cushion: 1.2,
    carries: Infinity,
    debris: { count: 5, color: '#a9a39a', round: false },
  }),
  /** The impact bomb's casing: as sensitive as before, with dark shrapnel. */
  bomb: M({
    friction: 0.44,
    frictionStatic: 0.52,
    restitution: 0.06,
    strength: 1.2,
    cushion: 1,
    carries: Infinity,
    debris: { count: 6, color: '#3d3757', round: true },
  }),
  cake: M({
    friction: 0.56,
    frictionStatic: 0.65,
    restitution: 0,
    strength: 0.45,
    cushion: 0.4,
    carries: 0.07,
    debris: { count: 6, color: '#fbe4ec', round: true },
  }),
} as const;

export type MaterialName = keyof typeof MATERIALS;

/** By piece id first, then by shape, so a piece with an id of its own matches its everyday kin. */
const BY_KIND: Record<string, MaterialName> = {
  carton: 'cardboard',
  medium: 'sturdyCardboard',
  suitcase: 'leather',
  lamp: 'glass',
  oil: 'glass',
  aquarium: 'glass',
  glass: 'glass',
  plant: 'ceramic',
  cake: 'cake',
  barrel: 'metal',
  gravityorb: 'metal',
  // Rubber feet: a ladder grips like wood, it doesn't skate like a barrel.
  ladder: 'wood',
  longcrate: 'wood',
  bench: 'wood',
  wardrobe: 'wood',
  bicycle: 'rubber',
  armchair: 'fabric',
  rug: 'fabric',
  basket: 'wicker',
  ice: 'ice',
  statue: 'stone',
  bomb: 'bomb',
};

for (const d of EXTRA_CARGO) BY_KIND[d.id] = d.material;

/** The name of what a piece is made of. */
export function materialNameOf(id: string | undefined, shape?: string): MaterialName {
  return BY_KIND[id ?? ''] ?? BY_KIND[shape ?? ''] ?? 'cardboard';
}

export function materialOf(id: string | undefined, shape?: string): Material {
  return MATERIALS[materialNameOf(id, shape)];
}

/** The aquarium's thick glass is a little weaker than a lamp's against a hard knock. */
export const strengthOf = (id: string | undefined, shape?: string): number =>
  shape === 'aquarium' || id === 'aquarium' ? 0.5 : materialOf(id, shape).strength;

/** Shapes that roll on wheels while they stand upright: much less grip, until tipped over. */
export const ON_WHEELS = new Set(['suitcase', 'bicycle']);
